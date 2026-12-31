/**
 * Spojení dílů velké sestavy do jednoho souboru STEP (vlna 26, A8). Každý různý díl zapíše jiné (pomocné) jádro jako vlastní
 * STEP; tady se jejich entity přečíslují za sebe a přidá se strom výrobků s umístěními (AP214, stejná stavba, jakou píše
 * OCCT). V paměti tak nikdy není geometrie celé sestavy najednou – jen text.
 */
import { breathe } from "../w28rychlost/breathe";
import { stepString } from "./step-string";

/** uzel stromu: díl (`key`) nebo podsestava (`children`) */
export type MergeChild = { name: string; matrix: number[]; node: MergeNode };
/** `vkey` = barevné provedení (týž díl ve dvou barvách = dva výrobky, MG27-10) */
export type MergeNode = { key: string; vkey?: string; name: string; children?: MergeChild[] };
/** soubor dílu připravený ke spojení: jen úsek DATA, nejvyšší číslo entity, kořenový výrobek a jeho reprezentace */
export type MergePart = { data: Uint8Array; maxId: number; pd: number; rep: number; axis: number };

const latin1 = (b: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};
const bytesOf = (s: string): Uint8Array => {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
};

/** Přečte soubor dílu (STEP z OCCT) a pojmenuje jeho výrobky podle dílu. */
export function mergePart(bytes: Uint8Array, name: string): MergePart {
  let text = latin1(bytes);
  const a = text.indexOf("DATA;");
  const z = text.lastIndexOf("ENDSEC;");
  if (a < 0 || z < a) throw new Error("STEP: DATA");
  text = text.slice(a + 5, z);
  let k = 0;
  text = text.replace(/PRODUCT\(\s*'Open CASCADE STEP translator[^']*'\s*,\s*'Open CASCADE STEP translator[^']*'/g, () => {
    const q = stepString(k++ ? `${name} (${k - 1})` : name);
    return `PRODUCT('${q}','${q}'`;
  });
  // vnitřní výskyty dílu z více těles čísluje OCCT přes celý proces – stálé číslo = stejné bajty při stejném modelu
  let occ = 0;
  text = text.replace(/(NEXT_ASSEMBLY_USAGE_OCCURRENCE\s*\(\s*')\d+'/g, (_m, pre: string) => `${pre}${++occ}'`);
  let maxId = 0;
  for (const m of text.matchAll(/(?:^|[;\s])#(\d+)\s*=/g)) maxId = Math.max(maxId, +m[1]);
  const pdOf = new Map<number, number>();
  for (const m of text.matchAll(/#(\d+)\s*=\s*PRODUCT_DEFINITION_SHAPE\(\s*'(?:[^']|'')*'\s*,\s*'(?:[^']|'')*'\s*,\s*#(\d+)\s*\)/g)) pdOf.set(+m[1], +m[2]);
  const inner = new Set<number>();
  for (const m of text.matchAll(/NEXT_ASSEMBLY_USAGE_OCCURRENCE\([^#]*#\d+\s*,\s*#(\d+)/g)) inner.add(+m[1]);
  for (const m of text.matchAll(/SHAPE_DEFINITION_REPRESENTATION\(\s*#(\d+)\s*,\s*#(\d+)\s*\)/g)) {
    const pd = pdOf.get(+m[1]);
    if (pd === undefined || inner.has(pd)) continue;
    const rep = +m[2];
    const items = new RegExp(`#${rep}\\s*=\\s*[A-Z_]+\\(\\s*'(?:[^']|'')*'\\s*,\\s*\\(\\s*#(\\d+)`).exec(text);
    const first = items ? +items[1] : 0;
    const axis = first && new RegExp(`#${first}\\s*=\\s*AXIS2_PLACEMENT_3D`).test(text) ? first : 0;
    return { data: bytesOf(text), maxId, pd, rep, axis };
  }
  throw new Error("STEP: SHAPE_DEFINITION_REPRESENTATION");
}

/**
 * Přičte `add` ke všem číslům entit mimo řetězce. Bez `out` jen spočítá délku výsledku.
 */
export function renumber(b: Uint8Array, add: number, out?: Uint8Array, at = 0): number {
  const at0 = at;
  let str = false;
  for (let i = 0; i < b.length; i++) {
    const c = b[i];
    if (out) out[at] = c;
    at++;
    if (c === 39) str = !str; // zdvojený apostrof se přepne dvakrát
    else if (c === 35 && !str) {
      let v = 0;
      let j = i + 1;
      for (; j < b.length && b[j] >= 48 && b[j] <= 57; j++) v = v * 10 + b[j] - 48;
      if (j === i + 1) continue;
      v += add;
      let digits = 1;
      for (let p = 10; p <= v; p *= 10) digits++;
      if (out) for (let d = digits - 1, x = v; d >= 0; d--, x = Math.floor(x / 10)) out[at + d] = 48 + (x % 10);
      at += digits;
      i = j - 1;
    }
  }
  return at - at0;
}

const real = (v: number): string => {
  const x = Math.abs(v) < 1e-14 ? 0 : v;
  const s = String(+x.toPrecision(15)).toUpperCase();
  const [m, e] = s.split("E");
  return (m.includes(".") ? m : `${m}.`) + (e ? `E${e}` : "");
};

/** čísla výrobků ve spojeném souboru (kontrola zpětným čtením je podle nich najde) */
export type Merged = { data: Uint8Array; pdOf: Map<string, number>; occurrences: number };

/** nejvíc dat v jednom souboru (jedno pole v paměti prohlížeče) */
export const MERGE_MAX = 1900 * 1048576;

/**
 * Jeden STEP ze všech dílů. `parts` se cestou vyprazdňuje (paměť). `pause` pustí mezi díly rozhraní ke slovu.
 */
export async function mergeStep(root: MergeNode, parts: Map<string, MergePart>, o: { header: Uint8Array; tooBig: (mb: number) => Error; pause?: () => Promise<void> }): Promise<Merged> {
  const off = new Map<string, number>();
  let id = 0;
  const sizes = new Map<string, number>();
  let total = 0;
  for (const [key, p] of parts) {
    off.set(key, id);
    const n = renumber(p.data, id);
    sizes.set(key, n);
    total += n;
    id += p.maxId;
    await o.pause?.();
  }
  const L: string[] = [];
  const add = (body: string) => (L.push(`#${++id}=${body};\n`), id);
  const app = add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')");
  add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${app})`);
  const pctx = add(`PRODUCT_CONTEXT('',#${app},'mechanical')`);
  const pdc = add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${app},'design')`);
  const mm = add("(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))");
  const rad = add("(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))");
  const sr = add("(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())");
  const unc = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-07),#${mm},'distance_accuracy_value','confusion accuracy')`);
  const ctx = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${unc})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#${mm},#${rad},#${sr})) REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY'))`);
  const axis = (m?: number[]) => {
    const p = add(`CARTESIAN_POINT('',(${m ? [m[12], m[13], m[14]].map(real).join(",") : "0.,0.,0."}))`);
    const z = add(`DIRECTION('',(${m ? [m[8], m[9], m[10]].map(real).join(",") : "0.,0.,1."}))`);
    const x = add(`DIRECTION('',(${m ? [m[0], m[1], m[2]].map(real).join(",") : "1.,0.,0."}))`);
    return add(`AXIS2_PLACEMENT_3D('',#${p},#${z},#${x})`);
  };
  const origin = axis();
  const done = new Map<string, { pd: number; rep: number; axis: number }>();
  for (const [key, p] of parts) done.set(key, { pd: p.pd + off.get(key)!, rep: p.rep + off.get(key)!, axis: p.axis ? p.axis + off.get(key)! : origin });
  let occ = 0;
  // desítky tisíc výskytů: strom se zapisuje po kouscích, okno mezi nimi dostane slovo (VE28-02); pořadí čísel je totéž
  const write = async (n: MergeNode): Promise<{ pd: number; rep: number; axis: number }> => {
    const hit = done.get(n.vkey ?? n.key);
    if (hit) return hit;
    const kids: { c: MergeChild; to: { pd: number; rep: number; axis: number }; at: number }[] = [];
    for (const c of n.children ?? []) {
      kids.push({ c, to: done.get(c.node.vkey ?? c.node.key) ?? (await write(c.node)), at: axis(c.matrix) });
      if (kids.length % 200 === 0) await breathe();
    }
    await breathe();
    const q = stepString(n.name);
    const prod = add(`PRODUCT('${q}','${q}','',(#${pctx}))`);
    add(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(#${prod}))`);
    const pd = add(`PRODUCT_DEFINITION('design','',#${add(`PRODUCT_DEFINITION_FORMATION('','',#${prod})`)},#${pdc})`);
    const rep = add(`SHAPE_REPRESENTATION('',(#${[origin, ...kids.map((k) => k.at)].join(",#")}),#${ctx})`);
    add(`SHAPE_DEFINITION_REPRESENTATION(#${add(`PRODUCT_DEFINITION_SHAPE('','',#${pd})`)},#${rep})`);
    for (const [i, k] of kids.entries()) {
      if (i % 200 === 199) await breathe();
      const idt = add(`ITEM_DEFINED_TRANSFORMATION('','',#${k.to.axis},#${k.at})`);
      const rr = add(`(REPRESENTATION_RELATIONSHIP('','',#${k.to.rep},#${rep}) REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(#${idt}) SHAPE_REPRESENTATION_RELATIONSHIP())`);
      const nauo = add(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${++occ}','${stepString(k.c.name)}','',#${pd},#${k.to.pd},$)`);
      add(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(#${rr},#${add(`PRODUCT_DEFINITION_SHAPE('Placement','Placement of an item',#${nauo})`)})`);
    }
    const r = { pd, rep, axis: origin };
    done.set(n.vkey ?? n.key, r);
    return r;
  };
  await write(root);
  await breathe();
  const tree = bytesOf(L.join(""));
  const tail = bytesOf("ENDSEC;\nEND-ISO-10303-21;\n");
  total += o.header.length + tree.length + tail.length;
  if (total > MERGE_MAX) throw o.tooBig(Math.round(total / 1048576));
  const out = new Uint8Array(total);
  out.set(o.header, 0);
  let at = o.header.length;
  for (const key of [...parts.keys()]) {
    renumber(parts.get(key)!.data, off.get(key)!, out, at);
    at += sizes.get(key)!;
    parts.delete(key);
    await o.pause?.();
  }
  out.set(tree, at);
  out.set(tail, at + tree.length);
  return { data: out, pdOf: new Map([...done].map(([k, v]) => [k, v.pd])), occurrences: occ };
}
