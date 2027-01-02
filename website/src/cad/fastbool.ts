/**
 * Rychlejší booleovské operace (odebrat / sjednotit / průnik) – náhrada metod `cut`, `fuse`, `intersect` replicadu.
 *
 * 1. replicad staví každou operaci DVAKRÁT: konstruktor `BRepAlgoAPI_Cut(a, b)` ji v jádře rovnou spočítá a replicad pak
 *    volá `Build()` znovu. Tady se operace zadá seznamem těles a spočítá jednou (poloviční čas u všech prvků).
 * 2. Jádro vybírá dvojice ploch k průsečíku podle obálek ploch. U toroidních ploch (rotace oblouku, zaoblení) je obálka bez
 *    sítě hrubý odhad přes celý prstenec i výšku – nástroj se pak zkouší proti stovkám ploch, kterých se nedotýká (oběžné kolo:
 *    4 s na jednu díru). Když má těleso síť, bere jádro obálky z ní a jsou těsné. Zakřivené plochy větších těles se proto před operací
 *    zasíťují (síť zůstává na nezměněných plochách i ve výsledku, takže se počítá jen pro nové plochy a využije ji i zobrazení).
 */
import * as r from "replicad";
import { exactCheck } from "./check";
import { volumeOf } from "./w28motor/spline-mass";
import { kernelVolume } from "./w28rychlost/quick-volume";
import { setSizeHint, sizeOf } from "./fastbox";
import { noteBug } from "./w28hlaseni/quiet";

type Shape = r.Shape3D;
type ExactBoolOpts = { nonDestructive?: boolean; useOBB?: boolean };
type BoolOpts = ExactBoolOpts & { optimisation?: "none" | "commonFace" | "sameFace"; simplify?: boolean; /** ověření výsledku přímo z tvaru (w28rychlost/half-cut.ts) */ sure?: (out: Shape) => boolean; /** objem a platnost výsledku si ověří volající – sjednocení ploch je podruhé neměří (MO28-105) */ checked?: boolean };
type OC = any;

/** od kolika ploch se těleso před operací síťuje (malá tělesa problém s obálkami nemají) */
const PREMESH_MIN_FACES = 24;

function atLeastFaces(oc: OC, wrapped: unknown, n: number): boolean {
  const en = oc.TopAbs_ShapeEnum;
  const ex = new oc.TopExp_Explorer(wrapped, en.TopAbs_FACE, en.TopAbs_SHAPE);
  let k = 0;
  try {
    while (ex.More() && k < n) {
      k++;
      ex.Next();
    }
  } finally {
    ex.delete();
  }
  return k >= n;
}

/** jemnost sítě podle velikosti tělesa – stejné pravidlo jako pro zobrazení (build.ts, shapeResult), aby se síť počítala jen jednou */
export const meshTolerance = (diag: number) => Math.max(0.01, (diag || 100) / 2000);
export const MESH_ANGULAR = 0.2;

/** s jakou jemností už těleso síť má (tvary se po vzniku nemění) – opakovaný průchod všemi plochami se pak vynechá */
const meshedAt = new WeakMap<object, number>();
/**
 * MO28-105: tělesa, která kontrolou jádra (BRepCheck) už prošla a od té doby se nezasíťovala – síť do výsledku kontroly vstupuje.
 * Sjednocení ploch kontroluje každý výsledek s válcem kolem dokola; kontrola prvku se ho hned nato ptala znovu na totéž.
 */
const sound = new WeakSet<object>();
export const knownSound = (shape: object): boolean => sound.has(shape);
/** Zasíťuje těleso stejně jako zobrazení (jen plochy, které síť ještě nemají). */
export function meshShape(shape: Shape) {
  const oc: OC = r.getOC();
  const tolerance = meshTolerance(sizeOf(shape));
  if (meshedAt.get(shape) === tolerance) return;
  sound.delete(shape);
  const m = new oc.BRepMesh_IncrementalMesh(shape.wrapped, tolerance, false, MESH_ANGULAR, false);
  m.delete();
  meshedAt.set(shape, tolerance);
}
/**
 * Má každá plocha tělesa síť a každá hrana lomenou čáru? Po průchodu sítě to neplatí jen u vadných ploch (sebeprotínající
 * obrys) – zobrazení je pak zkusí zasíťovat znovu jinou cestou a teprve po tomto druhém průchodu je stav tělesa konečný.
 */
export function meshComplete(shape: Shape): boolean {
  const oc: OC = r.getOC();
  try {
    return !!oc.BRepTools.Triangulation(shape.wrapped, 1e9, false);
  } catch (bug0) {
    noteBug(bug0, "fastbool.meshComplete");
    return true;
  }
}
/** Další průchod sítě týmž nastavením (to, co s tělesem udělá zobrazení): doplní plochy, které v prvním průchodu síť nedostaly. */
export function remeshShape(shape: Shape) {
  sound.delete(shape);
  const oc: OC = r.getOC();
  const m = new oc.BRepMesh_IncrementalMesh(shape.wrapped, meshTolerance(sizeOf(shape)), false, MESH_ANGULAR, false);
  m.delete();
}

/** obálka tvarů jen z geometrie (bez sítě), zvětšená o vůli pro toleranci operace */
function roughBox(oc: OC, shapes: unknown[]): { IsOut(b: unknown): boolean; delete(): void } {
  const box = new oc.Bnd_Box();
  for (const s of shapes) oc.BRepBndLib.Add(s, box, false);
  box.Enlarge(0.5);
  return box;
}

/**
 * Zasíťuje kulové a toroidní plochy tělesa (jen ty, které síť ještě nemají) – kvůli těsným obálkám ploch v booleovské operaci. Rovina,
 * válec a kužel mají těsnou obálku i bez sítě: deska s 90 dírami se dřív před každou další dírou síťovala celá znovu a čas
 * rostl s druhou mocninou počtu děr (27 z 38 s – VE28-13). Těleso s tvarovou plochou (lopatka) se síťuje celé: lomená čára
 * tam zrychlí i obálky hladkých hran sousedních ploch.
 *
 * `others` = druhá strana operace: plocha, jejíž hrubá obálka (bez sítě, vždy větší než těsná) se s ní nedotýká, se s ničím
 * protínat nemůže – síť by jen stála čas (28 zaoblení mimo dosah díry = 0,3 s u každého prvku).
 */
export function premesh(shape: Shape, others?: Shape[]) {
  sound.delete(shape);
  const oc: OC = r.getOC();
  try {
    if (!atLeastFaces(oc, shape.wrapped, PREMESH_MIN_FACES) || meshedAt.has(shape)) return;
    const T = oc.GeomAbs_SurfaceType;
    const plain = [T.GeomAbs_Plane, T.GeomAbs_Cylinder, T.GeomAbs_Cone];
    const comp = new oc.TopoDS_Compound();
    const builder = new oc.TopoDS_Builder();
    const ex = new oc.TopExp_Explorer(shape.wrapped, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    let n = 0;
    let free = false;
    let reach: { IsOut(b: unknown): boolean; delete(): void } | null = null;
    try {
      builder.MakeCompound(comp);
      for (; ex.More(); ex.Next()) {
        const cur = ex.Current();
        const face = oc.TopoDS.Face(cur);
        cur.delete();
        try {
          const ad = new oc.BRepAdaptor_Surface(face, false);
          const type = ad.GetType();
          ad.delete();
          if (plain.includes(type)) continue;
          if (type !== T.GeomAbs_Torus && type !== T.GeomAbs_Sphere) {
            free = true;
            break;
          }
          if (others) {
            reach ??= roughBox(oc, others.map((o) => o.wrapped));
            const own = roughBox(oc, [face]);
            const far = reach!.IsOut(own);
            own.delete();
            if (far) continue;
          }
          builder.Add(comp, face);
          n++;
        } finally {
          face.delete();
        }
      }
      if (free) meshShape(shape);
      else if (n) new oc.BRepMesh_IncrementalMesh(comp, meshTolerance(sizeOf(shape)), false, MESH_ANGULAR, false).delete();
    } finally {
      reach?.delete();
      ex.delete();
      builder.delete();
      comp.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "fastbool.premesh");
    /* síť je jen urychlení – operace proběhne i bez ní */
  }
}

/**
 * Tolerance modelu (mm) pro OPAKOVANOU booleovskou operaci: 1e-7 × úhlopříčka, nejméně 1e-5 a nejvýš 1e-4 mm. Jádro samo
 * počítá přesně (1e-7 mm) a tak běží každá operace napoprvé – stejně jako dřív. Tolerance se použije, až když přesný výsledek
 * nese příznak vady (shape-health.ts): souřadnice zadané na 5–6 desetinných míst a směrové vektory rovin na 6 míst se od
 * „stejné“ plochy tělesa liší o 1e-5 mm i víc a u tečných a souběžných ploch z toho vznikají zbytky, vrcholy s tolerancí
 * tisíckrát větší nebo se operace neprovede vůbec (střižnice se zadním odlehčením: klín tečný ke kuželu).
 *
 * Proč ne tolerance u každé operace: plochy bližší než tolerance jádro spojí, i když totožné být nemají. Dvě díry, které se
 * překrývají o 1e-5 mm, se protínají ve dvou přímkách 0,014 mm od sebe – s tolerancí z nich je jedna hrana s tolerancí
 * vrcholu 0,007 mm, neplatné těleso a síť, která se počítá minuty. Kanál, který prorazí plochu o 1e-5 mm, se uzavře (chybí
 * 2,4 mm³ a export STEP dá dvě tělesa). Ramena zkrutné pružiny se s tolerancí nespojí se závity.
 */
export const baseFuzzy = (size: number) => Math.min(1e-4, Math.max(1e-5, (size || 100) * 1e-7));
const exact = () => 0;
let tolerance: (size: number) => number = exact;
/**
 * Pravidlo tolerance PRVNÍHO pokusu každé operace (mm); výchozí je 0 = přesné jádro. Jen pro měření a testy (např. `baseFuzzy`
 * = tolerance u každé operace); `null` vrátí výchozí. Vrací předchozí pravidlo.
 */
export function setBooleanTolerance(rule: ((size: number) => number) | null): (size: number) => number {
  const before = tolerance;
  tolerance = rule ?? exact;
  return before;
}

/** druh booleovské operace */
export type BoolKind = "Cut" | "Fuse" | "Common";
/**
 * Kontrola výsledku každé operace (shape-health.ts): dostane výsledek (`null`, když přesná operace skončila chybou jádra)
 * a operaci (druh, původní těleso, nástroje a funkci, která ji zopakuje s tolerancí v mm) a vrátí těleso, které se použije
 * (`null` = náhrada za neúspěšnou operaci není, chyba platí). Bez registrace se výsledek bere tak, jak je.
 */
type BooleanGuard = (out: Shape | null, op: { kind: BoolKind; a: Shape; tools: Shape[]; redo: (fuzzy: number) => Shape }) => Shape | null;
let guard: BooleanGuard | null = null;
export function setBooleanGuard(g: BooleanGuard | null): BooleanGuard | null {
  const before = guard;
  guard = g;
  return before;
}

function run(kind: BoolKind, a: Shape, b: Shape | Shape[], opts?: BoolOpts): Shape {
  const op = { kind, a, tools: Array.isArray(b) ? b : [b], redo: (fuzzy: number) => runOnce(kind, a, b, opts, fuzzy), ...(opts?.sure ? { sure: opts.sure } : {}) };
  let out: Shape;
  try {
    out = runOnce(kind, a, b, opts, tolerance(sizeOf(a)));
  } catch (e) {
    const rescued = guard ? guard(null, op) : null;
    if (!rescued) throw e;
    return rescued;
  }
  return (guard ? guard(out, op) : null) ?? out;
}

/** Jedna operace bez kontroly výsledku (ověřovací průnik tělesa s nástroji v shape-health.ts); `fuzzy` = tolerance v mm, 0 = přesně. */
export function booleanOnce(kind: BoolKind, a: Shape, tools: Shape[], fuzzy = 0, opts: ExactBoolOpts = {}): Shape {
  return runOnce(kind, a, tools, { ...opts, simplify: false }, fuzzy);
}

/** do kolika ploch výsledku se po sjednocení ploch porovná objem (QA3-B11) */
const SIMPLIFY_CHECK_FACES = 400;
const faceCount = (s: Shape, limit: number): number => subCount(s, "TopAbs_FACE", limit);
const edgeCount = (s: Shape): number => subCount(s, "TopAbs_EDGE", Infinity);
function subCount(s: Shape, kind: "TopAbs_FACE" | "TopAbs_EDGE", limit: number): number {
  const oc: OC = r.getOC();
  const ex = new oc.TopExp_Explorer(s.wrapped, oc.TopAbs_ShapeEnum[kind], oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  let n = 0;
  try {
    for (; ex.More() && n <= limit; ex.Next()) n++;
  } finally {
    ex.delete();
  }
  return n;
}

/**
 * REG-2-2 (vlna 24 kolo 4): plochy bez hranic (bez jediné hrany). Sjednocení ploch umí slít dvě plochy anuloidu (rotace kružnice
 * o 360°) do jedné plochy „v přirozených mezích“ bez drátu – BRepCheck ji přijme, ale zapisovač STEP ji (a s ní celé těleso)
 * tiše vynechá: STEP dílu s kvádrem a anuloidem nesl jen kvádr. Takové sjednocení se nepřijme.
 */
function wirelessFaces(s: Shape): number {
  const oc: OC = r.getOC();
  const ex = new oc.TopExp_Explorer(s.wrapped, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  let n = 0;
  try {
    for (; ex.More(); ex.Next()) {
      const cur = ex.Current();
      const ee = new oc.TopExp_Explorer(cur, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
      try {
        if (!ee.More()) n++;
      } finally {
        ee.delete();
        cur.delete();
      }
    }
  } finally {
    ex.delete();
  }
  return n;
}

/**
 * Q-B03: má tvar B-spline hranu, jejíž 3D křivka je od křivky na některé její ploše dál než tolerance hrany (vzorkováno
 * 16 body)? Takovou hranu dělá spojování hran do jedné B-spline v sjednocení ploch – přesná kontrola pak plochy odmítne.
 */
function bsplineEdgesOff(s: Shape): boolean {
  type Handle = { delete(): void };
  /** převedený odkaz; ten původní z průchodu se hned uvolní (držel by v jádře celý tvar) */
  const as = (h: Handle, to: (s: unknown) => Handle) => {
    const out = to(h);
    h.delete();
    return out;
  };
  const oc = r.getOC() as unknown as {
    TopExp_Explorer: new (s: unknown, a: unknown, b: unknown) => { More(): boolean; Current(): Handle; Next(): void; delete(): void };
    TopAbs_ShapeEnum: Record<"TopAbs_FACE" | "TopAbs_EDGE" | "TopAbs_SHAPE", unknown>;
    TopoDS: { Edge(s: unknown): Handle; Face(s: unknown): Handle };
    BRep_Tool: { Tolerance(e: unknown): number; Degenerated(e: unknown): boolean };
    GeomAbs_CurveType: { GeomAbs_BSplineCurve: unknown };
    BRepAdaptor_Curve: new (e: unknown, f?: unknown) => { GetType(): unknown; FirstParameter(): number; LastParameter(): number; Value(t: number): { Distance(p: unknown): number; delete(): void }; delete(): void };
  };
  const fx = new oc.TopExp_Explorer(s.wrapped, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  try {
    for (; fx.More(); fx.Next()) {
      const face = as(fx.Current(), oc.TopoDS.Face);
      const ex = new oc.TopExp_Explorer(face, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
      try {
        for (; ex.More(); ex.Next()) {
          const e = as(ex.Current(), oc.TopoDS.Edge);
          if (oc.BRep_Tool.Degenerated(e)) {
            e.delete();
            continue;
          }
          const c3 = new oc.BRepAdaptor_Curve(e);
          let cs: InstanceType<typeof oc.BRepAdaptor_Curve> | null = null;
          try {
            if (c3.GetType() !== oc.GeomAbs_CurveType.GeomAbs_BSplineCurve) continue;
            cs = new oc.BRepAdaptor_Curve(e, face);
            const tol = oc.BRep_Tool.Tolerance(e);
            const a = c3.FirstParameter();
            const b = c3.LastParameter();
            const a2 = cs.FirstParameter();
            const b2 = cs.LastParameter();
            for (let i = 0; i <= 16; i++) {
              const p = c3.Value(a + ((b - a) * i) / 16);
              const q = cs.Value(a2 + ((b2 - a2) * i) / 16);
              const d = p.Distance(q);
              p.delete();
              q.delete();
              if (d > tol * 1.5 + 1e-9) return true;
            }
          } catch (bug0) {
            noteBug(bug0, "fastbool.bsplineEdgesOff");
            /* hrana bez křivky na ploše – nehodnotí se */
          } finally {
            c3.delete();
            cs?.delete();
            e.delete();
          }
        }
      } finally {
        ex.delete();
        face.delete();
      }
    }
  } finally {
    fx.delete();
  }
  return false;
}

/**
 * W27-P1-3: hrany mezi kusy téže válcové plochy, které se při sjednocení ploch NESMÍ spojit: závit přes víc otáček (hlava a pata
 * šneku) by dal jednu válcovou plochu širší než 360° a tu kontrola těles odmítne. null = žádná taková plocha nevznikla.
 */
function overturned(simple: Shape, out: Shape): { wrapped: unknown }[] | null {
  const turns = (s: Shape) => s.faces.some((f) => {
    if (f.geomType !== "CYLINDRE") return false;
    const b = f.UVBounds;
    return b.uMax - b.uMin > 2 * Math.PI + 1e-6;
  });
  if (!turns(simple) || turns(out)) return null;
  const oc: OC = r.getOC();
  const seen = new Map<number, { wrapped: unknown; isSame(o: unknown): boolean }[]>();
  const keep: { wrapped: unknown }[] = [];
  for (const f of out.faces) {
    if (f.geomType !== "CYLINDRE") continue;
    for (const e of f.edges) {
      if (oc.BRep_Tool.IsClosed(e.wrapped)) continue;
      const same = seen.get(e.hashCode) ?? [];
      if (same.some((x) => x.isSame(e))) keep.push(e);
      else seen.set(e.hashCode, [...same, e]);
    }
  }
  return keep;
}

/**
 * W27-P2-4: válcová plocha kolem dokola (i přeťatá drážkou), na jejímž okraji navazují další hrany (hřídel Ø = patní válec
 * ozubení). Sjednocení ploch umí její šev přestavět tak, že těleso je neplatné a další řez mu objem dokonce zvětší – i když samo
 * nic nespojilo.
 */
function seamBroken(simple: Shape, out: Shape): boolean {
  const oc: OC = r.getOC();
  const seamed = simple.faces.some((f) => {
    if (f.geomType !== "CYLINDRE") return false;
    const b = f.UVBounds;
    return b.uMax - b.uMin > Math.PI && f.edges.length > 4;
  });
  if (!seamed) return false;
  const valid = (s: Shape) => {
    const a = new oc.BRepCheck_Analyzer(s.wrapped, true, false);
    try {
      return a.IsValid() as boolean;
    } finally {
      a.delete();
    }
  };
  if (!valid(simple)) return valid(out);
  sound.add(simple);
  return false;
}

/**
 * Sjednocení souplošných ploch a hran výsledku – totéž nastavení jako `SimplifyResult` booleovské operace (hrany i plochy,
 * spojování B-spline, úhlová tolerance 0,001, lineární = tolerance operace), ale s BEZPEČNÝM režimem vstupu (QA3-B11):
 * `SimplifyResult` jádra měnil sdílené plochy a hrany i u těles, ze kterých výsledek vznikl (vstupní tělesa pak byla
 * nepoužitelná – další operace s nimi skončila „null shape“). Navíc jádro bere dvě kulové plochy téhož poloměru, které
 * vznikly posunem jedné (kopie tělesa + přesun), jako „tutéž“ plochu a sloučí je: dva kužele s koulemi posunuté o 10 mm
 * – průnik i rozdíl ztratily „čočku“ koulí (objem nesedí, plocha přesně neplatná). Proto se u výsledku do
 * SIMPLIFY_CHECK_FACES ploch porovná objem před a po sjednocení; při nesouladu platí výsledek bez sjednocení.
 */
function unifySafe(out: Shape, fuzzy: number, checked = false): Shape {
  const oc: OC = r.getOC();
  const small = faceCount(out, SIMPLIFY_CHECK_FACES) <= SIMPLIFY_CHECK_FACES;
  let u: { SetSafeInputMode(b: boolean): void; SetAngularTolerance(t: number): void; SetLinearTolerance(t: number): void; KeepShape(s: unknown): void; Build(): void; Shape(): unknown; delete(): void } | null = null;
  let copy: { Shape(): unknown; delete(): void } | null = null;
  let trsf: { delete(): void } | null = null;
  let copied: { delete(): void } | null = null;
  let simple: Shape | null = null;
  try {
    // malý výsledek: sjednocení nad nezávislou kopií (jádro mění plochy sdílené se vstupem i v bezpečném režimu)
    let work = out.wrapped;
    if (small) {
      trsf = new oc.gp_Trsf();
      copy = new oc.BRepBuilderAPI_Transform(out.wrapped, trsf, true);
      work = copy!.Shape() as typeof work;
      copied = work;
    }
    const unify = (concat: boolean, keepEdges: { wrapped: unknown }[] = [], edges = true) => {
      u?.delete();
      u = new oc.ShapeUpgrade_UnifySameDomain(work, edges, true, concat);
      u!.SetSafeInputMode(true);
      u!.SetAngularTolerance(0.001);
      if (fuzzy > 0) u!.SetLinearTolerance(fuzzy);
      for (const e of keepEdges) u!.KeepShape(e.wrapped);
      u!.Build();
      const raw = u!.Shape() as { delete(): void };
      try {
        return r.cast(raw as never) as unknown as Shape;
      } finally {
        raw.delete();
      }
    };
    simple = unify(true);
    // Q-B03 (vlna 24 kolo 3): spojování hran do jedné B-spline (ConcatBSplines) u průsečnic válec × válec (drážka pro pero
    // s půlkruhovými konci na hřídeli) dá křivku hrany vzdálenou od ploch víc, než je tolerance hrany → přesně neplatné plochy.
    // U malého výsledku se B-spline hrany ověří vzorkováním; odchylka nad tolerancí → sjednocení bez spojování B-spline.
    if (small && bsplineEdgesOff(simple)) {
      simple.delete();
      simple = null;
      simple = unify(false);
    }
    if (faceCount(simple, Infinity) < faceCount(out, Infinity)) {
      const keep = overturned(simple, small ? (r.cast(work as never) as unknown as Shape) : out);
      if (keep) {
        simple.delete();
        simple = null;
        simple = unify(false, keep);
      }
    }
    if (seamBroken(simple, out)) {
      // Spojit jen plochy a hrany nechat: těleso je platné a nezůstane rozdrobené (řez šikmou dírou by jinak neměl čitelnou osu).
      simple.delete();
      simple = null;
      simple = unify(false, [], false);
      if (seamBroken(simple, out)) return out;
    }
    // rychlé měření jádrem stejně před i po; u hladkých křivek jádro kolísá podle dělení ploch → při neshodě rozhodne přesný objem (MO28-15)
    const moved = (a: number, b: number) => Math.abs(a - b) > 1e-7 * Math.max(1, Math.abs(b));
    // … a tam jádro samo váhá, proto sjednocený tvar musí projít i přesnou kontrolou (drážka rotací kružnice v kotouči neprošla)
    // Stejný počet ploch i hran = nic se nesloučilo a objem se změnit nemohl (běžná díra) – měřit netřeba (VE28-13).
    const merged = small && !checked && (faceCount(simple, Infinity) !== faceCount(out, Infinity) || edgeCount(simple) !== edgeCount(out));
    if (merged && moved(kernelVolume(simple), kernelVolume(out)) && (moved(volumeOf(simple), volumeOf(out)) || !exactCheck(simple).valid)) return out;
    // REG-2-2: sjednocení nesmí vyrobit plochu bez hranic (anuloid) – zapisovač STEP by těleso vynechal
    if (wirelessFaces(simple) > wirelessFaces(out)) return out;
    const result = simple;
    simple = null;
    return result;
  } catch {
    return out;
  } finally {
    simple?.delete();
    (u as { delete(): void } | null)?.delete();
    copied?.delete();
    copy?.delete();
    trsf?.delete();
  }
}

function runOnce(kind: BoolKind, a: Shape, b: Shape | Shape[], { optimisation = "none", simplify = true, nonDestructive = false, useOBB = false, checked = false }: BoolOpts = {}, fuzzy = 0): Shape {
  const oc: OC = r.getOC();
  const list = Array.isArray(b) ? b : [b];
  premesh(a, list);
  for (const t of list) premesh(t, [a]);
  const builder = new oc[`BRepAlgoAPI_${kind}`]();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const tools = new oc.NCollection_List_TopoDS_Shape();
  let out: Shape;
  try {
    args.Append(a.wrapped);
    for (const t of list) tools.Append(t.wrapped);
    builder.SetArguments(args);
    builder.SetTools(tools);
    if (nonDestructive) builder.SetNonDestructive(true);
    if (useOBB) builder.SetUseOBB(true);
    if (kind !== "Common") {
      if (optimisation === "commonFace") builder.SetGlue(oc.BOPAlgo_GlueEnum.BOPAlgo_GlueShift);
      if (optimisation === "sameFace") builder.SetGlue(oc.BOPAlgo_GlueEnum.BOPAlgo_GlueFull);
    }
    // tolerance jen u opakované operace: plochy a hrany bližší než tato hodnota se berou jako totožné
    if (fuzzy > 0) builder.SetFuzzyValue(fuzzy);
    builder.Build();
    const raw = builder.Shape();
    try {
      out = r.cast(raw) as unknown as Shape;
    } finally {
      raw.delete();
    }
  } finally {
    // OCCT uvolní data průniku a historii v Clear() před smazáním obalu.
    builder.Clear();
    builder.delete();
    args.delete();
    tools.delete();
  }
  if (simplify) {
    const simple = unifySafe(out, fuzzy, checked);
    if (simple !== out) out.delete();
    out = simple;
  }
  if (!(out instanceof (r as unknown as { _3DShape: new () => unknown })._3DShape)) throw new Error(kind === "Cut" ? "Could not cut as a 3d shape" : kind === "Fuse" ? "Could not fuse as a 3d shape" : "Could not intersect as a 3d shape");
  // výsledek odebrání / průniku není větší než původní těleso → další operace nemusí velikost počítat znovu
  if (kind !== "Fuse") setSizeHint(out, sizeOf(a));
  return out;
}

/**
 * Odebere / přidá více nástrojů JEDNOU operací (kruhové pole děr, drážky). Nástroje se mohou navzájem překrývat – jádro je bere
 * jako samostatná tělesa, takže výsledek má stejné plochy i hrany jako postupné operace, jen bez opakovaného průchodu celým tělesem.
 */
export function cutAll(body: Shape, tools: Shape[], opts?: BoolOpts): Shape {
  return run("Cut", body, tools, opts);
}
/** odebrání nástroje s vlastním ověřením výsledku */
export const cutSure = (a: Shape, tool: Shape, sure: (out: Shape) => boolean): Shape => run("Cut", a, tool, { sure });
export function fuseAll(body: Shape, tools: Shape[], opts?: BoolOpts): Shape {
  return run("Fuse", body, tools, opts);
}

let installed = false;
/** Nahradí booleovské metody těles replicadu (jednou pro celé jádro). */
export function installFastBooleans() {
  if (installed || !r.getOC) return; // stránka replicad nemá (VE28-11, w28start/late-replicad.ts)
  installed = true;
  const proto = (r as unknown as { _3DShape: { prototype: Record<string, unknown> } })._3DShape.prototype;
  proto.cut = function (this: Shape, tool: Shape, options?: BoolOpts) {
    return run("Cut", this, tool, options);
  };
  proto.fuse = function (this: Shape, other: Shape, options?: BoolOpts) {
    return run("Fuse", this, other, options);
  };
  proto.intersect = function (this: Shape, tool: Shape, options?: BoolOpts) {
    return run("Common", this, tool, options);
  };
}
installFastBooleans();
