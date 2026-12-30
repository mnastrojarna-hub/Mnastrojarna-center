/**
 * Legenda barev v souboru STEP: každý použitý význam jako vlastnost výrobku (user defined attribute podle doporučení CAx-IF –
 * GENERAL_PROPERTY + PROPERTY_DEFINITION + DESCRIPTIVE_REPRESENTATION_ITEM). Kdo čte jen barvy, vlastnosti přeskočí; název
 * barvy (COLOUR_RGB) nese týž význam. Text je v ASCII, znaky s háčkem podle ISO 10303-21 (\X2\).
 */
import { closeIndex, indexStep, typeOf } from "../formats/step-tree";

export type StepLegendRow = { color: string; label: string; n: number };
const PROP = "MCAD colour legend";

export const stepText = (s: string): string =>
  s.replace(/'/g, "''").replace(/\\/g, "\\\\").replace(/[^\x20-\x7e]+/g, (m) => `\\X2\\${[...Array(m.length).keys()].map((i) => m.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")).join("")}\\X0\\`);
const unStep = (s: string): string => s.replace(/\\X2\\([0-9A-F]+)\\X0\\/g, (_m, h: string) => String.fromCharCode(...(h.match(/.{4}/g) ?? []).map((x) => parseInt(x, 16)))).replace(/\\\\/g, "\\").replace(/''/g, "'");
const latin1 = (b: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};

/** připojí legendu; soubor bez výrobku nebo kontextu zůstane beze změny */
export function addStepLegend(bytes: Uint8Array, title: string, rows: readonly StepLegendRow[]): Uint8Array {
  if (!rows.length) return bytes;
  const ix = indexStep(bytes);
  try {
    const pd = ix.byType.get("PRODUCT_DEFINITION")?.[0];
    if (pd === undefined) return bytes;
    const text = latin1(bytes);
    const ctx = /#(\d+)\s*=\s*\(\s*GEOMETRIC_REPRESENTATION_CONTEXT/.exec(text)?.[1];
    const end = text.lastIndexOf("ENDSEC;");
    if (!ctx || end < 0 || !typeOf(ix, pd)) return bytes;
    let id = ix.maxId;
    const out: string[] = [];
    const add = (body: string) => (out.push(`#${++id} = ${body};\n`), id);
    const gp = add(`GENERAL_PROPERTY('','${PROP}','${stepText(title)}')`);
    const def = add(`PROPERTY_DEFINITION('${PROP}','${stepText(title)}',#${pd})`);
    add(`GENERAL_PROPERTY_ASSOCIATION('user defined attribute','',#${gp},#${def})`);
    const items = rows.map((r) => add(`DESCRIPTIVE_REPRESENTATION_ITEM('${r.color}','${stepText(`${r.label} | ${r.n}`)}')`));
    const rep = add(`REPRESENTATION('${PROP}',(${items.map((i) => `#${i}`).join(",")}),#${ctx})`);
    add(`PROPERTY_DEFINITION_REPRESENTATION(#${def},#${rep})`);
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

/** legenda ze souboru (prázdné = soubor ji nenese) */
export function readStepLegend(bytes: Uint8Array): StepLegendRow[] {
  const text = latin1(bytes);
  if (!text.includes(`GENERAL_PROPERTY('','${PROP}'`)) return [];
  return [...text.matchAll(/DESCRIPTIVE_REPRESENTATION_ITEM\s*\(\s*'(#[0-9a-f]{6})'\s*,\s*'((?:[^']|'')*) \| (\d+)'\s*\)/g)].map((m) => ({ color: m[1], label: unStep(m[2]), n: Number(m[3]) }));
}
