/**
 * Hrubá fáze kolizí a vůle v jádře (vlna 24, kolo 9 – RES8-XB-VYKON): sítě dílů pro `pair-mesh.ts` a rozhodnutí dvojice.
 *
 * Síť dílu se počítá jednou na obsah dílu (klíč `partEntry`) z KOPIE tělesa – síť zapsaná do sdíleného tělesa by změnila
 * zobrazení, export STL i obálky ploch v booleovských operacích. Dvě úrovně:
 *  - L0: odchylka jako síť zobrazení (`meshTolerance` – 1/2000 úhlopříčky, nejméně 0,01 mm) – rozhodne dvojice s mezerou nad
 *    zhruba 3× součet odchylek (ložisko na čepu s vůlí 0,1 mm, díly vedle sebe);
 *  - L1: osmkrát jemnější (nejméně 2e-5 úhlopříčky) – jen pro dvojice, které L0 nerozhodla (zuby soukolí s vůlí setin mm).
 *  - L2: ještě 3,5krát jemnější (skoro rovné díly 12krát, síť jim neroste) – jen kontrola kolizí a jen když sítě L1 mají mezi sebou mezeru, která je menší než jejich
 *    odchylky (tenké dlouhé díly: nosník 4 mm pod potahem křídla dlouhého 30 m; přesný průnik 25–45 s na dvojici).
 * Co nerozhodnou ani jemné sítě (dotyk, průnik, uložení bez vůle), spočítá přesně jádro jako dřív. Mez odchylky sítě: 2 × požadovaná
 * lineární odchylka + největší tolerance tvaru + zaokrouhlení souřadnic sítě (float32).
 * Cena: hrubá fáze se vyplatí jen tam, kde je přesný výpočet drahý – u dvojice dvou těles s plochami volného tvaru (B-spline…).
 * Dvojici dvou analytických těles (roviny, válce, kužele, koule, toroidy) počítá jádro přesně hned; síť dílu volného tvaru se
 * pro dvojici s analytickým dílem nepočítá (pružina mezi deskami: síť 11 s proti přesnému průniku ve zlomku sekundy), jen se
 * použije, je-li už spočtená (kolo × čep v pohybu soukolí).
 */
import * as r from "replicad";
import { BIG_FACES } from "./mesh-budget";
import { meshTolerance } from "./fastbool";
import { buildPairMesh, meshDistance, meshGap, type DistHint, type MeshGap, type PairMesh, type RelM } from "./pair-mesh";
import { noteBug } from "./w28hlaseni/quiet";
import { nearFacesGap } from "./w28rychlost/near-faces";

type Shape = r.Shape3D;
type Oc = any;

/** úhlová odchylka sítí hrubé fáze (rozhoduje lineární; úhlová jen ubírá trojúhelníky) */
const ANGULAR = 0.5;
/** díly s více plochami se hrubou fází nezkoumají (síť by trvala déle než přesný výpočet) */
const MAX_FACES = 20 * BIG_FACES;
/** nejvýš tolik trojúhelníků jedné sítě L1 (odhad z L0); víc → přesný výpočet */
const MAX_TRIS = 1_500_000;
/** součet trojúhelníků sítí v mezipaměti (LRU) */
const CACHE_TRIS = 8_000_000; // kolo 17f: 4 M u sestav se stovkami dílů nestačilo (sítě se v krocích pohybu počítaly znovu); ~70 B / trojúhelník

/** `free` = plochy volného tvaru (B-spline, Bézier, rotační / tažené / ekvidistantní plochy) – 0 = jen analytické plochy */
type Info = { faces: number; free: number; solid: boolean; tol: number; diag: number };
const infoCache = new Map<string, Info>();
const meshCache = new Map<string, PairMesh | null>();
let cachedTris = 0;
/** w24r11: dvojice trojúhelníků posledního minima dvojice sítí (klíč „A|B|úroveň“) – dotazy spojité kontroly v blízkých polohách */
const hints = new Map<string, DistHint>();
/** w24r11: dvojice dílů, u kterých L0 opakovaně nestačila a L1 ano (počet) */
const fineFirst = new Map<string, number>();
const hintOf = (ka: string, kb: string, level: Level): DistHint => {
  const k = `${ka}|${kb}|${level}`;
  let h = hints.get(k);
  if (!h) {
    if (hints.size >= 4000) hints.delete(hints.keys().next().value!);
    hints.set(k, (h = { ta: -1, tb: -1 }));
  }
  return h;
};
/** počty pro měření a testy: sítě (úroveň), rozhodnuté dvojice, přesné výpočty po neúspěchu hrubé fáze, čas dotazů na sítích [ms] */
export const pairGapStats = { meshes0: 0, meshes1: 0, separated0: 0, separated1: 0, separated2: 0, meshes2: 0, faceMeshes: 0, undecided: 0, meshMs: 0, meshMs0: 0, meshMs1: 0, meshMs2: 0, tris0: 0, tris1: 0, tris2: 0, gapMs0: 0, gapMs1: 0 };

function infoOf(key: string, body: Shape): Info {
  const hit = infoCache.get(key);
  if (hit) return hit;
  const oc = r.getOC() as Oc;
  const en = oc.TopAbs_ShapeEnum;
  const count = (kind: unknown, max: number) => {
    const ex = new oc.TopExp_Explorer(body.wrapped, kind, en.TopAbs_SHAPE);
    let k = 0;
    try {
      for (; ex.More() && k <= max; ex.Next()) k++;
    } finally {
      ex.delete();
    }
    return k;
  };
  // jen čistá tělesa: volné plochy / skořepiny mimo těleso nemají „uvnitř“ (test celého uvnitř by nic neříkal)
  const faces = count(en.TopAbs_FACE, MAX_FACES + 1);
  const solids = count(en.TopAbs_SOLID, 1);
  let freeFaces = 0;
  try {
    const ex = new oc.TopExp_Explorer(body.wrapped, en.TopAbs_FACE, en.TopAbs_SHELL);
    try {
      if (ex.More()) freeFaces++;
    } finally {
      ex.delete();
    }
    const ex2 = new oc.TopExp_Explorer(body.wrapped, en.TopAbs_SHELL, en.TopAbs_SOLID);
    try {
      if (ex2.More()) freeFaces++;
    } finally {
      ex2.delete();
    }
  } catch {
    freeFaces++;
  }
  // plochy volného tvaru: průnik a vzdálenost dvou takových těles počítá jádro pochodováním po plochách (šnek × kolo 25–30 s),
  // s analytickým tělesem (rovina, válec, kužel, koule, torus) bývá přesný výpočet rychlý
  let free = 0;
  if (faces <= MAX_FACES) {
    const T = oc.GeomAbs_SurfaceType;
    const analytic = new Set([T.GeomAbs_Plane, T.GeomAbs_Cylinder, T.GeomAbs_Cone, T.GeomAbs_Sphere, T.GeomAbs_Torus]);
    const ex = new oc.TopExp_Explorer(body.wrapped, en.TopAbs_FACE, en.TopAbs_SHAPE);
    try {
      for (; ex.More(); ex.Next()) {
        let ad: { GetType(): unknown; delete(): void } | null = null;
        try {
          ad = new oc.BRepAdaptor_Surface(oc.TopoDS.Face(ex.Current()), true);
          if (!analytic.has(ad!.GetType())) free++;
        } catch {
          free++;
        } finally {
          ad?.delete();
        }
      }
    } finally {
      ex.delete();
    }
  }
  let tol = 0;
  for (const k of [en.TopAbs_FACE, en.TopAbs_EDGE, en.TopAbs_VERTEX])
    try {
      tol = Math.max(tol, oc.BRep_Tool.MaxTolerance(body.wrapped, k) as number);
    } catch {
      tol = Math.max(tol, 1e-3);
    }
  const bb = body.boundingBox;
  const [lo, hi] = bb.bounds as [number[], number[]];
  bb.delete();
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const info: Info = { faces, free, solid: solids > 0 && freeFaces === 0, tol: Number.isFinite(tol) ? tol : 1, diag };
  if (infoCache.size >= 4000) infoCache.delete(infoCache.keys().next().value!);
  infoCache.set(key, info);
  return info;
}

type Level = 0 | 1 | 2;
const deflOf = (diag: number, level: Level) => {
  const d0 = meshTolerance(diag);
  return level === 0 ? d0 : Math.max(d0 / 8, diag * 2e-5, 1e-4);
};

/**
 * Síť dílu úrovně `level` (z kopie tělesa); null = díl se hrubou fází nerozhoduje. `fresh: false` = novou síť nepočítat (jen
 * z mezipaměti) – undefined = síť zatím není.
 */
function meshOf(key: string, body: Shape, level: Level, fresh = true): PairMesh | null | undefined {
  const ck = `${key}|${level}`;
  if (meshCache.has(ck)) {
    const m = meshCache.get(ck)!;
    // LRU: nově použitá na konec
    meshCache.delete(ck);
    meshCache.set(ck, m);
    return m;
  }
  if (!fresh) return undefined;
  const info = infoOf(key, body);
  let out: PairMesh | null = null;
  if (info.solid && info.faces <= MAX_FACES && info.diag > 0) {
    const from = (level - 1) as Level;
    const coarse = level ? meshCache.get(`${key}|${from}`) : undefined;
    const flat = level === 2 && !!coarse && coarse.triangles < 1.5 * (meshCache.get(`${key}|0`)?.triangles ?? 0);
    const defl = deflOf(info.diag, level) / (level < 2 ? 1 : flat ? 12 : 3.5);
    // odhad počtu trojúhelníků z hrubší sítě (u zakřivených ploch roste s 1 / odchylka)
    const est = coarse && !flat ? (coarse.triangles * deflOf(info.diag, from)) / defl : 0;
    if (est <= MAX_TRIS) {
      const t0 = Date.now();
      out = meshCopy(body, defl, info);
      pairGapStats[`meshMs${level}`] += Date.now() - t0;
      if (out) {
        pairGapStats[`meshes${level}`]++;
        pairGapStats[`tris${level}`] += out.triangles;
      }
    }
  }
  keep(ck, out);
  return out;
}

/** uložit síť a vyřadit nejdéle nepoužité nad mez trojúhelníků */
function keep(ck: string, out: PairMesh | null): void {
  meshCache.set(ck, out);
  cachedTris += out?.triangles ?? 0;
  while (cachedTris > CACHE_TRIS && meshCache.size > 1) {
    const [k, m] = meshCache.entries().next().value!;
    meshCache.delete(k);
    cachedTris -= m?.triangles ?? 0;
  }
}

/**
 * Síť L2 jediné plochy dílu (near-faces.ts), ne jemnější než `atLeast`. Zůstává v mezipaměti: potah křídla sousedí s desítkami
 * žeber a jeho síť se dřív počítala pro každou dvojici znovu. Odchylky jdou po krocích √2, aby se síť použila i pro jiný
 * požadavek; jemnější hotová síť prokáže totéž co hrubší.
 */
function faceMesh(key: string, info: Info, face: unknown, index: number, atLeast: number): PairMesh | null {
  const flat = (meshCache.get(`${key}|1`)?.triangles ?? 0) < 1.5 * (meshCache.get(`${key}|0`)?.triangles ?? 0);
  const step = Math.ceil(-2 * Math.log2(Math.max(atLeast, deflOf(info.diag, 2) / (flat ? 12 : 3.5))));
  const ck = (s: number) => `${key}#${index}|${s}`;
  for (let s = step; s <= step + 24; s++) {
    const hit = meshCache.get(ck(s));
    if (hit === undefined) continue;
    meshCache.delete(ck(s));
    meshCache.set(ck(s), hit);
    return hit;
  }
  const t0 = Date.now();
  const out = meshCopy({ wrapped: face } as Shape, 2 ** (-step / 2), info);
  pairGapStats.faceMeshes++;
  pairGapStats.meshMs2 += Date.now() - t0;
  pairGapStats.tris2 += out?.triangles ?? 0;
  keep(ck(step), out);
  return out;
}

function meshCopy(body: Shape, defl: number, info: Info): PairMesh | null {
  const oc = r.getOC() as Oc;
  const t0 = Date.now();
  const id = new oc.gp_Trsf();
  let mk: { Shape(): { delete(): void }; delete(): void } | null = null;
  let copy: { delete(): void } | null = null;
  try {
    mk = new oc.BRepBuilderAPI_Transform(body.wrapped, id, true, false);
    copy = mk!.Shape();
    const raw = oc.ReplicadMeshExtractor.extract(copy, defl, ANGULAR, true);
    try {
      const heapF32 = new Float32Array(oc.wasmMemory.buffer);
      const heapU32 = new Uint32Array(oc.wasmMemory.buffer);
      const vp = raw.getVerticesPtr() / 4;
      const vn = raw.getVerticesSize();
      const tp = raw.getTrianglesPtr() / 4;
      const tn = raw.getTrianglesSize();
      const verts = heapF32.slice(vp, vp + vn);
      const tris = heapU32.slice(tp, tp + tn);
      if (!tn) return null;
      let maxAbs = 0;
      for (let i = 0; i < verts.length; i++) maxAbs = Math.max(maxAbs, Math.abs(verts[i]));
      // 2 × odchylka sítě + tolerance tvaru + zaokrouhlení souřadnic na float32 (½ ulp v každé ose)
      const err = 2 * defl + info.tol + maxAbs * 2.4e-7 + 1e-9;
      return buildPairMesh(verts, tris, err);
    } finally {
      raw.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "pair-gap.meshCopy");
    return null;
  } finally {
    copy?.delete();
    mk?.delete();
    id.delete();
    pairGapStats.meshMs += Date.now() - t0;
  }
}

/**
 * Hrubá fáze dvojice listových dílů: A (klíč `ka`, těleso `a`) a B v poloze `m` vůči A (zaokrouhlená A⁻¹·B z `relOf`).
 * Vrací `MeshGap` s `separated: true`, když se tělesa prokazatelně neprotínají (vzdálenost ploch ≥ `lb`); null = hrubá fáze
 * nerozhodla (dotyk, průnik, díl bez sítě) – rozhodne přesný výpočet. `near`: stačí vědět, že se neprotínají (kolize), skutečná
 * vzdálenost vzdálených dílů se nehledá.
 */
export function pairGap(ka: string, a: Shape, kb: string, b: Shape, m: RelM, wide = false, near = false): MeshGap | null {
  // cena: síť dílu volného tvaru stojí sekundy (pružina 1 s, jemná 10 s), přesný výpočet s analytickým tělesem zlomek sekundy.
  // Dvojice dvou analytických těles → přesně; síť dílu volného tvaru se počítá jen pro dvojici se dvěma takovými díly (tam je
  // přesný výpočet drahý), s analytickým dílem se jen použije, už-li je v mezipaměti (např. kolo × čep v pohybu soukolí).
  const ia = infoOf(ka, a);
  const ib = infoOf(kb, b);
  if (!ia.free && !ib.free) {
    // vlna 26 (A7): velká sestava – síť dílu z rovin a válců (setiny sekundy) se zaplatí mnoha dvojicemi; jen hrubá úroveň L0,
    // co nerozhodne, počítá jádro přesně jako dřív
    if (!wide) return null;
    const a0 = meshOf(ka, a, 0);
    const b0 = a0 ? meshOf(kb, b, 0) : null;
    if (!a0 || !b0) return null;
    const t = Date.now();
    const g = meshGap(a0, b0, m, hintOf(ka, kb, 0), near ? 0 : undefined);
    pairGapStats.gapMs0 += Date.now() - t;
    if (g.separated) pairGapStats.separated0++;
    else pairGapStats.undecided++;
    return g.separated ? g : null;
  }
  const freshA = !ia.free || ib.free > 0;
  const freshB = !ib.free || ia.free > 0;
  if ((!freshA && !meshCache.has(`${ka}|0`)) || (!freshB && !meshCache.has(`${kb}|0`))) return null;
  const a0 = meshOf(ka, a, 0, freshA);
  const b0 = a0 ? meshOf(kb, b, 0, freshB) : null;
  if (!a0 || !b0) return null;
  // w24r11: L0 dvojici posledně nerozhodla a L1 ano (zuby v záběru – spojitá kontrola se ptá stokrát za sebou) → rovnou L1,
  // dokud mezera nevzroste nad několikanásobek odchylky L0 (jen pořadí testů – rozhoduje vždy síť s mezí odchylky)
  const pk = `${ka}|${kb}`;
  const skip0 = (fineFirst.get(pk) ?? 0) >= 2 && !!meshCache.get(`${ka}|1`) && !!meshCache.get(`${kb}|1`);
  const cap = near ? 5 * (a0.err + b0.err) : undefined; // nad 4násobek se ptá `fineFirst` níž
  let tq = Date.now();
  if (!skip0) {
    const g0 = meshGap(a0, b0, m, hintOf(ka, kb, 0), cap);
    pairGapStats.gapMs0 += Date.now() - tq;
    if (g0.separated) {
      pairGapStats.separated0++;
      fineFirst.delete(pk);
      return g0;
    }
  }
  // L0 nerozhodla (sítě se protínají nebo jsou blíž než součet odchylek): jemnější síť. I protínající se hrubé sítě – tětivy
  // vydutých ploch (zubová mezera kola) vystupují z tělesa až o odchylku sítě, takže se hrubé sítě zubů s vůlí setin mm protnou.
  const later = (!freshA && !meshCache.has(`${ka}|1`)) || (!freshB && !meshCache.has(`${kb}|1`));
  const a1 = later ? null : meshOf(ka, a, 1, freshA);
  const b1 = a1 ? meshOf(kb, b, 1, freshB) : null;
  if (!a1 || !b1) {
    pairGapStats.undecided++;
    return null;
  }
  tq = Date.now();
  const g1 = meshGap(a1, b1, m, hintOf(ka, kb, 1), cap);
  pairGapStats.gapMs1 += Date.now() - tq;
  if (g1.separated) {
    pairGapStats.separated1++;
    if (!skip0) fineFirst.set(pk, (fineFirst.get(pk) ?? 0) + 1);
    else if (g1.d > 4 * (a0.err + b0.err)) fineFirst.delete(pk);
    if (fineFirst.size > 4000) fineFirst.delete(fineFirst.keys().next().value!);
    return g1;
  }
  fineFirst.delete(pk);
  // mezera je vidět, jen je menší než odchylky sítí: jemnější síť ji prokáže (dotyk a průnik mezeru nemají)
  if (near && g1.d > 0) {
    const margin = a1.err + b1.err;
    const d = meshDistance(a1, b1, m, margin / 8, undefined, margin);
    // nejdřív síť jen o málo jemnější než mezera (ocasní plocha u trupu: 0,4 mm místo 0,06 mm), pak nejjemnější
    const near2 = (defl: number) => nearFacesGap({ body: a, whole: a1, mesh: (f, i) => faceMesh(ka, ia, f, i, defl) }, { body: b, whole: b1, mesh: (f, i) => faceMesh(kb, ib, f, i, defl) }, m);
    const fine = d > margin / 8 ? (near2(d / 10) ?? near2(0)) : null;
    if (fine) {
      pairGapStats.separated2++;
      return { separated: true, ...fine };
    }
    const a2 = d > margin / 8 ? meshOf(ka, a, 2, freshA) : null;
    const b2 = a2 ? meshOf(kb, b, 2, freshB) : null;
    const g2 = a2 && b2 ? meshGap(a2, b2, m, undefined, cap) : null;
    if (g2?.separated) {
      pairGapStats.separated2++;
      return g2;
    }
  }
  pairGapStats.undecided++;
  return null;
}

/** nejvýš tolik bodů obálky jednoho dílu (víc vrcholů sítě → zaokrouhlení do mřížky) */
const HULL_MAX = 20_000;
const hullCache = new WeakMap<PairMesh, { pts: Float64Array; pad: number }>();

/**
 * Body obálky dílu pro mez posunu ve spojité kontrole (vlna 24, kolo 11 – RES10-XD-SPOJITE): vrcholy sítě hrubé fáze z mezipaměti
 * (L0, jinak L1; nová síť se nepočítá) – těleso leží v konvexním obalu vrcholů zvětšeném o mez odchylky sítě. Shodné vrcholy
 * (hrany mezi plochami) jednou; je-li jich víc než `HULL_MAX`, jeden vrchol na buňku mřížky a `pad` += úhlopříčka buňky.
 * null = síť dílu není v mezipaměti.
 */
export function meshHull(key: string): { pts: Float64Array; pad: number } | null {
  const m = meshCache.get(`${key}|0`) ?? meshCache.get(`${key}|1`);
  if (!m) return null;
  const hit = hullCache.get(m);
  if (hit) return hit;
  const used = new Uint8Array(m.pos.length / 3);
  for (let i = 0; i < m.tri.length; i++) used[m.tri[i]] = 1;
  const [lo, hi] = m.box;
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  let cell = 0;
  let out: number[] = [];
  for (let round = 0; round < 24; round++) {
    out = [];
    const seen = new Set<string>();
    for (let v = 0; v < used.length; v++) {
      if (!used[v]) continue;
      const x = m.pos[v * 3];
      const y = m.pos[v * 3 + 1];
      const z = m.pos[v * 3 + 2];
      const k = cell ? `${Math.floor((x - lo[0]) / cell)},${Math.floor((y - lo[1]) / cell)},${Math.floor((z - lo[2]) / cell)}` : `${x},${y},${z}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(x, y, z);
    }
    if (out.length / 3 <= HULL_MAX) break;
    cell = cell ? cell * 1.5 : diag / 512;
  }
  const h = { pts: Float64Array.from(out), pad: m.err + cell * Math.sqrt(3) };
  hullCache.set(m, h);
  return h;
}

/** Vyprázdní sítě hrubé fáze (testy; po restartu jádra je modul nový). */
export function clearPairGapCache(): void {
  meshCache.clear();
  infoCache.clear();
  hints.clear();
  fineFirst.clear();
  cachedTris = 0;
  for (const k of Object.keys(pairGapStats) as (keyof typeof pairGapStats)[]) pairGapStats[k] = 0;
}

/**
 * Vlna 25 (A12): sítě dvojice pro kontrolní odhad průniku ze sítí (pair-overlap.ts) – jemnější L1, jinak L0. Jen dvojice, kde
 * aspoň jeden díl má plochy volného tvaru (u dvou analytických těles přesný průnik jádra nechybuje a síť by jen zdržela);
 * null = díl síť nemá (není čisté těleso, příliš mnoho ploch nebo trojúhelníků). `fresh: false` = jen sítě z mezipaměti,
 * `any` = i dvojice jen z analytických ploch (falešný průnik válců ležících na sobě – w28pohyb/phantom.ts).
 */
/** má aspoň jeden z dílů plochy volného tvaru? (jen tam přesný průnik jádra někdy mine – pair-overlap.ts) */
export function pairHasFree(ka: string, a: Shape, kb: string, b: Shape): boolean {
  return !!(infoOf(ka, a).free || infoOf(kb, b).free);
}

export function pairMeshes(ka: string, a: Shape, kb: string, b: Shape, fresh = true, any = false): [PairMesh, PairMesh] | null {
  if (!any && !infoOf(ka, a).free && !infoOf(kb, b).free) return null;
  const a1 = meshOf(ka, a, 1, fresh) ?? meshOf(ka, a, 0, fresh);
  const b1 = a1 ? (meshOf(kb, b, 1, fresh) ?? meshOf(kb, b, 0, fresh)) : null;
  return a1 && b1 ? [a1, b1] : null;
}
