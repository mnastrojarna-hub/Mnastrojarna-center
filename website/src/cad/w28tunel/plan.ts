/**
 * Vlna 28, SI28-04 – rozvržení sítí kolem tělesa. Souřadnice jsou v okách nejjemnější sítě, osa x míří po proudu. Každá další síť
 * má dvakrát větší oko a sahá dál od tělesa; největší končí tam, kde už boky a výstup výsledek neovlivní.
 */
export type Box = { lo: [number, number, number]; hi: [number, number, number] };
/** jedna síť: velikost oka v okách nejjemnější, první uzel, počet uzlů; `at`, `m` = vnořený blok v okách této sítě */
export type LevelPlan = { s: number; lo: [number, number, number]; n: [number, number, number]; at?: [number, number, number]; m?: [number, number, number] };
export type Plan = { levels: LevelPlan[]; cells: number; /** přepočet uzlů na jeden krok nejjemnější sítě */ work: number; flat: boolean };

/** prostor kolem tělesa v násobcích jeho rozměru `d`: před ním, za ním, po stranách; nejjemnější síť a okraj tunelu */
export type Room = { fine: [number, number, number]; far: [number, number, number] };
const LEVELS = 9;

export function planOf(body: Box, d: number, room: Room, flat = false): Plan {
  const around = (k: number): Box => {
    const g = 2 ** k;
    const [f, b, s] = room.fine.map((v, i) => Math.max(5, Math.min(v * d * g, room.far[i] * d)));
    return { lo: [body.lo[0] - f, body.lo[1] - s, body.lo[2] - s], hi: [body.hi[0] + b, body.hi[1] + s, body.hi[2] + s] };
  };
  const levels: LevelPlan[] = [];
  let kid: { lo: number[]; hi: number[] } | null = null;
  for (let k = 0; k < LEVELS; k++) {
    const s = 2 ** k;
    const want = around(k);
    const last = room.far.every((v, i) => room.fine[i] * s >= v);
    const cell = last || k === LEVELS - 1 ? s : 2 * s;
    const lo = [0, 0, 0];
    const hi = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      if (flat && c === 2) continue;
      lo[c] = Math.floor((kid ? Math.min(want.lo[c], kid.lo[c] - 5 * s) : want.lo[c]) / cell) * cell;
      hi[c] = Math.ceil((kid ? Math.max(want.hi[c], kid.hi[c] + 5 * s) : want.hi[c]) / cell) * cell;
    }
    const n = lo.map((v, c) => (flat && c === 2 ? 3 : (hi[c] - v) / s + 1)) as LevelPlan["n"];
    levels.unshift({ s, lo: lo as LevelPlan["lo"], n, ...(kid ? { at: kid.lo.map((v, c) => (flat && c === 2 ? 0 : (v - lo[c]) / s)) as LevelPlan["n"], m: kid.lo.map((v, c) => (flat && c === 2 ? 2 : (kid!.hi[c] - v) / s)) as LevelPlan["n"] } : {}) });
    kid = { lo, hi };
    if (cell === s) break;
  }
  const size = (l: LevelPlan) => l.n[0] * l.n[1] * l.n[2];
  const hole = (l: LevelPlan) => (l.m ? Math.max(0, l.m[0] - 3) * Math.max(0, l.m[1] - 3) * (flat ? 1 : Math.max(0, l.m[2] - 3)) : 0);
  return { levels, cells: levels.reduce((a, l) => a + size(l), 0), work: levels.reduce((a, l) => a + (size(l) - hole(l)) / l.s, 0), flat };
}
/** paměť výpočtu v bajtech (dva kroky populací, maska, průměr v čase, stěny) */
export const bytesOf = (p: Plan): number => p.cells * 176 + p.levels[p.levels.length - 1].n.reduce((a, b) => a + b, 0) * 20_000 + 8e6;
