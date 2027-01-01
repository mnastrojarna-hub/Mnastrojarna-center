/**
 * Vlna 28, SI28-08 – vrtule a ventilátor: lopatkové elementy s hybností. Vrtule podle Betze a Prandtla (ztráta na špičce a u náboje),
 * rovnice pro úhel proudu je zapsaná bez dělení postupnou rychlostí, takže platí i na místě. Ventilátor v plášti: osová rychlost je dána
 * průtokem, obvodová složka z momentu hybnosti.
 */
import { tr } from "../i18n";
import { foilAt, type Foil } from "./foil";
import { RAD, TurboError } from "./gas";

/** prostředí: hustota, dynamická viskozita, rychlost zvuku (u kapaliny nekonečno) */
export type Medium = { rho: number; mu: number; a: number };
/** body po poloměru: poloměr m, hodnota */
export type Along = readonly (readonly [number, number])[];
export type Blades = { n: number; R: number; hub: number; /** tětiva m */ chord: Along; /** úhel nastavení od roviny otáčení, rad */ twist: Along; foil: Foil };
export type Cut = { r: number; c: number; beta: number; phi: number; alpha: number; cl: number; cd: number; w: number; re: number; mach: number; stalled: boolean; spare: number; /** tah a moment na metr poloměru */ dT: number; dQ: number; /** osová a obvodová rychlost v rovině kotouče */ va: number; vt: number; sigma: number };
export type Disc = { T: number; Q: number; P: number; cuts: Cut[] };

export function along(a: Along, r: number): number {
  if (a.length === 1 || r <= a[0][0]) return a[0][1];
  const i = a.findIndex((p) => p[0] >= r);
  if (i < 0) return a[a.length - 1][1];
  const t = (r - a[i - 1][0]) / (a[i][0] - a[i - 1][0]);
  return a[i - 1][1] + t * (a[i][1] - a[i - 1][1]);
}
export function checkBlades(b: Blades): void {
  if (!(b.n >= 1 && b.n <= 60) || b.n % 1) throw new TurboError(tr("počet lopatek musí být celé číslo od 1 do 60"));
  if (!(b.R > b.hub && b.hub > 0)) throw new TurboError(tr("průměr náboje musí být kladný a menší než průměr kola"));
  if (b.chord.some((p) => !(p[1] > 0))) throw new TurboError(tr("tětiva lopatky musí být kladná"));
}
export const STATIONS = 60;
const mids = (b: Blades, n: number): { r: number; dr: number }[] => Array.from({ length: n }, (_, i) => ({ r: b.hub + ((i + 0.5) * (b.R - b.hub)) / n, dr: (b.R - b.hub) / n }));
function sum(cuts: Cut[], dr: number, om: number): Disc {
  const T = cuts.reduce((s, c) => s + c.dT * dr, 0);
  const Q = cuts.reduce((s, c) => s + c.dQ * dr, 0);
  return { T, Q, P: Q * om, cuts };
}
/** volná vrtule; `V` postupná rychlost m/s, `om` rad/s */
export function propeller(b: Blades, V: number, om: number, m: Medium, n = STATIONS): Disc {
  const st = mids(b, n);
  const cuts = st.map(({ r }): Cut => {
    const c = along(b.chord, r);
    const beta = along(b.twist, r);
    const sigma = (b.n * c) / (2 * Math.PI * r);
    const U = om * r;
    const loss = (s: number) => {
      const f = (x: number) => (2 / Math.PI) * Math.acos(Math.exp(-Math.min(x, 500)));
      return Math.max(1e-6, f((b.n * (b.R - r)) / (2 * r * s)) * f((b.n * (r - b.hub)) / (2 * b.hub * s)));
    };
    const see = (phi: number, w: number) => {
      const l = foilAt(b.foil, beta - phi, (m.rho * w * c) / m.mu, w / m.a);
      return { l, cn: l.cl * Math.cos(phi) - l.cd * Math.sin(phi), ct: l.cl * Math.sin(phi) + l.cd * Math.cos(phi) };
    };
    const geo = Math.atan2(V, U);
    /** zbytek rovnice hybnosti; kladný osový směr je proti tahu */
    const G = (phi: number, w: number) => {
      const s = Math.abs(Math.sin(phi)) + 1e-9;
      const k = sigma / (4 * loss(s));
      const { cn, ct } = see(phi, w);
      return U * (s * Math.sin(phi) - k * cn) - V * (s * Math.cos(phi) + k * ct);
    };
    let w = Math.hypot(V, U);
    let phi = geo;
    for (let pass = 0; pass < 6; pass++) {
      phi = root((x) => G(x, w), geo, tr("poloměr {0} mm", Math.round(r * 1000)));
      const s = Math.abs(Math.sin(phi)) + 1e-9;
      const k = sigma / (4 * loss(s));
      const { ct, cn } = see(phi, w);
      // rychlost z obvodové, při velkém φ z osové rovnice
      const next = Math.abs(Math.cos(phi)) > 0.5 || V === 0 ? (s * U) / (s * Math.cos(phi) + k * ct) : (s * V) / (s * Math.sin(phi) - k * cn);
      const done = Math.abs(next - w) < 1e-5 * w;
      w = next;
      if (done) break;
    }
    const { l, cn, ct } = see(phi, w);
    const q = 0.5 * m.rho * w * w * b.n * c;
    return { r, c, beta, phi, alpha: beta - phi, cl: l.cl, cd: l.cd, w, re: (m.rho * w * c) / m.mu, mach: w / m.a, stalled: l.stalled, spare: l.spare, dT: q * cn, dQ: q * ct * r, va: w * Math.sin(phi), vt: w * Math.cos(phi), sigma };
  });
  return sum(cuts, st[0].dr, om);
}
/** nejbližší přechod rovnice nulou k úhlu bez indukce */
function root(f: (x: number) => number, from: number, where: string): number {
  const step = 0.5 * RAD;
  const f0 = f(from);
  if (Math.abs(f0) < 1e-12) return from;
  for (let i = 1; i <= 360; i++) {
    for (const d of [1, -1]) {
      const [x0, x1] = [from + d * (i - 1) * step, from + d * i * step];
      if (Math.abs(x1) > Math.PI / 2) continue;
      const [g0, g1] = [f(x0), f(x1)];
      if (Math.sign(g0) === Math.sign(g1)) continue;
      let [lo, hi] = [x0, x1];
      const s = Math.sign(g0);
      for (let k = 0; k < 50; k++) {
        const m = (lo + hi) / 2;
        if (Math.sign(f(m)) === s) lo = m;
        else hi = m;
      }
      return (lo + hi) / 2;
    }
  }
  throw new TurboError(tr("proud přes lopatku nemá ustálené řešení ({0})", where), tr("zkontroluj úhly nastavení a postupnou rychlost"));
}
export type Duct = Disc & { /** přírůstek celkového a statického tlaku Pa */ dp: number; ds: number; /** příkon předaný tekutině */ air: number };
/** kolo v plášti s daným průtokem m³/s; `recover` podíl rotace, který vrátí rozváděcí mříž */
export function ducted(b: Blades, q: number, om: number, m: Medium, recover = 0, n = STATIONS): Duct {
  const area = Math.PI * (b.R ** 2 - b.hub ** 2);
  const va = q / area;
  const st = mids(b, n);
  let [ds, dyn] = [0, 0];
  const cuts = st.map(({ r }): Cut => {
    const c = along(b.chord, r);
    const beta = along(b.twist, r);
    const sigma = (b.n * c) / (2 * Math.PI * r);
    const U = om * r;
    const see = (vu: number) => {
      const vt = U - vu / 2;
      const w = Math.hypot(va, vt);
      const phi = Math.atan2(va, vt);
      const l = foilAt(b.foil, beta - phi, (m.rho * w * c) / m.mu, w / m.a);
      const half = 0.5 * w * w * sigma;
      return { l, w, phi, vt, cn: l.cl * Math.cos(phi) - l.cd * Math.sin(phi), /** rotace, kterou síla na lopatku proudu předá */ made: (half * (l.cl * Math.sin(phi) + l.cd * Math.cos(phi))) / va };
    };
    let vu = 0;
    for (let i = 0; i < 300; i++) {
      const next = Math.max(-1.5 * U, Math.min(1.5 * U, see(vu).made));
      if (Math.abs(next - vu) < 1e-7 * U) break;
      vu += 0.3 * (next - vu);
    }
    const s = see(vu);
    const k = 0.5 * m.rho * s.w * s.w * b.n * c;
    const dT = k * s.cn;
    const ring = (2 * Math.PI * r * va * (b.R - b.hub)) / n / q;
    ds += ring * (dT / (2 * Math.PI * r));
    dyn += ring * 0.5 * m.rho * vu * vu * recover;
    return { r, c, beta, phi: s.phi, alpha: beta - s.phi, cl: s.l.cl, cd: s.l.cd, w: s.w, re: (m.rho * s.w * c) / m.mu, mach: s.w / m.a, stalled: s.l.stalled, spare: s.l.spare, dT, dQ: m.rho * va * 2 * Math.PI * r * r * vu, va, vt: s.vt, sigma };
  });
  const d = sum(cuts, st[0].dr, om);
  const rise = ds + dyn;
  return { ...d, ds: rise, dp: rise, air: rise * q };
}
