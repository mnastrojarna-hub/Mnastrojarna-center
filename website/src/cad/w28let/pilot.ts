/**
 * Vlna 28, LT28-10 – autopilot a tlumič vybočení jako bloky soustavy (LT28-06). Zesílení plynou z letadla ve vyváženém letu
 * (`hold.ts`), nic se nehádá: výška → svislá rychlost → podélný sklon → výškovka, kurz → náklon → křidélka, rychlost → plyn.
 */
import type { El } from "../w28soustava/model";
import { gains } from "./hold";
import { eigenvalues, linearize, type Cx, type Linear } from "./modes";
import type { Pilot } from "./rig";
import type { Channel } from "./job";
import type { Trim } from "./trim";

const RAD = Math.PI / 180;
/** filtr, který ustálené zatáčení propustí bez odporu s */
export const WASH = 3;
/** vlastní čísla s tlumičem: směrovka = K·(r − r pomalu), bez zpoždění serva */
export function damped(l: Linear, K: number): Cx[] {
  const n = l.A.length;
  const M = l.A.map((row, i) => [...row.map((v, j) => v + (j === 5 ? l.B[i][2] * K : 0)), -l.B[i][2] * K]);
  M.push([...Array.from({ length: n }, (_, j) => (j === 5 ? 1 / WASH : 0)), -1 / WASH]);
  // stejné měřítko jako u kmitů letadla, aby rychlosti a úhly byly souměřitelné
  return eigenvalues(M);
}
/** holandský krok s tlumičem: kořen sledovaný od letadla bez tlumiče */
export function dutchWith(l: Linear, K: number): Cx | undefined {
  let at: Cx | undefined;
  for (let i = 0; i <= 20; i++) {
    const all = damped(l, (K * i) / 20).filter((e) => e.im > 1e-6);
    const near = (e: Cx) => (at ? Math.hypot(e.re - at.re, e.im - at.im) : 0);
    if (!i) at = pickDutch(l, all);
    else at = all.sort((a, b) => near(a) - near(b))[0];
    if (!at) return undefined;
  }
  return at;
}
function pickDutch(l: Linear, all: Cx[]): Cx | undefined {
  // stranová část matice sama určí, který kmit je holandský krok
  const ix = [1, 3, 5, 6];
  const side = eigenvalues(ix.map((i) => ix.map((j) => l.A[i][j]))).filter((e) => e.im > 1e-6)[0];
  return side && all.sort((a, b) => Math.hypot(a.re - side.re, a.im - side.im) - Math.hypot(b.re - side.re, b.im - side.im))[0];
}
export const zeta = (e: Cx): number => -e.re / Math.hypot(e.re, e.im);
/** zesílení tlumiče: nejmenší, se kterým má holandský krok poměrný útlum 0,4, jinak to s největším útlumem */
export function damperGain(l: Linear): number {
  const s = -Math.sign(l.B[5][2]) || 1;
  let [best, top] = [0, -Infinity];
  for (let k = 0.1; k <= 3; k += 0.1) {
    const e = dutchWith(l, s * k);
    if (!e) break;
    const z = zeta(e);
    if (z > top) [best, top] = [s * k, z];
    if (z >= 0.4) break;
  }
  return best;
}

type Extra = Partial<Record<Channel, string>>;
/** bloky autopilota a tlumiče kolem vyváženého letu; vrátí, co se přičítá k jednotlivým kanálům */
export function autopilot(t: Trim, P: string, pilot: Pilot | undefined, damper: boolean): { els: El[]; extra: Extra } {
  const els: El[] = [];
  const extra: Extra = {};
  const add = (...e: El[]) => void els.push(...e);
  const gain = (name: string, src: string, K: number, off = 0) => add({ name, k: "gain", in: src, K, off });
  const sum = (name: string, ...q: [string | number, 1 | -1][]) => add({ name, k: "sum", in: q.map(([s, m]) => ({ s, m })) });
  if (damper) {
    add({ name: "y_s", k: "tf", in: `${P}.r`, num: [1], den: [WASH, 1] });
    sum("y_w", [`${P}.r`, 1], ["y_s", -1]);
    gain("y_d", "y_w", damperGain(linearize(t)));
    extra.r = "y_d";
  }
  if (!pilot) return { els, extra };
  const g = gains(t);
  const [V, G] = [t.V, 9.80665];
  const q = t.tell;
  // ── výška
  const h = Number.isFinite(pilot.h) ? pilot.h! : q.h;
  /** nová hodnota se nastaví až v čase t, do té doby se drží ta ze začátku */
  const goal = (name: string, to: number, from: number) => add({ name, k: "step", v: to, from, t: pilot.t, dim: "" });
  goal("p_h0", 0.15 * h, 0.15 * q.h);
  gain("p_h1", `${P}.h`, -0.15);
  sum("p_h", ["p_h0", 1], ["p_h1", 1]);
  add({ name: "p_vl", k: "limit", in: "p_h", lo: -pilot.climb, hi: pilot.climb }, { name: "p_vc", k: "slew", in: "p_vl", rate: 0.8, T: 0.5 });
  sum("p_ve", ["p_vc", 1], [`${P}.vz`, -1]);
  const kv = 0.9 / V;
  add({ name: "p_vi", k: "pid", in: "p_ve", P: kv, I: 0.2 * kv, D: 0, Tf: 0.1, lo: -8 * RAD, hi: 8 * RAD });
  gain("p_vf", "p_vc", 1 / V, -q.climb / V);
  // v náklonu je potřeba větší vztlak, příď se zvedne hned
  const lift = t.CL / Math.max(1, t.body.table.get("CLa"));
  add({ name: "p_c", k: "func", in: `${P}.phi`, f: "cos" }, { name: "p_n", k: "div", a: lift, b: "p_c" });
  sum("p_th", ["p_vi", 1], ["p_vf", 1], ["p_n", 1], [-lift / Math.cos(q.phi) + q.th, 1], [`${P}.theta`, -1]);
  add({ name: "p_ei", k: "pid", in: "p_th", P: Math.abs(g.pitch.P), I: Math.abs(g.pitch.I), D: 0, Tf: 0.05, lo: -0.4, hi: 0.4 });
  // v zatáčce se letadlo klopí ustáleně, tlumí se jen odchylka
  gain("p_q", `${P}.q`, Math.abs(g.pitch.D), -Math.abs(g.pitch.D) * t.y[11]);
  sum("p_e", ["p_q", 1], ["p_ei", -1]);
  extra.e = "p_e";
  // ── kurz, nebo náklon ze začátku
  const turn = !Number.isFinite(pilot.psi) && Math.abs(t.bank) > 1e-9;
  if (turn) add({ name: "p_fc", k: "const", v: t.bank, dim: "" });
  else {
    const psi = Number.isFinite(pilot.psi) ? pilot.psi! : q.psi;
    goal("p_k0", psi, q.psi);
    gain("p_k1", `${P}.psi`, -1);
    sum("p_k", ["p_k0", 1], ["p_k1", 1]);
    add({ name: "p_kw", k: "func", in: "p_k", f: "wrap" });
    gain("p_kb", "p_kw", V / G / 8);
    // stálou odchylku (výpadek motoru) dorovná integrál; sčítá až u cíle, aby kurz nepřejel
    add({ name: "p_ka", k: "func", in: "p_kw", f: "abs" }, { name: "p_kn", k: "cmp", a: "p_ka", op: "<", b: 6 * RAD }, { name: "p_ks", k: "switch", c: "p_kn", a: "p_kw", b: 0 });
    gain("p_kg", "p_ks", V / G / 8 / 12);
    add({ name: "p_ki", k: "int", in: "p_kg", y0: 0, lo: -pilot.bank, hi: pilot.bank });
    sum("p_kt", ["p_kb", 1], ["p_ki", 1]);
    add({ name: "p_fl", k: "limit", in: "p_kt", lo: -pilot.bank, hi: pilot.bank }, { name: "p_fc", k: "slew", in: "p_fl", rate: 4 * RAD, T: 0.6 });
  }
  sum("p_fe", ["p_fc", 1], [`${P}.phi`, -1]);
  add({ name: "p_ai", k: "pid", in: "p_fe", P: Math.abs(g.roll.P), I: 0.02 * Math.abs(g.roll.P), D: 0, Tf: 0.05, lo: -0.4, hi: 0.4 });
  gain("p_p", `${P}.p`, Math.abs(g.roll.D), -Math.abs(g.roll.D) * t.y[10]);
  sum("p_a", ["p_p", 1], ["p_ai", -1]);
  extra.a = "p_a";
  // ── rychlost
  const top = q.T / Math.max(0.05, t.u.thr);
  const kp = q.m / (top * 5);
  goal("p_V0", Number.isFinite(pilot.V) ? pilot.V! : V, V);
  gain("p_V1", `${P}.V`, -1);
  sum("p_V", ["p_V0", 1], ["p_V1", 1]);
  add({ name: "p_t", k: "pid", in: "p_V", P: kp, I: kp / 15, D: 0, Tf: 0.1, lo: -t.u.thr, hi: 1 - t.u.thr });
  extra.thr = "p_t";
  return { els, extra };
}
