/**
 * Vlna 26 N22-02: krajní polohy pohybu patří do časové osy. Zdvih se čte z poloh kroků; když úvrať (konec úseku pohonu, polovina
 * průběhu tam a zpět, mrtvá poloha kliky) padla mezi dva kroky, vyšel menší (79,739 místo 80 mm). Zlomy profilů pohonů se proto
 * přidají vždy a úvratě výstupních dílů, které profil neukazuje (klika, vačka), dohledá první průchod bez kolizí.
 */
import { rotationAngleDeg } from "../motion";
import type { CadDoc, MotionStudy, Placement, Vec3 } from "../types";

/** nejvýš tolik krajních poloh navíc (sestava s desítkami pohonů) */
const MAX_EXTRA = 400;
/** o kolik musí zpřesněná poloha přesáhnout krok, aby stála za řádek navíc [mm] */
const GAIN = 1e-4;

/** časová osa: rovnoměrné kroky (k = pořadí) a časy navíc (k = null), seřazené; čas shodný s krokem se nepřidává */
export function motionTimes(n: number, duration: number, extra: readonly number[]): { t: number; k: number | null }[] {
  const out: { t: number; k: number | null }[] = Array.from({ length: n + 1 }, (_, k) => ({ t: (duration * k) / n, k }));
  const eps = (duration / n) * 1e-6;
  const uniq: number[] = [];
  for (const t of [...extra].filter((x) => Number.isFinite(x) && x > eps && x < duration - eps).sort((a, b) => a - b)) {
    if (uniq.length && t - uniq[uniq.length - 1] <= eps) continue;
    if (Math.abs(t - (Math.round((t * n) / duration) * duration) / n) <= eps) continue;
    uniq.push(t);
  }
  if (!uniq.length) return out;
  return [...out, ...uniq.slice(0, MAX_EXTRA).map((t) => ({ t, k: null }))].sort((a, b) => a.t - b.t);
}

/**
 * Může mít výstup úvrať mimo zlomy profilů? Jen když rotační pohon žene mechanismus, který dělá z otáčení posuv (víc než hřídel
 * s převody). Fáze a dynamika mají vlastní časovou osu.
 */
export function mayTurnBetween(doc: Pick<CadDoc, "mates">, study: MotionStudy): boolean {
  if (study.mode === "dynamic" || study.phases?.length || !study.motors.some((m) => m.kind === "rotary")) return false;
  const mates = (doc.mates ?? []).filter((m) => !m.suppressed);
  if (mates.some((m) => m.type === "cam" || m.type === "slot" || m.type === "path")) return true;
  // klikový mechanismus: díl nesený dvěma a víc vazbami s jinými pohyblivými díly (ojnice)
  const motor = new Set(study.motors.map((m) => m.mate));
  const near = new Map<string, Set<string>>();
  for (const m of mates) {
    if (m.type === "gear" || m.type === "lock" || motor.has(m.id)) continue;
    for (const [p, q] of [[m.a.compId, m.b.compId], [m.b.compId, m.a.compId]]) near.set(p, (near.get(p) ?? new Set()).add(q));
  }
  const fixed = new Set((doc as CadDoc).components?.filter((c) => c.fixed).map((c) => c.id) ?? []);
  return [...near].some(([id, s]) => !fixed.has(id) && [...s].filter((x) => !fixed.has(x)).length >= 1);
}

/** minimum funkce na intervalu zlatým řezem (jediný extrém) */
function golden(f: (t: number) => number | null, a0: number, b0: number, iters = 15): { t: number; v: number } | null {
  const g = (Math.sqrt(5) - 1) / 2;
  let a = a0;
  let b = b0;
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  let fc = f(c);
  let fd = f(d);
  for (let i = 0; i < iters; i++) {
    if (fc === null || fd === null) return null;
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - g * (b - a);
      fc = f(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + g * (b - a);
      fd = f(d);
    }
  }
  if (fc === null || fd === null) return null;
  return fc < fd ? { t: c, v: fc } : { t: d, v: fd };
}

/**
 * Časy úvratí posuvných dílů (`ids` = jeden díl za tuhou skupinu; díl se během studie nenatáčí) mezi kroky. `solve(k, t, id)` =
 * poloha dílu v čase `t` řešičem z kroku `k`; null = nelze spočítat. Hledá se jen největší a nejmenší poloha v každé ose.
 */
export function findTurns(steps: readonly { t: number; place: Record<string, Placement> }[], ids: readonly string[], solve: (k: number, t: number, id: string) => Vec3 | readonly number[] | null): number[] {
  const out: number[] = [];
  let budget = 1500; // výpočtů poloh na studii
  for (const id of ids) {
    const pl = steps.map((s) => s.place[id]);
    if (pl.some((p) => !p) || pl.some((p) => rotationAngleDeg(pl[0].rotation, p.rotation) > 1e-3)) continue;
    for (const axis of [0, 1, 2])
      for (const sign of [1, -1]) {
        const v = pl.map((p) => -sign * p.position[axis]);
        const lo = Math.min(...v);
        if (Math.max(...v) - lo < 1e-3) continue;
        // místní minima, která by mezi kroky mohla klesnout pod nejlepší krok (i první a poslední krok studie), od nejslibnějšího
        const drop = (k: number) => Math.max(...[k - 1, k + 1].filter((j) => j >= 0 && j < v.length).map((j) => v[j] - v[k]));
        const cand = v
          .map((x, k) => ({ x, k }))
          .filter(({ x, k }) => (k === 0 || x <= v[k - 1]) && (k === v.length - 1 || x <= v[k + 1]) && x - drop(k) < lo)
          .sort((p, q) => p.x - q.x)
          .slice(0, 6);
        let best: { t: number; v: number } | null = null;
        for (const { k } of cand) {
          if (budget <= 0) break;
          const r = golden(
            (t) => {
              budget--;
              const p = solve(t < steps[k].t ? k - 1 : k, t, id);
              return p ? -sign * p[axis] : null;
            },
            steps[Math.max(0, k - 1)].t,
            steps[Math.min(v.length - 1, k + 1)].t,
          );
          if (r && r.v < (best?.v ?? lo) - GAIN) best = r;
        }
        if (best) out.push(best.t);
      }
  }
  out.sort((a, b) => a - b);
  return out.filter((t, i) => i === 0 || t - out[i - 1] > 1e-6);
}
