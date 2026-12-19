/**
 * Vlna 25 kolo 17 (shdx, S17-13): graf polohy i pro kinematickou studii. Dřív `pohyb graf poloha` v kinematice dal
 * ✗ „graf „poloha“ má jen dynamická studie“, ačkoli poloha komponent je známá v každém kroku (sloupce X…RZ v CSV) a
 * nápověda graf poloha nabízí. Řada = poloha počátku pohybující se komponenty v její hlavní ose (největší rozsah);
 * komponenta, která se jen otáčí, dostane úhel v hlavní ose natočení [°]. Stejné řady kreslí panel studie (DynChart).
 */
import { tr } from "../i18n";
import type { MotionResult } from "../motion";
import type { DynChart, DynSeries } from "../motion-dynamic-report";
import type { CadDoc } from "../types";

const AXES = ["X", "Y", "Z"] as const;
const EPS = 1e-6;

export function kinCharts(res: MotionResult, doc: CadDoc): DynChart[] {
  const t = res.steps.map((s) => s.t);
  const series: DynSeries[] = [];
  let rotOnly = 0;
  for (const c of res.comps) {
    const name = doc.components?.find((x) => x.id === c.id)?.name ?? c.name;
    const span = (get: (k: number) => number[]) =>
      [0, 1, 2].map((k) => {
        const v = get(k).filter(Number.isFinite);
        return v.length ? Math.max(...v) - Math.min(...v) : 0;
      });
    const pos = (k: number) => res.steps.map((s) => s.place[c.id]?.position[k] ?? NaN);
    const rot = (k: number) => res.steps.map((s) => s.place[c.id]?.rotation[k] ?? NaN);
    const sp = span(pos);
    const sr = span(rot);
    const kp = sp.indexOf(Math.max(...sp));
    const kr = sr.indexOf(Math.max(...sr));
    if (sp[kp] > EPS) series.push({ id: c.id, name: tr("„{0}“ {1}", name, AXES[kp]), values: pos(kp) });
    else if (sr[kr] > EPS) {
      series.push({ id: c.id, name: tr("„{0}“ R{1} [°]", name, AXES[kr]), values: rot(kr) });
      rotOnly++;
    }
  }
  if (!series.length) return [];
  const unit = rotOnly === series.length ? "°" : rotOnly ? "mm / °" : "mm";
  return [{ key: "pos", label: tr("Poloha komponent"), unit, t, series }];
}
