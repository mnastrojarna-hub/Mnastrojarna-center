/**
 * Vlna 28, SI28-08 – osová turbína po stupních na středním průměru. Ztráty mříží podle Soderberga (s opravou na štíhlost a Re), spára nad
 * oběžnými lopatkami podle Kackera a Okapuua, náraz na vstupu složkou kolmou k lopatce. Úhly za mřížemi jsou úhly proudu (arccos hrdlo/rozteč).
 */
import { tr } from "../i18n";
import { rms, ring, type Tri } from "./axial";
import { machOf, RAD, TurboError, type Gas } from "./gas";

export type Blading = { n: number; c: number; in: number; out: number };
export type TuStage = { stator: Blading; rotor: Blading };
export type TuIn = { gas: Gas; T0: number; p0: number; m: number; om: number; from: [number, number]; to: [number, number]; stages: TuStage[]; gap: number };
export type TuStageOut = { in: Tri; out: Tri; alpha2: number; beta2: number; beta3: number; alpha3: number; i: number; turn: [number, number]; loss: [number, number]; mach: [number, number]; dT: number; er: number; eta: number; react: number; phi: number; psi: number; re: number; h: number; r: number; T0: number; p0: number; zweifel: [number, number] };
export type TuOut = { stages: TuStageOut[]; er: number; /** účinnost celkový–celkový a celkový–statický stav */ eta: number; ets: number; P: number; T0: number; p0: number; p: number; mach: number };

/** Soderberg: ztráta vztažená k výstupní kinetické energii */
export function soderberg(turn: number, slim: number, rotor: boolean, re: number): number {
  const z = 0.04 + 0.06 * (turn / RAD / 100) ** 2;
  const z1 = (1 + z) * (rotor ? 0.975 + 0.075 * slim : 0.993 + 0.021 * slim) - 1;
  return Math.max(0.02, z1) * Math.max(1, (1e5 / re) ** 0.25);
}
/** výtok mříží: rychlost, která projde průřezem; podzvuková větev */
function nozzle(g: Gas, m: number, A: number, T0: number, p0: number, z: number, where: string): number {
  const flow = (c: number) => {
    const d = (c * c) / (2 * g.cp);
    const s = 1 - (d * (1 + z)) / T0;
    return s <= 0 || T0 <= d ? 0 : ((p0 * s ** (g.k / (g.k - 1))) / (g.R * (T0 - d))) * c * A;
  };
  const c0 = Math.sqrt(g.k * g.R * T0);
  let top = 1;
  while (top < 200 && flow(((top + 1) * c0) / 200) > flow((top * c0) / 200)) top++;
  let [lo, hi] = [0, (top * c0) / 200];
  if (flow(hi) < m) throw new TurboError(tr("{0}: mříží projde nejvýš {1} kg/s, zadáno je {2} kg/s – proud by byl nadzvukový", where, flow(hi).toPrecision(3), m.toPrecision(3)), tr("zvětši průřez, zmenši úhel lopatek nebo průtok"));
  for (let i = 0; i < 60; i++) {
    const c = (lo + hi) / 2;
    if (flow(c) < m) lo = c;
    else hi = c;
  }
  return (lo + hi) / 2;
}
export function turbine(q: TuIn): TuOut {
  const g = q.gas;
  const N = q.stages.length;
  if (!N) throw new TurboError(tr("turbína nemá žádný stupeň"), tr("přidej třeba: stupeň stator 44 tětiva 30 úhly 0/65 rotor 50 tětiva 25 úhly 20/60"));
  for (const d of [q.from, q.to]) if (!(d[0] > 0 && d[1] > d[0])) throw new TurboError(tr("průměr špičky musí být větší než průměr patky"));
  const at = (k: number): [number, number] => [0, 1].map((i) => q.from[i] + ((q.to[i] - q.from[i]) * k) / (2 * N)) as [number, number];
  const e = (g.k - 1) / g.k;
  let [T0, p0, al, mach, work, last] = [q.T0, q.p0, 0, 0, 0, 0];
  const out: TuStageOut[] = [];
  for (let s = 0; s < N; s++) {
    const st = q.stages[s];
    const [d1, d2, d3] = [at(2 * s), at(2 * s + 1), at(2 * s + 2)];
    const [r2, r3] = [rms(...d2), rms(...d3)];
    const [U2, U3] = [q.om * r2, q.om * r3];
    const H = (d2[1] - d2[0]) / 2;
    const H3 = (d3[1] - d3[0]) / 2;
    const M1 = machOf(g, q.m / (ring(...d1) * Math.cos(al)), T0, p0);
    if (M1 === null) throw new TurboError(tr("stupeň {0}: vstupní průřez je ucpaný, průtok {1} kg/s neprojde", s + 1, q.m.toPrecision(3)), tr("zvětši průřez nebo zmenši průtok"));
    const T1 = T0 / (1 + ((g.k - 1) / 2) * M1 * M1);
    const reOf = (w: number, T: number, rho: number, h: number, pitch: number, a: number) => (rho * w * ((2 * pitch * h * Math.cos(a)) / (pitch * Math.cos(a) + h))) / g.mu(T);
    const a2 = st.stator.out;
    const turn2 = Math.abs(st.stator.in - 0) < 1e-9 ? a2 + al : a2 - st.stator.in;
    const p2s = (2 * Math.PI * r2) / st.stator.n;
    let zN = 0.06;
    let [c2, T2, p2, re] = [0, T0, p0, 1e5];
    for (let i = 0; i < 6; i++) {
      c2 = nozzle(g, q.m, ring(...d2) * Math.cos(a2), T0, p0, zN, tr("stupeň {0}, rozváděcí mříž", s + 1));
      T2 = T0 - (c2 * c2) / (2 * g.cp);
      p2 = p0 * (1 - ((c2 * c2) / (2 * g.cp) / T0) * (1 + zN)) ** (1 / e);
      re = reOf(c2, T2, p2 / (g.R * T2), H, p2s, a2);
      zN = soderberg(Math.abs(turn2), (0.8 * st.stator.c) / H, false, re);
    }
    const [ca2, cu2] = [c2 * Math.cos(a2), c2 * Math.sin(a2)];
    const wu2 = cu2 - U2;
    const b2 = Math.atan(wu2 / ca2);
    const w2 = Math.hypot(ca2, wu2);
    // oběžné kolo v relativní soustavě; náraz ztrácí složku kolmou k lopatce
    const T0r2 = T2 + (w2 * w2) / (2 * g.cp);
    const p0r2 = p2 * (T0r2 / T2) ** (1 / e);
    const inc = b2 - st.rotor.in;
    const hit = Math.sin(Math.max(0, Math.abs(inc) - 10 * RAD)) ** 2;
    const p0r = p2 + (p0r2 - p2) * (1 - hit);
    const T0r3 = T0r2 + (U3 * U3 - U2 * U2) / (2 * g.cp);
    const p0r3 = p0r * (T0r3 / T0r2) ** (1 / e);
    const b3 = st.rotor.out;
    const ps3 = (2 * Math.PI * r3) / st.rotor.n;
    let zR = 0.08;
    let [w3, T3, p3] = [0, T2, p2];
    for (let i = 0; i < 6; i++) {
      w3 = nozzle(g, q.m, ring(...d3) * Math.cos(b3), T0r3, p0r3, zR, tr("stupeň {0}, oběžná mříž", s + 1));
      T3 = T0r3 - (w3 * w3) / (2 * g.cp);
      p3 = p0r3 * (1 - ((w3 * w3) / (2 * g.cp) / T0r3) * (1 + zR)) ** (1 / e);
      zR = soderberg(Math.abs(b2 + b3), (0.8 * st.rotor.c) / H3, true, reOf(w3, T3, p3 / (g.R * T3), H3, ps3, b3));
    }
    const ca3 = w3 * Math.cos(b3);
    const cu3 = U3 - w3 * Math.sin(b3);
    const leak = (0.93 * q.gap * (d3[1] / 2)) / (H3 * Math.cos(b3) * r3);
    const c3 = Math.hypot(ca3, cu3);
    const p03 = p3 * ((T3 + (c3 * c3) / (2 * g.cp)) / T3) ** (1 / e);
    const dh = (U2 * cu2 - U3 * cu3) * (1 - Math.min(0.9, leak));
    if (!(dh > 0)) throw new TurboError(tr("stupeň {0}: plyn kolu práci nepředává", s + 1), tr("zmenši otáčky, zvětši průtok nebo uprav úhly lopatek"));
    const T03 = T0 - dh / g.cp;
    const [m2, m3] = [c2 / Math.sqrt(g.k * g.R * T2), w3 / Math.sqrt(g.k * g.R * T3)];
    const zw = (pitch: number, cx: number, a: number, b: number) => 2 * (pitch / cx) * Math.cos(b) ** 2 * (Math.tan(a) + Math.tan(b));
    out.push({
      in: { U: U2, ca: ca2, cu: cu2, wu: wu2 }, out: { U: U3, ca: ca3, cu: cu3, wu: cu3 - U3 }, alpha2: a2, beta2: b2, beta3: b3, alpha3: Math.atan(cu3 / ca3), i: inc, turn: [Math.abs(turn2), Math.abs(b2 + b3)], loss: [zN, zR], mach: [m2, m3],
      dT: dh / g.cp, er: p0 / p03, eta: dh / g.cp / (T0 * (1 - (p03 / p0) ** e)), react: (T2 - T3) / (T1 - T3), phi: ca2 / U2, psi: dh / (U3 * U3), re, h: H, r: r3, T0: T03, p0: p03,
      zweifel: [zw(p2s, 0.8 * st.stator.c, -al, a2), zw(ps3, 0.8 * st.rotor.c, b2, b3)],
    });
    mach = Math.max(mach, m2, m3);
    work += dh;
    [T0, p0, al, last] = [T03, p03, Math.atan(cu3 / ca3), p3];
  }
  return { stages: out, er: q.p0 / p0, eta: work / g.cp / (q.T0 * (1 - (p0 / q.p0) ** e)), ets: work / g.cp / (q.T0 * (1 - (last / q.p0) ** e)), P: q.m * work, T0, p0, p: last, mach };
}
