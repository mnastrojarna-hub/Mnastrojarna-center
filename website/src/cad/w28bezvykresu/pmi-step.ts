/**
 * Tolerance strojově čitelně do STEP AP242 (BD28-06). Jádro je zapsat neumí, proto se k hotovému souboru připojí entity podle
 * doporučených postupů MBx-IF (PMI Representation and Presentation 4.1, User Defined Attributes 1.8): prvek SHAPE_ASPECT je
 * navázaný na ADVANCED_FACE, na něm visí rozměr s uložením / úchylkou, geometrická tolerance se soustavou základen, základna.
 * Drsnost sémantický tvar v těch postupech nemá – jde jako vlastnost plochy s jednotkou; závit a poznámky jako text na ploše.
 * Geometrie se nepřepisuje, změní se jen hlavička (schéma AP242).
 */
import { closeIndex, contextUnitMm, indexStep, parseBody, refsOf, stmtRange, typeOf } from "../formats/step-tree";
import { stepText } from "./legend-step";
import { fileFaces, lengthUnit } from "./pmi-file";
import { GTOL_ENTITY, type PmiDatumRef, type PmiItem, type PmiPlan, type PmiRange } from "./pmi-plan";

const latin1 = (b: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};
const bytesOf = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
const real = (v: number): string => {
  const s = String(Math.round(v * 1e6) / 1e6 || 0);
  return /e/i.test(s) ? s.replace(/^(\d+)e/i, "$1.E").toUpperCase() : s.includes(".") ? s : `${s}.`;
};
const MOD = { M: ".MAXIMUM_MATERIAL_REQUIREMENT.", L: ".LEAST_MATERIAL_REQUIREMENT.", CZ: ".COMMON_ZONE." };
export const AP242_SCHEMA = "AP242_MANAGED_MODEL_BASED_3D_ENGINEERING_MIM_LF { 1 0 10303 442 1 1 4 }";
const PRACTICES = ["CAx-IF Rec.Pracs.---Representation and Presentation of Product Manufacturing Information (PMI)---4.1---2024-06-20", "CAx-IF Rec.Pracs.---User Defined Attributes---1.8---2021-02-18"];

/** připojí údaje; `n` = počet ploch modelu. Soubor, jehož plochy modelu neodpovídají, zůstane beze změny (`written` 0) */
export function addPmi(bytes: Uint8Array, plan: PmiPlan, n: number): { bytes: Uint8Array; written: number } {
  if (!plan.groups.length && !plan.part.length) return { bytes, written: 0 };
  const ix = indexStep(bytes);
  try {
    const faces = fileFaces(ix);
    const f0 = faces[0];
    const mm = f0 ? lengthUnit(ix, f0.ctx) : -1;
    const apd = ix.byType.get("APPLICATION_PROTOCOL_DEFINITION")?.[0] ?? findApd(ix);
    if (faces.length !== n || faces.some((f) => f.rep < 0 || f.pds < 0) || mm < 0 || Math.abs(contextUnitMm(ix, f0.ctx) - 1) > 1e-9 || !apd) return { bytes, written: 0 };

    let id = ix.maxId;
    let written = 0;
    const out: string[] = [];
    const add = (body: string) => (out.push(`#${++id} = ${body};\n`), `#${id}`);
    const len = (v: number) => add(`LENGTH_MEASURE_WITH_UNIT(LENGTH_MEASURE(${real(v)}),#${mm})`);

    // prvky tvaru: jeden na skupinu ploch, plocha se základnou je rovnou DATUM_FEATURE
    const datums = new Map<string, string>();
    const aspect = new Map<number, string>();
    const feature = (l: readonly number[], label?: string): string => {
      const had = aspect.get(l[0]);
      if (had) return had;
      const at = faces[l[0]];
      const name = l.map((i) => `F${i + 1}`).join("+");
      const sa = add(`${label ? "DATUM_FEATURE" : "SHAPE_ASPECT"}('${name}','',#${at.pds},.T.)`);
      add(`ID_ATTRIBUTE('${name}',${sa})`);
      if (l.length === 1) add(`GEOMETRIC_ITEM_SPECIFIC_USAGE('','',${sa},#${at.rep},#${at.id})`);
      else add(`ITEM_IDENTIFIED_REPRESENTATION_USAGE('','',${sa},#${at.rep},SET_REPRESENTATION_ITEM((${l.map((i) => `#${faces[i].id}`).join(",")})))`);
      l.forEach((i) => aspect.set(i, sa));
      if (label) {
        const d = add(`DATUM('${label}','',#${at.pds},.F.,'${label}')`);
        add(`ID_ATTRIBUTE('datum ${label}',${d})`);
        add(`SHAPE_ASPECT_RELATIONSHIP('','',${sa},${d})`);
        datums.set(label, d);
      }
      return sa;
    };
    const labelOf = (items: readonly PmiItem[]) => items.find((x): x is Extract<PmiItem, { t: "datum" }> => x.t === "datum")?.label;
    for (const g of plan.groups) feature(g.faces, labelOf(g.items));

    const systems = new Map<string, string>();
    const systemOf = (refs: readonly PmiDatumRef[]): string => {
      const key = JSON.stringify(refs);
      const had = systems.get(key);
      if (had) return had;
      const pds = f0.pds;
      const mods = (m?: "M" | "L") => (m ? `(SIMPLE_DATUM_REFERENCE_MODIFIER(${MOD[m]}))` : "$");
      const cells = refs.map((r) => {
        if (r.length === 1) return add(`DATUM_REFERENCE_COMPARTMENT('','',#${pds},.F.,${datums.get(r[0].l)},${mods(r[0].m)})`);
        const el = r.map((x) => add(`DATUM_REFERENCE_ELEMENT('','',#${pds},.F.,${datums.get(x.l)},${mods(x.m)})`));
        return add(`DATUM_REFERENCE_COMPARTMENT('','',#${pds},.F.,COMMON_DATUM_LIST((${el.join(",")})),$)`);
      });
      const s = add(`DATUM_SYSTEM('${refs.map((r) => r.map((x) => x.l).join("-")).join("|")}','',#${pds},.F.,(${cells.join(",")}))`);
      systems.set(key, s);
      return s;
    };
    const dimension = (dim: string, nominal: number, range: PmiRange, positive: boolean) => {
      const item = add(`(LENGTH_MEASURE_WITH_UNIT() MEASURE_REPRESENTATION_ITEM() MEASURE_WITH_UNIT(${positive ? "POSITIVE_LENGTH_MEASURE" : "LENGTH_MEASURE"}(${real(nominal)}),#${mm}) REPRESENTATION_ITEM('nominal value'))`);
      add(`DIMENSIONAL_CHARACTERISTIC_REPRESENTATION(${dim},${add(`SHAPE_DIMENSION_REPRESENTATION('',(${item}),#${f0.ctx})`)})`);
      const r = "fit" in range ? add(`LIMITS_AND_FITS('${range.fit.letter}','${range.fit.hole ? "hole" : "shaft"}','${range.fit.grade}','')`) : add(`TOLERANCE_VALUE(${len(range.lower)},${len(range.upper)})`);
      add(`PLUS_MINUS_TOLERANCE(${r},${dim})`);
    };
    const props = new Map<string, string>();
    const property = (name: string, target: string, items: string[]) => {
      let gp = props.get(name);
      if (!gp) props.set(name, (gp = add(`GENERAL_PROPERTY('','${name}',$)`)));
      const pd = add(`PROPERTY_DEFINITION('${name}','user defined attribute',${target})`);
      add(`GENERAL_PROPERTY_ASSOCIATION('','',${gp},${pd})`);
      add(`PROPERTY_DEFINITION_REPRESENTATION(${pd},${add(`REPRESENTATION('${name}',(${items.join(",")}),#${f0.ctx})`)})`);
    };
    let micron = "";
    const texts = new Map<string, string[]>();
    const write = (sa: string, x: PmiItem) => {
      written++;
      switch (x.t) {
        case "datum":
          return; // zapsaná s prvkem
        case "size":
          return dimension(add(`DIMENSIONAL_SIZE(${sa},'diameter')`), x.nominal, x.range, true);
        case "dist":
          return dimension(add(`DIMENSIONAL_LOCATION('linear distance','',${feature(x.from)},${sa})`), x.nominal, x.range, true);
        case "gtol": {
          const e = GTOL_ENTITY[x.sym].e;
          const mag = len(x.value);
          const ds = x.datums.length ? systemOf(x.datums) : "";
          let t: string;
          if (x.mod || (ds && !GTOL_ENTITY[x.sym].datum)) {
            const parts = [`GEOMETRIC_TOLERANCE('','',${mag},${sa})`, ds ? `GEOMETRIC_TOLERANCE_WITH_DATUM_REFERENCE((${ds}))` : "", x.mod ? `GEOMETRIC_TOLERANCE_WITH_MODIFIERS((${MOD[x.mod]}))` : "", `${e}()`].filter(Boolean);
            // části komplexní entity musí být podle abecedy (ISO 10303-21)
            t = add(`(${parts.sort((a, b) => (a.split("(")[0] < b.split("(")[0] ? -1 : 1)).join(" ")})`);
          } else t = add(`${e}('','',${mag},${sa}${ds ? `,(${ds})` : ""})`);
          if (x.dia) add(`TOLERANCE_ZONE('','',#${f0.pds},.F.,(${t}),${add("TOLERANCE_ZONE_FORM('cylindrical or circular')")})`);
          return;
        }
        case "ra":
          micron ||= add("(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MICRO.,.METRE.))");
          return property("surface roughness", sa, [add(`MEASURE_REPRESENTATION_ITEM('${x.param}',LENGTH_MEASURE(${real(x.value)}),${micron})`)]);
        case "text":
          texts.set(sa, [...(texts.get(sa) ?? []), add(`DESCRIPTIVE_REPRESENTATION_ITEM('${x.name}','${stepText(x.value)}')`)]);
      }
    };
    for (const g of plan.groups) for (const x of g.items) write(aspect.get(g.faces[0])!, x);
    for (const x of plan.part) write(`#${f0.pds}`, x);
    // každý text vlastní vlastnost: doporučený postup čeká v reprezentaci jednu hodnotu
    for (const [target, l] of texts) for (const x of l) property("semantic text", target, [x]);

    return { bytes: withHead(bytes, ix, apd, out.join("")), written };
  } finally {
    closeIndex(ix);
  }
}

type Ix = ReturnType<typeof indexStep>;
function findApd(ix: Ix): number | undefined {
  for (let i = 1; i <= Math.min(ix.maxId, 200); i++) if (typeOf(ix, i) === "APPLICATION_PROTOCOL_DEFINITION") return i;
  return undefined;
}
/** schéma AP242 do hlavičky a protokolu, nové entity na konec oddílu DATA */
function withHead(bytes: Uint8Array, ix: Ix, apd: number, extra: string): Uint8Array {
  const ctx = refsOf(ix, apd)[0];
  const subs = [
    { at: stmtRange(ix, apd), t: `#${apd} = APPLICATION_PROTOCOL_DEFINITION('international standard','ap242_managed_model_based_3d_engineering',2014,#${ctx})` },
    ...(ctx && typeOf(ix, ctx) === "APPLICATION_CONTEXT" && parseBody(ix, ctx).length === 1 ? [{ at: stmtRange(ix, ctx), t: `#${ctx} = APPLICATION_CONTEXT('managed model based 3d engineering')` }] : []),
  ].sort((a, b) => a.at[0] - b.at[0]);
  const dataAt = latin1(bytes.subarray(0, Math.min(bytes.length, 1 << 16))).search(/\bDATA\s*;/);
  const headText = latin1(bytes.subarray(0, dataAt));
  const head = headText
    .replace(/FILE_SCHEMA\s*\(\s*\(\s*'(?:[^']|'')*'\s*\)\s*\)/, `FILE_SCHEMA(('${AP242_SCHEMA}'))`)
    .replace(/(FILE_DESCRIPTION\s*\(\s*\((?:\s*'(?:[^']|'')*'\s*,?)*)\)/, (_m, a: string) => `${a},${PRACTICES.map((p) => `\n'${p}'`).join(",")})`);
  const parts: Uint8Array[] = [bytesOf(head)];
  let from = dataAt;
  for (const s of subs) {
    parts.push(bytes.subarray(from, s.at[0]), bytesOf(s.t));
    from = s.at[1];
    // rozsah příkazu může i nemusí mít středník – zapsaný příkaz ho dostane právě jednou
    if (bytes[s.at[1] - 1] === 59) parts.push(bytesOf(";"));
  }
  let end = bytes.length;
  for (let i = bytes.length - 7; i > from; i--)
    if (latin1(bytes.subarray(i, i + 7)) === "ENDSEC;") {
      end = i;
      break;
    }
  parts.push(bytes.subarray(from, end), bytesOf(extra), bytes.subarray(end));
  const res = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let to = 0;
  for (const p of parts) {
    res.set(p, to);
    to += p.length;
  }
  return res;
}
