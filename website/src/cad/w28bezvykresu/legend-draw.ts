/**
 * Legenda barev viditelná přímo v prostoru souboru STEP (BD28-19, zadání majitele 30. 12. 2026: „legenda někde v tom STEPu, hlavně
 * žádné další papíry“). Popisek je kreslený lomenými čarami podle doporučeného postupu MBx-IF (PMI Polyline Presentation):
 * ANNOTATION_CURVE_OCCURRENCE v ANNOTATION_PLANE a DRAUGHTING_MODEL. Není to těleso – rozměr, hmotnost ani obrábění dílu nemění.
 */
import { closeIndex, contextUnitMm, indexStep } from "../formats/step-tree";
import { fileFaces, lengthUnit } from "./pmi-file";
import { stepText } from "./legend-step";
import { strokeText } from "./stroke-font";

export type DrawRow = { color: string; label: string; n: number };
export type Box3 = readonly [readonly [number, number, number], readonly [number, number, number]];
type P2 = [number, number];
type Ink = { color: string; lines: P2[][] };
export const LEGEND_NAME = "MCAD legend";
const INK = "#1d2530";

/** čáry legendy v rovině (počátek vlevo nahoře, y nahoru); `h` = výška písma */
export function legendInk(title: string, rows: readonly DrawRow[], general: string, h: number): { ink: Ink[]; w: number; height: number } {
  const step = h * 1.9;
  const black: P2[][] = [];
  const ink: Ink[] = [];
  let w = 0;
  const write = (s: string, x: number, y: number) => {
    const t = strokeText(s, x, y, h);
    black.push(...t.lines);
    w = Math.max(w, x + t.width);
  };
  let y = -h;
  write(title, 0, y);
  for (const r of rows) {
    y -= step;
    // vzorek barvy: rámeček vyplněný hustou lomenou čarou – čáry kreslí každý prohlížeč, výplně ne
    const [a, n] = [h * 1.6, 12];
    const zig: P2[] = [];
    for (let i = 0; i <= n; i++) zig.push(...((i % 2 ? [[a, y + (h * i) / n], [0, y + (h * i) / n]] : [[0, y + (h * i) / n], [a, y + (h * i) / n]]) as P2[]));
    ink.push({ color: r.color, lines: [zig] });
    write(`${r.label} · ${r.n}×`, h * 2.4, y);
  }
  if (general) write(general, 0, (y -= step));
  return { ink: [{ color: INK, lines: black }, ...ink], w, height: -y + h * 0.4 };
}

const latin1 = (b: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};
const real = (v: number): string => {
  const s = String(Math.round(v * 1e3) / 1e3 || 0);
  return s.includes(".") ? s : `${s}.`;
};

/** připojí popisek vedle dílu; soubor bez jediného výrobku, v jiné jednotce nebo se starou legendou zůstane beze změny */
export function drawStepLegend(bytes: Uint8Array, box: Box3, title: string, rows: readonly DrawRow[], general: string): Uint8Array {
  if (!rows.length) return bytes;
  const ix = indexStep(bytes);
  try {
    const f0 = fileFaces(ix)[0];
    if (!f0 || f0.rep < 0 || f0.pds < 0 || lengthUnit(ix, f0.ctx) < 0 || Math.abs(contextUnitMm(ix, f0.ctx) - 1) > 1e-9) return bytes;
    const [lo, hi] = box;
    const size = [0, 1, 2].map((i) => hi[i] - lo[i]);
    const h = Math.max(1, Math.min(60, Math.hypot(...size) / 38));
    const { ink } = legendInk(title, rows, general, h);
    // svislá rovina v ose dílu, vpravo vedle něj, horní hrana v úrovni nejvyššího místa: čte se zepředu i v šikmém pohledu
    const at = [hi[0] + 3 * h, (lo[1] + hi[1]) / 2, hi[2]];
    const from = Math.max(0, bytes.length - 0x8000); // konec oddílu DATA je na konci souboru
    const tail = latin1(bytes.subarray(from)).lastIndexOf("ENDSEC;");
    if (tail < 0) return bytes;
    const end = from + tail;
    let id = ix.maxId;
    const out: string[] = [];
    const add = (body: string) => (out.push(`#${++id} = ${body};\n`), `#${id}`);
    const pts = new Map<string, string>();
    const point = ([x, y]: P2) => {
      const k = `${real(at[0] + x)},${real(at[1])},${real(at[2] + y)}`;
      return pts.get(k) ?? (pts.set(k, add(`CARTESIAN_POINT('',(${k}))`)), pts.get(k)!);
    };
    const font = add("DRAUGHTING_PRE_DEFINED_CURVE_FONT('continuous')");
    const styleOf = (hex: string) => {
      const c = [1, 3, 5].map((i) => real6(parseInt(hex.slice(i, i + 2), 16) / 255)).join(",");
      return add(`PRESENTATION_STYLE_ASSIGNMENT((${add(`CURVE_STYLE('',${font},POSITIVE_LENGTH_MEASURE(${real(Math.max(0.13, h / 12))}),${add(`COLOUR_RGB('',${c})`)})`)}))`);
    };
    const occ = ink.map((g) => add(`ANNOTATION_CURVE_OCCURRENCE('${LEGEND_NAME}',(${styleOf(g.color)}),${add(`GEOMETRIC_CURVE_SET('${LEGEND_NAME}',(${g.lines.map((l) => add(`POLYLINE('',(${l.map(point).join(",")}))`)).join(",")}))`)})`));
    const axis = add(`AXIS2_PLACEMENT_3D('',${add(`CARTESIAN_POINT('',(${at.map(real).join(",")}))`)},${add("DIRECTION('',(0.,-1.,0.))")},${add("DIRECTION('',(1.,0.,0.))")})`);
    const plane = add(`ANNOTATION_PLANE('${LEGEND_NAME}',(${styleOf(INK)}),${add(`PLANE('',${axis})`)},(${occ.join(",")}))`);
    const model = add(`DRAUGHTING_MODEL('${LEGEND_NAME}',(${[...occ, plane].join(",")}),#${f0.ctx})`);
    // vazba popisku na díl jde jen přes SHAPE_ASPECT: s MECHANICAL_DESIGN_AND_DRAUGHTING_RELATIONSHIP načte OCCT (i FreeCAD) díl dvakrát
    const aspect = add(`SHAPE_ASPECT('${LEGEND_NAME}','${stepText(title)}',#${f0.pds},.F.)`);
    for (const o of occ) add(`DRAUGHTING_MODEL_ITEM_ASSOCIATION('','',${aspect},${model},${o})`);
    const extra = new TextEncoder().encode(out.join(""));
    const res = new Uint8Array(bytes.length + extra.length);
    res.set(bytes.subarray(0, end));
    res.set(extra, end);
    res.set(bytes.subarray(end), end + extra.length);
    return res;
  } finally {
    closeIndex(ix);
  }
}
const real6 = (v: number): string => {
  const s = String(Math.round(v * 1e6) / 1e6);
  return s.includes(".") ? s : `${s}.`;
};
