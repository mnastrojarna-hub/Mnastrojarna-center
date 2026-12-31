/**
 * Barvy ve STEP (MG27-10): zápis. Zapisovač jádra (`STEPControl_Writer`) barvy nepřenáší, proto se k hotovému souboru připojí
 * prezentační vrstva AP214: COLOUR_RGB → STYLED_ITEM na tělese a OVER_RIDING_STYLED_ITEM na ploše jiné barvy. Geometrie se
 * nepřepisuje – soubor bez výskytů různé barvy zůstává bajt po bajtu stejný, jen delší.
 *
 * Týž díl vložený ve dvou barvách je v souboru jeden výrobek se dvěma výskyty; barvu samotného výskytu většina programů nečte,
 * proto dostane každá barva vlastní kopii výrobku (stejná geometrie, stejné umístění).
 */
import { closeIndex, hasEntity, indexStep, parseBody, refsOf, isRef, stepTree, stmtRange, typeOf, type StepIndex, type StepProduct } from "../formats/step-tree";
import { breathe } from "../w28rychlost/breathe";
import { fileItems, itemColors, paintOfItems, solidItems, splitBase, type StepItem } from "./step-items";

/** barva dílu: `color` pro celek, `faces` pro odlišné plochy (index od 0) */
export type Paint = { color?: string; faces?: Record<number, string> };
/** barva jednoho listového dílu v pořadí modelu; `n` = počet jeho ploch */
export type PaintRun = Paint & { n: number };
export type Painted = { bytes: Uint8Array; /** stylovaných těles a ploch */ styled: number; /** barvy se nezapsaly: plochy modelu a souboru se neshodují */ mismatch?: { model: number; file: number } };

export const hasPaint = (p: Paint | undefined): boolean => !!p && (!!p.color || !!(p.faces && Object.keys(p.faces).length));

type Occ = { pd: number; items: { it: StepItem; paint: ReturnType<typeof splitBase> }[]; kids: Occ[]; key: string };
const HEX = /^#[0-9a-f]{6}$/i;
const SHARED = /CONTEXT|_UNIT|UNCERTAINTY|APPLICATION/;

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
/** přečísluje odkazy mimo řetězce */
const remap = (text: string, map: ReadonlyMap<number, number>): string => text.replace(/'(?:[^']|'')*'|#(\d+)/g, (m, id?: string) => (id === undefined ? m : `#${map.get(+id) ?? id}`));

export function paintStep(bytes: Uint8Array, runs: readonly PaintRun[], names?: ReadonlyMap<string, string>): Painted {
  if (!runs.some(hasPaint)) return { bytes, styled: 0 };
  const ix = indexStep(bytes);
  try {
    return paint(ix, bytes, runs, names);
  } finally {
    closeIndex(ix);
  }
}

function paint(ix: StepIndex, bytes: Uint8Array, runs: readonly PaintRun[], /** význam barvy do názvu COLOUR_RGB (už zapsaný podle ISO 10303-21) */ names?: ReadonlyMap<string, string>): Painted {
  const tree = stepTree(ix);
  const itemsOf = new Map<number, StepItem[]>();
  const refOf = (v: unknown) => (isRef(v as never) ? (v as { ref: number }).ref : -1);
  if (!tree) itemsOf.set(0, fileItems(ix));
  const items = (p: StepProduct) => {
    let l = itemsOf.get(p.pd);
    if (!l) itemsOf.set(p.pd, (l = solidItems(ix, p.rep, p.geomRoots)));
    return l;
  };

  // plochy souboru v pořadí stromu ↔ plochy modelu v pořadí komponent
  let run = 0;
  let inRun = 0;
  let file = 0;
  const next = (): string | undefined => {
    file++;
    while (run < runs.length && inRun >= runs[run].n) {
      run++;
      inRun = 0;
    }
    const r = runs[run];
    if (!r) return undefined;
    const c = r.faces?.[inRun] ?? r.color;
    inRun++;
    return c && HEX.test(c) ? c.toLowerCase() : undefined;
  };
  const keyOf = (p: ReturnType<typeof splitBase>) => `${p.color ?? ""}${p.faces ? JSON.stringify(p.faces) : ""}`;
  const visit = (pd: number, depth: number): Occ => {
    const p = tree?.products.get(pd);
    const own = (p ? items(p) : itemsOf.get(0)!).map((it) => ({ it, paint: splitBase(it.faces.map(next)) }));
    const kids = depth < 32 && p ? p.children.map((c) => visit(c.pd, depth + 1)) : [];
    return { pd, items: own, kids, key: `${own.map((o) => keyOf(o.paint)).join("|")}[${kids.map((k) => k.key).join(",")}]` };
  };
  const roots = (tree ? tree.roots : [0]).map((pd) => visit(pd, 0));
  const model = runs.reduce((s, r) => s + r.n, 0);
  if (model !== file) return { bytes, styled: 0, mismatch: { model, file } };

  let id = ix.maxId;
  const out: string[] = [];
  const add = (body: string) => (out.push(`#${++id} = ${body};\n`), id);
  const edited = new Map<number, string>();
  const text = (e: number) => latin1(bytes.subarray(...stmtRange(ix, e)));
  const psa = new Map<string, number>();
  const styleOf = (hex: string): number => {
    const hit = psa.get(hex);
    if (hit) return hit;
    const rgb = [1, 3, 5].map((i) => {
      const v = String(+(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(9));
      return v.includes(".") ? v : `${v}.`;
    });
    const col = add(`COLOUR_RGB('${names?.get(hex) ?? ""}',${rgb.join(",")})`);
    const area = add(`FILL_AREA_STYLE('',(#${add(`FILL_AREA_STYLE_COLOUR('',#${col})`)}))`);
    const side = add(`SURFACE_SIDE_STYLE('',(#${add(`SURFACE_STYLE_FILL_AREA(#${area})`)}))`);
    const s = add(`PRESENTATION_STYLE_ASSIGNMENT((#${add(`SURFACE_STYLE_USAGE(.BOTH.,#${side})`)}))`);
    psa.set(hex, s);
    return s;
  };
  let styled = 0;
  const styleItems = (o: Occ, map: ReadonlyMap<number, number>) => {
    const byCtx = new Map<number, number[]>();
    for (const { it, paint: p } of o.items) {
      const mine: number[] = [];
      const base = p.color ? add(`STYLED_ITEM('color',(#${styleOf(p.color)}),#${map.get(it.id) ?? it.id})`) : 0;
      if (base) mine.push(base);
      for (const [k, c] of Object.entries(p.faces ?? {})) {
        const f = map.get(it.faces[+k]) ?? it.faces[+k];
        mine.push(add(base ? `OVER_RIDING_STYLED_ITEM('overriding color',(#${styleOf(c)}),#${f},#${base})` : `STYLED_ITEM('color',(#${styleOf(c)}),#${f})`));
      }
      if (!mine.length) continue;
      styled += mine.length;
      byCtx.set(it.ctx, [...(byCtx.get(it.ctx) ?? []), ...mine]);
    }
    for (const [ctx, l] of byCtx) add(`MECHANICAL_DESIGN_GEOMETRIC_PRESENTATION_REPRESENTATION('',(#${l.join(",#")}),#${ctx})`);
  };

  /** kopie výrobku (vlastní geometrie i zápis výrobku; kontexty a jednotky zůstávají společné) */
  const copy = (p: StepProduct): Map<number, number> => {
    const map = new Map<number, number>();
    const ids: number[] = [];
    const stack = [...p.geomRoots];
    while (stack.length) {
      const e = stack.pop()!;
      if (map.has(e) || !hasEntity(ix, e) || SHARED.test(typeOf(ix, e))) continue;
      map.set(e, 0);
      ids.push(e);
      refsOf(ix, e, stack);
    }
    const cats = (ix.byType.get("PRODUCT_RELATED_PRODUCT_CATEGORY") ?? []).filter((c) => refsOf(ix, c).some((x) => map.has(x)));
    const all = [...ids, ...cats].sort((a, b) => a - b);
    for (const e of all) map.set(e, ++id);
    for (const e of all) out.push(`${remap(text(e), map)};\n`);
    return map;
  };

  const variants = new Map<string, Map<number, number>>();
  const first = new Set<number>();
  /** výrobek pro výskyt: první barevné provedení = původní entity, další = kopie */
  const place = (o: Occ): Map<number, number> => {
    const vk = `${o.pd}|${o.key}`;
    const hit = variants.get(vk);
    if (hit) return hit;
    const p = tree?.products.get(o.pd);
    const original = !first.has(o.pd);
    first.add(o.pd);
    const map = original || !p ? new Map<number, number>() : copy(p);
    variants.set(vk, map);
    styleItems(o, map);
    o.kids.forEach((k, i) => {
      const km = place(k);
      if (original && !km.size) return;
      // výskyt: NAUO, jeho PRODUCT_DEFINITION_SHAPE, CDSR, vztah reprezentací a transformace
      const nauo = p!.children[i].nauo;
      const pds = (ix.byType.get("PRODUCT_DEFINITION_SHAPE") ?? []).filter((x) => refOf(parseBody(ix, x)[2]) === nauo);
      const cdsr = (ix.byType.get("CONTEXT_DEPENDENT_SHAPE_REPRESENTATION") ?? []).filter((x) => pds.includes(refOf(parseBody(ix, x)[1])));
      const rr = cdsr.map((x) => refOf(parseBody(ix, x)[0]));
      const idt = rr.flatMap((x) => refsOf(ix, x)).filter((x) => typeOf(ix, x) === "ITEM_DEFINED_TRANSFORMATION");
      const chain = [nauo, ...pds, ...cdsr, ...rr, ...idt];
      const m = new Map([...map, ...km]);
      if (original) for (const e of chain) edited.set(e, remap(text(e), m).replace(/^#\d+/, `#${e}`));
      else {
        for (const e of chain) m.set(e, ++id);
        for (const e of chain) out.push(`${remap(text(e), m)};\n`);
      }
    });
    return map;
  };
  for (const r of roots) place(r);
  if (!styled) return { bytes, styled };

  const extra = bytesOf(out.join(""));
  const end = lastEndsec(bytes);
  const edits = [...edited].map(([e, t]) => ({ at: stmtRange(ix, e), t: bytesOf(t) })).sort((a, b) => a.at[0] - b.at[0]);
  const res = new Uint8Array(bytes.length + extra.length + edits.reduce((s, e) => s + e.t.length - (e.at[1] - e.at[0]), 0));
  let from = 0;
  let to = 0;
  const put = (b: Uint8Array) => (res.set(b, to), (to += b.length));
  for (const e of edits) {
    put(bytes.subarray(from, e.at[0]));
    put(e.t);
    from = e.at[1];
  }
  put(bytes.subarray(from, end));
  put(extra);
  put(bytes.subarray(end));
  return { bytes: res, styled };
}

/** pozice posledního „ENDSEC;“ (konec oddílu DATA) */
function lastEndsec(b: Uint8Array): number {
  const from = Math.max(0, b.length - 4096);
  const i = latin1(b.subarray(from)).lastIndexOf("ENDSEC;");
  if (i < 0) throw new Error("STEP: ENDSEC");
  return from + i;
}

/** kolik různých barev soubor nese (0 = žádné) – bez čtení struktury, jen textem */
export async function stepColorCount(bytes: Uint8Array): Promise<number> {
  const seen = new Set<string>();
  // prezentační vrstva je v souborech MCADu za geometrií každého dílu; hledá se po blocích s přesahem a mezi nimi se předává
  // řízení oknu (soubor velké sestavy má desítky MB – VE28-02)
  const dec = new TextDecoder("latin1");
  for (let i = 0; i < bytes.length; i += 0x80000) {
    await breathe();
    for (const m of dec.decode(bytes.subarray(i, i + 0x80000 + 200)).matchAll(/COLOUR_RGB\s*\(\s*'[^']*'\s*,([^)]*)\)/g)) seen.add(m[1].replace(/\s/g, ""));
  }
  return seen.size;
}

/** barvy jednoho dílu ze souboru STEP (tělesa, skořepiny, plochy); prázdné = soubor barvy nenese */
export function readStepPaint(bytes: Uint8Array): Paint {
  const ix = indexStep(bytes);
  try {
    if (!ix.byType.get("STYLED_ITEM")?.length && !ix.byType.get("OVER_RIDING_STYLED_ITEM")?.length) return {};
    const tree = stepTree(ix);
    const colors: (string | undefined)[] = [];
    const push = (p: { color?: string; faceColors?: Record<number, string> }, n: number) => {
      for (let i = 0; i < n; i++) colors.push(p.faceColors?.[i] ?? p.color);
    };
    if (tree) {
      const visit = (pd: number, depth: number) => {
        const p = tree.products.get(pd)!;
        if (!p.children.length) push(p, solidItems(ix, p.rep, p.geomRoots).reduce((s, x) => s + x.faces.length, 0));
        else if (depth < 32) for (const c of p.children) visit(c.pd, depth + 1);
      };
      for (const r of tree.roots) visit(r, 0);
      return splitBase(colors);
    }
    return paintOfItems(ix, fileItems(ix), itemColors(ix));
  } finally {
    closeIndex(ix);
  }
}
