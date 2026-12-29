/**
 * Plochy volného tvaru na výkrese (vlna 24, kolo 12 – INT3-SETBACK-LIST; R8, R21). Čisté funkce bez jádra nad výtahem
 * tělesa (`PartGeom.others`, cad/drawing-dims-geom.ts) a historií prvků:
 *
 * - **rohové přechody zaoblení se setbackem** (Coonsova záplata rohu – feat/fillet-shapes.ts): tvar určuje parametr
 *   setback, ne kóty. Kontrola kót (R8) má u takového zaoblení položku „setback 6 (rohové přechody R3)“ – splní ji text na
 *   listu s hodnotou („12× R3, setback 6“ v popisu zaoblení, poznámka „Rohové přechody setback 6“); Chytré kóty ji píší do
 *   popisu zaoblení, `výkres dokótovat` / „Doplnit“ ji doplní. Plochy přechodů jsou pak „určeno parametrem setback“;
 * - plochy, které určuje **tabulka nebo označení** (ozubení – tabulka ozubení, pružina / šroubovice – tabulka pružiny,
 *   modelovaný závit – označení závitu), zůstávají jako dřív („nezkontrolováno“ bez otevřeného bodu);
 * - **obecná plocha volného tvaru** (spline, šablonování, tažení, plochy, import), kterou na listu nic neurčuje: list
 *   nesmí být HOTOVO bez otevřeného bodu (R21) – splní ji poznámka „tvar dle 3D modelu“ (výkres poznámka "Tvar dle 3D
 *   modelu"), nebo zůstane ⚠ a výstup PRACOVNÍ.
 *
 * Analytické plochy mimo roviny, válce, kužely a anuloidy (kulový roh běžného zaoblení, kuželová špička vrtané díry) nejsou
 * plochy volného tvaru – určuje je poloměr zaoblení / úhel vrtáku jako dosud.
 */
import { isSpringExt } from "./springs/registry";
import { tr } from "./i18n";
import type { GBox, GOther, PartGeom } from "./drawing-dims-geom";

/** druhy ploch jádra, které jsou plochou volného tvaru (ne rovina, válec, kužel, koule, anuloid) */
const FREE = new Set(["BSPLINE_SURFACE", "BEZIER_SURFACE", "EXTRUSION_SURFACE", "REVOLUTION_SURFACE", "OFFSET_SURFACE", "OTHER_SURFACE", ""]);
export const isFreeform = (o: Pick<GOther, "type">) => FREE.has(o.type);

/** zaoblení se setbackem z historie: id a název prvku, poloměry hran, hodnoty setbacku (výchozí + u vrcholů) */
export type SetbackInfo = { id: string; name: string; radii: number[]; values: number[] };

type FeatLike = { id?: string; type: string; name: string; suppressed?: boolean; kind?: string; radius?: number; setback?: number; setbacks?: readonly { d?: number }[]; radii?: Record<string, number>; ext?: string; modeled?: boolean; helix?: boolean };

const uniq = (xs: number[]) => xs.filter((v, i) => xs.findIndex((w) => Math.abs(w - v) <= 1e-6 * (1 + Math.abs(v))) === i).sort((a, b) => a - b);

/** zaoblení se setbackem dílu (nepotlačená, s kladným poloměrem) */
export function setbackFeatures(doc: { features: readonly unknown[] }): SetbackInfo[] {
  const out: SetbackInfo[] = [];
  for (const x of doc.features as readonly FeatLike[]) {
    if (x.suppressed || x.type !== "fillet" || x.kind !== "setback" || !(typeof x.radius === "number" && x.radius > 0)) continue;
    const radii = uniq([x.radius, ...Object.values(x.radii ?? {}).filter((v) => typeof v === "number" && v > 0)]);
    // výchozí setback = `setback`, jinak poloměr (u nestejných poloměrů největší z hran rohu – fillet-shapes.ts)
    const dflt = typeof x.setback === "number" && x.setback > 0 ? x.setback : Math.max(...radii);
    const per = (x.setbacks ?? []).map((s) => s?.d).filter((d): d is number => typeof d === "number" && d > 0);
    out.push({ id: x.id ?? x.name, name: x.name, radii, values: uniq([dflt, ...per]) });
  }
  return out;
}

/** bez výtahu tělesa: setback tvoří záplatu rohu (není-li roven poloměru – pak je roh kulový jako u běžného zaoblení) */
export const setbackPatches = (sb: SetbackInfo) => sb.values.some((v) => v > Math.max(...sb.radii) * (1 + 1e-6));

const touch = (a: GBox, b: GBox, t: number) => [0, 1, 2].every((k) => a[0][k] <= b[1][k] + t && b[0][k] <= a[1][k] + t);
const extent = (b: GBox) => Math.max(...[0, 1, 2].map((k) => b[1][k] - b[0][k]));

/**
 * Plochy rohových přechodů zaoblení `sb` ve výtahu tělesa: plocha volného tvaru u vrcholu (obálka nejvýš 2 × (setback + R))
 * navazující aspoň na dvě plochy zaoblení s poloměrem prvku (část válce / anuloid, obálky se dotýkají).
 */
export function setbackFaces(g: Pick<PartGeom, "others" | "cyls" | "tori">, sb: SetbackInfo): GOther[] {
  const R = Math.max(...sb.radii);
  const lim = 2 * (Math.max(...sb.values) + R) + 0.05;
  const hasR = (r: number) => sb.radii.some((x) => Math.abs(x - r) <= 0.01 + 1e-4 * x);
  const rounds: GBox[] = [...g.cyls.filter((c) => hasR(c.r) && (c.sweep ?? 2 * Math.PI) < 1.5 * Math.PI && c.box).map((c) => c.box!), ...g.tori.filter((t) => hasR(t.r) && t.box).map((t) => t.box!)];
  return (g.others ?? []).filter((o) => isFreeform(o) && !!o.box && extent(o.box) <= lim && rounds.filter((b) => touch(o.box!, b, 0.05)).length >= 2);
}

/**
 * Plochy volného tvaru, které určuje tabulka nebo označení prvku (ozubení, pružina / šroubovice, modelovaný závit) – podle
 * prvků dílu (celý díl). Text pro výpis, nebo null.
 */
export function tableSource(doc: { features: readonly unknown[] }): string | null {
  const fs = (doc.features as readonly FeatLike[]).filter((f) => !f.suppressed);
  if (fs.some((f) => f.type === "ext" && typeof f.ext === "string" && f.ext.startsWith("gear.") && f.ext !== "gear.table")) return tr("tabulka ozubení");
  if (fs.some((f) => f.type === "spring" || (f.type === "ext" && typeof f.ext === "string" && isSpringExt(f.ext)))) return tr("pružina / šroubovice – tabulka pružiny");
  if (fs.some((f) => f.type === "thread" && (f.modeled || f.helix))) return tr("označení závitu");
  return null;
}

/** rozdělení ploch volného tvaru výtahu: rohové přechody setbacku (podle prvku), obecné bez určení */
export type FreeSplit = { setback: Map<string, GOther[]>; general: GOther[]; table: string | null };
export function splitFreeform(g: Pick<PartGeom, "others" | "cyls" | "tori">, doc: { features: readonly unknown[] }): FreeSplit | null {
  if (!g.others) return null;
  const setback = new Map<string, GOther[]>();
  const taken = new Set<number>();
  for (const sb of setbackFeatures(doc)) {
    const fs = setbackFaces(g, sb).filter((o) => !taken.has(o.face));
    for (const o of fs) taken.add(o.face);
    if (fs.length) setback.set(sb.id, fs);
  }
  const table = tableSource(doc);
  const general = table ? [] : g.others.filter((o) => isFreeform(o) && !taken.has(o.face));
  return { setback, general, table };
}

/**
 * MO28-49: osy, na kterých oba kraje dílu tvoří jen plochy volného tvaru (list lopatky přesahuje patu na obou stranách).
 * Kraj takové plochy určuje 3D model a měřit se od něj nedá, proto je základnou nejširší dvojice rovin dílu na té ose
 * (boky plošiny) a její střed. Bez dvou rovin osa ve výsledku není.
 */
export function freeAxes(g: Pick<PartGeom, "others" | "cyls" | "cones" | "tori" | "planes" | "bbox">, general?: readonly GOther[]): { k: 0 | 1 | 2; lo: number; hi: number }[] {
  const free = general ?? (g.others ?? []).filter(isFreeform);
  if (!free.length) return [];
  const out: { k: 0 | 1 | 2; lo: number; hi: number }[] = [];
  for (const k of [0, 1, 2] as const) {
    const t = 1e-3 * Math.max(1, g.bbox[1][k] - g.bbox[0][k]);
    const at = (b: GBox | undefined, e: 0 | 1) => !!b && (e ? b[1][k] >= g.bbox[1][k] - t : b[0][k] <= g.bbox[0][k] + t);
    // rovinný bok kolmý na osu (i přímá hrana čela lopatky má obálku až ke kraji – ta základnou není)
    const pl = g.planes.filter((p) => Math.abs(p.n[k]) > 1 - 1e-6).map((p) => p.c[k]);
    const solid = (e: 0 | 1) => pl.some((c) => Math.abs(c - g.bbox[e][k]) <= t) || [...g.cyls, ...g.cones, ...g.tori, ...(g.others ?? []).filter((o) => !isFreeform(o))].some((x) => at(x.box, e));
    // obálka volné plochy je jen z hran (vypouklina uprostřed přes ně přesahuje) → kraj je volný, když ho netvoří jiná plocha
    if (solid(0) || solid(1)) continue;
    const lo = Math.min(...pl);
    const hi = Math.max(...pl);
    if (pl.length >= 2 && hi - lo > t) out.push({ k, lo, hi });
  }
  return out;
}

/* ───────────────────────── texty listu ───────────────────────── */

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const NUM = "(\\d+(?:[.,]\\d+)?)";

/** hodnoty setbacku uvedené na listu („setback 6“, „12× R3, setback 6“, „Setback: 6 mm“; i „setback 6 / 8“) */
export function sheetSetbackValues(texts: readonly string[]): number[] {
  const out: number[] = [];
  for (const t of texts) {
    for (const m of fold(t).matchAll(new RegExp(`setback\\s*[:=]?\\s*${NUM}((?:\\s*/\\s*${NUM}|\\s+(?:a|and|und)\\s+${NUM})*)`, "g"))) {
      out.push(Number(m[1].replace(",", ".")));
      for (const x of (m[2] ?? "").matchAll(new RegExp(NUM, "g"))) out.push(Number(x[1].replace(",", ".")));
    }
  }
  return out;
}

/** poznámka „tvar dle 3D modelu“ (cs / en / de) – tvar ploch volného tvaru určuje 3D model, který jde s výkresem */
export function shapeByModelNoted(texts: readonly string[]): boolean {
  // vlna 25 (A15): mezi podstatným jménem a předložkou smí být až dvě slova („Tvar lopatek dle 3D modelu“, „shape of blades per…“)
  const re = /(?:tvar|tvary|plochy)(?:\s+[^\s\d]+){0,2}?\s+(?:dle|podle|viz)\s+3\s*d\s*-?\s*model|shape[s]?(?:\s+[^\s\d]+){0,2}?\s+(?:per|as per|according to|from|see)\s+(?:the\s+)?3\s*d\s*-?\s*model|form(?:en)?(?:\s+[^\s\d]+){0,2}?\s+(?:nach|gemass|gemaess|laut|siehe)\s+(?:dem\s+)?3\s*d\s*-?\s*modell/;
  return texts.some((t) => re.test(fold(t)));
}

/** texty listu pro položky splněné textem: kóty (předpona, text, přípona), popisy, poznámky, texty a vykreslené texty listu */
export function sheetTextsOf(anns: readonly { type: string }[], rendered: readonly { s: string }[] = []): string[] {
  const out: string[] = [];
  for (const a of anns as readonly { type: string; prefix?: string; suffix?: string; text?: string; lines?: string[] }[]) {
    if (a.type === "dim") out.push([a.prefix, a.text, a.suffix].filter(Boolean).join(" "));
    else if (a.type === "callout") out.push(...(a.lines ?? []));
    else if ((a.type === "note" || a.type === "text") && typeof a.text === "string") out.push(a.text);
  }
  out.push(...rendered.map((t) => t.s));
  return out.filter((s) => !!s && s.trim().length > 0);
}

/**
 * poznámky nad razítkem všech listů dokumentu (`meta.note`, volné poznámky a texty) – volný text smí být jen na hlavním
 * listu (R5), poznámka „tvar dle 3D modelu“ / „setback 6“ platí pro celý výkres dílu
 */
export function docNoteTexts(doc: { drawings?: readonly { meta?: unknown; annotations: readonly { type: string }[] }[] }): string[] {
  const out: string[] = [];
  for (const s of doc.drawings ?? []) {
    const note = (s.meta as { note?: unknown } | undefined)?.note;
    if (typeof note === "string" && note.trim()) out.push(note);
    for (const a of s.annotations as readonly { type: string; text?: unknown }[]) if ((a.type === "note" || a.type === "text") && typeof a.text === "string" && a.text.trim()) out.push(a.text);
  }
  return out;
}

const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString().replace(".", ",");
/** text hodnoty setbacku na listu („setback 6“, „setback 6 / 8“) */
export const setbackText = (sb: Pick<SetbackInfo, "values">) => `setback ${sb.values.map(fmt).join(" / ")}`;
/** popisek položky R8 („setback 6 (rohové přechody R3)“) */
export const setbackLabel = (sb: Pick<SetbackInfo, "values" | "radii">) => tr("{0} (rohové přechody {1})", setbackText(sb), sb.radii.map((r) => `R${fmt(r)}`).join(", "));
