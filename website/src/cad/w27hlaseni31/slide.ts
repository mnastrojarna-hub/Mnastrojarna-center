/**
 * Vlna 27: co jde u dvojice v dotyku mezi polohami rozhodnout PŘESNĚ. Vedení (čep × pouzdro, sloupek × deska) se dotýká po celou
 * dobu pohybu a dřív z něj vznikaly stovky až tisíce neurčených úseků, i když jde o prosté klouzání:
 *  - posuv po přímce proměnnou rychlostí (rozjezd, doraz, obrat) – rozhoduje dráha, ne časový průběh,
 *  - rotační těleso otáčené kolem vlastní osy: tvar se nemění, zbude čistý posuv (nebo nic),
 *  - už dokázaná dráha (zpětný zdvih, stojící díl) platí pro všechny úseky, které v ní leží.
 * Čisté funkce bez jádra; dráhu samu počítá jádro (`sweep`) v cad/motion-clearance.ts.
 */
import type { ClrRevolve } from "../clearance-types";
import type { Vec3 } from "../types";

export type SlideRt = { R: number[]; t: Vec3 };
const ap = (R: number[], v: Vec3): Vec3 => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const sameR = (A: number[], B: number[]) => A.every((v, i) => Math.abs(v - B[i]) < 1e-9);

/**
 * Posunutí pohyblivého dílu (v souřadnicích druhého) s natočením z `r0`, které dá tentýž tvar jako poloha `r`: stejné natočení →
 * `r.t`; rotační těleso, jehož osa si drží směr → posunutí bodu osy. null = natočení tvar mění.
 */
export function slideShift(r0: SlideRt, r: SlideRt, rev: ClrRevolve): Vec3 | null {
  if (sameR(r0.R, r.R)) return r.t;
  if (!rev || len(sub(ap(r0.R, rev.u), ap(r.R, rev.u))) > 1e-9) return null;
  const c0 = ap(r0.R, rev.c);
  const c1 = ap(r.R, rev.c);
  return [c1[0] + r.t[0] - c0[0], c1[1] + r.t[1] - c0[1], c1[2] + r.t[2] - c0[2]];
}

/**
 * Úsečka, která pokryje posuv t0 → (tm) → t1: `from`, `to` v pořadí pohybu. Půlka mimo úsečku konců = obrat uvnitř úseku;
 * krajní poloha se odhadne parabolou třemi body. null = body neleží na přímce (posuv po oblouku). Bez půlky jen konce.
 */
export function slideSpan(t0: Vec3, t1: Vec3, mid: { t: Vec3; f: number } | null): { from: Vec3; to: Vec3 } | null {
  if (!mid) return { from: t0, to: t1 };
  const d1 = sub(t1, t0);
  const dm = sub(mid.t, t0);
  const far = len(d1) >= len(dm) ? d1 : dm;
  const L = len(far);
  if (L < 1e-9) return { from: t0, to: t1 };
  const u: Vec3 = [far[0] / L, far[1] / L, far[2] / L];
  const s1 = dot(d1, u);
  const sm = dot(dm, u);
  const off = (d: Vec3, s: number) => len(sub(d, [u[0] * s, u[1] * s, u[2] * s]));
  if (Math.max(off(d1, s1), off(dm, sm)) > Math.max(1e-6, 1e-4 * L)) return null;
  let lo = Math.min(0, s1, sm);
  let hi = Math.max(0, s1, sm);
  const f = mid.f;
  if ((sm < Math.min(0, s1) - 1e-9 || sm > Math.max(0, s1) + 1e-9) && f > 1e-6 && f < 1 - 1e-6) {
    // s(x) = a·x² + b·x přes (0; 0), (f; sm), (1; s1)
    const a = (sm - f * s1) / (f * f - f);
    const b = s1 - a;
    const x = -b / (2 * a);
    if (x > 0 && x < 1) {
      const s = a * x * x + b * x;
      lo = Math.min(lo, s);
      hi = Math.max(hi, s);
    }
  }
  const at = (s: number): Vec3 => [t0[0] + u[0] * s, t0[1] + u[1] * s, t0[2] + u[2] * s];
  return s1 >= 0 ? { from: at(lo), to: at(hi) } : { from: at(hi), to: at(lo) };
}

/** dokázané dráhy dvojic: přímka v souřadnicích pevného dílu a na ní souvislé rozsahy */
export class SlideProofs {
  private readonly lines = new Map<string, { R: number[]; o: Vec3; u: Vec3; segs: [number, number][] }[]>();
  has(pk: string, R: number[], from: Vec3, to: Vec3): boolean {
    return (this.lines.get(pk) ?? []).some((l) => {
      if (!sameR(l.R, R)) return false;
      const [a, b] = [from, to].map((p) => {
        const d = sub(p, l.o);
        const s = dot(d, l.u);
        return len(sub(d, [l.u[0] * s, l.u[1] * s, l.u[2] * s])) <= 1e-6 ? s : NaN;
      });
      return l.segs.some(([lo, hi]) => Math.min(a, b) >= lo - 1e-6 && Math.max(a, b) <= hi + 1e-6);
    });
  }
  add(pk: string, R: number[], from: Vec3, to: Vec3): void {
    const d = sub(to, from);
    const L = len(d);
    if (L < 1e-9) return;
    const list = this.lines.get(pk) ?? [];
    this.lines.set(pk, list);
    for (const l of list) {
      if (!sameR(l.R, R)) continue;
      const ds = [from, to].map((p) => sub(p, l.o));
      const ss = ds.map((x) => dot(x, l.u));
      if (ds.some((x, i) => len(sub(x, [l.u[0] * ss[i], l.u[1] * ss[i], l.u[2] * ss[i]])) > 1e-6)) continue;
      let lo = Math.min(...ss);
      let hi = Math.max(...ss);
      const rest = l.segs.filter(([a, b]) => {
        if (a > hi + 1e-9 || b < lo - 1e-9) return true;
        lo = Math.min(lo, a);
        hi = Math.max(hi, b);
        return false;
      });
      l.segs = [...rest, [lo, hi]];
      return;
    }
    list.push({ R: [...R], o: from, u: [d[0] / L, d[1] / L, d[2] / L], segs: [[0, L]] });
  }
}
