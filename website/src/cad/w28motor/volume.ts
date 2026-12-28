/**
 * MO28: přesný objem a těžiště. `BRepGProp::VolumeProperties` bez zadané přesnosti integruje ořezanou plochu pevným počtem
 * bodů – válec s řadou otvorů (klec ložiska) pak vyšel o 0,1–0,4 % jinak podle toho, kde má plocha šev: hmotnost byla nepřesná
 * a kontrola uloženého STEPu hlásila rozdíl, který tam nebyl. S požadovanou přesností vychází stejně z modelu i ze souboru
 * a stojí nejvýš o polovinu času víc. Nahrazuje se jedno místo jádra, takže stejně měří replicad i všechny kontroly.
 */
const EPS = 1e-3;
type Gp = (...a: unknown[]) => unknown;
export function preciseVolume(oc: unknown): void {
  const o = (oc as { BRepGProp?: { VolumeProperties?: Gp & { precise?: true } } }).BRepGProp;
  const base = o?.VolumeProperties;
  if (!o || !base || base.precise) return;
  const run: Gp & { precise?: true } = (...a) => {
    const [s, props, onlyClosed, skipShared, tri] = a;
    // jen volání (těleso, výsledek, bool, bool, bool) bez trojúhelníkové sítě; volání s vlastní přesností zůstává
    if (a.length !== 5 || typeof onlyClosed !== "boolean" || tri) return base.apply(o, a);
    return base.call(o, s, props, EPS, onlyClosed, skipShared);
  };
  // embind hledá variantu podle počtu parametrů v `overloadTable` na vlastnosti samé – náhrada ji musí nést
  Object.assign(run, base, { precise: true });
  o.VolumeProperties = run;
}
