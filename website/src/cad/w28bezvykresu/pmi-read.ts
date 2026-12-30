/**
 * Zpětné čtení tolerancí ze STEP AP242 (BD28-06): údaje se složí jen z entit souboru, od ADVANCED_FACE přes prvek tvaru
 * k toleranci. Nezávisí na zápisu (pmi-step.ts), aby chybu v něm odhalilo; jazyk klíčů je společný (pmi-plan.ts `itemKey`).
 */
import { closeIndex, contextUnitMm, hasEntity, indexStep, isTyped, parseBody, partOf, typeOf, type StepIndex, type StepVal } from "../formats/step-tree";
import { fileFaces, refList, refOf } from "./pmi-file";
import { GTOL_ENTITY, itemKey, type PmiDatumRef, type PmiItem, type PmiRange } from "./pmi-plan";
import type { GdtSymbol } from "../types";

const TYPES = new Set(["GEOMETRIC_ITEM_SPECIFIC_USAGE", "ITEM_IDENTIFIED_REPRESENTATION_USAGE", "DIMENSIONAL_SIZE", "DIMENSIONAL_LOCATION", "PLUS_MINUS_TOLERANCE", "DIMENSIONAL_CHARACTERISTIC_REPRESENTATION", "SHAPE_ASPECT_RELATIONSHIP", "TOLERANCE_ZONE", "PROPERTY_DEFINITION", "PROPERTY_DEFINITION_REPRESENTATION", "GEOMETRIC_TOLERANCE", ...Object.values(GTOL_ENTITY).map((g) => g.e)]);
const str = (v: StepVal | undefined) => (typeof v === "string" ? v : "");
const val = (v: StepVal | undefined): number => (typeof v === "number" ? v : v && isTyped(v as StepVal) ? val((v as { args: StepVal[] }).args[0]) : NaN);
const enums = (v: StepVal | undefined): string[] => (Array.isArray(v) ? v.flatMap(enums) : v && typeof v === "object" && "enum" in v ? [v.enum] : v && isTyped(v) ? v.args.flatMap(enums) : []);
const mod = (l: string[]): "M" | "L" | "CZ" | undefined => (l.some((x) => /MAXIMUM_MATERIAL/.test(x)) ? "M" : l.some((x) => /LEAST_MATERIAL/.test(x)) ? "L" : l.some((x) => /COMMON_ZONE/.test(x)) ? "CZ" : undefined);

export type PmiFile = { schema: string; keys: string[]; /** tytéž údaje rozebrané (plochy od 0; prázdné = celý díl) */ items: { faces: number[]; item: PmiItem }[] };

export function readPmi(bytes: Uint8Array): PmiFile {
  const ix = indexStep(bytes);
  try {
    return read(ix);
  } finally {
    closeIndex(ix);
  }
}

function read(ix: StepIndex): PmiFile {
  const by = new Map<string, number[]>();
  for (let id = 1; id <= ix.maxId; id++) {
    if (!hasEntity(ix, id)) continue;
    const full = typeOf(ix, id);
    // složená tolerance (se základnou i modifikátorem) má víc typů
    const t = full.includes(" ") && full.split(" ").includes("GEOMETRIC_TOLERANCE") ? "GEOMETRIC_TOLERANCE" : full;
    if (TYPES.has(t)) by.set(t, [...(by.get(t) ?? []), id]);
  }
  const all = (t: string) => by.get(t) ?? [];
  const list = fileFaces(ix);
  const index = new Map(list.map((f, i) => [f.id, i]));
  const mm = list[0] ? contextUnitMm(ix, list[0].ctx) : 1;
  const at = new Map<number, number[]>();
  for (const id of [...all("GEOMETRIC_ITEM_SPECIFIC_USAGE"), ...all("ITEM_IDENTIFIED_REPRESENTATION_USAGE")]) {
    const a = parseBody(ix, id);
    const v = a[4];
    const ids = v && isTyped(v) ? refList(v.args[0]) : [refOf(v)];
    const l = ids.flatMap((x) => index.get(x) ?? []);
    if (l.length === ids.length) at.set(refOf(a[2]), l);
  }
  const items: PmiFile["items"] = [];
  const put = (sa: number, x: PmiItem | null) => {
    const l = at.get(sa);
    if (l && x) items.push({ faces: l, item: x });
  };
  const attr = (id: number, type: string): StepVal[] => partOf(ix, id, type) ?? parseBody(ix, id);
  /** hodnota s jednotkou v milimetrech (drsnost v µm se čte zvlášť) */
  const measure = (id: number) => val(attr(id, "MEASURE_WITH_UNIT")[0]) * mm;

  // rozměry
  const nominal = new Map<number, number>();
  for (const id of all("DIMENSIONAL_CHARACTERISTIC_REPRESENTATION")) {
    const [d, rep] = parseBody(ix, id);
    const item = refList(parseBody(ix, refOf(rep))[1]).find((i) => partOf(ix, i, "MEASURE_WITH_UNIT"));
    if (item) nominal.set(refOf(d), measure(item));
  }
  const range = new Map<number, PmiRange>();
  for (const id of all("PLUS_MINUS_TOLERANCE")) {
    const [r, d] = parseBody(ix, id).map(refOf);
    const a = parseBody(ix, r);
    if (typeOf(ix, r) === "LIMITS_AND_FITS") range.set(d, { fit: { letter: str(a[0]), grade: str(a[2]), hole: str(a[1]) === "hole" } });
    else if (typeOf(ix, r) === "TOLERANCE_VALUE") range.set(d, { lower: measure(refOf(a[0])), upper: measure(refOf(a[1])) });
  }
  for (const id of all("DIMENSIONAL_SIZE")) {
    const [sa, name] = parseBody(ix, id);
    const [v, r] = [nominal.get(id), range.get(id)];
    if (str(name) === "diameter" && v !== undefined && r) put(refOf(sa), { t: "size", nominal: v, range: r });
  }
  for (const id of all("DIMENSIONAL_LOCATION")) {
    const a = parseBody(ix, id);
    const [v, r, from] = [nominal.get(id), range.get(id), at.get(refOf(a[2]))];
    if (v !== undefined && r && from) put(refOf(a[3]), { t: "dist", from, nominal: v, range: r });
  }

  // základny
  const label = new Map<number, string>();
  for (const id of all("SHAPE_ASPECT_RELATIONSHIP")) {
    const [, , a, b] = parseBody(ix, id).map(refOf);
    const d = [a, b].find((x) => hasEntity(ix, x) && typeOf(ix, x) === "DATUM");
    const f = [a, b].find((x) => hasEntity(ix, x) && typeOf(ix, x) === "DATUM_FEATURE");
    if (!d || !f) continue;
    const l = str(parseBody(ix, d)[4]);
    label.set(d, l);
    put(f, { t: "datum", label: l });
  }
  const datumRef = (id: number): PmiDatumRef => {
    const a = parseBody(ix, id); // DATUM_REFERENCE_COMPARTMENT / _ELEMENT: base, modifiers
    const base = a[4];
    if (base && isTyped(base)) return refList(base.args[0]).flatMap(datumRef);
    const m = mod(enums(a[5]));
    return [{ l: label.get(refOf(base)) ?? "?", ...(m === "M" || m === "L" ? { m } : {}) }];
  };
  const zone = new Set(all("TOLERANCE_ZONE").flatMap((id) => {
    const a = parseBody(ix, id);
    return /cylind|circular|within a circle/.test(str(parseBody(ix, refOf(a[5]))[0])) ? refList(a[4]) : [];
  }));
  for (const [sym, g] of Object.entries(GTOL_ENTITY) as [GdtSymbol, (typeof GTOL_ENTITY)[GdtSymbol]][]) {
    for (const id of [...all(g.e), ...all("GEOMETRIC_TOLERANCE").filter((x) => partOf(ix, x, g.e))]) {
      const a = attr(id, "GEOMETRIC_TOLERANCE");
      const sys = typeOf(ix, id).includes(" ") ? partOf(ix, id, "GEOMETRIC_TOLERANCE_WITH_DATUM_REFERENCE")?.[0] : a[4];
      const m = mod(enums(partOf(ix, id, "GEOMETRIC_TOLERANCE_WITH_MODIFIERS")?.[0]));
      const datums = refList(sys).flatMap((s) => refList(parseBody(ix, s)[4]).map(datumRef));
      put(refOf(a[3]), { t: "gtol", sym, value: measure(refOf(a[2])), ...(zone.has(id) ? { dia: true as const } : {}), ...(m ? { mod: m } : {}), datums });
    }
  }

  // vlastnosti: drsnost a texty
  const pds = new Set(list.map((f) => f.pds));
  const reps = new Map(all("PROPERTY_DEFINITION_REPRESENTATION").map((id) => parseBody(ix, id).map(refOf) as [number, number]));
  for (const id of all("PROPERTY_DEFINITION")) {
    const a = parseBody(ix, id);
    const name = str(a[0]);
    const target = refOf(a[2]);
    const rep = reps.get(id);
    if (!rep || (name !== "surface roughness" && name !== "semantic text")) continue;
    for (const i of refList(parseBody(ix, rep)[1])) {
      const b = parseBody(ix, i);
      const x: PmiItem | null = typeOf(ix, i) === "DESCRIPTIVE_REPRESENTATION_ITEM" ? { t: "text", name: str(b[0]), value: str(b[1]) } : typeOf(ix, i) === "MEASURE_REPRESENTATION_ITEM" && enums(partOf(ix, refOf(b[2]), "SI_UNIT") ?? []).includes("MICRO") ? { t: "ra", param: str(b[0]), value: val(b[1]) } : null;
      if (x && pds.has(target)) items.push({ faces: [], item: x });
      else put(target, x);
    }
  }
  return { schema: ix.schema, keys: items.map((x) => itemKey(x.faces, x.item)), items };
}
