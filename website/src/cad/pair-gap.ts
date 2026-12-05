/**
 * Hrubá fáze kolizí a vůle v jádře (vlna 24, kolo 9 – RES8-XB-VYKON): sítě dílů pro `pair-mesh.ts` a rozhodnutí dvojice.
 *
 * Síť dílu se počítá jednou na obsah dílu (klíč `partEntry`) z KOPIE tělesa – síť zapsaná do sdíleného tělesa by změnila
 * zobrazení, export STL i obálky ploch v booleovských operacích. Dvě úrovně:
 *  - L0: odchylka jako síť zobrazení (`meshTolerance` – 1/2000 úhlopříčky, nejméně 0,01 mm) – rozhodne dvojice s mezerou nad
 *    zhruba 3× součet odchylek (ložisko na čepu s vůlí 0,1 mm, díly vedle sebe);
 *  - L1: osmkrát jemnější (nejméně 2e-5 úhlopříčky) – jen pro dvojice, které L0 nerozhodla (zuby soukolí s vůlí setin mm).
 * Co nerozhodne ani L1 (dotyk, průnik, uložení bez vůle), spočítá přesně jádro jako dřív. Mez odchylky sítě: 2 × požadovaná
 * lineární odchylka + největší tolerance tvaru + zaokrouhlení souřadnic sítě (float32).
 * Cena: hrubá fáze se vyplatí jen tam, kde je přesný výpočet drahý – u dvojice dvou těles s plochami volného tvaru (B-spline…).
 * Dvojici dvou analytických těles (roviny, válce, kužele, koule, toroidy) počítá jádro přesně hned; síť dílu volného tvaru se
 * pro dvojici s analytickým dílem nepočítá (pružina mezi deskami: síť 11 s proti přesnému průniku ve zlomku sekundy), jen se
 * použije, je-li už spočtená (kolo × čep v pohybu soukolí).
 */
import * as r from "replicad";
import { BIG_FACES } from "./mesh-budget";
import { meshTolerance } from "./fastbool";
import { buildPairMesh, meshGap, type MeshGap, type PairMesh, type RelM } from "./pair-mesh";

type Shape = r.Shape3D;
type Oc = any;

/** úhlová odchylka sítí hrubé fáze (rozhoduje lineární; úhlová jen ubírá trojúhelníky) */
const ANGULAR = 0.5;
/** díly s více plochami se hrubou fází nezkoumají (síť by trvala déle než přesný výpočet) */
const MAX_FACES = 20 * BIG_FACES;
/** nejvýš tolik trojúhelníků jedné sítě L1 (odhad z L0); víc → přesný výpočet */
const MAX_TRIS = 1_500_000;
/** součet trojúhelníků sítí v mezipaměti (LRU) */
const CACHE_TRIS = 4_000_000;

/** `free` = plochy volného tvaru (B-spline, Bézier, rotační / tažené / ekvidistantní plochy) – 0 = jen analytické plochy */
type Info = { faces: number; free: number; solid: boolean; tol: number; diag: number };
const infoCache = new Map<string, Info>();
const meshCache = new Map<string, PairMesh | null>();
let cachedTris = 0;
/** počty pro měření a testy: sítě (úroveň), rozhodnuté dvojice, přesné výpočty po neúspěchu hrubé fáze */
export const pairGapStats = { meshes0: 0, meshes1: 0, separated0: 0, separated1: 0, undecided: 0, meshMs: 0, meshMs0: 0, meshMs1: 0, tris0: 0, tris1: 0 };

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

const deflOf = (diag: number, level: 0 | 1) => {
  const d0 = meshTolerance(diag);
  return level === 0 ? d0 : Math.max(d0 / 8, diag * 2e-5, 1e-4);
};

/**
 * Síť dílu úrovně `level` (z kopie tělesa); null = díl se hrubou fází nerozhoduje. `fresh: false` = novou síť nepočítat (jen
 * z mezipaměti) – undefined = síť zatím není.
 */
function meshOf(key: string, body: Shape, level: 0 | 1, fresh = true): PairMesh | null | undefined {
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
    const defl = deflOf(info.diag, level);
    const coarse = level === 1 ? meshCache.get(`${key}|0`) : undefined;
    // odhad počtu trojúhelníků L1 z L0 (u zakřivených ploch roste s 1 / odchylka)
    const est = coarse ? (coarse.triangles * deflOf(info.diag, 0)) / defl : 0;
    if (est <= MAX_TRIS) {
      const t0 = Date.now();
      out = meshCopy(body, defl, info);
      pairGapStats[level === 0 ? "meshMs0" : "meshMs1"] += Date.now() - t0;
      if (out) {
        pairGapStats[level === 0 ? "meshes0" : "meshes1"]++;
        pairGapStats[level === 0 ? "tris0" : "tris1"] += out.triangles;
      }
    }
  }
  meshCache.set(ck, out);
  cachedTris += out?.triangles ?? 0;
  while (cachedTris > CACHE_TRIS && meshCache.size > 1) {
    const [k, m] = meshCache.entries().next().value!;
    meshCache.delete(k);
    cachedTris -= m?.triangles ?? 0;
  }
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
  } catch {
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
 * nerozhodla (dotyk, průnik, díl bez sítě) – rozhodne přesný výpočet.
 */
export function pairGap(ka: string, a: Shape, kb: string, b: Shape, m: RelM): MeshGap | null {
  // cena: síť dílu volného tvaru stojí sekundy (pružina 1 s, jemná 10 s), přesný výpočet s analytickým tělesem zlomek sekundy.
  // Dvojice dvou analytických těles → přesně; síť dílu volného tvaru se počítá jen pro dvojici se dvěma takovými díly (tam je
  // přesný výpočet drahý), s analytickým dílem se jen použije, už-li je v mezipaměti (např. kolo × čep v pohybu soukolí).
  const ia = infoOf(ka, a);
  const ib = infoOf(kb, b);
  if (!ia.free && !ib.free) return null;
  const freshA = !ia.free || ib.free > 0;
  const freshB = !ib.free || ia.free > 0;
  if ((!freshA && !meshCache.has(`${ka}|0`)) || (!freshB && !meshCache.has(`${kb}|0`))) return null;
  const a0 = meshOf(ka, a, 0, freshA);
  const b0 = a0 ? meshOf(kb, b, 0, freshB) : null;
  if (!a0 || !b0) return null;
  const g0 = meshGap(a0, b0, m);
  if (g0.separated) {
    pairGapStats.separated0++;
    return g0;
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
  const g1 = meshGap(a1, b1, m);
  if (g1.separated) {
    pairGapStats.separated1++;
    return g1;
  }
  pairGapStats.undecided++;
  return null;
}

/** Vyprázdní sítě hrubé fáze (testy; po restartu jádra je modul nový). */
export function clearPairGapCache(): void {
  meshCache.clear();
  infoCache.clear();
  cachedTris = 0;
  for (const k of Object.keys(pairGapStats) as (keyof typeof pairGapStats)[]) pairGapStats[k] = 0;
}
