/**
 * Vzhled kót listu (firemní kótovací styl): výška písma, zakončení kótovací čáry, vynášecí čáry, tloušťka, desetinná místa a
 * oddělovač. List si nese vlastní hodnoty (`DrawingOptions.dimLook`, jen odlišné od výchozích), pojmenované styly jsou
 * v Nastavení (`dimLooks`, výchozí pro nové listy `dimLookDefault`) a jdou uložit / načíst jako soubor.
 *
 * Kreslení je synchronní: `makeDrawing` a `annotationGeometry` nastaví styl listu, který právě kreslí (`setDimLook`), a kóty,
 * rozmístění i kontrola překryvů čtou tytéž hodnoty (`dimLook()`), takže se řídí skutečnou velikostí písma na listu.
 */
import { cadLocale, tr } from "../i18n";
import type { Poly } from "../drawing";
import type { Vec2 } from "../types";

export type DimArrow = "filled" | "open" | "slash" | "dot";
export type DimLook = {
  /** název uloženého stylu, podle kterého list vznikl */
  name?: string;
  /** velikost písma [mm listu]; výška číslic je 0,72 násobek (výchozí 3,5 → 2,5 mm) */
  text?: number;
  /** zakončení délkových a úhlových kót; poloměr, průměr a odkazy mají u čárky a tečky vždy šipku (ISO 129-1) */
  arrow?: DimArrow;
  /** délka šipky / čárky [mm] */
  size?: number;
  /** mezera vynášecí čáry od obrysu a její přesah za kótovací čáru [mm] */
  gap?: number;
  over?: number;
  /** tloušťka kótovacích a vynášecích čar [mm] */
  width?: number;
  /** desetinná místa délek; `zeros` = vždy právě tolik (25,00) */
  dec?: number;
  zeros?: boolean;
  sep?: "," | ".";
};
export type DimLookRec = { name: string; look: DimLook };

export const DIM_LOOK_DEFAULT = { text: 3.5, arrow: "filled" as DimArrow, size: 3, gap: 1, over: 1.5, width: 0.25, dec: 3 };
/** meze číselných polí (klik i text) */
export const DIM_LOOK_RANGE: Record<"text" | "size" | "gap" | "over" | "width" | "dec", [number, number]> = { text: [1.8, 10], size: [1, 8], gap: [0, 5], over: [0, 8], width: [0.13, 0.7], dec: [0, 4] };
const ARROWS: DimArrow[] = ["filled", "open", "slash", "dot"];

/** ověří a zjednoduší styl (výchozí hodnoty se neukládají); neplatná hodnota = chyba s mezemi */
export function cleanDimLook(x: DimLook): DimLook | undefined {
  const out: DimLook = {};
  for (const k of ["text", "size", "gap", "over", "width", "dec"] as const) {
    const v = x[k];
    if (v == null) continue;
    const [lo, hi] = DIM_LOOK_RANGE[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi || (k === "dec" && !Number.isInteger(v))) throw new Error(tr("styl kót: {0} je číslo {1} až {2} – zadáno {3}", lookFieldName(k), String(lo), String(hi), String(v)));
    if (v !== DIM_LOOK_DEFAULT[k] || (k === "dec" && x.zeros)) out[k] = v;
  }
  if (x.arrow != null) {
    if (!ARROWS.includes(x.arrow)) throw new Error(tr("styl kót: šipka je plná, otevřená, čárka nebo tečka"));
    if (x.arrow !== "filled") out.arrow = x.arrow;
  }
  if (x.zeros && x.dec != null) out.zeros = true;
  if (x.sep != null) {
    if (x.sep !== "," && x.sep !== ".") throw new Error(tr("styl kót: oddělovač je čárka nebo tečka"));
    out.sep = x.sep;
  }
  const name = typeof x.name === "string" ? x.name.trim() : "";
  if (name) out.name = name;
  return Object.keys(out).length ? out : undefined;
}

export const lookFieldName = (k: keyof typeof DIM_LOOK_RANGE): string =>
  ({ text: tr("velikost písma"), size: tr("velikost šipky"), gap: tr("mezera vynášecí čáry"), over: tr("přesah vynášecí čáry"), width: tr("tloušťka čáry"), dec: tr("počet desetinných míst") })[k];
export const arrowName = (a: DimArrow | undefined): string => ({ filled: tr("plná šipka"), open: tr("otevřená šipka"), slash: tr("šikmá čárka"), dot: tr("tečka") })[a ?? "filled"];

const nf = (n: number) => n.toLocaleString(cadLocale(), { maximumFractionDigits: 3, useGrouping: false });
/** popis stylu jedním řádkem */
export function dimLookText(l: DimLook | null | undefined): string {
  const d = { ...DIM_LOOK_DEFAULT, ...(l ?? {}) };
  return [
    ...(l?.name ? [`„${l.name}“`] : []),
    tr("písmo {0}", nf(d.text)),
    `${arrowName(d.arrow)} ${nf(d.size)}`,
    tr("vynášecí čára mezera {0}, přesah {1}", nf(d.gap), nf(d.over)),
    tr("čára {0}", nf(d.width)),
    l?.zeros ? tr("vždy {0} desetinných míst", d.dec) : tr("nejvýš {0} desetinných míst", d.dec),
    ...(l?.sep ? [l.sep === "," ? tr("desetinná čárka") : tr("desetinná tečka")] : []),
  ].join(" · ");
}

// ---------------------------------------------------------------- styl právě kresleného listu

let cur: DimLook = {};
export function setDimLook(l: DimLook | null | undefined): void {
  cur = l ?? {};
}
export const dimLook = (): DimLook => cur;
/** velikost písma kót na listu [mm] */
export const dimTextSize = (): number => cur.text ?? DIM_LOOK_DEFAULT.text;
/** délka šipky [mm] */
export const dimArrowSize = (): number => cur.size ?? DIM_LOOK_DEFAULT.size;

/** hodnota kóty podle stylu; `places` = pevný počet míst zadaný u jedné kóty (má přednost), `digits` = nejvýš tolik míst bez stylu */
export function dimNumber(value: number, places: number | undefined, digits: number, angle = false): string {
  const fixed = places ?? (!angle && cur.zeros ? cur.dec : undefined);
  const max = fixed ?? (angle ? digits : (cur.dec ?? digits));
  const v = Math.round(value * 10 ** max) / 10 ** max || 0;
  return withSep(numFormat(cadLocale(), fixed ?? 0, max).format(v));
}
/** formátovač čísel se zakládá jednou (MO28-26: rozmístění kót píše hodnoty statisíckrát, založení je stokrát dražší než zápis) */
const formats = new Map<string, Intl.NumberFormat>();
function numFormat(locale: string, min: number, max: number): Intl.NumberFormat {
  const k = `${locale}|${min}|${max}`;
  let f = formats.get(k);
  if (!f) formats.set(k, (f = new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: max, useGrouping: false })));
  return f;
}
/** desetinný oddělovač stylu v textu kóty (hodnota, tolerance, stoupání závitu) */
export const withSep = (s: string): string => (cur.sep ? s.replace(/(\d)[.,](?=\d)/g, `$1${cur.sep}`) : s);

/** zakončení kótovací čáry v bodě `tip`; `dir` = kam šipka míří, `linear` = délková / úhlová kóta (jinak vždy šipka), `half` = půlšířka šipky */
export function dimEnd(polys: Poly[], tip: Vec2, dir: Vec2, linear: boolean, half = 0.8): void {
  const l = dimArrowSize();
  const w = (half * l) / 3;
  const d = Math.hypot(dir[0], dir[1]) || 1;
  const [ux, uy] = [dir[0] / d, dir[1] / d];
  const kind = !linear && (cur.arrow === "slash" || cur.arrow === "dot") ? "filled" : (cur.arrow ?? "filled");
  const a: Vec2 = [tip[0] - ux * l - uy * w, tip[1] - uy * l + ux * w];
  const b: Vec2 = [tip[0] - ux * l + uy * w, tip[1] - uy * l - ux * w];
  if (kind === "filled") polys.push({ layer: "dim", fill: true, pts: [tip, a, b, tip] });
  else if (kind === "open") polys.push({ layer: "dim", pts: [a, tip, b], ...lineWidth() });
  else if (kind === "slash") {
    // šikmá čárka 45° ke kótovací čáře, středem v bodě (ISO 129-1)
    const [x, y] = [((ux - uy) * l) / 2 / Math.SQRT2, ((uy + ux) * l) / 2 / Math.SQRT2];
    polys.push({ layer: "dim", width: 0.35, pts: [[tip[0] - x, tip[1] - y], [tip[0] + x, tip[1] + y]] });
  } else {
    const r = l / 6;
    polys.push({ layer: "dim", fill: true, pts: Array.from({ length: 13 }, (_, i): Vec2 => [tip[0] + r * Math.cos((i * Math.PI) / 6), tip[1] + r * Math.sin((i * Math.PI) / 6)]) });
  }
}
/** část otisku rozmístění Chytrých kót: hodnoty stylu, které mění místo kót (jiné písmo = kóty se rozestaví znovu) */
export const lookLayoutTag = (): string => {
  const v = [cur.text, cur.size, cur.gap, cur.over, cur.dec, cur.zeros ? 1 : undefined];
  return v.some((x) => x != null) ? `#k${v.map((x) => x ?? "").join(",")}` : "";
};
/** tloušťka kótovacích čar, je-li jiná než výchozí hladiny */
export const lineWidth = (): { width?: number } => (cur.width != null ? { width: cur.width } : {});

// ---------------------------------------------------------------- uložené styly (Nastavení) a soubor

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
export const sameLook = (a: string, b: string) => fold(a) === fold(b);
export const upsertLook = (list: DimLookRec[] | undefined, rec: DimLookRec): DimLookRec[] => [...(list ?? []).filter((x) => !sameLook(x.name, rec.name)), rec];
/** stejný vzhled bez ohledu na název */
export const lookKey = (l: DimLook | null | undefined): string => {
  const { name: _n, ...rest } = cleanDimLook(l ?? {}) ?? {};
  void _n;
  return JSON.stringify(Object.entries(rest).sort(([a], [b]) => a.localeCompare(b)));
};

const APP = "mcad-dim-style";
const OLD_APP = "mncad-dim-style"; // soubory z doby před přejmenováním programu
export const dimLookFile = (rec: DimLookRec): { name: string; text: string } => ({
  name: `${fold(rec.name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "styl-kot"}.kotstyl.json`,
  text: JSON.stringify({ app: APP, version: 1, name: rec.name, look: rec.look }, null, 2),
});
/** styl ze souboru; cizí nebo poškozený soubor = chyba, nic se nezmění */
export function readDimLookFile(text: string, file = ""): DimLookRec {
  let j: { app?: unknown; name?: unknown; look?: unknown };
  try {
    j = JSON.parse(text) as typeof j;
  } catch {
    throw new Error(tr("styl kót „{0}“: soubor není platný JSON", file));
  }
  if (!j || (j.app !== APP && j.app !== OLD_APP) || typeof j.name !== "string" || !j.name.trim() || !j.look || typeof j.look !== "object") throw new Error(tr("„{0}“ není soubor stylu kót MCADu", file));
  const { name: _n, ...look } = cleanDimLook(j.look as DimLook) ?? {};
  void _n;
  return { name: j.name.trim(), look };
}
