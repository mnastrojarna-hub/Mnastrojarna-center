/**
 * Vlna 24, kolo 4, stopa a2 (SK-BG-001…004): podklad skici textem – totéž, co panel Podklad skici ve skicáři
 * (components/cad/sketch-underlay.tsx). Jeden příkaz `podklad …` pro celou rodinu:
 *   podklad                                   výpis (soubor, rozměr, měřítko, poloha, natočení, krytí)
 *   podklad kalibrovat <bod> <bod> délka L    kalibrace měřítka dvěma body (bod = x y v mm skici, e3.a, nebo px x y v pixelech obrázku)
 *   podklad posun dx dy · podklad střed x y   posun podkladu (tažení myší) / střed na souřadnice
 *   podklad šířka W · podklad natočení A · podklad krytí P   pole panelu (šířka mm, úhel °, krytí %)
 *   podklad skrýt | zobrazit                  zaškrtávátko Zobrazit
 *   podklad odebrat                           tlačítko Odebrat podklad
 *   podklad převést [pomocné]                 Převést čáry na entity skici (jen podklad ze stránky PDF, v aplikaci)
 *   podklad strana N                          jiná stránka téhož PDF (v aplikaci)
 * Cíl: skica bloku, jinak skica otevřená ve skicáři, jinak poslední skica (jako ostatní úpravy skici). Matematika je
 * společná s panelem (cad/sketch-underlay.ts); převod PDF a vykreslení stránky dodává aplikace (`setUnderlayPdfHost`) –
 * bez ní (CLI) je to chyba s návodem, nikdy tichý úspěch.
 */
import { getLang, tr } from "./i18n";
import type { PdfEntities } from "./pdf-vector";
import { addWithAutoClose } from "./poly-close";
import { targetSketch, withTextIds, type SketchTarget } from "./agent-sketch";
import { applySketchPatch, calibrateUnderlay, moveUnderlay, normAngle, pdfScaleLabel, rotateUnderlay, setUnderlayWidth, underlayToSketch, underlayWidth } from "./sketch-underlay";
import { refPoint } from "./sketch-solver";
import type { CadDoc, Feature, SketchEntity, SketchRef, SketchUnderlay, Vec2 } from "./types";

/** bod kalibrace: souřadnice v mm skici, pixel obrázku, nebo bod entity skici (e3.a) */
export type UlPoint = { mm: Vec2 } | { px: Vec2 } | { ref: SketchRef; text: string };
export type UnderlayCmd =
  | { op: "info" }
  | { op: "calibrate"; a: UlPoint; b: UlPoint; length: number }
  | { op: "move"; d: Vec2 }
  | { op: "center"; p: Vec2 }
  | { op: "width"; w: number }
  | { op: "angle"; a: number }
  | { op: "opacity"; pct: number }
  | { op: "hidden"; on: boolean }
  | { op: "remove" }
  | { op: "convert"; construction: boolean }
  | { op: "page"; n: number };

/** převod stránky PDF a vykreslení jiné stránky – dodává aplikace (prohlížeč, pdf.js, původní soubor relace) */
export type UnderlayPdfHost = {
  entities: (u: SketchUnderlay, o: { construction: boolean }) => Promise<PdfEntities>;
  page: (u: SketchUnderlay, n: number) => Promise<SketchUnderlay>;
};
let pdfHost: UnderlayPdfHost | null = null;
export function setUnderlayPdfHost(h: UnderlayPdfHost | null) {
  pdfHost = h;
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const set = (...w: string[]) => new Set(w.map(fold));
export const UNDERLAY_HEADS = set("podklad", "podkladu", "underlay", "unterlage");
const INFO = set("stav", "výpis", "info", "status", "zeige");
const CALIB = set("kalibrovat", "kalibruj", "kalibrace", "calibrate", "calibration", "kalibrieren", "kalibrierung");
const MOVE = set("posun", "posunout", "posuň", "přesun", "přesunout", "move", "shift", "verschieben", "versatz");
const CENTER = set("střed", "středem", "center", "centre", "mitte", "mittelpunkt");
const WIDTH = set("šířka", "šířku", "width", "breite");
const ANGLE = set("natočení", "natočit", "natoč", "úhel", "otočit", "angle", "rotate", "rotation", "drehen", "drehung", "winkel");
const OPACITY = set("krytí", "průhlednost", "opacity", "deckkraft");
const HIDE = set("skrýt", "skryj", "hide", "ausblenden", "verbergen");
const SHOW = set("zobrazit", "zobraz", "ukázat", "show", "einblenden", "anzeigen");
const REMOVE = set("odebrat", "odeber", "odstranit", "smazat", "remove", "delete", "entfernen", "löschen");
const CONVERT = set("převést", "převeď", "převod", "convert", "umwandeln", "konvertieren");
const PAGE = set("strana", "stránka", "stranu", "page", "seite");
const LEN = set("délka", "délku", "vzdálenost", "na", "=", "length", "distance", "länge", "abstand");
const PX = set("px", "pixel", "pixely", "pixels");
const FILLER = set("na", "entity", "entit", "skici", "čáry", "to", "into", "in", "zu", "o", "by", "um", "%", "mm", "°");
const CONSTR = set("pomocné", "pomocná", "pomocnou", "pomocnou geometrii", "construction", "hilfs", "hilfslinien", "konstruktion");

const isNum = (t: string) => /^[+-]?(\d+[.,]?\d*|[.,]\d+)(mm|°|%|px)?$/i.test(t.trim());
const num = (t: string) => parseFloat(t.trim().replace(",", "."));

export const underlayUsage = () =>
  tr("podklad · podklad kalibrovat x1 y1 x2 y2 délka L (nebo px x y / e3.a) · podklad posun dx dy · podklad střed x y · podklad šířka W · podklad natočení A · podklad krytí P · podklad skrýt|zobrazit · podklad odebrat · podklad převést [pomocné] · podklad strana N");

/** čísla a body z tokenů: „10;20“ i „10 20“; desetinná čárka v jednom čísle zůstává */
function splitTokens(tk: string[]): string[] {
  return tk.flatMap((t) => (/^[+-]?[\d.,]+;[+-]?[\d.,]+$/.test(t) ? t.split(";") : [t])).filter((t) => t !== "");
}
const POINT_REF = /^(e\d+)\.(a|b|c|p\d+)$/i;

/** `podklad …` (tokeny za hlavou) → příkaz; neznámé slovo / chybějící číslo = chyba s návodem */
export function parseUnderlay(rest: string[]): UnderlayCmd {
  const tk = splitTokens(rest);
  if (!tk.length) return { op: "info" };
  const w = fold(tk[0]);
  const args = tk.slice(1);
  const nums = (n: number, what: string): number[] => {
    const xs = args.filter((t) => !FILLER.has(fold(t)));
    if (xs.length !== n || !xs.every(isNum)) throw new Error(tr("podklad {0}: {1} – {2}", tk[0], what, underlayUsage()));
    return xs.map(num);
  };
  if (INFO.has(w) && !args.length) return { op: "info" };
  if (CALIB.has(w)) return parseCalib(args, tk[0]);
  if (MOVE.has(w)) {
    const [dx, dy] = nums(2, tr("napište posun dx dy v mm"));
    return { op: "move", d: [dx, dy] };
  }
  if (CENTER.has(w)) {
    const [x, y] = nums(2, tr("napište souřadnice středu x y v mm"));
    return { op: "center", p: [x, y] };
  }
  if (WIDTH.has(w)) {
    const [v] = nums(1, tr("napište šířku v mm"));
    if (!(v > 0)) throw new Error(tr("podklad šířka: musí být kladné číslo (zadáno {0})", args.join(" ")));
    return { op: "width", w: v };
  }
  if (ANGLE.has(w)) return { op: "angle", a: nums(1, tr("napište úhel ve stupních"))[0] };
  if (OPACITY.has(w)) {
    const [v] = nums(1, tr("napište krytí v % (5 až 100)"));
    if (!(v >= 5 && v <= 100)) throw new Error(tr("podklad krytí: 5 až 100 % jako posuvník panelu (zadáno {0})", args.join(" ")));
    return { op: "opacity", pct: v };
  }
  if ((HIDE.has(w) || SHOW.has(w)) && !args.length) return { op: "hidden", on: HIDE.has(w) };
  if (REMOVE.has(w) && !args.length) return { op: "remove" };
  if (CONVERT.has(w)) {
    const extra = args.filter((t) => !FILLER.has(fold(t)) && !CONSTR.has(fold(t)));
    if (extra.length) throw new Error(tr("podklad převést: neznámé slovo „{0}“ – podklad převést [pomocné]", extra[0]));
    return { op: "convert", construction: args.some((t) => CONSTR.has(fold(t))) };
  }
  if (PAGE.has(w)) {
    const [n] = nums(1, tr("napište číslo stránky"));
    if (!(Number.isInteger(n) && n >= 1)) throw new Error(tr("podklad strana: celé číslo od 1 (zadáno {0})", args.join(" ")));
    return { op: "page", n };
  }
  throw new Error(tr("podklad: neznámé slovo „{0}“ – {1}", tk[0], underlayUsage()));
}

function parseCalib(args: string[], head: string): UnderlayCmd {
  const pts: UlPoint[] = [];
  let length: number | null = null;
  let px = false;
  for (let i = 0; i < args.length; i++) {
    const t = args[i];
    const f = fold(t);
    if (PX.has(f)) {
      px = true;
      continue;
    }
    if (LEN.has(f)) {
      if (!isNum(args[i + 1] ?? "")) throw new Error(tr("podklad kalibrovat: za „{0}“ napište skutečnou vzdálenost v mm", t));
      length = num(args[++i]);
      continue;
    }
    const m = POINT_REF.exec(t);
    if (m) {
      pts.push({ ref: { e: m[1].toLowerCase(), k: m[2].toLowerCase() } as SketchRef, text: t });
      continue;
    }
    if (isNum(t) && isNum(args[i + 1] ?? "") && pts.length < 2) {
      const p: Vec2 = [num(t), num(args[++i])];
      pts.push(px ? { px: p } : { mm: p });
      continue;
    }
    if (isNum(t) && pts.length === 2 && length === null) {
      length = num(t);
      continue;
    }
    throw new Error(tr("podklad {0}: neznámé slovo „{1}“ – podklad kalibrovat x1 y1 x2 y2 délka L · podklad kalibrovat px 120 40 880 40 délka 200 · podklad kalibrovat e3.a e3.b délka 120", head, t));
  }
  if (pts.length !== 2 || length === null) throw new Error(tr("podklad kalibrovat potřebuje dva body a skutečnou vzdálenost: podklad kalibrovat x1 y1 x2 y2 délka L (body v mm skici; px x y = pixel obrázku; e3.a = bod entity)"));
  if (!(length > 0)) throw new Error(tr("podklad kalibrovat: vzdálenost musí být kladné číslo (zadáno {0})", length));
  return { op: "calibrate", a: pts[0], b: pts[1], length };
}

/* ───────────────────────── provedení ───────────────────────── */
type SketchF = Extract<Feature, { type: "sketch" }>;
export type UnderlayResult = { doc: CadDoc; log: string[]; changed: boolean; touched: string[] };

const fmt = (v: number, d = 3) => {
  const s = String(Math.round(v * 10 ** d) / 10 ** d).replace(/^-0$/, "0");
  return getLang() === "en" ? s : s.replace(".", ",");
};
const pt = (p: Vec2) => `[${fmt(p[0])}; ${fmt(p[1])}]`;

/** jeden řádek stavu podkladu – výpis i potvrzení změn */
export function underlayText(u: SketchUnderlay): string {
  const scale = pdfScaleLabel(u, (v) => fmt(v));
  return tr(
    "{0}{1} · {2} × {3} px · {4} × {5} mm ({6} mm/px{7}) · střed {8} · natočení {9}° · krytí {10} % · {11}",
    u.name ?? tr("obrázek"),
    u.page ? tr(" (strana {0} z {1})", u.page, u.pages ?? 1) : "",
    u.w,
    u.h,
    fmt(underlayWidth(u), 2),
    fmt(u.h * u.mmPerPx, 2),
    fmt(u.mmPerPx, 5),
    scale ? tr(", měřítko {0}", scale) : "",
    pt([u.x, u.y]),
    fmt(u.angle, 2),
    Math.round(u.opacity * 100),
    u.hidden ? tr("skrytý") : tr("zobrazen"),
  );
}

function pointOf(sk: SketchF, u: SketchUnderlay, p: UlPoint): Vec2 {
  if ("mm" in p) return p.mm;
  if ("px" in p) return underlayToSketch(u, p.px);
  const q = refPoint(new Map(sk.entities.map((e) => [e.id, e])), p.ref);
  if (!q) throw new Error(tr("podklad kalibrovat: bod „{0}“ ve skice „{1}“ není – entity: {2}", p.text, sk.name, sk.entities.map((e) => e.id).join(", ") || "—"));
  return q;
}

/**
 * Provede `podklad …` nad skicou (cíl jako u ostatních úprav skici). Mění jen `doc.underlays` (model se nepřestavuje);
 * převod čar PDF přidá entity do skici.
 */
export async function applyUnderlay(doc: CadDoc, cmd: UnderlayCmd, openSketchId?: string | null, target?: SketchTarget): Promise<UnderlayResult> {
  const si = targetSketch(doc.features, target, openSketchId);
  const sk = doc.features[si] as SketchF;
  const u = doc.underlays?.[sk.id];
  const res: UnderlayResult = { doc, log: [], changed: false, touched: [] };
  if (!u) {
    if (cmd.op === "info") return { ...res, log: [tr("= skica „{0}“ nemá podklad – vložíte ho ve skicáři tlačítkem Podklad (obrázek PNG / JPG nebo stránka PDF)", sk.name)] };
    throw new Error(tr("skica „{0}“ nemá podklad – vložte ho ve skicáři tlačítkem Podklad (obrázek nebo PDF); podklady mají skici: {1}", sk.name, Object.keys(doc.underlays ?? {}).map((id) => doc.features.find((f) => f.id === id)?.name ?? id).join(", ") || "—"));
  }
  const put = (n: SketchUnderlay | null, line: string): UnderlayResult => ({ ...res, doc: applySketchPatch(doc, sk.id, { underlay: n }), changed: true, log: [line] });
  switch (cmd.op) {
    case "info":
      return { ...res, log: [tr("✓ podklad skici „{0}“: {1}", sk.name, underlayText(u))] };
    case "calibrate": {
      const a = pointOf(sk, u, cmd.a);
      const b = pointOf(sk, u, cmd.b);
      const n = calibrateUnderlay(u, a, b, cmd.length);
      if (!n) throw new Error(tr("podklad kalibrovat: body {0} a {1} splývají – zvolte dva různé body", pt(a), pt(b)));
      return put(n, tr("✓ podklad zkalibrován: {0} mm mezi body {1} a {2} (bylo {3} mm) – {4}", fmt(cmd.length), pt(a), pt(b), fmt(Math.hypot(b[0] - a[0], b[1] - a[1])), underlayText(n)));
    }
    case "move": {
      const n = moveUnderlay(u, cmd.d);
      return put(n, tr("✓ podklad posunut o {0} – střed {1}", pt(cmd.d), pt([n.x, n.y])));
    }
    case "center": {
      const n = moveUnderlay(u, [cmd.p[0] - u.x, cmd.p[1] - u.y]);
      return put(n, tr("✓ střed podkladu {0} (posun o {1})", pt([n.x, n.y]), pt([n.x - u.x, n.y - u.y])));
    }
    case "width": {
      const n = setUnderlayWidth(u, cmd.w);
      return put(n, tr("✓ šířka podkladu {0} mm (měřítko kolem středu) – {1}", fmt(cmd.w, 2), underlayText(n)));
    }
    case "angle": {
      const n = rotateUnderlay(u, cmd.a);
      return put(n, tr("✓ natočení podkladu {0}° kolem středu", fmt(normAngle(cmd.a), 2)));
    }
    case "opacity":
      return put({ ...u, opacity: cmd.pct / 100 }, tr("✓ krytí podkladu {0} %", Math.round(cmd.pct)));
    case "hidden": {
      if (!!u.hidden === cmd.on) return { ...res, log: [cmd.on ? tr("= podklad už je skrytý") : tr("= podklad už je zobrazen")] };
      const n: SketchUnderlay = { ...u };
      if (cmd.on) n.hidden = true;
      else delete n.hidden;
      return put(n, cmd.on ? tr("✓ podklad skryt (zůstává ve skice; zobrazí ho podklad zobrazit)") : tr("✓ podklad zobrazen"));
    }
    case "remove":
      return put(null, tr("✓ podklad „{0}“ odebrán ze skici „{1}“ (Zpět ho vrátí)", u.name ?? tr("obrázek"), sk.name));
    case "page":
    case "convert": {
      if (u.page == null) throw new Error(tr("podklad „{0}“ je obrázek, ne stránka PDF – {1} jde jen u podkladu z PDF; obrázek lze obkreslit", u.name ?? tr("obrázek"), cmd.op === "page" ? tr("změna stránky") : tr("převod čar na entity")));
      if (!pdfHost) throw new Error(tr("{0} potřebuje čtečku PDF a původní soubor – jen v aplikaci v prohlížeči (panel Podklad skici)", cmd.op === "page" ? tr("změna stránky PDF") : tr("převod čar PDF na entity")));
      if (cmd.op === "page") {
        if (cmd.n > (u.pages ?? 1)) throw new Error(tr("podklad strana: PDF má {0} stran (zadáno {1})", u.pages ?? 1, cmd.n));
        if (cmd.n === u.page) return { ...res, log: [tr("= podklad už je strana {0}", cmd.n)] };
        const n = await pdfHost.page(u, cmd.n);
        return put(n, tr("✓ podklad: strana {0} z {1} (poloha, natočení a měřítko zůstaly)", n.page ?? cmd.n, n.pages ?? u.pages ?? 1));
      }
      const r = await pdfHost.entities(u, { construction: cmd.construction });
      if (!r.entities.length) throw new Error(r.paths ? tr("Na stránce nejsou čáry delší než 0,02 mm.") : tr("Stránka PDF nemá vektorové čáry (je to sken nebo obrázek?) – podklad lze jen obkreslit."));
      const m = addWithAutoClose(sk, withTextIds(sk.entities, r.entities as SketchEntity[]));
      const features = doc.features.slice();
      features[si] = { ...sk, ...m.patch } as Feature;
      const ids = m.added.map((e) => e.id);
      const c = (t: SketchEntity["type"][]) => m.added.filter((e) => t.includes(e.type)).length;
      const line = tr("✓ z PDF vloženo do skici „{0}“ entit: {1} ({2}){3} – úsečky a lomené čáry {4}, oblouky a kružnice {5}, křivky {6}", sk.name, ids.length, ids.length > 2 ? `${ids[0]}–${ids[ids.length - 1]}` : ids.join(", "), cmd.construction ? tr(", pomocné") : "", c(["line", "polyline"]), c(["arc", "circle"]), c(["spline"]));
      return { doc: { ...doc, features }, changed: true, touched: [sk.id], log: [line, ...(r.found > r.entities.length ? [tr("ℹ stránka má {0} čar – vloženo {1} nejdelších", r.found, r.entities.length)] : []), ...m.notes] };
    }
  }
}
