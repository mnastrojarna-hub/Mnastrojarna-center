/**
 * Kontrola hotového výstupu výkresu (vlna 24, R19 a R18c): exportovaný soubor PDF / DXF / DWG / SVG se přečte ZPĚT
 * (cad/drawing-readback.ts) a porovná s listem, ze kterého vznikl. Zelená „exportováno“ nestačí – soubor musí nést všechno,
 * co list: každou čáru, plošku (šipku) a text na svém místě.
 *
 * Porovnání je úplné a jde z geometrie:
 *  - každá čára listu: vrcholy a středy úseků lomené čáry nebo body přesného oblouku leží na čarách souboru (tolerance 0,02 mm),
 *  - každá ploška (šipka, trojúhelník základny…): vrcholy, které formát zapisuje (SVG všechny, PDF / DXF první tři, DWG první
 *    čtyři), leží na plošce souboru,
 *  - každý text: stejný řetězec ve stejném bodě kotvy, velikosti a otočení (PDF: začátek + změřená šířka písma).
 * Počty kót, šipek, značek (drsnost, svar, zahloubení, hloubka, Ø), popisů, textů a tabulek se počítají z jednotek listu
 * (cad/drawing-units.ts): kóta je v souboru, jen když jsou v něm VŠECHNY její čáry, šipky a texty. Navíc se hlásí obsah mimo
 * list (oříznutí) a překryvy textů kót.
 *
 * Výsledek: ✗ = rozdíl (chybí / oříznuto / jiný počet stránek) – export se u agenta odmítne; ⚠ = překryv textů kót, obsah
 * navíc – otevřený bod (stav „pracovní“, R21); ℹ = formát nejde přečíst zpět (PNG).
 */
import type { DText, DrawingResult, Poly } from "./drawing";
import { arcSamples, polyArcOk } from "./drawing-arcs";
import { readDrawingFile, type RbPage, type RbText, type ReadFormat } from "./drawing-readback";
import { textWidth } from "./drawing-symbols";
import { unitKind } from "./drawing-units";
import { tr } from "./i18n";
import type { Vec2 } from "./types";

export const COUNT_KEYS = ["dims", "arrows", "callouts", "roughness", "welds", "cbore", "depth", "dia", "gdt", "datums", "balloons", "texts", "tables", "lines"] as const;
export type CountKey = (typeof COUNT_KEYS)[number];
export type Count = { exp: number; got: number };
export type OutCheckSheet = {
  name: string;
  counts: Record<CountKey, Count>;
  /** chybějící jednotky a obsah (✗) */
  missing: string[];
  /** obsah souboru mimo list (✗) */
  clipped: string[];
  /** překryvy textů kót (⚠) */
  overlaps: string[];
  /** obsah souboru, který na listu není (⚠) */
  extra: string[];
};
export type OutCheck = {
  format: string;
  /** ok = soubor odpovídá listu; mismatch = rozdíl (✗); unverified = formát nejde přečíst zpět (PNG) */
  state: "ok" | "mismatch" | "unverified";
  sheets: OutCheckSheet[];
  /** ✗ – rozdíly souboru proti listu (výpis) */
  errors: string[];
  /** ⚠ – překryvy textů kót, obsah navíc */
  warnings: string[];
  /** jednořádkový souhrn („PDF ověřeno zpětným čtením: kóty 12/12 · šipky 24/24 …“) */
  line: string;
};

const LABEL: Record<CountKey, string> = {
  dims: "kóty",
  arrows: "šipky",
  callouts: "popisy",
  roughness: "drsnost",
  welds: "svary",
  cbore: "zahloubení",
  depth: "hloubky",
  dia: "Ø",
  gdt: "GD&T",
  datums: "základny",
  balloons: "pozice",
  texts: "texty",
  tables: "tabulky",
  lines: "čáry",
};
export const countLabel = (k: CountKey) => tr(LABEL[k]);

/** počet čar jedné značky kreslené čarami (cad/drawing-symbols.ts glyphLines) */
const GLYPH_POLYS: Record<string, number> = { "↧": 3, "⌴": 1, "⌵": 1, "⌀": 2, "→": 2, "✓": 1, "✗": 2, "⚠": 3, "◺": 1, "◣": 1, "⊿": 1, "▲": 1, "△": 1, "▼": 1, "▽": 1, "□": 1, "⌑": 1 }; // □ ⌑ kolo 19 (N19-07)

const norm = (s: string) => s.normalize("NFC").replace(/\s+/g, " ").trim();
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function uniq(pts: readonly Vec2[], eps = 1e-6): Vec2[] {
  const out: Vec2[] = [];
  for (const p of pts) if (!out.some((q) => dist(p, q) < eps)) out.push(p);
  return out;
}

/** ploška = šipka kóty / popisu: trojúhelník, výška k nejkratší straně ≥ 1,4× její délka, základna do 3 mm */
export function isArrow(pts: readonly Vec2[]): boolean {
  const u = uniq(pts, 1e-4);
  if (u.length !== 3) return false;
  let best = -1;
  let min = Infinity;
  for (let i = 0; i < 3; i++) {
    const l = dist(u[(i + 1) % 3], u[(i + 2) % 3]);
    if (l < min) {
      min = l;
      best = i;
    }
  }
  const tip = u[best];
  const a = u[(best + 1) % 3];
  const b = u[(best + 2) % 3];
  const h = dist(tip, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  return min > 1e-3 && min < 3 && h / min >= 1.4;
}

/** vrcholy plošky, které formát zapisuje (PDF / DXF: trojúhelník z prvních tří, DWG: SOLID ze čtyř, SVG: mnohoúhelník) */
// PDF kreslí celý polygon, DXF/DWG SOLID nejvýš 4 rohy (vlna 25 kolo 7, N1 – dřív PDF i DXF jen první tři body)
// DXF/DWG: přesně jako zápis v drawing.ts – čtyřúhelník (4 různé body) = 4 rohy, jinak trojúhelník z prvních tří bodů
const fillPts = (p: Poly, format: ReadFormat): Vec2[] => {
  if (format === "svg" || format === "pdf") return uniq(p.pts);
  const q = p.pts.filter((v, n) => n === 0 || dist(v, p.pts[0]) > 1e-9);
  return uniq(q.length === 4 ? q : p.pts.slice(0, 3));
};

/* ───────────── prostorový index ───────────── */

class SegIndex {
  private cells = new Map<string, [Vec2, Vec2][]>();
  constructor(
    lines: readonly Vec2[][],
    private cs = 2,
  ) {
    for (const l of lines) for (let i = 1; i < l.length; i++) this.add(l[i - 1], l[i]);
  }
  private add(a: Vec2, b: Vec2) {
    const cs = this.cs;
    const x0 = Math.floor(Math.min(a[0], b[0]) / cs);
    const x1 = Math.floor(Math.max(a[0], b[0]) / cs);
    const y0 = Math.floor(Math.min(a[1], b[1]) / cs);
    const y1 = Math.floor(Math.max(a[1], b[1]) / cs);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 4096) {
      // šikmý dlouhý úsek: buňky podél úseku
      const n = Math.ceil(dist(a, b) / (cs / 2));
      const seen = new Set<string>();
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n;
        const y = a[1] + ((b[1] - a[1]) * k) / n;
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++) {
            const key = `${Math.floor(x / cs) + dx},${Math.floor(y / cs) + dy}`;
            if (seen.has(key)) continue;
            seen.add(key);
            this.put(key, a, b);
          }
      }
      return;
    }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) this.put(`${x},${y}`, a, b);
  }
  private put(k: string, a: Vec2, b: Vec2) {
    const l = this.cells.get(k);
    if (l) l.push([a, b]);
    else this.cells.set(k, [[a, b]]);
  }
  /** leží bod do `tol` od některého úseku? */
  near(p: Vec2, tol: number): boolean {
    const cs = this.cs;
    const cx = Math.floor(p[0] / cs);
    const cy = Math.floor(p[1] / cs);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const l = this.cells.get(`${cx + dx},${cy + dy}`);
        if (!l) continue;
        for (const [a, b] of l) if (segDist(p, a, b) <= tol) return true;
      }
    return false;
  }
}
function segDist(p: Vec2, a: Vec2, b: Vec2): number {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const l2 = vx * vx + vy * vy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
}

/* ───────────── texty ───────────── */

/** bod kotvy textu ze souboru (PDF: začátek + šířka podle kotvy listu) */
function anchorOf(f: RbText, anchor: DText["anchor"]): Vec2 {
  if (f.w === undefined || f.anchor !== "start") return [f.x, f.y];
  const k = anchor === "middle" ? 0.5 : anchor === "end" ? 1 : 0;
  const r = (f.rot * Math.PI) / 180;
  return [f.x + Math.cos(r) * f.w * k, f.y + Math.sin(r) * f.w * k];
}
const angDiff = (a: number, b: number) => {
  const d = (((a - b) % 360) + 540) % 360 - 180;
  return Math.abs(d);
};
/** obal textu ze souboru (mm listu): šířka změřená (PDF) nebo odhad písma; výška verzálek 0,72 a dotažnice 0,2 velikosti */
function fileTextBox(f: RbText): { x0: number; y0: number; x1: number; y1: number } {
  const w = f.w ?? textWidth(f.s, f.size);
  const a = f.anchor === "middle" ? -w / 2 : f.anchor === "end" ? -w : 0;
  const th = (f.rot * Math.PI) / 180;
  const c = Math.cos(th);
  const s = Math.sin(th);
  const pts = ([[a, -0.72 * f.size], [a + w, -0.72 * f.size], [a + w, 0.2 * f.size], [a, 0.2 * f.size]] as Vec2[]).map(([x, y]) => [f.x + x * c - y * s, f.y + x * s + y * c]);
  return { x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) };
}

/* ───────────── porovnání jednoho listu ───────────── */

type Unit = { key: string; kind: string; polys: number[]; fills: number[]; texts: number[] };

/** Popis jednotky pro výpis („kóta a7 „25““). */
function unitLabel(u: Pick<Unit, "key" | "kind" | "texts">, texts: readonly DText[], refs?: Readonly<Record<string, string>>): string {
  const kinds: Record<string, string> = {
    dim: tr("kóta"),
    callout: tr("popis"),
    roughness: tr("drsnost"),
    gdt: tr("GD&T"),
    datum: tr("základna"),
    note: tr("poznámka"),
    text: tr("text"),
    centerline: tr("osa"),
    weld: tr("svar"),
    pos: tr("pozice"),
    gen: tr("kóta"),
  };
  const id0 = u.key.slice(u.key.indexOf(":") + 1);
  // krátké id listu (a4) – to, které přijme `výkres upravit`; vnitřní id poznámky agent nezná (Q26-08)
  const id = refs?.[id0] ?? id0;
  const t = u.texts.map((i) => norm(texts[i].s)).filter(Boolean)[0];
  return `${kinds[u.kind] ?? u.kind} ${id}${t ? ` „${t}“` : ""}`;
}

const fmtN = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

/** list pro porovnání: obsah + krátká id poznámek (`annRefs`: vnitřní id → a4) */
export type OutSheet = Pick<DrawingResult, "sheet" | "polys" | "texts" | "tables" | "annRefs">;

/** obal textu listu (mm listu) – šířka odhadem písma, výška verzálek 0,72 a dotažnice 0,2 velikosti (jako `fileTextBox`) */
function sheetTextBox(t: DText): { x0: number; y0: number; x1: number; y1: number } {
  return fileTextBox({ s: t.s, x: t.x, y: t.y, size: t.size, rot: t.rotate ?? 0, anchor: t.anchor ?? "start" });
}

/**
 * Jednotky listu (kóta, popis, značka …), jejichž čáry, šipky nebo texty leží ZA HRANOU LISTU (Q26-08): papír ani soubor
 * je nenese celé – PDF končí na hraně stránky, takže zpětné čtení by je hlásilo jen jako „chybí čáry 2, šipky 1“ bez
 * příčiny. Vrací přesah [mm] podle klíče jednotky; jen přesah nad 0,01 mm.
 */
export function offSheetUnits(out: Pick<DrawingResult, "sheet" | "polys" | "texts">): Map<string, number> {
  const W = out.sheet.w;
  const H = out.sheet.h;
  const over = new Map<string, number>();
  const put = (u: string, x: number, y: number) => {
    const d = Math.max(-x, x - W, -y, y - H);
    if (d > 0.01 && d > (over.get(u) ?? 0)) over.set(u, d);
  };
  for (const p of out.polys) if (p.u && !p.img) for (const q of p.pts) put(p.u, q[0], q[1]);
  for (const t of out.texts) {
    if (!t.u || !norm(t.s)) continue;
    const b = sheetTextBox(t);
    put(t.u, b.x0, b.y0);
    put(t.u, b.x1, b.y1);
  }
  return over;
}

/** hláška jednotky za hranou listu – s krátkým id a s úpravou, kterou `výkres upravit` přijme */
function offSheetText(label: string, ref: string | undefined, mm: number): string {
  return tr("{0} leží zčásti mimo list (přesah {1} mm) – papír ani soubor ji nenese celou; zmenšete odsazení nebo ji posuňte (výkres upravit {2} odsazení=… | posun=\"dx dy\"), případně zvolte větší formát listu", label, fmtN(mm), ref ?? "<id>");
}

/**
 * Otevřené body listu „poznámka za hranou listu“ (Q26-08) – pro `výkres stav` a výstupní bránu PŘED zápisem souboru:
 * jen ruční a vygenerované poznámky listu (klíč `druh:id` s id z `annRefs`), ne obsah pohledů.
 */
export function offSheetIssues(out: Pick<DrawingResult, "sheet" | "polys" | "texts" | "annRefs">): string[] {
  const refs = out.annRefs;
  if (!refs) return [];
  const res: string[] = [];
  for (const [key, mm] of offSheetUnits(out)) {
    const id = key.slice(key.indexOf(":") + 1);
    if (!(id in refs)) continue;
    const texts = out.texts.flatMap((t, i) => (t.u === key && norm(t.s) ? [i] : []));
    res.push(offSheetText(unitLabel({ key, kind: unitKind(key), texts }, out.texts, refs), refs[id], mm));
  }
  return res;
}

/**
 * Porovná list `out` se stránkou souboru `page`. `out` = to, co zapisovač dostal (u PDF po `fontSafe` – znaky bez písma
 * jako čáry). Vrací počty, chybějící jednotky, oříznutí, překryvy textů kót a obsah navíc.
 */
/** světlá barva políčka vlastního razítka (vlna 28): čtečka PDF ji bere jako papír, výplň ani písmo tedy nenajde */
const light = (c: string | undefined): boolean => !!c && [1, 3, 5].every((i) => parseInt(c.slice(i, i + 2), 16) >= 0.85 * 255);
/** bod v obdélníku výplně */
const inPoly = (b: readonly Vec2[], x: number, y: number) => x >= Math.min(...b.map((q) => q[0])) - 0.1 && x <= Math.max(...b.map((q) => q[0])) + 0.1 && y >= Math.min(...b.map((q) => q[1])) && y <= Math.max(...b.map((q) => q[1]));

export function compareSheet(name: string, out: OutSheet, page: RbPage, format: ReadFormat): OutCheckSheet {
  const tolL = 0.02;
  const tolT = format === "pdf" ? 0.25 : 0.05;
  const missing: string[] = [];
  const clipped: string[] = [];
  const overlaps: string[] = [];
  const extra: string[] = [];

  // čáry
  const seg = new SegIndex(page.lines);
  const lineOk = new Map<number, boolean>();
  out.polys.forEach((p, i) => {
    if (p.img || p.fill || p.pts.length < 2) return;
    const dxfPolyline = format === "dxf" && (p.layer === "chain" || (p.layer === "cut" && p.width != null));
    const arc = dxfPolyline ? null : polyArcOk(p);
    if (arc) {
      // Zapisovač uloží přesný oblouk. Středy tětiv z náhledu se od něj při zvětšení vzdálí.
      const start: Vec2 = [arc.c[0] + arc.r * Math.cos(arc.a0), arc.c[1] + arc.r * Math.sin(arc.a0)];
      lineOk.set(i, seg.near(start, tolL) && arcSamples(arc).every((point) => seg.near(point, tolL)));
      return;
    }
    let ok = true;
    for (let k = 0; k < p.pts.length && ok; k++) {
      if (!seg.near(p.pts[k], tolL)) ok = false;
      else if (k > 0 && dist(p.pts[k - 1], p.pts[k]) > 4 * tolL && !seg.near([(p.pts[k - 1][0] + p.pts[k][0]) / 2, (p.pts[k - 1][1] + p.pts[k][1]) / 2], tolL)) ok = false;
    }
    lineOk.set(i, ok);
  });

  // plošky (šipky)
  const fillCells = new Map<string, number[]>();
  const fcs = 1;
  const fileFills = page.fills.map((f) => uniq(f, 1e-4));
  const centroid = (u: readonly Vec2[]): Vec2 => [u.reduce((a, q) => a + q[0], 0) / u.length, u.reduce((a, q) => a + q[1], 0) / u.length];
  fileFills.forEach((u, i) => {
    const c = centroid(u);
    const k = `${Math.floor(c[0] / fcs)},${Math.floor(c[1] / fcs)}`;
    const l = fillCells.get(k);
    if (l) l.push(i);
    else fillCells.set(k, [i]);
  });
  const usedFill = new Set<number>();
  const fillOk = new Map<number, boolean>();
  out.polys.forEach((p, i) => {
    if (p.img || !p.fill || p.pts.length < 3 || (format === "pdf" && light(p.color))) return;
    const exp = fillPts(p, format);
    const c = centroid(exp);
    const cx = Math.floor(c[0] / fcs);
    const cy = Math.floor(c[1] / fcs);
    let hit = -1;
    for (let dx = -1; dx <= 1 && hit < 0; dx++)
      for (let dy = -1; dy <= 1 && hit < 0; dy++)
        for (const j of fillCells.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (usedFill.has(j)) continue;
          const f = fileFills[j];
          if (f.length === exp.length && exp.every((q) => f.some((r) => dist(q, r) <= tolL))) {
            hit = j;
            break;
          }
        }
    if (hit >= 0) usedFill.add(hit);
    fillOk.set(i, hit >= 0);
  });

  // texty
  const byStr = new Map<string, number[]>();
  page.texts.forEach((t, i) => {
    const k = norm(t.s);
    if (!k) return;
    const l = byStr.get(k);
    if (l) l.push(i);
    else byStr.set(k, [i]);
  });
  const usedText = new Set<number>();
  const textHit = new Map<number, number>();
  out.texts.forEach((t, i) => {
    const k = norm(t.s);
    if (!k) return;
    let best = -1;
    let bd = Infinity;
    for (const j of byStr.get(k) ?? []) {
      if (usedText.has(j)) continue;
      const f = page.texts[j];
      const d = dist(anchorOf(f, t.anchor), [t.x, t.y]);
      const tol = tolT + (f.w !== undefined ? 0.02 * f.w : 0);
      if (d > tol || angDiff(f.rot, t.rotate ?? 0) > 0.5 || Math.abs(f.size - t.size) > 0.05 + 0.03 * t.size) continue;
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    if (best >= 0) {
      usedText.add(best);
      textHit.set(i, best);
    } else if (format === "pdf" && light(t.color) && page.pale?.some((f) => norm(f.s) === k && dist(anchorOf(f, t.anchor), [t.x, t.y]) <= tolT + 0.02 * (f.w ?? 0)) && out.polys.some((p) => p.fill && p.color && !light(p.color) && inPoly(p.pts, t.x, t.y - t.size * 0.3))) textHit.set(i, -1);
  });

  // jednotky listu
  const units = new Map<string, Unit>();
  const unitOf = (key: string) => {
    let u = units.get(key);
    if (!u) units.set(key, (u = { key, kind: key.startsWith("gen:dim") ? "dim" : key.startsWith("gen:pos") ? "pos" : unitKind(key), polys: [], fills: [], texts: [] }));
    return u;
  };
  out.polys.forEach((p, i) => {
    if (!p.u || p.img) return;
    if (fillOk.has(i)) unitOf(p.u).fills.push(i);
    else if (lineOk.has(i)) unitOf(p.u).polys.push(i);
  });
  out.texts.forEach((t, i) => {
    if (t.u && norm(t.s)) unitOf(t.u).texts.push(i);
  });
  const unitPresent = (u: Unit) => u.polys.every((i) => lineOk.get(i)) && u.fills.every((i) => fillOk.get(i)) && u.texts.every((i) => textHit.has(i));

  const counts = Object.fromEntries(COUNT_KEYS.map((k) => [k, { exp: 0, got: 0 }])) as Record<CountKey, Count>;
  const bump = (k: CountKey, ok: boolean, n = 1) => {
    counts[k].exp += n;
    if (ok) counts[k].got += n;
  };
  const offSheet = offSheetUnits(out);
  for (const u of units.values()) {
    const ok = unitPresent(u);
    const key: CountKey | null = u.kind === "dim" ? "dims" : u.kind === "callout" ? "callouts" : u.kind === "roughness" ? "roughness" : u.kind === "weld" ? "welds" : u.kind === "gdt" ? "gdt" : u.kind === "datum" ? "datums" : u.kind === "pos" ? "balloons" : null;
    if (key) bump(key, ok);
    if (!ok) {
      const what: string[] = [];
      const ml = u.polys.filter((i) => !lineOk.get(i)).length;
      const mf = u.fills.filter((i) => !fillOk.get(i)).length;
      const mt = u.texts.filter((i) => !textHit.has(i)).map((i) => `„${norm(out.texts[i].s)}“`);
      if (ml) what.push(tr("čáry {0}", ml));
      if (mf) what.push(tr("šipky / plošky {0}", mf));
      if (mt.length) what.push(tr("texty {0}", mt.join(", ")));
      // příčina místo příznaku (Q26-08): jednotka za hranou listu – soubor ji nést nemůže
      const off = offSheet.get(u.key);
      const id0 = u.key.slice(u.key.indexOf(":") + 1);
      if (off !== undefined) missing.push(`${offSheetText(unitLabel(u, out.texts, out.annRefs), out.annRefs?.[id0], off)} (${tr("v souboru chybí: {0}", what.join(", "))})`);
      else missing.push(tr("chybí {0}: {1}", unitLabel(u, out.texts, out.annRefs), what.join(", ")));
    }
  }
  // automatické kóty (Chytré kóty v režimu auto, řady průměrů, odkazy děr) jednotku nemají – kóta = text hodnoty na hladině kót
  out.texts.forEach((t, i) => {
    if (t.u || t.layer !== "dim" || !/^(\d+×\s*)?[ØR⌀M]?\s?\d/.test(norm(t.s))) return;
    bump("dims", textHit.has(i));
  });

  // šipky, značky, Ø, texty, tabulky, čáry
  out.polys.forEach((p, i) => {
    if (fillOk.has(i) && isArrow(p.pts)) bump("arrows", !!fillOk.get(i));
  });
  const symCount = new Map<string, Count>();
  out.polys.forEach((p, i) => {
    if (!p.sym) return;
    const c = symCount.get(p.sym) ?? { exp: 0, got: 0 };
    c.exp++;
    if (lineOk.get(i)) c.got++;
    symCount.set(p.sym, c);
  });
  const symN = (ch: string) => {
    const c = symCount.get(ch);
    const n = GLYPH_POLYS[ch] ?? 1;
    return c ? { exp: Math.round(c.exp / n), got: Math.floor(c.got / n) } : { exp: 0, got: 0 };
  };
  const charN = (re: RegExp) => {
    const c = { exp: 0, got: 0 };
    out.texts.forEach((t, i) => {
      const n = (t.s.match(re) ?? []).length;
      c.exp += n;
      if (textHit.has(i)) c.got += n;
    });
    return c;
  };
  const add = (k: CountKey, ...cs: Count[]) => {
    for (const c of cs) {
      counts[k].exp += c.exp;
      counts[k].got += c.got;
    }
  };
  add("cbore", symN("⌴"), symN("⌵"), charN(/[⌴⌵]/g));
  add("depth", symN("↧"), charN(/↧/g));
  add("dia", symN("⌀"), charN(/[Ø⌀]/g));
  out.texts.forEach((t, i) => {
    if (norm(t.s)) bump("texts", textHit.has(i));
  });
  for (const tb of out.tables ?? []) {
    const inside = (q: Vec2) => q[0] >= tb.x - 1e-6 && q[0] <= tb.x + tb.w + 1e-6 && q[1] >= tb.y - 1e-6 && q[1] <= tb.y + tb.h + 1e-6;
    let ok = true;
    out.texts.forEach((t, i) => {
      if (ok && norm(t.s) && inside([t.x, t.y]) && !textHit.has(i)) ok = false;
    });
    out.polys.forEach((p, i) => {
      if (ok && lineOk.has(i) && p.pts.every(inside) && !lineOk.get(i)) ok = false;
    });
    bump("tables", ok);
    if (!ok) missing.push(tr("tabulka „{0}“ není v souboru celá", tr(tb.kind === "title" ? "razítko" : tb.kind === "bom" ? "kusovník" : tb.kind === "holes" ? "tabulka děr" : tb.kind === "springs" ? "tabulka pružin" : "tabulka revizí")));
  }
  for (const [, ok] of lineOk) bump("lines", ok);

  // obsah mimo jednotky (rám, pohledy, razítko, šrafy…), který v souboru chybí
  const looseL = [...lineOk].filter(([i, ok]) => !ok && !out.polys[i].u).length;
  const looseF = [...fillOk].filter(([i, ok]) => !ok && !out.polys[i].u).length;
  const looseT = out.texts.map((t, i) => (!t.u && norm(t.s) && !textHit.has(i) ? `„${norm(t.s)}“` : "")).filter(Boolean);
  if (looseL) missing.push(tr("chybí čáry listu: {0}", looseL));
  if (looseF) missing.push(tr("chybí plošky listu: {0}", looseF));
  if (looseT.length) missing.push(tr("chybí texty listu: {0}", looseT.slice(0, 12).join(", ") + (looseT.length > 12 ? " …" : "")));

  // oříznutí: obsah souboru mimo list
  const W = out.sheet.w;
  const H = out.sheet.h;
  if (format === "pdf" && (Math.abs(page.w - W) > 0.5 || Math.abs(page.h - H) > 0.5)) clipped.push(tr("stránka {0} × {1} mm neodpovídá listu {2} × {3} mm", fmtN(page.w), fmtN(page.h), fmtN(W), fmtN(H)));
  const out1 = (q: Vec2) => q[0] < -0.01 || q[1] < -0.01 || q[0] > W + 0.01 || q[1] > H + 0.01;
  const outL = page.lines.filter((l) => l.some(out1)).length + page.fills.filter((l) => l.some(out1)).length;
  if (outL) clipped.push(tr("čáry / plošky mimo list: {0}", outL));
  for (const f of page.texts) {
    if (!norm(f.s)) continue;
    const b = fileTextBox(f);
    if (b.x0 < -0.01 || b.y0 < -0.01 || b.x1 > W + 0.01 || b.y1 > H + 0.01) clipped.push(tr("text „{0}“ přesahuje list", norm(f.s)));
  }

  // překryvy textů kót (obal zmenšený o 15 % výšky písma – dotyk není překryv)
  const dimTexts: { i: number; u: string; b: ReturnType<typeof fileTextBox>; s: string }[] = [];
  out.texts.forEach((t, i) => {
    const j = textHit.get(i);
    if (j === -1) return; // světlé písmo na výplni
    if (j === undefined) return;
    const isDim = t.u ? /^(dim|gen:dim)/.test(t.u) : t.layer === "dim";
    if (!isDim) return;
    const f = page.texts[j];
    const b = fileTextBox(f);
    const m = 0.15 * f.size;
    dimTexts.push({ i, u: t.u ?? `#${i}`, b: { x0: b.x0 + m, y0: b.y0 + m, x1: b.x1 - m, y1: b.y1 - m }, s: norm(t.s) });
  });
  for (let a = 0; a < dimTexts.length; a++)
    for (let b = a + 1; b < dimTexts.length; b++) {
      const A = dimTexts[a];
      const B = dimTexts[b];
      if (A.u === B.u) continue;
      if (A.b.x0 < B.b.x1 && B.b.x0 < A.b.x1 && A.b.y0 < B.b.y1 && B.b.y0 < A.b.y1) overlaps.push(tr("texty kót „{0}“ a „{1}“ se překrývají", A.s, B.s));
    }

  // obsah navíc (text souboru, který na listu není)
  const extraT = page.texts.map((f, j) => (!usedText.has(j) && norm(f.s) ? `„${norm(f.s)}“` : "")).filter(Boolean);
  if (extraT.length) extra.push(tr("texty navíc: {0}", extraT.slice(0, 12).join(", ") + (extraT.length > 12 ? " …" : "")));

  return { name, counts, missing, clipped, overlaps, extra };
}

/* ───────────── soubor ↔ listy ───────────── */

export type OutCheckSheetIn = { out: OutSheet; name: string };

const FORMAT_LABEL: Record<string, string> = { pdf: "PDF", dxf: "DXF", dwg: "DWG", svg: "SVG", csv: "CSV", png: "PNG" };

/** souhrn počtů („kóty 12/12 · šipky 24/24 · …“) – jen druhy, které na listech jsou */
export function countsLine(sheets: readonly OutCheckSheet[]): string {
  const tot = Object.fromEntries(COUNT_KEYS.map((k) => [k, { exp: 0, got: 0 }])) as Record<CountKey, Count>;
  for (const s of sheets)
    for (const k of COUNT_KEYS) {
      tot[k].exp += s.counts[k].exp;
      tot[k].got += s.counts[k].got;
    }
  return COUNT_KEYS.filter((k) => tot[k].exp || tot[k].got)
    .map((k) => `${countLabel(k)} ${tot[k].got}/${tot[k].exp}`)
    .join(" · ");
}

/**
 * Přečte soubor exportu zpět a porovná ho s listy (`sheets` = to, co export zapsal, v pořadí souboru). `fonts` = písma PDF
 * (bez nich se načtou jako u exportu). CSV = počet řádků kusovníku, PNG = nejde ověřit (ℹ).
 */
export async function verifyDrawingOutput(
  sheets: readonly OutCheckSheetIn[],
  format: string,
  bytes: Uint8Array,
  opts: { fonts?: import("./pdf").PdfFonts; bomRows?: number; /** texty souboru, které list nenese (razítko stavu) – vynechat */ skipText?: (s: string) => boolean } = {},
): Promise<OutCheck> {
  const F = FORMAT_LABEL[format] ?? format.toUpperCase();
  if (format === "png") return { format, state: "unverified", sheets: [], errors: [], warnings: [], line: tr("{0}: rastr nejde přečíst zpět – obsah neověřen (ověřte PDF / DXF / DWG / SVG)", F) };
  if (format === "csv") {
    const rows = new TextDecoder().decode(bytes).split(/\r?\n/).filter((l) => l.trim()).length - 1;
    const exp = opts.bomRows ?? rows;
    const ok = rows === exp;
    return { format, state: ok ? "ok" : "mismatch", sheets: [], errors: ok ? [] : [tr("CSV: řádků kusovníku {0}, na listu {1}", rows, exp)], warnings: [], line: ok ? tr("CSV ověřeno zpětným čtením: řádky kusovníku {0}/{1}", rows, exp) : tr("CSV neodpovídá kusovníku: řádky {0}/{1}", rows, exp) };
  }
  if (!["pdf", "dxf", "dwg", "svg"].includes(format)) return { format, state: "unverified", sheets: [], errors: [], warnings: [], line: tr("{0}: formát nejde přečíst zpět", F) };
  const fmt = format as ReadFormat;
  let pages: RbPage[];
  try {
    pages = await readDrawingFile(
      fmt,
      bytes,
      sheets.map((s) => s.out.sheet),
    );
  } catch (e) {
    const msg = tr("{0} nejde přečíst zpět: {1}", F, e instanceof Error ? e.message : String(e));
    return { format, state: "mismatch", sheets: [], errors: [msg], warnings: [], line: msg };
  }
  if (opts.skipText) for (const p of pages) p.texts = p.texts.filter((t) => !opts.skipText!(t.s));
  const errors: string[] = [];
  const warnings: string[] = [];
  if (pages.length !== sheets.length) errors.push(tr("{0}: listů v souboru {1}, exportováno {2}", F, pages.length, sheets.length));
  let safe: ((g: { polys: Poly[]; texts: DText[] }) => { polys: Poly[]; texts: DText[] }) | null = null;
  let noGlyph: ((s: string) => string[]) | null = null;
  if (fmt === "pdf") {
    const { pdfCoverage } = await import("./pdf");
    const { fontSafe } = await import("./drawing-symbols");
    const has = await pdfCoverage(opts.fonts);
    safe = (g) => fontSafe(g, has);
    // R19 (vlna 24, kolo 6 – R4O1-4): znak, který vložené písmo nemá a který není značkou kreslenou čarami (⌴, ↧, ⌀ …),
    // zapisovač nahradí náhradní značkou ⚠ – v souboru tedy není to, co je na listu (kóta „80０“ by se vytiskla jako „80⚠“)
    noGlyph = (t) => [...new Set([...t].filter((ch) => ch.trim() !== "" && !has(ch) && !(ch in GLYPH_POLYS)))];
  }
  const res: OutCheckSheet[] = [];
  const multi = sheets.length > 1;
  sheets.forEach((s, i) => {
    const page = pages[i];
    if (!page) return;
    const g = safe ? { ...s.out, ...safe({ polys: s.out.polys, texts: s.out.texts }) } : s.out;
    const r = compareSheet(s.name, g, page, fmt);
    res.push(r);
    const at = multi ? `${s.name}: ` : "";
    if (noGlyph) {
      const bad = s.out.texts.flatMap((t) => {
        const miss = noGlyph!(t.s);
        return miss.length ? [`„${norm(t.s)}“ – ${miss.map((ch) => `${ch} U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`).join(", ")}`] : [];
      });
      if (bad.length) errors.push(at + tr("{0}: znaky, které vložené písmo nemá – v souboru se kreslí náhradní značka ⚠ místo zapsaného textu: {1}; napište je znaky, které písmo má (číslice 0–9, + − , .)", F, [...new Set(bad)].join("; ")));
    }
    for (const m of [...r.missing, ...r.clipped]) errors.push(at + m);
    for (const c of COUNT_KEYS) if (r.counts[c].got !== r.counts[c].exp && c !== "lines" && c !== "texts") errors.push(tr("{0}{1}: v souboru {2}, na listu {3}", at, countLabel(c), r.counts[c].got, r.counts[c].exp));
    for (const m of [...r.overlaps, ...r.extra]) warnings.push(at + m);
  });
  const uniqErr = [...new Set(errors)];
  const counts = countsLine(res);
  const state = uniqErr.length ? "mismatch" : "ok";
  const line = state === "ok" ? tr("{0} ověřeno zpětným čtením: {1}", F, counts) : tr("{0} neodpovídá listu (zpětné čtení): {1}", F, counts);
  return { format, state, sheets: res, errors: uniqErr, warnings, line };
}
