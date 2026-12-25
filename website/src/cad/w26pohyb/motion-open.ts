/**
 * Vlna 26 N22-03: neurčené úseky spojité kontroly kolizí. Dřív výsledek nesl jen počet („402 neprokázaných úseků“); teď dvojici,
 * čas od–do, nejmenší změřenou mezeru a důvod, takže se dá pokračovat JEN v nich a vypsat tabulku.
 */
import type { ClearanceExt, SweepInfo } from "../motion-clearance";

/** výchozí čas pokračování [s] (`pohyb pokračovat` bez čísla, tlačítko v panelu) */
export const RESUME_S = 120;

export type OpenSeg = {
  a: string;
  b: string;
  /** kroky, mezi kterými úsek leží */
  k0: number;
  k1: number;
  /** kraje úseku: čas [s] a poloha v krocích */
  t0: number;
  t1: number;
  p0: number;
  p1: number;
  /** nejmenší změřená mezera na krajích úseku [mm] */
  gap?: number;
  /**
   * time / budget / depth = skončil čas, počet mezipoloh, hloubka půlení (pokračování pomůže); bound = díly téměř v dotyku, mez
   * posunu nestačí; contact = klouzání v dotyku s natáčením (technologický kontakt – průnik mezi polohami nejde vyloučit);
   * pose = řešič mezipolohu nedal
   */
  why: "time" | "budget" | "depth" | "bound" | "contact" | "pose";
};

const same = (x: OpenSeg, y: OpenSeg) => x.why === y.why && x.k0 === y.k0 && ((x.a === y.a && x.b === y.b) || (x.a === y.b && x.b === y.a));
/** přidá úsek; navazující úsek téže dvojice, kroku a důvodu spojí */
export function addOpen(list: OpenSeg[], s: OpenSeg): void {
  for (let i = list.length - 1; i >= 0 && list[i].k0 === s.k0; i--) {
    const x = list[i];
    if (!same(x, s) || Math.abs(x.t1 - s.t0) > 1e-9) continue;
    x.t1 = s.t1;
    x.p1 = s.p1;
    if (s.gap !== undefined) x.gap = Math.min(x.gap ?? Infinity, s.gap);
    return;
  }
  list.push({ ...s });
}
/** úseky, kterým pomůže víc času, mezipoloh nebo hlubší půlení */
export const retryable = (open: readonly OpenSeg[]): OpenSeg[] => open.filter((x) => x.why === "time" || x.why === "budget" || x.why === "depth" || x.why === "pose");

/** součet dřívějšího výsledku a pokračování: hotové úseky se převezmou, zbylé neurčené = nové + ty, které pokračovat nešlo */
export function mergeResume(info: SweepInfo, old: SweepInfo, tried: readonly OpenSeg[]): void {
  const keep = (old.open ?? []).filter((x) => !tried.includes(x));
  info.poses = old.poses;
  for (const k of ["refined", "bounded", "swept", "contacts", "covered"] as const) info[k] += old[k];
  info.boxed = (info.boxed ?? 0) + (old.boxed ?? 0) || undefined;
  info.open = [...keep, ...(info.open ?? [])].sort((x, y) => x.t0 - y.t0);
  info.unproven = info.open.length;
  info.unprovenContact = info.open.filter((x) => x.why === "contact").length;
  info.unprovenAt = [...new Set(info.open.map((x) => x.k0))].slice(0, 8);
  info.maxStep = Math.max(info.maxStep, old.maxStep);
  info.maxTurn = Math.max(info.maxTurn, old.maxTurn);
  if (!info.open.length) {
    delete info.open;
    delete info.limits;
  }
}
/** podíl dokázaných úseků 0–1 (úsek = dvojice mezi dvěma polohami) */
export function sweepCoverage(s: Pick<SweepInfo, "bounded" | "swept" | "contacts" | "covered" | "unproven"> | undefined): number {
  if (!s) return 0;
  const ok = s.bounded + s.swept + s.contacts + s.covered;
  return ok + s.unproven ? ok / (ok + s.unproven) : 1;
}

/** výsledek, ve kterém má smysl pokračovat (kinematika; dynamika má jen zaznamenané snímky); null = není v čem */
export function resumable(res: object): ClearanceExt | null {
  const ext = res as ClearanceExt & { dynamic?: unknown };
  return !ext.dynamic && ext.sweep?.open && retryable(ext.sweep.open).length ? { sweep: ext.sweep, between: ext.between, clearance: ext.clearance } : null;
}
