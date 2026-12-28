/**
 * MO28: přesný objem a těžiště válcových ploch s otvory. `BRepGProp::VolumeProperties` integruje ořezanou plochu pevným počtem
 * bodů – válec s řadou otvorů (klec ložiska) pak vyšel o 0,1–0,4 % jinak podle toho, kde má plocha šev: hmotnost byla nepřesná
 * a kontrola uloženého STEPu hlásila rozdíl, který tam nebyl. Varianta jádra se zadanou přesností je u takové plochy přesná,
 * u prstenců, kuželů a volných ploch ale naopak horší než výchozí – proto se použije jen u tělesa z rovin a válců, které
 * válcovou plochu s otvory má (po plochách sčítat nejde: jádro měří každý tvar od jeho vlastního středu). Nahrazuje se jedno místo jádra, takže stejně měří replicad i všechny kontroly.
 */
const EPS = 1e-3;
/** hladký válec má 1 obrys a nejvýš 4 hrany; víc = otvory nebo výřezy */
const PLAIN_EDGES = 6;
type Gp = (...a: unknown[]) => unknown;
type Del = { delete(): void };
type Exp = Del & { Init(s: unknown, kind: unknown, avoid: unknown): void; More(): boolean; Next(): void; Current(): unknown };
type OC = {
  BRepGProp?: { VolumeProperties?: Gp & { precise?: true } };
  TopExp_Explorer: new () => Exp;
  TopAbs_ShapeEnum: Record<"TopAbs_FACE" | "TopAbs_WIRE" | "TopAbs_EDGE" | "TopAbs_SHAPE", unknown>;
  TopoDS: { Face(s: unknown): unknown };
  BRepAdaptor_Surface: new (face: unknown, restriction: boolean) => Del & { GetType(): unknown };
  GeomAbs_SurfaceType: Record<"GeomAbs_Cylinder" | "GeomAbs_Plane", unknown>;
};

export function preciseVolume(kernel: unknown): void {
  const oc = kernel as OC;
  const o = oc.BRepGProp;
  const base = o?.VolumeProperties;
  if (!o || !base || base.precise) return;
  const T = oc.TopAbs_ShapeEnum;
  const each = (s: unknown, kind: unknown, f: (x: unknown) => boolean | void) => {
    const ex = new oc.TopExp_Explorer();
    try {
      for (ex.Init(s, kind, T.TopAbs_SHAPE); ex.More(); ex.Next()) {
        // obal tvaru drží celou geometrii – bez uvolnění by těleso zůstalo v haldě navždy
        const x = ex.Current() as Del;
        const go = f(x);
        x.delete();
        if (go === false) return;
      }
    } finally {
      ex.delete();
    }
  };
  /** null = jiná plocha než rovina a válec, true = válec s otvory nebo výřezy */
  const drilled = (face: unknown): boolean | null => {
    const G = oc.GeomAbs_SurfaceType;
    const typed = oc.TopoDS.Face(face) as Del;
    const ad = new oc.BRepAdaptor_Surface(typed, false);
    try {
      const t = ad.GetType();
      if (t !== G.GeomAbs_Cylinder) return t === G.GeomAbs_Plane ? false : null;
    } finally {
      ad.delete();
      typed.delete();
    }
    let n = 0;
    each(face, T.TopAbs_WIRE, () => ++n < 2);
    if (n > 1) return true;
    n = 0;
    each(face, T.TopAbs_EDGE, () => ++n <= PLAIN_EDGES);
    return n > PLAIN_EDGES;
  };
  const wants = (s: unknown): boolean => {
    let hit = false;
    let safe = true;
    each(s, T.TopAbs_FACE, (f) => {
      const d = drilled(f);
      if (d === null) safe = false;
      else if (d) hit = true;
      return safe;
    });
    return safe && hit;
  };
  const run: Gp & { precise?: true } = (...a) => {
    const [s, props, onlyClosed, skipShared, tri] = a;
    // jen volání (těleso, výsledek, bool, bool, bool) bez trojúhelníkové sítě; volání s vlastní přesností zůstává
    if (a.length !== 5 || typeof onlyClosed !== "boolean" || tri || !wants(s)) return base.apply(o, a);
    return base.call(o, s, props, EPS, onlyClosed, skipShared);
  };
  // embind hledá variantu podle počtu parametrů v `overloadTable` na vlastnosti samé – náhrada ji musí nést
  Object.assign(run, base, { precise: true });
  o.VolumeProperties = run;
}
