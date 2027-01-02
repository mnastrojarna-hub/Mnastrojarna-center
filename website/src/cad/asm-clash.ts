/**
 * Kolize sestavy: přesné průniky dvojic dílů, mezipaměť dvojic, kontrola po částech a na víc jádrech. Odděleno od asm-kernel.ts
 * (stavba dílů): tvary uložené v souborech `.mcad` platí, dokud se nezmění výpočet tvaru (`scripts/otisk-tvaru.mjs`) – úprava
 * kolizí je tak nezneplatní a velká sestava zákazníka se po nové verzi webu nestaví celá znovu.
 */
import * as r from "replicad";
import { boxCache, breathe, localBox, onLowHeap, partEntry, relOf, rtOf, worldBox, type Rt } from "./asm-kernel";
import { flattenAssembly, hashPair } from "./assembly";
import { pairGap } from "./pair-gap";
import { missedOverlap } from "./pair-overlap";
import type { CadDoc, ComponentSource, Vec3 } from "./types";
import { splineMass } from "./w28motor/spline-mass";
import { phantomOverlap, strayCentroid } from "./w28pohyb/phantom";
import { ownChain } from "./w28pohyb/chain-follow";
import { innerRel } from "./w28pohyb/inner-rel";
import { noteBug } from "./w28hlaseni/quiet";
import { solidArgs } from "./w28jadro/solid-args";
import { stablePartKey } from "./w26pohyb/part-key";
import { OPEN_MAX, type ClashOpts, type OpenPair, type PairRecord } from "./w26pohyb/clash-opts";
import { notScrewDoc } from "./w27hlaseni31/not-screw";
import { shareOf } from "./w28rychlost/clash-pool";
import { partSymmetry, symmetricKey, symmetryNear, type PartSymmetry } from "./w28rychlost/part-symmetry";

type Shape = r.Shape3D;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- vazby OCCT bez typů
type Oc = any;

/**
 * Dvojice kolize: komponenty nejvyšší úrovně, objem průniku, cesty listů; místo průniku ve světových souřadnicích (vlna 22, bod 5):
 * `at` = těžiště, `box` = obálka, `depth` = tloušťka průniku 2·V/S nejtlustšího kusu (tenký plátek pod tolerancí = dotyk).
 */
export type Interference = {
  a: string;
  b: string;
  volume: number;
  aPath?: string[];
  bPath?: string[];
  at?: Vec3;
  box?: [Vec3, Vec3];
  depth?: number;
  /** vlna 25 (A12): přesný průnik jádra vyšel prázdný, sítě dílů ale průnik prokázaly – `volume` je odhad ze sítí (NEOVĚŘENO) */
  mesh?: true;
};
/**
 * Počty jedné kontroly: dvojice listů, odfiltrované obálkou, přesné průniky, znovupoužité z mezipaměti dvojic, nevyhodnotitelné
 * (booleovská operace selhala – dvojice se jako dřív nehlásí).
 */
export type InterferenceStats = {
  pairs: number;
  culled: number;
  exact: number;
  reused: number;
  undetermined: number;
  /** RES8-XB-VYKON: dvojice, jejichž prázdný průnik prokázala hrubá fáze (sítě s mezí odchylky – pair-gap.ts) bez přesného průniku */
  meshed?: number;
  /** vlna 25 (A12): dvojice, kde přesný průnik jádra vyšel prázdný a průnik prokázaly sítě (pair-overlap.ts) */
  missed?: number;
  /** vlna 26 (N22-03): dvojice bez výsledku (nestihly se v čase, jádro selhalo) – nejvýš OPEN_MAX; `openCount` = nestihnuté celkem */
  open?: OpenPair[];
  openCount?: number;
  /** z `reused`: převzaté z dřívějšího běhu (`ClashOpts.seed`) */
  seeded?: number;
  /** nově spočtené dvojice k uložení mezi běhy (`ClashOpts.fresh`) */
  fresh?: Record<string, PairRecord>;
  /** klíče nalezených dvojic (pořadí výsledku), pod kterými si volající uloží jejich zařazení (vlna 27) */
  keys?: string[];
};

/** poloha B vůči A bez zaokrouhlení (klíč souměrného dílu ji ještě otáčí) */
function relExact(A: Rt, B: Rt): number[] {
  const a = A.R;
  const d = [B.t[0] - A.t[0], B.t[1] - A.t[1], B.t[2] - A.t[2]];
  const R = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[i] * B.R[j] + a[3 + i] * B.R[3 + j] + a[6 + i] * B.R[6 + j]));
  return [...R, ...[0, 1, 2].map((i) => a[i] * d[0] + a[3 + i] * d[1] + a[6 + i] * d[2])];
}
/** průnik dvojice v souřadnicích dílu A: objem (NaN = nevyhodnotitelné), těžiště, obálka a tloušťka (vlna 22, bod 5) */
type PairHit = { v: number; c?: Vec3; b?: [Vec3, Vec3]; d?: number; mesh?: true };
/** (díl A, díl B, vzájemná poloha) → průnik */
const pairCache = new Map<string, PairHit>();
/** vlna 26 (N22-03): sestava se 422 díly má přes 88 tisíc dvojic – paměť drží i neprotínající se, jinak „pokračovat“ počítá znovu */
const PAIR_MAX = 200_000;
/** od kolika nerozhodnutých dvojic se hrubá fáze použije i na díly jen z rovin a válců (sítě se zaplatí mnoha dvojicemi) */
const WIDE_FROM = 40;
onLowHeap.add(() => pairCache.clear());
/** uložené dvojice dřívějších běhů a klíče obsahu dílů, které běh přežijí – jádro si je drží, kroky pohybu je neposílají znovu */
const seeds = new Map<string, PairRecord>();
const longKeys = new Map<string, string>();
let lastStats: InterferenceStats = { pairs: 0, culled: 0, exact: 0, reused: 0, undetermined: 0 };

/**
 * Objem průniku A ∩ B s B převedeným do souřadnic A (`m` = zaokrouhlená A⁻¹·B z `relOf`). Výsledek závisí jen na dílech a klíči
 * vzájemné polohy, proto ho plná i přírůstková kontrola počítají stejně. Booleovská operace nemění vstupy (díl A je těleso z mezipaměti), všechny objekty OCCT
 * se hned mažou (replicad `intersect` nechává `BRepAlgoAPI_Common` na úklid GC, nevolá Clear() a staví průnik dvakrát – konstruktor
 * se dvěma tělesy už staví a pak ještě Build()).
 */
function pairVolumeOnce(a: Shape, b: Shape, m: number[], tolerance: number, fuzzy = 0): PairHit {
  return (
    pairCommon(a, b, m, (res) => {
      const oc = r.getOC() as Oc;
      const props = new oc.GProp_GProps();
      let v: number;
      let c: Vec3 | undefined;
      try {
        const fine = splineMass({ wrapped: res }); // plochy z hladkých křivek (MO28-15)
        if (!fine) oc.BRepGProp.VolumeProperties(res, props, false, false, false);
        v = fine ? fine.volume : (props.Mass() as number);
        if (fine) c = v > tolerance ? fine.com : undefined;
        else if (v > tolerance) {
          const g = props.CentreOfMass();
          c = [g.X(), g.Y(), g.Z()];
          g.delete();
        }
      } finally {
        props.delete();
      }
      if (!(v > tolerance) || !c) return { v };
      // místo průniku: obálka a tloušťka (jen u hlášené kolize – dvojice pod prahem se nepočítají)
      return { v, c, ...pieceGeometry(res) };
    }, fuzzy) ?? { v: NaN }
  );
}

/** objem těles tvaru (jen pro kontrolu výsledku průniku) */
function bodyVolume(s: Shape): number {
  const oc = r.getOC() as Oc;
  const props = new oc.GProp_GProps();
  try {
    oc.BRepGProp.VolumeProperties(s.wrapped, props, false, false, false);
    return Math.abs(props.Mass() as number);
  } finally {
    props.delete();
  }
}

/**
 * Průnik, který ve skutečnosti není (LT28-19): jádro u válců ležících na sobě (čep v díře stejného průměru) v některém natočení
 * vrátí celý čep místo prázdna – je větší než menší z těles, nebo v něm žádný bod neleží v obou dílech – nebo zbytek, jehož
 * těžiště leží mimo oba díly (w28pohyb/phantom.ts).
 * Takový výsledek se spočítá znovu s volnou tolerancí; když neprojde ani to, je dvojice přiznaně nerozhodnutá (NaN).
 */
function pairVolume(a: Shape, b: Shape, m: number[], tolerance: number, keys: [string, string]): PairHit {
  let hit = pairVolumeOnce(a, b, m, tolerance);
  if (!(hit.v > tolerance)) return hit;
  const cap = Math.min(bodyVolume(a), bodyVolume(b)) * (1 + 1e-6) + tolerance;
  const wrong = () => hit.v > cap || (hit.v > tolerance && (strayCentroid(a, b, m, hit.c) || phantomOverlap(keys[0], a, keys[1], b, m, hit)));
  for (const fuzzy of [1e-6, 1e-5, 1e-4]) {
    if (!wrong()) return hit;
    hit = pairVolumeOnce(a, b, m, tolerance, fuzzy);
  }
  return wrong() ? { v: NaN } : hit;
}

/**
 * Obálka průniku a jeho tloušťka (vlna 22, bod 5): tloušťka kusu = 2·V/S (plátek tloušťky t a plochy A: 2·A·t / 2·A = t;
 * krychle a: a/3), z kusů se bere NEJTLUSTŠÍ – dvojice je numerický dotyk, jen když je tenký každý kus průniku (tenký plátek
 * vedle skutečného nárazu ho neschová). Selhání měření = bez údaje (dvojice se pak jako dotyk nikdy nezařadí).
 */
function pieceGeometry(res: unknown): { b?: [Vec3, Vec3]; d?: number } {
  const oc = r.getOC() as Oc;
  const out: { b?: [Vec3, Vec3]; d?: number } = {};
  try {
    const box = new oc.Bnd_Box();
    try {
      oc.BRepBndLib.Add(res, box, false);
      if (!box.IsVoid()) {
        const lo = box.CornerMin();
        const hi = box.CornerMax();
        out.b = [
          [lo.X(), lo.Y(), lo.Z()],
          [hi.X(), hi.Y(), hi.Z()],
        ];
        lo.delete();
        hi.delete();
      }
    } finally {
      box.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.pieceGeometry");
    /* obálka je jen údaj o místě */
  }
  try {
    const exp = new oc.TopExp_Explorer(res, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    let d = 0;
    let n = 0;
    try {
      for (; exp.More(); exp.Next()) {
        const s = exp.Current();
        const vp = new oc.GProp_GProps();
        const sp = new oc.GProp_GProps();
        try {
          const fine = splineMass({ wrapped: s });
          if (!fine) {
            oc.BRepGProp.VolumeProperties(s, vp, false, false, false);
            oc.BRepGProp.SurfaceProperties(s, sp, false, false);
          }
          const v = fine ? fine.volume : (vp.Mass() as number);
          const a = fine ? fine.area : (sp.Mass() as number);
          if (v > 1e-9 && a > 1e-9) {
            d = Math.max(d, (2 * v) / a);
            n++;
          }
        } finally {
          vp.delete();
          sp.delete();
        }
      }
    } finally {
      exp.delete();
    }
    if (n) out.d = d;
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.pieceGeometry.2");
    /* bez tloušťky = nikdy dotyk */
  }
  return out;
}

/** bod z lokálních souřadnic listu do světa (R po řádcích, posun) */
const toWorldPt = (m: Rt, p: Vec3): Vec3 => [0, 1, 2].map((i) => m.R[i * 3] * p[0] + m.R[i * 3 + 1] * p[1] + m.R[i * 3 + 2] * p[2] + m.t[i]) as Vec3;

/**
 * Průnik A ∩ B jako těleso v souřadnicích A (`m` = zaokrouhlená A⁻¹·B z `relOf`) – stejný výpočet jako objem kolize, pro
 * zařazení dvojice (clash-detail.ts). Volající výsledek smaže; selhání booleovské operace → null.
 */
export function pairIntersection(a: Shape, b: Shape, m: number[]): Shape | null {
  return pairCommon(a, b, m, (res) => r.cast(res as Parameters<typeof r.cast>[0]) as Shape);
}

/** A ∩ B (B s polohou `m` v souřadnicích A): `take` dostane výsledek OCCT před úklidem (výsledek se pak smaže); selhání → null */
function pairCommon<T>(a: Shape, b: Shape, m: number[], take: (res: unknown) => T, fuzzy = 0): T | null {
  const oc = r.getOC() as Oc;
  const rel = new oc.gp_Trsf();
  rel.SetValues(m[0], m[1], m[2], m[9], m[3], m[4], m[5], m[10], m[6], m[7], m[8], m[11]);
  rel.SetScaleFactor(1); // zaokrouhlená matice → OCCT ji ortogonalizuje; měřítko přesně 1 (tuhá transformace)
  // B jen s polohou (TopLoc_Location), bez kopie geometrie: kopie přes BRepBuilderAPI_Transform nechává po delete() v haldě
  // ~50–80 kB na kopii (sonda: 1000 kopií šroubu M10 → +84 MB), poloha nic nealokuje
  const loc = new oc.TopLoc_Location(rel);
  const moved = b.wrapped.Moved(loc, false);
  loc.delete();
  rel.delete();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const tools = new oc.NCollection_List_TopoDS_Shape();
  const op = new oc.BRepAlgoAPI_Common();
  try {
    solidArgs(a.wrapped, args);
    solidArgs(moved, tools);
    op.SetArguments(args);
    op.SetTools(tools);
    op.SetNonDestructive(true);
    if (fuzzy) op.SetFuzzyValue(fuzzy);
    op.Build();
    if (op.HasErrors() || !op.IsDone()) return null;
    const res = op.Shape();
    try {
      return take(res);
    } finally {
      res.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "asm-kernel.pairCommon");
    return null;
  } finally {
    // Clear() uvolní data průniku (PaveFiller, DS, historie): samotné delete() z vazby WASM je neuvolní – bez Clear() roste halda
    // o ~0,6–1 MB na každý přesný průnik (P7; ověřeno sondou: 200× Common + delete → +139 MB, s Clear() → +0 MB)
    op.Clear();
    op.delete();
    tools.delete();
    args.delete();
    moved.delete();
  }
}

/** příprava poslední kontroly po částech (`ClashOpts.job`): díly a dvojice s překrytými obálkami */
let clashPlan: { job: string } | null = null;
/**
 * Kontrola kolizí listových dílů (i uvnitř podsestav), přírůstkově: světové obálky analyticky z lokální obálky dílu (bez kopií
 * těles), síto obálek, přesný průnik jen pro dvojici (díl A, díl B, vzájemná poloha zaokrouhlená na 1e-7), která ještě nebyla
 * spočtená – opakovaná `kolize` a kroky pohybu s tuhými skupinami tak počítají jen dvojice, jejichž vzájemná poloha se změnila.
 * Dvojici s překrytými obálkami nejdřív rozhodne hrubá fáze (pair-gap.ts – sítě s mezí odchylky): prokazatelně oddělená tělesa
 * mají průnik prázdný a přesný průnik se nepočítá (RES8-XB-VYKON: šnek × šnekové kolo 25 s → 0,1 s na polohu); co hrubá fáze
 * nerozhodne, spočítá jádro přesně jako dřív. `full` = bez mezipaměti a bez hrubé fáze (kontrolní plný výpočet – samé přesné
 * průniky). Výsledek nese `stats` (počty dvojic).
 */
export async function interference(doc: CadDoc, tolerance = 1e-3, opts: { full?: boolean; onProgress?: (done: number, total: number) => void } & ClashOpts = {}): Promise<Interference[] & { stats: InterferenceStats }> {
  const t0 = Date.now();
  const st: InterferenceStats = { pairs: 0, culled: 0, exact: 0, reused: 0, undetermined: 0 };
  type Item = { key: string; source: ComponentSource; path: string[]; body: Shape | null; m: Rt; box: [Vec3, Vec3]; /** obálka ve vlastních osách */ own: [Vec3, Vec3] };
  type Cand = { i: number; j: number; key: string; m: number[]; hit?: PairHit };
  type Plan = { job: string; items: Item[]; pairs: number; cands: Cand[]; shares: Map<number, Map<string, number>>; units: Map<Cand, string>; /** výsledky podle výseče souměrného dílu – platí i pro další dávky */ twins: Map<string, PairHit>; /** dvojice, které hrubá fáze nerozhodla – další dávka je znovu nezkouší */ tried: Set<string> };
  const kept = opts.job !== undefined && clashPlan && (clashPlan as Plan).job === opts.job ? (clashPlan as Plan) : null;
  const items: Item[] = kept?.items ?? [];
  // vlastní odkaz na tělesa dílů po dobu kontroly (mezipaměť dílů by je jinak mohla uvolnit uprostřed)
  const held = new Map<string, Shape>();
  const out = [] as unknown as Interference[] & { stats: InterferenceStats };
  /** těleso dílu – jen pro dvojice s překrytými obálkami (kolo 17f: obří sestava nedrží B-rep všech dílů) */
  const bodyOf = async (it: Item): Promise<Shape | null> => {
    if (it.body) return it.body;
    let b = held.get(it.key);
    if (!b) {
      const e = await partEntry(it.key, it.source);
      if (!e.body) return null;
      b = e.body.clone() as Shape;
      held.set(it.key, b);
    }
    it.body = b;
    return b;
  };
  try {
    if (!kept) for (const f of flattenAssembly(doc)) {
      if (f.hidden) continue;
      let lb = boxCache.get(f.key);
      if (!lb) {
        const e = await partEntry(f.key, f.comp.source);
        if (!e.body) continue;
        lb = localBox(f.key, e.body);
      }
      const m = rtOf(f.placement);
      items.push({ key: f.key, source: f.comp.source, path: f.path, body: null, m, box: worldBox(lb, m), own: lb });
    }
    const EPS = 1e-6;
    // hrubá fáze řazením a průchodem po ose X (sweep and prune): u 20 000 listů 2·10⁸ dvojic → jen dvojice s překrytím v X;
    // dvojice se pak zpracují ve stejném pořadí (i < j) jako dřív – výsledky i počty `pairs` / `culled` beze změny
    const n = items.length;
    st.pairs = (n * (n - 1)) / 2;
    const order = kept ? [] : items.map((_, k) => k).sort((a, b) => items[a].box[0][0] - items[b].box[0][0]);
    const cand: number[] = [];
    for (let x = 0; x < order.length; x++) {
      const ia = order[x];
      const [a0, a1] = items[ia].box;
      for (let y = x + 1; y < n; y++) {
        const ib = order[y];
        const [b0, b1] = items[ib].box;
        if (b0[0] > a1[0] + EPS) break;
        if (a1[1] + EPS < b0[1] || b1[1] + EPS < a0[1] || a1[2] + EPS < b0[2] || b1[2] + EPS < a0[2] || b1[0] + EPS < a0[0]) continue;
        cand.push(Math.min(ia, ib) * n + Math.max(ia, ib));
      }
    }
    cand.sort((a, b) => a - b);
    const plan: Plan = kept ?? { job: opts.job ?? "", items, pairs: st.pairs, cands: [], shares: new Map(), units: new Map(), twins: new Map(), tried: new Set() };
    const inner = kept ? null : innerRel(doc);
    const own = opts.chainsOut ? ownChain(doc) : null;
    if (!kept) for (const c0 of cand) {
      const i = Math.floor(c0 / n);
      const j = c0 - i * n;
      if (own?.(items[i].path[0], items[j].path[0])) continue;
      // díly téže podsestavy: poloha z ní, ne přes svět – v pohybu se nemění ani o zaokrouhlení (w28pohyb/inner-rel.ts)
      const inside = inner!(items[i].path, items[j].path);
      const rel = inside ? relOf(rtOf(inside[0]), rtOf(inside[1])) : relOf(items[i].m, items[j].m);
      plan.cands.push({ i, j, key: `${items[i].key}|${items[j].key}|${rel.key}`, m: rel.m });
    }
    if (opts.job !== undefined) clashPlan = plan;
    st.culled = st.pairs - plan.cands.length;
    let cands: Cand[] = plan.cands.map((c) => ({ ...c, hit: undefined }));
    let queue: Cand[] = [];
    const remember = (key: string, hit: PairHit) => {
      if (pairCache.size >= PAIR_MAX) pairCache.delete(pairCache.keys().next().value!);
      pairCache.set(key, hit);
    };
    // trvalý klíč: soubor (STEP…) má v klíči dílu jen délku a kraje dat – mezi běhy rozhoduje otisk celého obsahu
    if (opts.seed) for (const k in opts.seed) seeds.set(k, opts.seed[k]);
    const long = longKeys;
    if (long.size > PAIR_MAX) long.clear();
    const persist = !!(opts.seed || opts.fresh);
    const longKey = (c: Cand) => `${long.get(items[c.i].key)}|${long.get(items[c.j].key)}|${c.key.slice(c.key.lastIndexOf("|") + 1)}`;
    if (persist)
      for (const f of flattenAssembly(doc))
        if (!long.has(f.key)) long.set(f.key, f.comp.source.kind === "file" ? `${f.key}.${hashPair(f.comp.source.data).map((v) => v.toString(36)).join("")}` : f.comp.source.kind === "part" ? stablePartKey(f.comp.source.doc) : f.key);
    for (const c of cands) {
      if (!opts.full) {
        c.hit = pairCache.get(c.key);
        if (!c.hit && persist && seeds.size) {
          const s = seeds.get(longKey(c));
          if (s) {
            remember(c.key, (c.hit = { ...s, v: s.v ?? NaN } as PairHit));
            st.seeded = (st.seeded ?? 0) + 1;
          }
        }
      }
      if (c.hit) st.reused++;
      else queue.push(c);
    }
    const spent = () => opts.ms !== undefined && Date.now() - t0 >= opts.ms;
    const wide = !opts.full && (queue.length >= WIDE_FROM || !!opts.share);
    let done = 0;
    let told = Date.now();
    // VE28-09: lopatka v kterékoli drážce souměrného disku = tatáž dvojice, jen pootočená
    const symmetries = new Map<string, PartSymmetry | null>();
    const symmetryOf = (it: Item) => {
      let s = symmetries.get(it.key);
      if (s === undefined) symmetries.set(it.key, (s = it.source.kind === "part" ? partSymmetry(it.source.doc) : null));
      return s;
    };
    const twins = plan.twins;
    /** klíč výseče; `all` = platí i místo kolize (v souřadnicích A se otočením B o výseč nic nemění), jinak jen „bez kolize“ */
    const twinOf = (c: Cand): { key: string; all: boolean } | null => {
      const [a, b] = [items[c.i], items[c.j]];
      // vybere se díl, který je pro druhý v dosahu plně rotační; jinak kterýkoli se známou výsečí
      let best: { key: string; all: boolean } | null = null;
      const m = relExact(a.m, b.m);
      for (const side of [true, false]) {
        const s0 = symmetryOf(side ? b : a);
        const s = s0 && symmetryNear(m, s0, side ? a.own : b.own, side);
        const k: string | null = s && (!best || !s.n) ? symmetricKey(m, s, side) : null;
        if (k) best = { key: `${a.key}|${b.key}|${side ? "B" : "A"}${k}`, all: side };
        if (k && !s!.n) break;
      }
      return best;
    };
    if (opts.share && opts.share.of > 1) {
      // dělí se VŠECHNY dvojice, ne jen zbývající: rozdělení je pak stejné v každém jádře i v každé další dávce
      const { i, of } = opts.share;
      if (!plan.units.size) for (const c of plan.cands) plan.units.set(c, twinOf(c)?.key ?? c.key);
      let share = plan.shares.get(of);
      if (!share) plan.shares.set(of, (share = shareOf(plan.cands.map((c) => ({ a: items[c.i].key, b: items[c.j].key, unit: plan.units.get(c)! })), of)));
      cands = cands.filter((_, k) => share.get(plan.units.get(plan.cands[k])!) === i);
      queue = cands.filter((c) => !c.hit);
    }
    const settle = (c: Cand, hit: PairHit) => {
      c.hit = hit;
      remember(c.key, hit);
      if (!opts.full && !Number.isNaN(hit.v)) {
        const t = twinOf(c);
        if (t && (t.all || hit.v <= tolerance)) twins.set(t.key, hit);
      }
      if (opts.fresh) (st.fresh ??= {})[longKey(c)] = { ...hit, v: Number.isNaN(hit.v) ? null : hit.v };
      done++;
      if (opts.onProgress && Date.now() - told >= 1000) {
        told = Date.now();
        opts.onProgress(done, queue.length);
      }
    };
    // stejná dvojice (díl, díl, vzájemná poloha) se v jednom běhu počítá jednou
    const settled = (c: Cand) => {
      if (opts.full) return false;
      const h = pairCache.get(c.key);
      if (h) {
        c.hit = h;
        done++;
      } else {
        const t = twinOf(c);
        const w = t && twins.get(t.key);
        if (!w) return false;
        settle(c, w);
      }
      st.reused++;
      return true;
    };
    /** tělesa dvojice – jen když je ji opravdu třeba počítat; bez tělesa je dvojice nerozhodnutá (přiznaná, ne tiše vynechaná) */
    const bodies = async (c: Cand): Promise<[Shape, Shape] | null> => {
      await breathe();
      const A = await bodyOf(items[c.i]);
      const B = await bodyOf(items[c.j]);
      if (A && B) return [A, B];
      c.hit = { v: NaN };
      done++;
      return null;
    };
    // 1. hrubá fáze všech dvojic (sítě s mezí odchylky prokázaly prázdný průnik – RES8-XB-VYKON), 2. přesný průnik zbytku
    for (const c of queue) {
      if (opts.full || spent()) break;
      if (plan.tried.has(c.key) || settled(c)) continue;
      const ab = await bodies(c);
      if (ab && pairGap(items[c.i].key, ab[0], items[c.j].key, ab[1], c.m, wide, true)?.separated) {
        st.meshed = (st.meshed ?? 0) + 1;
        settle(c, { v: 0 });
      } else plan.tried.add(c.key);
    }
    for (const c of queue) {
      if (c.hit) continue;
      if (spent() && done > 0) break; // aspoň jedna dvojice na volání – „pokračovat“ se vždy posune
      if (settled(c)) continue;
      const ab = await bodies(c);
      if (!ab) continue;
      let hit = pairVolume(ab[0], ab[1], c.m, tolerance, [items[c.i].key, items[c.j].key]);
      if (pairVolumeHook) hit = pairVolumeHook(hit);
      st.exact++;
      // vlna 25 (A12): prázdný přesný průnik u překrytých obálek ověřit sítěmi (jádro průnik ploch volného tvaru někdy mine)
      if (!(hit.v > tolerance) && !Number.isNaN(hit.v)) {
        const x = missedOverlap(items[c.i].key, ab[0], items[c.j].key, ab[1], c.m, tolerance);
        if (x) {
          hit = x;
          st.missed = (st.missed ?? 0) + 1;
        }
      }
      settle(c, hit);
    }
    const open = (c: Cand, why: OpenPair["why"]) => {
      const l = (st.open ??= []);
      if (l.length < OPEN_MAX) l.push({ aPath: items[c.i].path, bPath: items[c.j].path, why });
    };
    for (const c of cands) {
      if (!c.hit) {
        st.openCount = (st.openCount ?? 0) + 1;
        open(c, "time");
        continue;
      }
      const hit = c.hit;
      const v = hit.v;
      if (Number.isNaN(v)) {
        st.undetermined++;
        open(c, "kernel");
      } else if (v > tolerance) {
        // zařazení dvojice závisí i na názvu (vodicí sloupek, kolík… není šroub)
        if (persist) (st.keys ??= []).push(longKey(c) + ([c.i, c.j].some((k) => items[k].source.kind === "part" && notScrewDoc((items[k].source as { doc: CadDoc }).doc)) ? "n" : ""));
        out.push({
          a: items[c.i].path[0],
          b: items[c.j].path[0],
          volume: v,
          aPath: items[c.i].path,
          bPath: items[c.j].path,
          // místo průniku ve světě (průnik je v souřadnicích listu A): těžiště, obálka, tloušťka
          ...(hit.c ? { at: toWorldPt(items[c.i].m, hit.c) } : {}),
          ...(hit.b ? { box: worldBox(hit.b, items[c.i].m) } : {}),
          ...(hit.d !== undefined ? { depth: hit.d } : {}),
          ...(hit.mesh ? { mesh: true as const } : {}),
        });
      }
    }
  } finally {
    for (const b of held.values()) b.delete();
    for (const it of items) it.body = null; // přípravu může použít další dávka, tělesa jsou uvolněná
  }
  lastStats = st;
  out.stats = st;
  return out;
}

/** vlna 25 (A12), jen testy: náhrada výsledku přesného průniku dvojice (simulace jádra, které průnik mine); null = vypnuto */
let pairVolumeHook: ((h: { v: number }) => { v: number }) | null = null;
export const setPairVolumeHook = (f: ((h: { v: number }) => { v: number }) | null): void => {
  pairVolumeHook = f;
};

/** Počty poslední kontroly kolizí (in-process volající; přes worker nesou počty pole výsledku `stats`). */
export const interferenceStats = (): InterferenceStats => ({ ...lastStats });
/** Vyprázdní mezipaměť dvojic a obálek (testy; po restartu jádra je modul nový). */
export function clearInterferenceCache(): void {
  clashPlan = null;
  pairCache.clear();
  boxCache.clear();
  seeds.clear();
}
