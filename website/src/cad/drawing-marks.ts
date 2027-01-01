/**
 * Kóty a značky výkresu zadané textem (cad/agent-drawing.ts → cad/drawing-agent.ts): popisky a id poznámek (a1, a2…),
 * převod souřadnic agenta (mm modelu v rovině pohledu, y nahoru; mm listu od levého dolního rohu) na souřadnice pohledu
 * a listu, přichycení ke geometrii jako myš, značky (poznámka, drsnost, GD&T, základna, text) a ruční kóty, úpravy,
 * rozsahy souřadnic pohledů pro „výkres stav“. Čisté funkce nad výsledkem výkresu – testovatelné v Node.
 */
import { virtualArm } from "./w25pravda18/angle-fallback";
import { fitOfSuffix, fitSuffix } from "./drawing-fits";
import { isAuxDim } from "./dim-tol";
import { symbolText } from "./ext/weld-symbol";
import { arcLenText, resolveArcLen } from "./w27vykres/arc-len";
import { gdtHeight, gdtLeaderFrom, gdtWidth, ringText } from "./w27znacky/kresba";
import { edgeOf } from "./w27znacky/slova";
import type { ManualDim, MarkSpec, MarkTarget, AnnPatch } from "./agent-drawing";
import { VIEW_CS } from "./agent-drawing";
import { detailToSheet, devWidth, dimDetailRef } from "./drawing"; // B07b (kolo 4)
import { badLead, leadOf, segsCross } from "./w27vykres/lead";
import { angleGeom, annotationGeometry, annToSheet, axisEnts, detailScaleAt, viewExtent, dimLabel, GDT_LABEL, isRadialDim, modelViewKey, pickViewEnt, scaleLabel, sheetToAnn, textBox, type DimAnn, type DrawingOptions, type DrawingResult, type PlacedView, type ViewEnt, type ViewKey } from "./drawing";
import { calloutLines, textWidth } from "./drawing-symbols";
import { dimTextSize } from "./w27vykres/dim-look";
import { segInBox } from "./drawing-overlaps";
import { sameSize } from "./drawing-functional";
import { tr } from "./i18n";
import { bindAnchors } from "./drawing-anchors"; // R15b (kolo 6)
import { undeterminedPoints } from "./drawing-dim-points"; // REG4-2-4 (kolo 6)
import { uid, type DrawingAnnotation, type Vec2, type Vec3 } from "./types";
import { annIndexOf, annMaxNo, annRef } from "./w25e/ann-ids"; // vlna 25 kolo 5: stálá id poznámek

const fmtN = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",").replace(/^-/, "−");
/** souřadnice modelu na tisíciny (rozsah pohledu – body ručních kót a značek se zadávají v mm modelu; B7) */
const fmtM = (n: number) => String(Math.round(n * 1000) / 1000 || 0).replace(".", ",").replace(/^-/, "−");
const fmtP = (p: Vec2) => `[${fmtN(p[0])}; ${fmtN(p[1])}]`;

// ---------------------------------------------------------------- popisky

/** hodnota kóty (mm modelu nebo °) */
export function dimValue(views: PlacedView[], a: Extract<DrawingAnnotation, { type: "dim" }>): number {
  if (isRadialDim(a)) return a.kind === "diameter" ? 2 * a.r : a.r;
  if (a.kind === "angle") {
    const S = (q: [number, number]) => annToSheet(views, a.view, q);
    return angleGeom(S(a.a), S(a.b), S(a.a2), S(a.b2), a.ang)?.angle ?? 0;
  }
  // kóty v mm listu („sheet“) mají hodnotu v měřítku listu – tady jen kóty pohledů (mm modelu)
  if (a.kind === "horizontal") return Math.abs(a.b[0] - a.a[0]);
  if (a.kind === "vertical") return Math.abs(a.b[1] - a.a[1]);
  return Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]);
}

/** Hodnota délkové kóty s vazbou na list (mm listu): v kruhu detailu dělená měřítkem detailu (E1), jinak měřítkem listu. */
export function sheetDimValue(res: Pick<DrawingResult, "details" | "scaleValue">, a: Extract<DrawingAnnotation, { type: "dim" }>): number {
  // B07b (kolo 4): kóta v detailu s vazbou na model – hodnota přímo ze souřadnic pohledu (mm modelu), při každém měřítku detailu
  const det = dimDetailRef(a);
  if (det && "a" in a && a.kind !== "angle") return a.kind === "horizontal" ? Math.abs(det.p2[0] - det.p1[0]) : a.kind === "vertical" ? Math.abs(det.p2[1] - det.p1[1]) : Math.hypot(det.p2[0] - det.p1[0], det.p2[1] - det.p1[1]);
  if (isRadialDim(a) || a.kind === "angle") return dimValue([], a);
  const len = dimValue([], a);
  return len / (detailScaleAt(res, a.a, a.b) ?? res.scaleValue ?? 1);
}

/** Popisek poznámky, jak je na listu (kóty s hodnotou, popisy po řádcích). */
export function annLabel(views: PlacedView[], a: DrawingAnnotation, sheet?: Pick<DrawingResult, "details" | "scaleValue">): string {
  switch (a.type) {
    case "dim":
      // kóta s vazbou na list (v detailu): hodnota v měřítku detailu / listu, když je výsledek listu po ruce
      return dimLabel(a, sheet && a.view === "sheet" ? sheetDimValue(sheet, a) : dimValue(views, a));
    case "callout":
      return calloutLines(a).join(" / ");
    case "note":
    case "text":
      return a.text;
    case "roughness":
      return a.ra;
    case "gdt":
      return [a, ...(a.rows ?? [])].map((r) => `${r.symbol ? `${tr(GDT_LABEL[r.symbol])} ` : ""}${r.value}${r.datum ? ` ${r.datum}` : ""}`).join(" / ");
    case "arclen":
      return `⌒ ${arcLenText(resolveArcLen(views, a).a)}`;
    case "cloud":
      return a.rev ? tr("obláček rev. {0}", a.rev) : tr("obláček");
    case "datum":
      return a.label;
    case "centerline":
      return a.mark ? tr("značka středu R{0}", fmtN(a.mark.r)) : tr("osa souměrnosti");
  }
}

const num = (s: string) => parseFloat(s.replace("−", "-").replace(",", "."));
/**
 * Kóty / popisy, které odpovídají zadání: kóta podle ČÍSELNÉ hodnoty modelu (a druhu – Ø, M, R), ne podle textu popisku;
 * popis díry podle prvního označení (M8, Ø8,5, R2).
 */
export function findDims(views: PlacedView[], anns: DrawingAnnotation[], target: string): DrawingAnnotation[] {
  const t = target.trim().replace(/^ø/i, "Ø").replace(/^\((.*)\)$/, "$1");
  const tn = num(t.replace(/^[ØMR]/, ""));
  const pre = /^[ØMR]/.exec(t)?.[0] ?? "";
  return anns.filter((a) => {
    if (a.type === "dim") {
      const label = dimLabel({ kind: a.kind, prefix: a.prefix === "(" ? "" : a.prefix, text: a.text }, dimValue(views, a)).replace(/^\d+× /, "");
      if (label === t) return true;
      const lp = a.kind === "diameter" ? "Ø" : a.kind === "radius" ? "R" : /^(?:\d+× )?([ØM])/.exec(a.prefix ?? "")?.[1] ?? "";
      // úhel jen se značkou ° (45° = úhel, 45 = délka); úhel na setiny stupně jako popisek
      if ((a.kind === "angle") !== /°$/.test(t)) return false;
      return lp === pre && (a.kind === "angle" ? Math.abs(Math.round(dimValue(views, a) * 100) / 100 - tn) < 1e-9 : sameSize(tn, dimValue(views, a)));
    }
    if (a.type === "callout") {
      const first = a.lines[0].replace(/^\d+× /, "").split(" ")[0];
      if (first === t) return true;
      const fp = /^[ØMR]/.exec(first)?.[0] ?? "";
      return !!pre && fp === pre && Math.abs(num(first.replace(/^[ØMR]/, "")) - tn) < 1e-6;
    }
    return false;
  });
}

// ---------------------------------------------------------------- id poznámek (a1, a2…)

/** krátké id poznámky `i` listu: pořadí (a1 = první), po smazání poznámky trvalé číslo (vlna 25 kolo 5, cad/w25e/ann-ids.ts) */
export const shortId = (i: number, anns: readonly Pick<DrawingAnnotation, "no">[]) => annRef(anns, i);
const isId = (t: string) => /^a\d+$/i.test(t.trim());
const NAME = (k: string, o?: Partial<DrawingOptions>) =>
  k.startsWith("m:") ? (o?.models?.find((m) => modelViewKey(m.id) === k)?.name ?? k) : k.startsWith("aux:") ? tr("pohled {0}", k.slice(4)) : k.startsWith("cut:") ? tr("řez {0}–{0}", k.slice(4)) : tr(k === "section" ? "řez" : k === "sheet" ? "list" : VIEW_CS[k as keyof typeof VIEW_CS] ?? k);

/** název pohledu poznámky (přední, řez A–A, model …) pro hlášení */
export const annViewName = NAME;

/** Seznam „a1 Ø40 (přední)“ pro chybové hlášky a stav. */
export function annList(views: PlacedView[], anns: DrawingAnnotation[], o?: Partial<DrawingOptions>, filter: (a: DrawingAnnotation) => boolean = () => true, sheet?: Pick<DrawingResult, "details" | "scaleValue">): string {
  return anns.map((a, i) => (filter(a) ? `${shortId(i, anns)} ${annLabel(views, a, sheet)} (${NAME(a.view, o)})` : "")).filter(Boolean).join(" · ") || "—";
}

/**
 * Indexy poznámek podle zadání: id (a3), popisek kóty / popisu (jako `výkres tolerance`: Ø40, 25, M8) nebo text značky
 * (Ra 1,6, Kolmost 0,02 A, poznámka). `dimsOnly` = jen kóty a popisy (cíl značky).
 */
export function resolveAnns(views: PlacedView[], anns: DrawingAnnotation[], target: string, dimsOnly = false): number[] {
  const t = target.trim();
  if (isId(t)) {
    const i = annIndexOf(anns, t);
    if (!(i >= 0 && i < anns.length)) throw new Error(tr("{0} na listu není – id jsou a1…a{1} (výkres stav)", t, annMaxNo(anns)));
    if (dimsOnly && anns[i].type !== "dim" && anns[i].type !== "callout") throw new Error(tr("{0} není kóta ani popis – značka se váže na kótu", t));
    return [i];
  }
  const dims = new Set(findDims(views, anns, t));
  const low = t.toLowerCase();
  return anns.flatMap((a, i) => (dims.has(a) || (!dimsOnly && a.type !== "dim" && a.type !== "callout" && annLabel(views, a).toLowerCase() === low) ? [i] : []));
}

/** Právě jedna poznámka podle zadání, jinak srozumitelná chyba se seznamem. */
export function resolveOne(views: PlacedView[], anns: DrawingAnnotation[], target: string, o: Partial<DrawingOptions>, dimsOnly = false): number {
  const hits = resolveAnns(views, anns, target, dimsOnly);
  const pick = (a: DrawingAnnotation) => !dimsOnly || a.type === "dim" || a.type === "callout";
  if (!hits.length) throw new Error(tr("„{0}“ na listu není – {1}", target, annList(views, anns, o, pick)));
  if (hits.length > 1) throw new Error(tr("„{0}“ není jednoznačné ({1}×: {2}) – zadejte id", target, hits.length, hits.map((i) => `${shortId(i, anns)} ${annLabel(views, anns[i])} (${NAME(anns[i].view, o)})`).join(", ")));
  return hits[0];
}

// ---------------------------------------------------------------- souřadnice agenta → pohled / list

const AX = ["X", "Y", "Z"];
const up = (c: { d: Vec3; x: Vec3 }): Vec3 => [c.d[1] * c.x[2] - c.d[2] * c.x[1], c.d[2] * c.x[0] - c.d[0] * c.x[2], c.d[0] * c.x[1] - c.d[1] * c.x[0]];
/** název osy modelu ve směru vektoru (X, −Y…) nebo prázdný u šikmého směru */
const axisName = (v: Vec3) => {
  const k = v.findIndex((x) => Math.abs(Math.abs(x) - 1) < 1e-6);
  // šikmý směr (pomocný pohled, řez lomenou čarou): vektor v souřadnicích modelu
  return k < 0 ? `[${v.map((x) => fmtN(Math.round(x * 1000) / 1000)).join("; ")}]` : `${v[k] < 0 ? "−" : ""}${AX[k]}`;
};

/** bod agenta (x, y nahoru) → souřadnice pohledu (y dolů) a zpět */
export const agentToView = (p: Vec2): Vec2 => [p[0], -p[1]];
export const viewToAgent = (q: Vec2): Vec2 => [q[0], -q[1]];
/** bod listu agenta (od levého dolního rohu) ↔ list výkresu (od levého horního rohu) */
export const agentToSheet = (H: number, p: Vec2): Vec2 => [p[0], H - p[1]];
export const sheetToAgent = (H: number, q: Vec2): Vec2 => [q[0], H - q[1]];

const ORTHO_VIEWS: ViewKey[] = ["front", "top", "left", "right", "back", "bottom"];
/** Pohled výkresu podle odkazu (front…, section, model:<název>) – chyba se seznamem pohledů na listu. */
export function findView(res: Pick<DrawingResult, "views">, o: Partial<DrawingOptions>, ref: string): PlacedView {
  let key = ref;
  if (ref.startsWith("model:")) {
    const name = ref.slice(6).toLowerCase();
    const m = o.models?.find((x) => x.name.toLowerCase() === name);
    key = m ? modelViewKey(m.id) : ref;
  }
  // „řez A“: bez řezu A–A je to první vynesený průřez, který písmeno A dostal
  const v = res.views.find((x) => x.key === key) ?? (key === "section" ? res.views.find((x) => x.key === "cut:A") : undefined);
  if (v) return v;
  const list = res.views.map((x) => NAME(x.key, o)).join(", ") || "—";
  if (ref === "iso") throw new Error(tr("izometrie nemá souřadnice pro značky a kóty – použijte pravoúhlý pohled ({0}) nebo místo na listu", list));
  const add = ORTHO_VIEWS.includes(ref as ViewKey) ? res.views.filter((x) => ORTHO_VIEWS.includes(x.key as ViewKey)).map((x) => NAME(x.key, o)) : [];
  // pohled, který list umí mít, jen je vypnutý: hláška rovnou řekne příkaz, který ho přidá
  if (add.length) throw new Error(tr("pohled „{0}“ na listu není – pohledy: {1}; přidáte ho příkazem výkres pohledy {2}", NAME(ref, o), list, [...add, NAME(ref, o)].join(",")));
  throw new Error(tr("pohled „{0}“ na listu není – pohledy: {1}", ref.startsWith("model:") ? ref.slice(6) : NAME(ref, o), list));
}

/** rozsah pohledu v souřadnicích agenta: x0…x1, y0…y1 (mm modelu v rovině pohledu, y nahoru) */
export const viewBox = (v: PlacedView) => {
  // přerušený pohled: skutečný rozsah (souřadnice kót a značek jsou skutečné)
  const e = viewExtent(v);
  return { x0: e.x0, x1: e.x1, y0: -e.y1, y1: -e.y0 };
};

/**
 * Přichycení bodu ke geometrii pohledu jako myš (do `tolSheet` mm listu): konec hrany / střed kružnice, jinak pata na hraně
 * nebo kružnici. Vrací bod v souřadnicích pohledu a co se přichytilo.
 */
export function snapView(v: PlacedView, q: Vec2, tolSheet = 1.5, want: "any" | "point" = "any"): { q: Vec2; what: "point" | "edge" | "circle" | null } {
  const tol = tolSheet / v.s;
  const pick = pickViewEnt(v.ents ?? [], q, tol, want);
  if (!pick) return { q, what: null };
  if (pick.kind === "point") return { q: pick.p, what: "point" };
  if (pick.kind === "line") {
    const dx = pick.b[0] - pick.a[0];
    const dy = pick.b[1] - pick.a[1];
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((q[0] - pick.a[0]) * dx + (q[1] - pick.a[1]) * dy) / l2));
    return { q: [pick.a[0] + dx * t, pick.a[1] + dy * t], what: "edge" };
  }
  const d = Math.hypot(q[0] - pick.c[0], q[1] - pick.c[1]) || 1;
  return { q: [pick.c[0] + ((q[0] - pick.c[0]) / d) * pick.r, pick.c[1] + ((q[1] - pick.c[1]) / d) * pick.r], what: "circle" };
}

/**
 * TG2-VYK-48 (kolo 4): konec délkové kóty se přichytí k vrcholu, který ZACHOVÁ měřenou souřadnici (`m` = 0 vodorovně, 1 svisle).
 * Roh se sražením má dva vrcholy stejně daleko (1,5 nad dnem a 1,5 vedle) – kóta výšky 48 od dna (bod přesně na dně) nesmí
 * vzít vrchol sražení a tiše dát 46,5. Bez vrcholu se stejnou souřadnicí platí obvyklé přichycení (klik myší je přibližný).
 */
function snapKeep(v: PlacedView, q: Vec2, m: 0 | 1 | null): ReturnType<typeof snapView> {
  const s = snapView(v, q, 1.5, "point");
  if (m === null || s.what !== "point" || Math.abs(s.q[m] - q[m]) < 1e-6) return s;
  const tol = 1.5 / v.s;
  let best: Vec2 | null = null;
  let bd = Infinity;
  const take = (p: Vec2) => {
    if (Math.abs(p[m] - q[m]) > 1e-6) return;
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d <= tol && d < bd) {
      bd = d;
      best = p;
    }
  };
  for (const e of v.ents ?? []) {
    if (e.t === "line") {
      take(e.a);
      take(e.b);
    } else {
      take(e.c);
      if (Math.abs(e.da) < 2 * Math.PI - 1e-9) for (const t of [0, 1]) take([e.c[0] + e.r * Math.cos(e.a0 + e.da * t), e.c[1] + e.r * Math.sin(e.a0 + e.da * t)]);
    }
  }
  return best ? { q: best, what: "point" } : s;
}

/** bod kóty / značky leží mimo pohled (Q26-01: `výkres dokótovat` z toho pozná prvek, který leží mimo obrys dílu) */
export class OutOfViewError extends Error {}

/** bod pohledu musí ležet v pohledu (s okrajem 10 % a aspoň 2 mm) */
function inView(v: PlacedView, q: Vec2, name: string) {
  const m = Math.max(2, 0.1 * Math.max(v.w, v.h));
  const out = (p: Vec2, k: number) => p[0] < v.x0 - k || p[0] > v.x0 + v.w + k || p[1] < v.y0 - k || p[1] > v.y0 + v.h + k;
  if (out(q, m)) {
    const b = viewBox(v);
    // Q26-01: bod s opačným znaménkem souřadnice v pohledu leží → nejčastěji překlep ve znaménku (y pohledu je kladné nahoru,
    // skica XZ má normálu −Y); rada jen když to z geometrie plyne (zrcadlený bod uvnitř obrysu pohledu, bez okraje)
    const flips: [Vec2, string][] = [
      [[q[0], -q[1]], "y"],
      [[-q[0], q[1]], "x"],
      [[-q[0], -q[1]], tr("x i y")],
    ];
    const f = flips.find(([p, ax]) => !out(p, 0) && (ax !== "y" || Math.abs(q[1]) > 1e-6) && (ax !== "x" || Math.abs(q[0]) > 1e-6));
    const hint = f ? tr(" – myslel jste {0}? (opačné znaménko {1})", fmtP(viewToAgent(f[0])), f[1]) : "";
    throw new OutOfViewError(tr("bod {0} je mimo pohled {1} (x {2}…{3}, y {4}…{5} mm) – rozsahy ukáže výkres stav", fmtP(viewToAgent(q)), name, fmtN(b.x0), fmtN(b.x1), fmtN(b.y0), fmtN(b.y1)) + hint);
  }
}

/** Bod cíle značky na listu: pohled (s přichycením) nebo detail; vrací pohled poznámky a bod listu (y dolů). */
function targetPoint(res: DrawingResult, o: Partial<DrawingOptions>, view: string, at: Vec2): { view: string; sheet: Vec2; what: string; name: string; snapped: boolean } {
  if (view.startsWith("detail:")) {
    const label = view.slice(7);
    const d = o.details?.find((x) => x.label === label);
    const placed = res.details?.find((x) => x.label === label);
    if (!d || !placed) throw new Error(tr("detail {0} na listu není – detaily: {1}", label, (o.details ?? []).map((x) => x.label).join(", ") || "—"));
    const q = agentToView(at);
    if ((d.win ? Math.abs(q[0] - d.cx) > d.win[0] * 1.05 || Math.abs(q[1] - d.cy) > d.win[1] * 1.05 : Math.hypot(q[0] - d.cx, q[1] - d.cy) > d.r * 1.05)) throw new Error(tr("bod {0} leží mimo kruh detailu {1} (střed {2}, r {3})", fmtP(at), label, fmtP(viewToAgent([d.cx, d.cy])), fmtN(d.r)));
    const sheet: Vec2 = [placed.x + (q[0] - (d.cx - (d.win?.[0] ?? d.r))) * d.scale, placed.y + (q[1] - (d.cy - (d.win?.[1] ?? d.r))) * d.scale];
    return { view: "sheet", sheet, what: "", name: tr("detail {0}", label), snapped: false };
  }
  const v = findView(res, o, view);
  const name = NAME(v.key, o);
  const q0 = agentToView(at);
  inView(v, q0, name);
  const s = snapView(v, q0);
  const what = s.what === "point" ? tr("bod geometrie") : s.what === "edge" ? tr("hrana") : s.what === "circle" ? tr("kružnice") : tr("volný bod");
  return { view: v.key, sheet: annToSheet(res.views, v.key, s.q), what, name, snapped: s.what === "point" || s.what === "edge" || s.what === "circle" };
}

/**
 * Kotevní bod kóty / popisu na listu pro značku „na <kóta>“ a směr ven (`out`, kam se značka odsadí, aby nezakryla text):
 * délková kóta = za koncem kótovací čáry, Ø / R a popis díry = za koncem police s textem, úhel = střed oblouku.
 */
export function dimAnchor(views: PlacedView[], a: DrawingAnnotation): Vec2 {
  return dimAnchorDir(views, a).p;
}
export function dimAnchorDir(views: PlacedView[], a: DrawingAnnotation): { p: Vec2; out: Vec2 } {
  const S = (q: Vec2) => annToSheet(views, a.view, q);
  const shelfEnd = (K: Vec2, right: boolean, w: number) => ({ p: [K[0] + (right ? w + 1 : -w - 1), K[1]] as Vec2, out: [right ? 1 : -1, 0] as Vec2 });
  if (a.type === "callout") {
    const T = S(a.tip);
    const K = S(a.at);
    // MO28: skutečná délka police jako v calloutGeometry (odhad 0,6 na znak ji přestřelil o ~8 mm a odkaz mířil do prázdna)
    const code = fitOfSuffix(a.tol);
    const m = code ? /Ø(\d+(?:[.,]\d+)?)/.exec(a.lines[0] ?? "") : null;
    const tail = m ? devWidth(fitSuffix(Number(m[1].replace(",", ".")), code!, a.tolShow ?? "dev")) : 0;
    const w = Math.max(6, ...calloutLines(a).map((l, i) => textWidth(l, dimTextSize()) + (i ? 0 : tail))) + 2;
    return shelfEnd(K, K[0] >= T[0], w);
  }
  if (a.type !== "dim") throw new Error(tr("značka se váže na kótu nebo popis"));
  if (isRadialDim(a)) {
    const v = views.find((x) => x.key === a.view);
    const C = S(a.c);
    const R = a.r * (v?.s ?? 1);
    const rad = (a.ang * Math.PI) / 180;
    const u: Vec2 = [Math.cos(rad), Math.sin(rad)];
    const K: Vec2 = [C[0] + u[0] * (R + a.offset), C[1] + u[1] * (R + a.offset)];
    return shelfEnd(K, u[0] >= 0, dimLabel(a, a.kind === "diameter" ? 2 * a.r : a.r).length * 2.05 * (dimTextSize() / 3.5) + 2);
  }
  if (a.kind === "angle") {
    const g = angleGeom(S(a.a), S(a.b), S(a.a2), S(a.b2), a.ang);
    if (!g) return { p: S(a.a), out: [1, 0] };
    const t = g.t1 + g.sweep / 2;
    return { p: [g.X[0] + Math.cos(t) * a.offset, g.X[1] + Math.sin(t) * a.offset], out: [Math.cos(t), Math.sin(t)] };
  }
  const A = S(a.a);
  const B = S(a.b);
  let A2: Vec2;
  let B2: Vec2;
  if (a.kind === "horizontal") {
    A2 = [A[0], A[1] + a.offset];
    B2 = [B[0], A[1] + a.offset];
  } else if (a.kind === "vertical") {
    A2 = [A[0] + a.offset, A[1]];
    B2 = [A[0] + a.offset, B[1]];
  } else {
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const n: Vec2 = [-(B[1] - A[1]) / l, (B[0] - A[0]) / l];
    A2 = [A[0] + n[0] * a.offset, A[1] + n[1] * a.offset];
    B2 = [B[0] + n[0] * a.offset, B[1] + n[1] * a.offset];
  }
  // za koncem kótovací čáry (vpravo / nahoře) – text kóty je uprostřed, značka ho nezakryje
  const [P, Q] = B2[0] > A2[0] + 1e-6 || (Math.abs(B2[0] - A2[0]) <= 1e-6 && B2[1] < A2[1]) ? [A2, B2] : [B2, A2];
  const l = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1;
  const u: Vec2 = [(Q[0] - P[0]) / l, (Q[1] - P[1]) / l];
  return { p: [Q[0] + u[0] * 2, Q[1] + u[1] * 2], out: u };
}

/** Přesahuje poznámka rámeček listu (ISO 5457: vlevo 20 mm, jinde 10 mm)? – varování pro agenta. */
export function outsideFrame(res: DrawingResult, ann: DrawingAnnotation): boolean {
  const g = annotationGeometry(res, [ann]);
  const pts = [...g.polys.flatMap((p) => p.pts), ...g.texts.flatMap((t) => { const b = textBox(t); return [[b[0], b[1]], [b[2], b[3]]] as Vec2[]; })];
  return pts.some((p) => p[0] < 20 - 0.01 || p[1] < 10 - 0.01 || p[0] > res.sheet.w - 10 + 0.01 || p[1] > res.sheet.h - 10 + 0.01);
}

/** Texty nové poznámky, které se na listu překrývají s jinými texty (obdélníky textů) – varování pro agenta. */
export function overlappingTexts(res: DrawingResult, anns: DrawingAnnotation[], ann: DrawingAnnotation): string[] {
  const own = annotationGeometry(res, [ann]).texts.map(textBox);
  const rest = [...res.texts, ...annotationGeometry(res, anns).texts];
  const hit = new Set<string>();
  for (const t of rest) {
    const b = textBox(t);
    if (own.some((o) => o[0] < b[2] - 0.2 && b[0] < o[2] - 0.2 && o[1] < b[3] - 0.2 && b[1] < o[3] - 0.2)) hit.add(t.s);
  }
  return [...hit];
}

// ---------------------------------------------------------------- značky

const MARK_NAME: Record<MarkSpec["type"], string> = { note: "poznámka", roughness: "drsnost", gdt: "geometrická tolerance", datum: "základna", text: "text" };
const nextDatum = (anns: DrawingAnnotation[]) => {
  const used = new Set(anns.flatMap((a) => (a.type === "datum" ? [a.label] : [])));
  return "ABCDEFGHJKLMNPRSTUVWXYZ".split("").find((c) => !used.has(c)) ?? "A";
};

/** obdélník značky bez odkazové čáry (rámeček, symbol, text) na listu */
function bodyBox(res: DrawingResult, a: DrawingAnnotation): [number, number, number, number] | null {
  const g = annotationGeometry(res, [{ ...a, leader: undefined } as DrawingAnnotation]);
  const pts = [...g.polys.flatMap((p) => p.pts), ...g.texts.flatMap((t) => { const b = textBox(t); return [[b[0], b[1]], [b[2], b[3]]] as Vec2[]; })];
  if (!pts.length) return null;
  return [Math.min(...pts.map((p) => p[0])) - 0.5, Math.min(...pts.map((p) => p[1])) - 0.5, Math.max(...pts.map((p) => p[0])) + 0.5, Math.max(...pts.map((p) => p[1])) + 0.5];
}
/** co už na listu zabírá místo: texty výkresu a kót, těla značek */
function obstacles(res: DrawingResult, anns: DrawingAnnotation[]): [number, number, number, number][] {
  const g = annotationGeometry(res, anns);
  const marks = anns.filter((a) => a.type === "note" || a.type === "roughness" || a.type === "gdt" || a.type === "datum" || a.type === "text").flatMap((a) => {
    const b = bodyBox(res, a);
    return b ? [b] : [];
  });
  return [...res.texts.map(textBox), ...g.texts.map(textBox), ...marks];
}

/**
 * Značka podle zadání agenta: poloha na listu podle cíle (kóta, bod pohledu s přichycením, místo na listu), posun popisku
 * `shift` [mm listu, y nahoru] a poznámka v souřadnicích pohledu (asociativní s pohledem). Vrací poznámku a popis do protokolu.
 */
export function makeMark(res: DrawingResult, o: Partial<DrawingOptions>, anns: DrawingAnnotation[], mark: MarkSpec, target: MarkTarget, shift?: Vec2): { ann: DrawingAnnotation; where: string; /** cíl je v geometrii (kóta / popis, bod, hrana nebo kružnice pohledu) – ne volný bod ani místo na listu */ attached: boolean } {
  let view = "sheet";
  let attached = false;
  let anchor: Vec2;
  let where: string;
  /** směr od kóty ven (značka na kótu se odsadí tímto směrem) */
  let out: Vec2 | null = null;
  if ("on" in target) {
    const i = resolveOne(res.views, anns, target.on, o, true);
    const a = anns[i];
    view = a.view;
    const ad = dimAnchorDir(res.views, a);
    anchor = ad.p;
    out = ad.out;
    where = tr("kóta {0} ({1}, {2})", annLabel(res.views, a), NAME(a.view, o), shortId(i, anns));
    attached = true;
  } else if ("view" in target) {
    const t = targetPoint(res, o, target.view, target.at);
    attached = t.snapped;
    view = t.view;
    anchor = t.sheet;
    where = t.what ? tr("{0} {1} – {2}", t.name, fmtP(target.at), t.what) : `${t.name} ${fmtP(target.at)}`;
  } else {
    anchor = agentToSheet(res.sheet.h, target.sheet);
    where = tr("list {0}", fmtP(target.sheet));
  }
  const v = res.views.find((x) => x.key === view);
  const loc = (q: Vec2): Vec2 => (view === "sheet" || !v ? q : sheetToAnn(v, q));
  const sh = (d: Vec2): Vec2 => [anchor[0] + d[0], anchor[1] + d[1]];
  const id = uid();
  /** značka s popiskem posunutým o `d` [mm listu, y dolů] od cíle (null = přímo v cíli, bez odkazové čáry) */
  const make = (d: Vec2 | null): DrawingAnnotation => {
    switch (mark.type) {
      case "note":
        return { id, view, type: "note", at: loc(sh(d ?? [8, -8])), leader: loc(anchor), text: mark.text, ...(mark.weld ? { weld: mark.weld } : {}), ...(mark.edge ? { edge: mark.edge } : {}) };
      case "roughness":
        return { ...(d ? { id, view, at: loc(sh(d)), leader: loc(anchor) } : { id, view, at: loc(anchor) }), ...mark };
      case "gdt":
        return { id, view, type: "gdt", at: loc(sh(d ?? [5, -14])), leader: loc(anchor), symbol: mark.symbol, value: mark.value, ...(mark.datum ? { datum: mark.datum } : {}), ...(mark.rows ? { rows: mark.rows } : {}) };
      case "datum":
        return { id, view, type: "datum", at: loc(sh(d ?? [0, 0])), label: mark.label ?? nextDatum(anns) };
      case "text":
        return { id, view: "sheet", type: "text", at: sh(d ?? [0, 0]), text: mark.text, size: mark.size };
    }
  };
  let ann: DrawingAnnotation;
  if (shift) ann = make([shift[0], -shift[1]]);
  else {
    // první volné místo popisku (bez překryvu s texty a jinými značkami, uvnitř listu); preferovaná strana podle kóty
    const left = !!out && out[0] < -0.5;
    const fw = mark.type === "gdt" ? gdtWidth(mark.value, mark.datum, mark.rows) : mark.type === "note" && mark.weld ? 32 + (mark.weld.filler ? 1.6 * mark.weld.filler.length : 0) : mark.type === "note" ? Math.max(6, mark.text.length * 3.5 * 0.58 + 2) : 18;
    const R: Vec2[] = mark.type === "gdt" ? [[5, -14], [5, 6], [5, -24], [5, 16], [18, -14], [5, -34]] : mark.type === "note" ? [[8, -8], [8, 12], [8, -18], [8, 22], [20, -8], [8, -28]] : mark.type === "roughness" ? [[12, -6], [12, 10], [12, -18], [0, -18], [24, -6]] : [];
    const L: Vec2[] = R.map(([x, y]) => [-x - fw, y]);
    const cands: (Vec2 | null)[] = mark.type === "datum" || mark.type === "text" ? [null] : [...(mark.type === "roughness" && !left ? [null] : []), ...(left ? [...L, ...R] : [...R, ...L])];
    const obst = obstacles(res, anns);
    const W = res.sheet.w;
    const H = res.sheet.h;
    ann = make(cands[0]);
    // vlna 26: rámeček tolerance ani poznámka nemají ležet přes hrany dílu – nejdřív místo bez hran (i dál od kóty), pak jako dřív
    const edges = mark.type === "gdt" || mark.type === "note" ? res.polys.filter((p) => !p.fill && !p.img && (p.layer === "visible" || p.layer === "thin")) : null;
    const far: Vec2[] = edges || mark.type === "roughness" ? [20, 32, 44].flatMap((y) => [-12, 5, 24, 40].flatMap((x): Vec2[] => (left ? [[-x - fw, -y], [-x - fw, y]] : [[x, -y], [x, y]]))) : [];
    // MO28: nejdřív místo, kde rámeček neleží na kótovacích čarách a jeho odkaz nevede přes hrany dílu (napříč stěnou v řezu)
    const dimLines = mark.type === "gdt" || mark.type === "roughness" ? annotationGeometry(res, anns).polys.filter((p) => !p.fill) : [];
    const clean = (a: DrawingAnnotation, b: readonly number[]): boolean => {
      if (a.type !== "gdt" || !a.leader) return true;
      if (dimLines.some((p) => p.pts.some((q, i) => i > 0 && segInBox(p.pts[i - 1], q, b as [number, number, number, number])))) return false;
      const at = annToSheet(res.views, a.view, a.at);
      const from = gdtLeaderFrom(at, anchor, gdtWidth(a.value, a.datum, a.rows), gdtHeight(a.rows));
      const l = Math.hypot(anchor[0] - from[0], anchor[1] - from[1]);
      if (l < 3) return false;
      // konec odkazu smí ležet na hraně, ke které míří – kříží se jen úsek do 0,8 mm před šipkou
      const end: Vec2 = [anchor[0] + ((from[0] - anchor[0]) * 0.8) / l, anchor[1] + ((from[1] - anchor[1]) * 0.8) / l];
      return !edges!.some((p) => p.pts.some((q, i) => i > 0 && segsCross(from, end, p.pts[i - 1], q)));
    };
    // drsnost: značka stojí na ploše zvenku – ne v šrafách ani přes hrany a její odkaz nevede materiálem
    const solid = mark.type === "roughness" ? res.polys.filter((p) => !p.fill && !p.img && (p.layer === "visible" || p.layer === "hatch")) : null;
    const outside = (a: DrawingAnnotation, b: readonly number[], dims: boolean): boolean => {
      const lead = leadOf(res, a);
      if (badLead(res, a)) return false;
      if (lead && dims && (Math.hypot(lead.from[0] - lead.tip[0], lead.from[1] - lead.tip[1]) > 25 || dimLines.some((p) => p.pts.some((q, i) => i > 0 && segsCross(lead.from, lead.to, p.pts[i - 1], q))))) return false;
      // hrot značky bez odkazu stojí přímo na hraně, značka s odkazem se jí nedotýká
      const e = lead ? 0 : 1;
      const inner: [number, number, number, number] = [b[0] + e, b[1] + e, b[2] - e, b[3] - e];
      return !solid!.some((p) => p.pts.some((q, i) => i > 0 && (segInBox(p.pts[i - 1], q, inner) || (!!lead && segsCross(lead.from, lead.to, p.pts[i - 1], q)))));
    };
    const offDims = (b: readonly number[]) => !dimLines.some((p) => p.pts.some((q, i) => i > 0 && segInBox(p.pts[i - 1], q, b as [number, number, number, number])));
    for (const [strict, tidy, free] of solid ? [[true, true, true], [true, true], [true, false], [false, false]] : edges ? (mark.type === "gdt" ? [[true, true], [true, false], [false, false]] : [[true, false], [false, false]]) : [[false, false]]) {
      const hit = (strict ? [...cands, ...far] : cands).map(make).find((a) => {
        const b = bodyBox(res, a);
        if (!b || b[0] < 12 || b[1] < 12 || b[2] > W - 12 || b[3] > H - 12) return false;
        if (obst.some((o) => o[0] < b[2] && b[0] < o[2] && o[1] < b[3] && b[1] < o[3])) return false;
        if (solid && strict && !offDims(b)) return false;
        if (tidy && !(solid ? outside(a, b, !!free) : clean(a, b))) return false;
        return !strict || !edges || !edges.some((p) => p.pts.some((q, i) => i > 0 && segInBox(p.pts[i - 1], q, b as [number, number, number, number])));
      });
      if (hit) {
        ann = hit;
        break;
      }
    }
  }
  return { ann, where: `${tr(MARK_NAME[mark.type])} ${annLabel(res.views, ann)} → ${where}`, attached };
}

// ---------------------------------------------------------------- ruční kóty

/** úsečka pohledu, se kterou zadaná úsečka splývá (přímka a překryv) – pro asociativní kótu hrany / úhlu */
function lineEnt(ents: ViewEnt[], a: Vec2, b: Vec2, tol: number): [Vec2, Vec2] | null {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 1e-9) return null;
  const u: Vec2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  let best: [Vec2, Vec2] | null = null;
  let bestOv = 0;
  for (const e of ents) {
    if (e.t !== "line") continue;
    const off = (p: Vec2) => Math.abs(u[0] * (p[1] - a[1]) - u[1] * (p[0] - a[0]));
    if (off(e.a) > tol || off(e.b) > tol) continue;
    const t0 = u[0] * (e.a[0] - a[0]) + u[1] * (e.a[1] - a[1]);
    const t1 = u[0] * (e.b[0] - a[0]) + u[1] * (e.b[1] - a[1]);
    const ov = Math.min(Math.max(t0, t1), L) - Math.max(Math.min(t0, t1), 0);
    if (ov > bestOv + 1e-9) {
      bestOv = ov;
      best = t0 <= t1 ? [e.a, e.b] : [e.b, e.a]; // zachovat směr zadání
    }
  }
  return bestOv > tol ? best : null;
}
const near = (p: Vec2, q: Vec2, tol: number) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol;
const KIND_NAME: Record<ManualDim["kind"], string> = { horizontal: "vodorovně", vertical: "svisle", aligned: "šikmo", diameter: "průměr", radius: "poloměr", angle: "úhel" };

/**
 * Ruční kóta (nástroj Kóta) podle bodů agenta: body se přichytí ke koncům hran / středům kružnic, dva konce jedné hrany
 * = kóta hrany (sleduje hranu), kružnice se dohledá podle středu a poloměru, úhel dvou hran. `offset` [mm listu]:
 * kladné = vně pohledu (dál od jeho středu), záporné = na druhou stranu.
 */
export function makeManualDim(res: DrawingResult, o: Partial<DrawingOptions>, dim: ManualDim, offset?: number, text?: string, /** odsazení je jen výchozí (automatické kótování): vzdálený vrchol úhlu ho smí změnit */ auto = offset === undefined): { ann: DimAnn; where: string } {
  if (dim.view.startsWith("detail:")) return detailDim(res, o, dim, offset, text);
  const v = findView(res, o, dim.view);
  const name = NAME(v.key, o);
  const ents = v.ents ?? [];
  const tol = 1.5 / v.s;
  const S = (q: Vec2) => annToSheet(res.views, v.key, q);
  const C: Vec2 = [v.px + (v.w * v.s) / 2, v.py + (v.h * v.s) / 2];
  const extra = text !== undefined ? { text } : {};
  const id = uid();
  let ann: DimAnn;
  let how = "";
  if ("c" in dim) {
    const c = agentToView(dim.c);
    const tolC = Math.max(0.02, 0.5 / v.s);
    const arcs = ents.filter((e): e is Extract<ViewEnt, { t: "arc" }> => e.t === "arc" && near(e.c, c, tolC));
    // velký oblouk (R250) má střed daleko mimo pohled – stačí, že oblouk se středem v pohledu je (R16, vlna 24 kolo 3)
    if (!arcs.length) inView(v, c, name);
    const radii = [...new Set(arcs.map((e) => Math.round(e.r * 1000) / 1000))].sort((x, y) => x - y);
    let r: number | undefined;
    // nejbližší poloměr v toleranci (Q-X6: R10 vedle R9,5 téže osy nesmí vzít R9,5 jen proto, že je menší)
    if (dim.r !== undefined) r = radii.filter((x) => Math.abs(x - dim.r!) <= Math.max(tolC, 0.01 * dim.r!)).sort((x, y) => Math.abs(x - dim.r!) - Math.abs(y - dim.r!))[0];
    else if (radii.length === 1) r = radii[0];
    if (r === undefined) {
      const all = [...new Map(ents.filter((e): e is Extract<ViewEnt, { t: "arc" }> => e.t === "arc").map((e) => [`${e.c[0].toFixed(2)},${e.c[1].toFixed(2)},${e.r.toFixed(2)}`, e])).values()].slice(0, 12);
      const list = all.map((e) => `${tr("střed")} ${fmtP(viewToAgent(e.c))} R${fmtN(e.r)}`).join(", ") || "—";
      throw new Error(radii.length > 1 && dim.r === undefined ? tr("v bodě {0} je více kružnic (R {1}) – přidejte poloměr: {2}", fmtP(dim.c), radii.map(fmtN).join(", "), radii.map((x) => tr("výkres kóta {0} pohled {1} střed {2} r {3}", dim.kind === "radius" ? tr("poloměr") : tr("průměr"), name, `${fmtN(dim.c[0])} ${fmtN(dim.c[1])}`, fmtN(x))).join(" · ")) : tr("v pohledu {0} není kružnice se středem {1}{2} – kružnice: {3}", name, fmtP(dim.c), dim.r !== undefined ? ` R${fmtN(dim.r)}` : "", list));
    }
    const exact = arcs.find((e) => Math.abs(e.r - r!) < 1e-3)!;
    ann = { id, view: v.key, type: "dim", kind: dim.kind, c: exact.c, r: exact.r, ang: -(dim.ang ?? 45), offset: offset ?? 8, ...(dim.bend ? { bend: true as const } : {}), ...extra } as DimAnn;
  } else if ("l1" in dim) {
    // vazba ramen (R4O1-19, kolo 6): "e" hrana, "x" osa, "" rameno neleží na hraně ani ose – hlášení to řekne hned při vložení
    // a pozdější ⚠ / ✗ drawing.dim-detached neříká „po změně modelu“ (model se neměnil)
    const arms: ("e" | "x" | "h" | "")[] = [];
    const seg = (l: [Vec2, Vec2]): [Vec2, Vec2] => {
      const a = agentToView(l[0]);
      const b = agentToView(l[1]);
      inView(v, a, name);
      inView(v, b, name);
      // rameno na ose válce / kužele (osa šikmé díry, osa kužele – M1-18), není-li to hrana pohledu
      const same = (x: ViewEnt) => x.t === "line" && ((near(x.a, a, 1e-3) && near(x.b, b, 1e-3)) || (near(x.a, b, 1e-3) && near(x.b, a, 1e-3)));
      const e = lineEnt(ents, a, b, tol) ?? (ents.some(same) ? ([a, b] as [Vec2, Vec2]) : null); // hrana kratší než tolerance výběru
      const x = e ? null : lineEnt(axisEnts(v), a, b, tol);
      arms.push(e ? "e" : x ? "x" : "");
      return e ?? x ?? [a, b];
    };
    const L1 = seg(dim.l1);
    const L2 = seg(dim.l2);
    // KT28-10: vodorovné / svislé rameno vedené z konce šikmé hrany – úhel hrany od osy pochází z modelu
    if (!arms[1] && arms[0] && virtualArm(L2, L1, 0.02)) arms[1] = "h";
    else if (!arms[0] && arms[1] && virtualArm(L1, L2, 0.02)) arms[0] = "h";
    const [a, b] = L1;
    const [a2, b2] = L2;
    const l1 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const l2 = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]);
    if (l1 < 1e-9 || l2 < 1e-9) throw new Error(tr("kóta úhel: hrana má nulovou délku"));
    const d1: Vec2 = [(b[0] - a[0]) / l1, (b[1] - a[1]) / l1];
    const d2: Vec2 = [(b2[0] - a2[0]) / l2, (b2[1] - a2[1]) / l2];
    if (Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) < 1e-6) throw new Error(tr("kóta úhel: hrany jsou rovnoběžné – pro jejich vzdálenost použijte kótu šikmo / vodorovně / svisle"));
    const bis: Vec2 = [d1[0] + d2[0], d1[1] + d2[1]];
    const ang = Math.hypot(bis[0], bis[1]) < 1e-9 ? Math.atan2(-d1[0], d1[1]) : Math.atan2(bis[1], bis[0]);
    let angDeg = Math.round((ang * 180) / Math.PI * 100) / 100;
    let off = Math.max(3, Math.abs(offset ?? 12));
    // R4O1-19 (kolo 6, A6): vrchol ramen daleko mimo jejich úsečky (osa šikmé díry × hrana dílu) – oblouk 12 mm kolem
    // vzdáleného vrcholu vyjel za rám (⚠ překryv, ✗ výstup neodpovídá listu); bez zadaného odsazení se oblouk položí přes
    // úsečky ramen (sektor, ve kterém úsečky leží, poloměr v jejich společném rozsahu) – kóta zůstane u dílu uvnitř listu
    // KT28-10: totéž u automatické kóty (`auto`) – vrchol téměř rovnoběžných hran leží i metr mimo papír
    if (auto) {
      const P = [S(a), S(b), S(a2), S(b2)];
      const g = angleGeom(P[0], P[1], P[2], P[3], angDeg);
      const span = (p: Vec2, q: Vec2) => {
        const m: Vec2 = [(p[0] + q[0]) / 2 - g!.X[0], (p[1] + q[1]) / 2 - g!.X[1]];
        const l = Math.hypot(m[0], m[1]);
        if (l < 1e-9) return null;
        const u: Vec2 = [m[0] / l, m[1] / l];
        const t = [p, q].map((x) => (x[0] - g!.X[0]) * u[0] + (x[1] - g!.X[1]) * u[1]);
        return { u, lo: Math.min(t[0], t[1]), hi: Math.max(t[0], t[1]) };
      };
      const s1 = g ? span(P[0], P[1]) : null;
      const s2 = g ? span(P[2], P[3]) : null;
      if (s1 && s2 && s1.lo > off && s2.lo > off) {
        const lo = Math.max(s1.lo, s2.lo);
        const hi = Math.min(s1.hi, s2.hi);
        off = Math.round((lo <= hi ? (lo + hi) / 2 : (Math.min(s1.hi, s2.hi) + Math.max(s1.lo, s2.lo)) / 2) * 100) / 100;
        angDeg = Math.round((Math.atan2(s1.u[1] + s2.u[1], s1.u[0] + s2.u[0]) * 180) / Math.PI * 100) / 100;
      }
    }
    ann = { id, view: v.key, type: "dim", kind: "angle", a, b, a2, b2, ang: angDeg, offset: off, ...extra, ...({ arms } as object) };
    const free = arms.flatMap((k, i) => (k ? [] : [i + 1]));
    if (free.length) how = tr("rameno {0} neleží na hraně ani ose v pohledu – úhel nepochází z modelu (R13); zadejte rameno koncovými body hrany nebo osy pohledu (výkres stav ukáže hrany)", free.join(", "));
  } else {
    const q1 = agentToView(dim.p1);
    const q2 = agentToView(dim.p2);
    // střed oblouku pohledu smí ležet mimo pohled (kóta polohy středu R75 / R250 – R16, vlna 24 kolo 3)
    const arcCenter = (q: Vec2) => ents.some((e) => e.t === "arc" && near(e.c, q, Math.max(0.02, 0.5 / v.s)));
    if (!arcCenter(q1)) inView(v, q1, name);
    if (!arcCenter(q2)) inView(v, q2, name);
    // vazba bodu (R15b, kolo 4): vrchol / střed kružnice, jinak pata na hraně nebo kružnici, jinak volný bod
    // u vodorovné / svislé kóty drží vrchol souřadnici zadaného bodu ve směru kóty (TG2-VYK-48, snapKeep)
    const keep = dim.kind === "horizontal" ? 0 : dim.kind === "vertical" ? 1 : null;
    const bind = (q: Vec2): { q: Vec2; k: "v" | "e" | "" } => {
      const p = snapKeep(v, q, keep);
      if (p.what === "point") return { q: p.q, k: "v" };
      const e = snapView(v, q, 1.5, "any");
      // pata na hraně / kružnici nesmí posunout měřenou souřadnici vodorovné / svislé kóty – jinak tichá změna hodnoty
      // (souhra R15b × TG2-VYK-48: Ø hlavové kružnice kola s lichým počtem zubů → pata na krajní hraně zubu = 82,016 místo Ø82,402)
      const kept = keep === null || Math.abs(e.q[keep] - q[keep]) <= 1e-6 * Math.max(1, Math.abs(q[keep]));
      return (e.what === "edge" || e.what === "circle") && kept ? { q: e.q, k: "e" } : { q, k: "" };
    };
    const s1 = bind(q1);
    const s2 = bind(q2);
    const a = s1.q;
    const b = s2.q;
    // dva konce jedné hrany → kóta hrany (sleduje hranu při změně modelu)
    const edge = ents.some((e) => e.t === "line" && ((near(e.a, a, 1e-6) && near(e.b, b, 1e-6)) || (near(e.a, b, 1e-6) && near(e.b, a, 1e-6))));
    const A = S(a);
    const B = S(b);
    const kind = dim.kind;
    if (kind === "horizontal" && Math.abs(B[0] - A[0]) < 1e-6) throw new Error(tr("kóta vodorovně: body mají stejné x – vodorovná vzdálenost je nulová"));
    if (kind === "vertical" && Math.abs(B[1] - A[1]) < 1e-6) throw new Error(tr("kóta svisle: body mají stejné y – svislá vzdálenost je nulová"));
    if (kind === "aligned" && near(A, B, 1e-6)) throw new Error(tr("kóta šikmo: body splývají"));
    const off = offset ?? 10;
    const flip = off < 0 ? -1 : 1;
    const d = Math.abs(off);
    let o2: number;
    if (kind === "horizontal") {
      const side = ((A[1] + B[1]) / 2 < C[1] ? -1 : 1) * flip;
      const y = side < 0 ? Math.min(A[1], B[1]) - d : Math.max(A[1], B[1]) + d;
      o2 = y - A[1];
    } else if (kind === "vertical") {
      const side = ((A[0] + B[0]) / 2 < C[0] ? -1 : 1) * flip;
      const x = side < 0 ? Math.min(A[0], B[0]) - d : Math.max(A[0], B[0]) + d;
      o2 = x - A[0];
    } else {
      const l = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const n: Vec2 = [-(B[1] - A[1]) / l, (B[0] - A[0]) / l];
      const M: Vec2 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      const side = ((M[0] - C[0]) * n[0] + (M[1] - C[1]) * n[1] >= 0 ? 1 : -1) * flip;
      o2 = side * d;
    }
    // body přichycené k vrcholům (ne hrana) – po změně modelu se ověří, že tam vrcholy pořád jsou (bod 20); vazba každého bodu
    // (`snap`) – bod na hraně musí na geometrii zůstat, volný bod hodnotu z modelu nedává (R15b / R13, kolo 4)
    const geo = !edge && s1.k === "v" && s2.k === "v";
    ann = { id, view: v.key, type: "dim", kind, a, b, offset: Math.round(o2 * 100) / 100, ...(edge ? { edge: true } : {}), ...(geo ? { geo: true } : {}), ...(edge ? {} : { snap: [s1.k, s2.k] }), ...extra };
    const pt = (k: "v" | "e" | "") => (k === "v" ? tr("vrchol / střed") : k === "e" ? tr("hrana") : tr("volný"));
    // R13 × R12 (REG4-2-4, kolo 6): „přichyceno“ jen když hodnotu určuje model – stejná funkce jako protokol 1 : 1
    const und = edge || !(s1.k && s2.k) ? [] : undeterminedPoints(res.views, ann);
    how = edge ? tr("hrana") : und.length ? tr("bod {0} leží na hraně ve směru kóty – jeho polohu model neurčuje, hodnota nepochází z modelu (R13); kótujte k vrcholu, středu, ose díry nebo hraně kolmé ke směru kóty", und.map((x) => fmtP(viewToAgent(x.p))).join(", ")) : s1.k && s2.k ? tr("přichyceno ke geometrii") : s1.k || s2.k ? tr("jen jeden bod na geometrii (bod 1: {0}, bod 2: {1}) – volný bod hodnotu z modelu nedává (R13)", pt(s1.k), pt(s2.k)) : tr("volné body – hodnota nepochází z modelu (R13)");
  }
  // R15b (kolo 6): bod na středu díry / válce se váže na prvek – po posunutí díry jde kóta s ní (cad/drawing-anchors.ts)
  ann = bindAnchors(res.views, ann);
  return { ann, where: `${name}, ${tr(KIND_NAME[dim.kind])}${how ? `, ${how}` : ""}` };
}

/**
 * Délková kóta v detailu (vlna 24, C1 – `výkres kóta vodorovně pohled detail A x1 y1 x2 y2`): body v mm modelu pohledu, ze
 * kterého je detail, se přichytí ke geometrii toho pohledu a převedou do detailu na listu. Kóta má vazbu na list jako kóta
 * naklikaná v detailu (GUI); hodnota se dělí měřítkem detailu (E1), takže je skutečná při každém měřítku detailu.
 */
function detailDim(res: DrawingResult, o: Partial<DrawingOptions>, dim: ManualDim, offset?: number, text?: string): { ann: DimAnn; where: string } {
  const label = dim.view.slice(7);
  const d = o.details?.find((x) => x.label === label);
  const placed = res.details?.find((x) => x.label === label);
  if (!d || !placed) throw new Error(tr("detail {0} na listu není – detaily: {1}", label, (o.details ?? []).map((x) => x.label).join(", ") || "—"));
  if ("l1" in dim) {
    // MO28-36: úhel dvou hran v detailu – hrany se najdou v pohledu, ze kterého je detail, a kóta má vazbu na ně
    const { ann } = makeManualDim(res, o, { ...dim, view: d.view }, offset, text);
    const g = ann as Extract<DimAnn, { kind: "angle" }>;
    const ends = [g.a, g.b, g.a2, g.b2];
    const outside = (q: Vec2) => (d.win ? Math.abs(q[0] - d.cx) > d.win[0] * 1.05 || Math.abs(q[1] - d.cy) > d.win[1] * 1.05 : Math.hypot(q[0] - d.cx, q[1] - d.cy) > d.r * 1.05);
    // dlouhá hrana z kruhu vyjde ven – v detailu stačí z každého ramene jeden konec
    const far = [[g.a, g.b], [g.a2, g.b2]].find((l) => l.every(outside))?.[0];
    if (far) throw new Error(tr("bod {0} leží mimo kruh detailu {1} (střed {2}, r {3})", fmtP(viewToAgent(far)), label, fmtP(viewToAgent([d.cx, d.cy])), fmtN(d.r)));
    const [a, b, a2, b2] = ends.map((q) => detailToSheet(res, label, q)!);
    return { ann: { ...g, view: "sheet", a, b, a2, b2, det: { label, view: d.view, p1: g.a, p2: g.b, q1: g.a2, q2: g.b2 } } as DimAnn, where: `${tr("detail {0}", label)} (${scaleLabel(placed.scale ?? d.scale)}), ${tr(KIND_NAME.angle)}` };
  }
  if (!("p1" in dim)) throw new Error(tr("v detailu jde délková kóta (vodorovně / svisle / šikmo) a úhel – průměr a poloměr kótujte v pohledu {0}", NAME(d.view, o)));
  const name = tr("detail {0}", label);
  const pv = res.views.find((x) => x.key === d.view);
  const k = placed.scale ?? d.scale;
  const snapped: string[] = [];
  const inView: Vec2[] = []; // B07b: body v souřadnicích pohledu, ze kterého je detail (vazba kóty na model)
  const toSheetD = (p: Vec2): Vec2 => {
    const q0 = agentToView(p);
    if ((d.win ? Math.abs(q0[0] - d.cx) > d.win[0] * 1.05 || Math.abs(q0[1] - d.cy) > d.win[1] * 1.05 : Math.hypot(q0[0] - d.cx, q0[1] - d.cy) > d.r * 1.05)) throw new Error(tr("bod {0} leží mimo kruh detailu {1} (střed {2}, r {3})", fmtP(p), label, fmtP(viewToAgent([d.cx, d.cy])), fmtN(d.r)));
    // přichycení ke geometrii pohledu, ze kterého je detail (1,5 mm v detailu)
    const s = pv ? snapView(pv, q0, (1.5 * pv.s) / k, "point") : { q: q0, what: null };
    if (s.what) snapped.push(s.what);
    inView.push([s.q[0], s.q[1]]);
    return [placed.x + (s.q[0] - (d.cx - d.r)) * k, placed.y + (s.q[1] - (d.cy - d.r)) * k];
  };
  const A = toSheetD(dim.p1);
  const B = toSheetD(dim.p2);
  const kind = dim.kind;
  if (kind === "horizontal" && Math.abs(B[0] - A[0]) < 1e-6) throw new Error(tr("kóta vodorovně: body mají stejné x – vodorovná vzdálenost je nulová"));
  if (kind === "vertical" && Math.abs(B[1] - A[1]) < 1e-6) throw new Error(tr("kóta svisle: body mají stejné y – svislá vzdálenost je nulová"));
  if (near(A, B, 1e-6)) throw new Error(tr("kóta šikmo: body splývají"));
  // odsazení od středu detailu ven (kladné) / dovnitř (záporné), mm listu; bez zadání kótová čára těsně za kruhem detailu
  // (text kóty nepřekrývá zvětšenou geometrii)
  const C: Vec2 = [placed.x + placed.w / 2, placed.y + placed.h / 2];
  const Rd = placed.w / 2;
  const off = offset ?? 6;
  const flip = off < 0 ? -1 : 1;
  const dd = Math.abs(off);
  let o2: number;
  if (kind === "horizontal" || kind === "vertical") {
    const i = kind === "horizontal" ? 1 : 0;
    const side = ((A[i] + B[i]) / 2 < C[i] ? -1 : 1) * flip;
    let line = side < 0 ? Math.min(A[i], B[i]) - dd : Math.max(A[i], B[i]) + dd;
    if (offset === undefined) {
      // text kóty mimo pohledy a jiné detaily listu: blíž k místu, pak druhá strana kruhu, pak dál
      const mid = (A[1 - i] + B[1 - i]) / 2;
      const boxes = [...res.views.map((v) => [v.px, v.py, v.px + v.w * v.s, v.py + v.h * v.s]), ...(res.details ?? []).filter((x) => x.label !== label).map((x) => [x.x, x.y, x.x + x.w, x.y + x.h])];
      const free = (l: number) => {
        const p: Vec2 = i === 1 ? [mid, l] : [l, mid];
        return !boxes.some((b) => p[0] >= b[0] - 4 && p[0] <= b[2] + 4 && p[1] >= b[1] - 4 && p[1] <= b[3] + 4);
      };
      const cands = [5, 10, 16].flatMap((g) => [C[i] + side * (Rd + g), C[i] - side * (Rd + g)]);
      line = cands.find(free) ?? cands[0];
    }
    o2 = line - A[i];
  } else {
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const n: Vec2 = [-(B[1] - A[1]) / l, (B[0] - A[0]) / l];
    const M: Vec2 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    o2 = ((M[0] - C[0]) * n[0] + (M[1] - C[1]) * n[1] >= 0 ? 1 : -1) * flip * dd;
  }
  const ann: DimAnn = { id: uid(), view: "sheet", type: "dim", kind, a: A, b: B, offset: Math.round(o2 * 100) / 100, ...(text !== undefined ? { text } : {}), ...{ det: { label, view: d.view, p1: inView[0], p2: inView[1] } } };
  const how = snapped.length === 2 ? tr("přichyceno ke geometrii") : snapped.length ? tr("přichyceno ke geometrii (jeden bod)") : tr("volné body");
  return { ann, where: `${name} (${scaleLabel(k)}), ${tr(KIND_NAME[dim.kind])}, ${how}` };
}

// ---------------------------------------------------------------- úpravy

/** Úprava kóty / značky (výkres upravit): odsazení, text, přípona, hodnota, základna, výška písma, posun značky (`scale` = měřítko pohledu značky). */
/** druh rozměru (vlna 27): pomocný = v závorce, teoretický = v rámečku a bez tolerance, kontrolní = v oválu */
export function withDimRole(a: DimAnn, role: "none" | "basic" | "check" | "aux"): DimAnn {
  const pre = (a.prefix ?? "").replace(/^\s*\(/, "");
  const suf = (a.suffix ?? "").replace(/\)\s*$/, "");
  const aux = role === "aux";
  const n = { ...a, prefix: aux ? `(${pre}` : pre || undefined, suffix: aux ? `${suf})` : suf || undefined, role: role === "basic" || role === "check" ? role : undefined } as DimAnn;
  if (role === "basic") {
    delete n.tolerance;
    if (fitOfSuffix(n.suffix)) delete n.suffix;
  }
  return n;
}
export const dimRoleOf = (a: DrawingAnnotation): "none" | "basic" | "check" | "aux" => a.role ?? (isAuxDim(a) ? "aux" : "none");
/** velikost oblasti detailu: kruh „r 15“, okno „okno 30 × 20“ (celá šířka a výška) */
export const detailSize = (d: { r: number; win?: readonly [number, number] }) => (d.win ? tr("okno {0} × {1}", fmtN(2 * d.win[0]), fmtN(2 * d.win[1])) : `r ${fmtN(d.r)}`);
export function patchAnn(a: DrawingAnnotation, p: AnnPatch, scale = 1): DrawingAnnotation {
  const bad = (k: string) => new Error(tr("{0} nelze u {1} upravit – lze: {2}", k, tr(TYPE_NAME[a.type]), ALLOWED[a.type].join(", ") || "—"));
  const keys = Object.keys(p) as (keyof AnnPatch)[];
  for (const k of keys) if (!ALLOWED_KEYS[a.type].includes(k)) throw bad(KEY_NAME[k]);
  const opt = (s: string | undefined) => (s === undefined ? undefined : s.trim() ? s : undefined);
  // vlna 25 kolo 14 (drw5): i popis díry (callout) se posouvá – text a koleno odkazu, šipka zůstává na díře; ruční poloha
  // přežije přegenerování Chytrých kót (keepPlacement)
  if (p.shift && a.type === "callout") {
    const d: Vec2 = [p.shift[0] / scale, -p.shift[1] / scale];
    a = { ...a, at: [a.at[0] + d[0], a.at[1] + d[1]] as Vec2, ...(a.auto ? { placed: "user" as const } : {}) };
  } else if (p.shift && "at" in a) {
    // posun popisku značky: mm listu (y nahoru) → souřadnice poznámky; drsnost / základna bez odkazu dostane odkaz na původní místo
    const d: Vec2 = [p.shift[0] / scale, -p.shift[1] / scale];
    const moved = { ...a, at: [a.at[0] + d[0], a.at[1] + d[1]] as Vec2, placed: "user" as const }; // ruční místo: `výkres auto` ani nový pohled značku nepřesune
    a = a.type === "roughness" && !a.leader ? { ...moved, leader: a.at } as DrawingAnnotation : (moved as DrawingAnnotation);
  }
  switch (a.type) {
    case "dim": {
      let n: DimAnn = { ...a };
      if (p.offset !== undefined) n = { ...n, offset: isRadialDim(n) ? p.offset : n.kind === "angle" ? Math.max(1, Math.abs(p.offset)) : (n.offset < 0 ? -1 : 1) * p.offset, ...(n.auto || n.filled ? { placed: "user" as const } : {}) } as DimAnn;
      if (p.slide !== undefined) {
        if (n.kind !== "horizontal" && n.kind !== "vertical" && n.kind !== "aligned") throw new Error(tr("text podél čáry se posouvá jen u délkové kóty"));
        // kladně vpravo / nahoru; `jog` je ve směru a → b (pohled má y dolů)
        n = { ...n, jog: p.slide ? p.slide * slideSign(n) : undefined, ...(n.auto || n.filled ? { placed: "user" as const } : {}) };
      }
      if (p.text !== undefined) n = { ...n, text: opt(p.text) };
      if (p.suffix !== undefined) n = { ...n, suffix: opt(p.suffix) };
      if (p.aux !== undefined) {
        // pomocná kóta v závorce (ISO 129-1, vlna 24 R18): „(“ před hodnotou a „)“ za příponou; ne = závorky pryč
        const pre = (n.prefix ?? "").replace(/^\s*\(/, "");
        const suf = (n.suffix ?? "").replace(/\)\s*$/, "");
        n = { ...n, prefix: p.aux ? `(${pre}` : opt(pre), suffix: p.aux ? `${suf})` : opt(suf), ...(n.auto ? { paren: p.aux } : {}) } as DimAnn;
      }
      if (p.prefix !== undefined) n = { ...n, prefix: opt(p.prefix) } as DimAnn;
      if (p.places !== undefined) n = { ...n, places: p.places ?? undefined };
      if (p.role !== undefined) n = withDimRole(n, p.role);
      if (p.bend !== undefined) {
        if (n.kind !== "radius") throw new Error(tr("zalomit jde jen kóta poloměru"));
        n = { ...n, bend: p.bend ? true : undefined };
      }
      return n;
    }
    case "callout":
      return p.suffix !== undefined ? { ...a, tol: opt(p.suffix) } : a;
    case "note":
      if (p.weld) return { ...a, weld: p.weld, edge: undefined, text: symbolText(p.weld) };
      if (a.edge && (p.value ?? p.text) !== undefined) return { ...a, edge: edgeOf((p.value ?? p.text)!), text: tr("hrana {0}", edgeOf((p.value ?? p.text)!)) };
      return { ...a, text: p.text ?? a.text };
    case "text":
      return { ...a, text: p.text ?? a.text, size: p.height && p.height > 0 ? p.height : a.size };
    case "roughness":
      return { ...a, ra: p.text ?? p.value ?? a.ra, ...(p.mat !== undefined ? { mat: p.mat ?? undefined } : {}), ...(p.lay !== undefined ? { lay: p.lay || undefined } : {}), ...(p.proc !== undefined ? { proc: opt(p.proc) } : {}), ...(p.around !== undefined ? { around: p.around || undefined } : {}) };
    case "gdt":
      return { ...a, ...(p.symbol ? { symbol: p.symbol } : {}), value: ringText(p.value ?? p.text ?? a.value), datum: p.datum !== undefined ? opt(ringText(p.datum).toUpperCase().trim().replace(/[\s|]+/g, "|")) : a.datum, ...(p.rows !== undefined ? { rows: p.rows.length ? p.rows : undefined } : {}) };
    case "arclen":
      return { ...a, ...(p.offset !== undefined ? { offset: p.offset } : {}), ...(p.text !== undefined ? { text: opt(p.text) } : {}), ...(p.prefix !== undefined ? { prefix: opt(p.prefix) } : {}), ...(p.suffix !== undefined ? { suffix: opt(p.suffix) } : {}), ...(p.places !== undefined ? { places: p.places ?? undefined } : {}) };
    case "cloud": {
      if (p.value !== undefined) {
        if (p.value.trim() && !/^[a-z0-9]{1,3}$/i.test(p.value.trim())) throw new Error(tr("obláček: za slovem revize patří písmeno, např. revize B"));
        a = { ...a, rev: p.value.trim().toUpperCase() || undefined };
      }
      if (!p.shift) return a;
      const d: Vec2 = [p.shift[0] / scale, -p.shift[1] / scale];
      return { ...a, a: [a.a[0] + d[0], a.a[1] + d[1]], b: [a.b[0] + d[0], a.b[1] + d[1]] };
    }
    case "datum":
      return { ...a, label: (p.text ?? p.datum ?? a.label).toUpperCase() };
    case "centerline":
      return a;
  }
}
const TYPE_NAME: Record<DrawingAnnotation["type"], string> = { dim: "kóty", callout: "popisu", note: "poznámky", text: "textu", roughness: "drsnosti", gdt: "geometrické tolerance", datum: "základny", centerline: "osy", arclen: "délky oblouku", cloud: "obláčku" };
/** směr „vpravo / nahoru“ proti směru kóty a → b */
export const slideSign = (n: { kind: string; a: Vec2; b: Vec2 }): 1 | -1 => ((n.kind === "vertical" || (n.kind === "aligned" && Math.abs(n.b[0] - n.a[0]) < 1e-6) ? n.a[1] - n.b[1] : n.b[0] - n.a[0]) < 0 ? -1 : 1);
const KEY_NAME: Record<keyof AnnPatch, string> = { offset: "odsazení", slide: "posun-textu", text: "text", suffix: "přípona", value: "hodnota", datum: "základna", height: "výška", shift: "posun", aux: "pomocná", role: "druh", rows: "řádky", bend: "zalomení", places: "místa", prefix: "předpona", mat: "úběr", lay: "směr", proc: "způsob", around: "dokola", symbol: "značka", weld: "svar" };
const ALLOWED_KEYS: Record<DrawingAnnotation["type"], (keyof AnnPatch)[]> = {
  dim: ["offset", "slide", "text", "suffix", "prefix", "aux", "role", "places", "bend"],
  arclen: ["offset", "text", "suffix", "prefix", "places"],
  cloud: ["value", "shift"],
  callout: ["suffix", "shift"],
  note: ["text", "value", "weld", "shift"],
  text: ["text", "height", "shift"],
  roughness: ["text", "value", "mat", "lay", "proc", "around", "shift"],
  gdt: ["symbol", "value", "text", "datum", "rows", "shift"],
  datum: ["text", "datum", "shift"],
  centerline: [],
};
const ALLOWED = Object.fromEntries(Object.entries(ALLOWED_KEYS).map(([k, v]) => [k, v.map((x) => KEY_NAME[x])])) as Record<DrawingAnnotation["type"], string[]>;

// ---------------------------------------------------------------- stav: rozsahy pohledů

/** Řádky stavu: list, pohledy s rozsahem souřadnic modelu v rovině pohledu a polohou na listu, detaily. */
export function viewRangeLines(res: DrawingResult, o: Partial<DrawingOptions>): string[] {
  const H = res.sheet.h;
  const L: string[] = [tr("Souřadnice (pro „pohled … v x y“ a kóty: mm modelu v rovině pohledu, y nahoru; list: mm od levého dolního rohu, {0} × {1}):", res.sheet.w, H)];
  for (const v of res.views) {
    const b = viewBox(v);
    const ax = v.cam ? `x = ${axisName(v.cam.x) || "?"}, y = ${axisName(up(v.cam)) || "?"}` : "";
    const sx0 = v.px;
    const sx1 = v.px + v.w * v.s;
    const sy0 = H - (v.py + v.h * v.s);
    const sy1 = H - v.py;
    L.push(tr("  {0}{1}: x {2}…{3}, y {4}…{5} mm · {6} · na listu x {7}…{8}, y {9}…{10}", NAME(v.key, o), ax ? ` (${ax})` : "", fmtM(b.x0), fmtM(b.x1), fmtM(b.y0), fmtM(b.y1), scaleLabel(v.s), fmtN(sx0), fmtN(sx1), fmtN(sy0), fmtN(sy1)));
  }
  for (const d of o.details ?? []) {
    const p = res.details?.find((x) => x.label === d.label);
    L.push(tr("  detail {0} (z pohledu {1}, střed {2}, {3}, {4}){5}", d.label, NAME(d.view, o), fmtP(viewToAgent([d.cx, d.cy])), detailSize(d), scaleLabel(d.scale), p ? tr(" · na listu x {0}…{1}, y {2}…{3}", fmtN(p.x), fmtN(p.x + p.w), fmtN(H - (p.y + p.h)), fmtN(H - p.y)) : tr(" · není na listu")));
  }
  return L;
}
