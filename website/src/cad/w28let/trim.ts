/**
 * Vlna 28, LT28-09 – vyvážený let: ustálený přímý let, stoupání, klouzání a zatáčka. Hledá se úhel náběhu, výchylky, plyn (nebo sklon
 * dráhy při daném plynu) a náklon (nebo rychlost zatáčení) tak, aby všech šest zrychlení bylo nulových.
 */
import { tr } from "../i18n";
import { AT, Body, NEUTRAL, quat, type Env, type Inputs, type Tell } from "./body";
import { calibrated, geopotential, isa, machOf } from "./atmos";
import { FlightError, type Plane } from "./plane";

export type Speed = { kind: "V" | "M" | "cas"; v: number };
export type Want = {
  h: number;
  speed: Speed;
  /** sklon dráhy rad (+ stoupání); bez něj vodorovně */
  gamma?: number;
  /** pevný plyn 0–1: sklon dráhy se dopočítá */
  thr?: number;
  /** náklon v ustálené zatáčce rad, + vpravo */
  bank?: number;
  psi?: number;
  flap?: number;
  spoiler?: number;
  gear?: boolean;
  /** palivo spálené před začátkem kg */
  burned?: number;
  /** motory, které neběží */
  out?: readonly number[];
};
export type Trim = { y: Float64Array; u: Inputs; tell: Tell; /** úhel náběhu, sklon dráhy, náklon, rychlost zatáčení rad, rad/s */ alpha: number; gamma: number; bank: number; turn: number; V: number; body: Body; /** zbylé zrychlení poměrně k tíži */ rest: number; CL: number; CD: number };

/** rychlost letu m/s z Machova čísla nebo údaje rychloměru */
export function trueSpeed(s: Speed, h: number, env: Pick<Env, "dT" | "earth">): number {
  const air = isa(env.earth ? geopotential(h) : h, env.dT);
  return s.kind === "V" ? s.v : air.a * (s.kind === "M" ? s.v : machOf(s.v, air.p));
}
export const casAt = (V: number, h: number): number => calibrated(V / isa(h).a, isa(h).p);

/** řešení malé soustavy rovnic s výběrem hlavního prvku; vrátí false, když je singulární */
export function solveDense(a: number[][], b: number[]): boolean {
  const n = b.length;
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[p][k])) p = i;
    if (!(Math.abs(a[p][k]) > 1e-14)) return false;
    [a[k], a[p]] = [a[p], a[k]];
    [b[k], b[p]] = [b[p], b[k]];
    for (let i = k + 1; i < n; i++) {
      const m = a[i][k] / a[k][k];
      if (!m) continue;
      for (let j = k; j < n; j++) a[i][j] -= m * a[k][j];
      b[i] -= m * b[k];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let j = i + 1; j < n; j++) b[i] -= a[i][j] * b[j];
    b[i] /= a[i][i];
  }
  return true;
}

/** stav letadla z úhlu náběhu, vybočení, sklonu a kurzu dráhy a náklonu kolem ní; vítr se přičte k pohybu vůči zemi */
export function stateOf(body: Body, q: { V: number; alpha: number; beta: number; gamma: number; chi: number; bank: number; pqr: readonly [number, number, number]; burned: number; engines: readonly number[] }): Float64Array {
  const y = new Float64Array(body.n);
  const { V, alpha: al, beta: be, gamma: g, chi, bank } = q;
  // osy proudu: nejdřív směr dráhy a náklon, pak −β a α
  const mul = (a: number[], b: number[]) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const wind = quat(bank, g, chi);
  const q4 = mul(mul(wind, [Math.cos(-be / 2), 0, 0, Math.sin(-be / 2)]), [Math.cos(al / 2), 0, Math.sin(al / 2), 0]);
  y.set(q4, AT.q);
  const w = body.env.wind;
  y[3] = V * Math.cos(g) * Math.cos(chi) + w.n;
  y[4] = V * Math.cos(g) * Math.sin(chi) + w.e;
  y[5] = -V * Math.sin(g);
  y.set(q.pqr, AT.w);
  y.set(q.engines, AT.n);
  y[AT.n + q.engines.length] = q.burned;
  return y;
}

export function trim(p: Plane, env: Env, want: Want): Trim {
  const calm: Env = { ...env, ground: -1e6, h0: want.h, earth: undefined, g: gravityAt(env, want.h), wind: { ...env.wind, gusts: [] } };
  const body = new Body(p, calm);
  const V = trueSpeed(want.speed, want.h, env);
  if (!(V > 0)) throw new FlightError(tr("rychlost musí být větší než nula"));
  const M = V / isa(want.h, env.dT).a;
  if (M >= 1) throw new FlightError(tr("nadzvukový let program nepočítá"), tr("zadej rychlost pod Mach 1"));
  const turn = !!want.bank;
  const glide = want.thr !== undefined;
  const burned = want.burned ?? 0;
  const chi = want.psi ?? 0;
  const side = p.aero.sets.some((s) => s.c.Clda) && p.aero.sets.some((s) => s.c.Cndr);
  const even = !turn && !want.out?.length;
  if (!side && !even) throw new FlightError(tr("zatáčka a let s vysazeným motorem potřebují účinnost křidélek a směrovky"), tr("doplň součinitele Clda a Cndr"));
  const fixed = { f: want.flap ?? 0, s: want.spoiler ?? 0, gear: want.gear ? 1 : 0 };
  const parts = (x: number[]) => {
    const [alpha, e, t, a, r, lat] = x;
    const gamma = glide ? t : (want.gamma ?? 0);
    const thr = glide ? want.thr! : t;
    const bank = turn ? want.bank! : lat;
    const om = turn ? lat : 0;
    const u: Inputs = { ...NEUTRAL, ...fixed, e, a, r, thr };
    const share = p.engines.map((g, i) => (want.out?.includes(i) ? 0 : g.idle + (1 - g.idle) * thr));
    const y = stateOf(body, { V, alpha, beta: 0, gamma, chi, bank, pqr: [0, 0, 0], burned, engines: share });
    // otáčení kolem svislice v osách letadla
    body.run(0, y, u);
    y[10] = body.R[6] * om;
    y[11] = body.R[7] * om;
    y[12] = body.R[8] * om;
    return { y, u, gamma, bank, om, alpha };
  };
  const n = even || !side ? 3 : 6;
  const rest = (x: number[]): number[] => {
    const q = parts(x);
    body.run(0, q.y, q.u);
    const { acc, wd, R } = body;
    // zrychlení proti dostředivému v ustálené zatáčce, v osách letadla
    const d = [acc[0] + q.om * q.y[4], acc[1] - q.om * q.y[3], acc[2]];
    const wind = body.env.wind;
    d[0] -= q.om * wind.e;
    d[1] += q.om * wind.n;
    const b = [0, 1, 2].map((i) => (R[i] * d[0] + R[3 + i] * d[1] + R[6 + i] * d[2]) / 9.81);
    const w = [wd[0], wd[1], wd[2]];
    return n === 3 ? [b[0], b[2], w[1]] : [b[0], b[2], w[1], w[0], w[2], b[1]];
  };
  const c = new Body(p, calm).table;
  c.at(M);
  const load = body.load;
  const q = 0.5 * isa(want.h, env.dT).rho * V * V * p.aero.S;
  const CLw = (load.m * 9.81) / (q * Math.cos(want.bank ?? 0));
  const a0 = Math.max(c.amin, Math.min(c.amax, (CLw - c.get("CL0") - c.get("CLdf") * fixed.f) / (c.get("CLa") || 5)));
  let x = [a0, 0, glide ? 0 : 0.4, 0, 0, turn ? (9.81 * Math.tan(want.bank!)) / V : 0];
  let now = rest(x);
  const size = (v: number[]) => Math.hypot(...v);
  const H = [1e-5, 1e-5, 1e-5, 1e-5, 1e-5, 1e-6];
  for (let k = 0; k < 60 && size(now) > 1e-13; k++) {
    const J = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (let j = 0; j < n; j++) {
      const [up, lo] = [1, -1].map((s) => rest(x.map((v, i) => (i === j ? v + s * H[j] : v))));
      for (let i = 0; i < n; i++) J[i][j] = (up[i] - lo[i]) / (2 * H[j]);
    }
    const dx = now.map((v) => -v);
    if (!solveDense(J, dx)) throw new FlightError(tr("letadlo nejde vyvážit: některé kormidlo nemá účinek"), tr("zkontroluj součinitele CLa, Cmde a tah motorů"));
    let s = 1;
    for (let i = 0; i < n; i++) s = Math.min(s, [0.1, 0.2, 0.5, 0.2, 0.2, 0.3][i] / Math.max(1e-12, Math.abs(dx[i])));
    let next = x;
    let got = now;
    for (let half = 0; half < 12; half++, s /= 2) {
      next = x.map((v, i) => v + s * (dx[i] ?? 0));
      got = rest(next);
      if (size(got) < size(now)) break;
    }
    if (!(size(got) < size(now))) break;
    x = next;
    now = got;
  }
  if (!(size(now) < 1e-7)) throw new FlightError(tr("letadlo při této rychlosti a výšce nejde vyvážit"), tr("zkus větší rychlost, menší výšku nebo klapky"));
  const r = parts(x);
  body.run(0, r.y, r.u);
  const tell = body.tell(r.y);
  const t: Trim = { y: r.y, u: r.u, tell, alpha: r.alpha, gamma: r.gamma, bank: r.bank, turn: r.om, V, body, rest: size(now), CL: body.aero.CL, CD: body.aero.CD };
  if (!glide && (t.u.thr > 1 + 1e-9 || t.u.thr < -1e-9)) {
    const cap = (k: number) => trimGamma(p, env, want, k);
    throw new FlightError(t.u.thr > 1 ? tr("tah motorů nestačí: je potřeba {0} % plného tahu", String(Math.round(100 * t.u.thr))) : tr("letadlo by v tomto klesání zrychlovalo i s motory na volnoběh"), cap(t.u.thr > 1 ? 1 : 0));
  }
  for (const k of ["e", "a", "r"] as const) {
    const lim = p.ctrls[k];
    if (lim && (t.u[k] > lim.max + 1e-9 || t.u[k] < lim.min - 1e-9))
      throw new FlightError(tr("{0} by musela mít výchylku {1}° a má rozsah {2} až {3}°", { e: tr("výškovka"), a: tr("křidélka"), r: tr("směrovka") }[k], deg(t.u[k]), deg(lim.min), deg(lim.max)), tr("posuň těžiště, změň rychlost nebo zvětši rozsah"));
  }
  return t;
}
const deg = (v: number): string => String(Math.round((1800 * v) / Math.PI) / 10);
/** rada: jaký sklon dráhy odpovídá krajnímu plynu */
function trimGamma(p: Plane, env: Env, want: Want, thr: number): string {
  try {
    const t = trim(p, env, { ...want, gamma: undefined, thr });
    return tr("s plynem {0} % je ustálený sklon dráhy {1}°", String(100 * thr), deg(t.gamma));
  } catch {
    return tr("zkus jinou rychlost nebo výšku");
  }
}
/** tíže ve výšce letu; na kulaté zemi včetně odstředivé síly z rotace */
export function gravityAt(env: Env, h: number): number | undefined {
  const E = env.earth;
  if (!E) return env.g;
  const r = E.R + h;
  return E.GM / (r * r) - E.spin ** 2 * r * Math.cos(E.lat) ** 2;
}
