/**
 * Závit ze zadání, který je na modelu VNĚJŠÍ (vlna 28, AG28-02). Kontrola zadání (w25a21/brief-geom.ts) hledala každé „závit
 * M24“ jen mezi dírami – hřídel se správným závitem na konci tak dostala NESHODU „díra bez závitu“ a předání BLOKOVÁNO.
 *
 * Platí jen pro závit bez polohy a bez vrtání a jen tehdy, když ho model jako vnější skutečně má; jinak rozhoduje dál
 * kontrola děr. Čistá funkce bez jádra.
 */
import { tr } from "../i18n";
import type { Feature } from "../types";
import type { BriefHole } from "../w25a21/brief-facts";
import { threadKey } from "../w25a21d/brief-thread";

const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
type Thr = Extract<Feature, { type: "thread" }>;

/** null = vnější závit to není; jinak neshody (prázdné = sedí) */
export function outerThread(bh: BriefHole, features: readonly Feature[]): string[] | null {
  if (!bh.thread || bh.pos.length || bh.pcr !== undefined || bh.edge || bh.ddepth !== undefined || bh.cb) return null;
  const want = threadKey(bh.thread);
  const has = (f: Feature) => !f.suppressed && ((f.type === "thread" && threadKey(f.designation) === want) || (f.type === "hole" && !!f.thread && threadKey(f.thread) === want));
  const same = features.filter(has);
  // týž závit i v díře nebo jako vnitřní: nejde poznat, o kterém zadání mluví
  if (!same.length || same.some((f) => f.type === "hole" || (f as Thr).internal)) return null;
  const outs = same as Thr[];
  const name = bh.thread.replace(/x/g, "×");
  const out: string[] = [];
  const len = bh.tdepth ?? bh.depth;
  if (len !== undefined && !outs.some((f) => Math.abs(f.length - len) <= 0.011)) out.push(tr("délka závitu {0}: model {1}, zadání {2}", name, fmt(outs[0].length), fmt(len)));
  if (bh.n !== null && bh.n > outs.length && !bh.nImplicit) out.push(tr("závity {0}: model {1}×, zadání {2}×", name, outs.length, bh.n));
  return out;
}
