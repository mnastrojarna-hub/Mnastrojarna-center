/**
 * LT28-13 – průřez nosné skříně křídla: uzavřená tenkostěnná buňka z potahu a stojin s pásnicemi v rozích.
 * Ohyb podle šikmého ohybu, smyk a krut jednou buňkou (Megson: Aircraft Structures for Engineering Students, kap. 16–18),
 * zvlnění desek podle Timošenka (prostě uložený okraj). Osy průřezu: x dozadu, z nahoru [mm]; N, MPa, N·mm.
 */
export type P2 = readonly [number, number];
export type Wall = { /** lomená čára střednice od začátku ke konci */ pts: P2[]; t: number; /** podélníky rozetřené do tloušťky: nesou ohyb, ne smyk */ extra?: number; kind: "up" | "low" | "web" };
export type Cap = { at: P2; A: number; /** vlastní moment setrvačnosti k ose x */ I: number; /** krajní vlákno z */ edge: number };
/** stěny na sebe navazují a obíhají buňku: horní potah dozadu, zadní stojina dolů, spodní potah dopředu, přední stojina nahoru */
export type Section = { walls: Wall[]; caps: Cap[] };
type Boom = { p: P2; A: number };

export type Props = { A: number; x: number; z: number; Ixx: number; Izz: number; Ixz: number; /** plocha buňky */ cell: number; /** tuhost v krutu / G */ J: number; booms: Boom[] };

export const boxOf = (s: Section): Props => {
  const booms: Boom[] = [];
  let [cell, lap] = [0, 0];
  for (const w of s.walls)
    for (let i = 1; i < w.pts.length; i++) {
      const [a, b] = [w.pts[i - 1], w.pts[i]];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const A = L * (w.t + (w.extra ?? 0));
      // krajní šestiny a prostřední dvě třetiny plochy dají přesný moment setrvačnosti přímé stěny
      booms.push({ p: a, A: A / 6 }, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], A: (4 * A) / 6 }, { p: b, A: A / 6 });
      cell += (a[0] * b[1] - b[0] * a[1]) / 2;
      lap += L / w.t;
    }
  let own = 0;
  for (const c of s.caps) {
    booms.push({ p: c.at, A: c.A });
    own += c.I;
  }
  const A = booms.reduce((v, b) => v + b.A, 0);
  const x = booms.reduce((v, b) => v + b.A * b.p[0], 0) / A;
  const z = booms.reduce((v, b) => v + b.A * b.p[1], 0) / A;
  const sum = (f: (u: number, w: number) => number) => booms.reduce((v, b) => v + b.A * f(b.p[0] - x, b.p[1] - z), 0);
  return { A, x, z, Ixx: sum((_, w) => w * w) + own, Izz: sum((u) => u * u), Ixz: sum((u, w) => u * w), cell: Math.abs(cell), J: (4 * cell * cell) / lap, booms };
};

/** napětí od ohybu kolem osy x [MPa]; kladný moment táhne spodek a tlačí vršek */
export const bendAt = (q: Props, M: number, [x, z]: P2): number => (-M * (q.Izz * (z - q.z) - q.Ixz * (x - q.x))) / (q.Ixx * q.Izz - q.Ixz ** 2);

export type Flow = { /** smykový tok po kusech stěn [N/mm], kladný ve směru oběhu */ q: { wall: number; a: P2; b: P2; q: number }[]; /** zkrut [rad/mm] × G */ twist: number };
/**
 * Smykový tok od posouvající síly V (nahoru, působí v x = xV) a kroutícího momentu T (kladný zvedá náběžnou hranu).
 * Otevřená buňka dá tok z přírůstku ohybového napětí, uzavírací tok vyjde z momentové podmínky.
 */
export function shearFlow(s: Section, q: Props, V: number, xV: number, T: number): Flow {
  const D = q.Ixx * q.Izz - q.Ixz ** 2;
  // přírůstek osové síly v ploše A na mm délky; směrem ke konci křídla ohyb od vztlaku klesá
  const d = (A: number, p: P2) => (V * A * (q.Izz * (p[1] - q.z) - q.Ixz * (p[0] - q.x))) / D;
  const caps = s.caps.map((c) => ({ ...c, done: false }));
  const out: Flow["q"] = [];
  let f = 0;
  let about = 0;
  const arm = (a: P2, b: P2) => (a[0] - q.x) * (b[1] - q.z) - (b[0] - q.x) * (a[1] - q.z);
  s.walls.forEach((w, wall) => {
    for (let i = 1; i < w.pts.length; i++) {
      const [a, b] = [w.pts[i - 1], w.pts[i]];
      if (i === 1) {
        // pásnice se připojí u nejbližšího rohu
        for (const c of caps) if (!c.done && s.walls.every((o, k) => k === wall || Math.hypot(o.pts[0][0] - c.at[0], o.pts[0][1] - c.at[1]) >= Math.hypot(a[0] - c.at[0], a[1] - c.at[1]))) [f, c.done] = [f - d(c.A, c.at), true];
      }
      const A = Math.hypot(b[0] - a[0], b[1] - a[1]) * (w.t + (w.extra ?? 0));
      const m: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      f -= d(A / 2, [(a[0] + m[0]) / 2, (a[1] + m[1]) / 2]);
      out.push({ wall, a, b, q: f });
      about += f * arm(a, b);
      f -= d(A / 2, [(b[0] + m[0]) / 2, (b[1] + m[1]) / 2]);
    }
  });
  const twice = s.walls.reduce((v, w) => v + w.pts.slice(1).reduce((u, b, i) => u + arm(w.pts[i], b), 0), 0);
  // moment kolem těžiště v rovině (x, z): V·(xV − x) a T (kladný T zvedá náběžnou hranu, tedy opačně než od x k z)
  const close = (V * (xV - q.x) - T - about) / twice;
  let turn = 0;
  for (const e of out) {
    e.q += close;
    turn += (e.q * Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])) / s.walls[e.wall].t;
  }
  return { q: out, twist: -turn / twice };
}

/** kritické napětí zvlnění desky v tlaku, šířka b, tloušťka t */
export const plateCompression = (E: number, nu: number, t: number, b: number): number => ((4 * Math.PI ** 2 * E) / (12 * (1 - nu * nu))) * (t / b) ** 2;
/** kritické smykové napětí stojiny, kratší strana b, delší a */
export function plateShear(E: number, nu: number, t: number, p: number, r: number): number {
  const [b, a] = [Math.min(p, r), Math.max(p, r)];
  return ((5.35 + 4 * (b / a) ** 2) * Math.PI ** 2 * E * (t / b) ** 2) / (12 * (1 - nu * nu));
}
