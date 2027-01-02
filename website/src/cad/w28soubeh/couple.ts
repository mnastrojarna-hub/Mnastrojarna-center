/**
 * Vlna 28, SI28-10 – souběh proudění a namáhání: výpočet proudění → tlak na plochách a teplota tekutiny → teplo a pevnost dílu.
 * Vazba je jednosměrná (tvar dílu se pro proudění nemění); když se díl prohne znatelně, závěr to řekne.
 *
 * Síly: tlak se přenáší místo po místě; co výpočet proudění naměřil navíc (tření o stěny), se rozloží rovnoměrně na obtékaný povrch,
 * takže součet sil na díl se rovná odporu a vztlaku z tunelu.
 */
import { splitPart } from "../w28pevnost/face-part";
import { tr } from "../i18n";
import type { KernelApi } from "../engine/kernel";
import type { CadDoc } from "../types";
import { cavityOf, channelReq, mediumFor, runChannel } from "../w28kanaly/request";
import type { ChannelOut, Port } from "../w28kanaly/job";
import { channelWhy, errOf, paIn } from "../w28kanaly/text";
import { isa } from "../w28let/atmos";
import type { StrengthOut } from "../w28pevnost/job";
import type { Mech } from "../w28pevnost/material";
import type { Rule } from "../w28pevnost/parse";
import { strengthReq } from "../w28pevnost/request";
import type { Loads } from "../w28pevnost/solve";
import { whyText } from "../w28pevnost/text";
import type { HeatOut } from "../w28teplo/job";
import type { Therm } from "../w28teplo/material";
import { heatReq, START } from "../w28teplo/request";
import { heatWhy } from "../w28teplo/text";
import type { TunnelOut, V3 } from "../w28tunel/job";
import { bodyOf, mediumOf, paOf, runTunnel, TunnelInput, tunnelReq, type Budget, type Medium } from "../w28tunel/request";
import { forcesOf, tunnelWhy } from "../w28tunel/text";
import { carryOf, H_ERR, inside, noCarry, outside, recovery, type Carry } from "./transfer";
import type { CoupleCmd, Flow } from "./parse";

const K0 = 273.15;
type Map3 = NonNullable<StrengthOut["map"]>;
type Kernel = Pick<KernelApi, "build" | "asmParts" | "strength" | "heat">;
export type CoupleOut = {
  m: Medium;
  tunnel?: TunnelOut;
  channel?: ChannelOut;
  ports?: Port[];
  /** tlak na povrchu [Pa] jako barevná mapa */
  press: Map3;
  /** nejvyšší a nejnižší tlak na smáčených plochách [Pa] */
  hi: number;
  lo: number;
  /** síla tekutiny na díl v osách modelu [N] a z toho tření (jen obtékání) */
  force: V3;
  rub: V3;
  /** poměrná odchylka přenesené síly od výsledku proudění; chybí = nedá se posoudit (jiná zatížení, nulová síla) */
  carry?: number;
  /** nejistota tlaku z výpočtu proudění a zda je v ověřeném rozsahu */
  du: number;
  sure: boolean;
  /** teplota tekutiny u stěny °C, výchozí teplota dílu, přestup W/m²K */
  tf?: number;
  start: number;
  h?: { h: number; ok: boolean; area: number; /** poměrná nejistota */ e: number };
  /** o kolik se tekutina v kanálu ohřeje [°C] */
  rise?: number;
  /** rovnoměrné ohřátí bez výpočtu teplot */
  dT?: number;
  heat?: HeatOut;
  strength: StrengthOut;
  /** rozměr dílu mm */
  size: number;
  ms: number;
};

/** vzduch ve výšce podle standardní atmosféry; zadaná teplota platí místo standardní */
export function airAt(h: number, t?: number): Medium {
  const s = isa(h);
  const a = isa(h, t === undefined ? 0 : t + K0 - s.T);
  const mu = (1.458e-6 * a.T ** 1.5) / (a.T + 110.4);
  return { name: tr("vzduch ve výšce {0} m", Math.round(h)), t: a.T - K0, rho: a.rho, mu, sound: a.a, notes: t === undefined ? [tr("teplota vzduchu podle standardní atmosféry {0} °C", Math.round((a.T - K0) * 10) / 10)] : [] };
}
export function mediumOfFlow(f: Flow): Medium {
  if (f.way === "out") return f.h !== undefined && f.cmd.fluid.kind === "air" ? airAt(f.h, f.cmd.fluid.t) : mediumOf(f.cmd.fluid);
  const q = mediumFor(f.cmd);
  return { name: q.name, t: f.cmd.fluid.kind === "liquid" ? undefined : q.t, rho: q.rho, mu: q.mu, sound: Infinity, ...(q.pv !== undefined ? { pv: q.pv } : {}), notes: q.notes };
}
/** teplota je zadaná (nebo plyne z výšky) – jinak se díl teplotou nezatíží */
export const warmOf = (f: Flow): boolean => (f.way === "out" ? f.h !== undefined || (f.cmd.fluid.kind !== "own" && f.cmd.fluid.t !== undefined) : f.cmd.fluid.kind !== "liquid" && f.cmd.fluid.t !== undefined);

/** plochy uzavřených dutin: tekutina se k nim nedostane (souvislý povrch obrácený dovnitř) */
export function sealed(tri: ArrayLike<number>, face: ArrayLike<number>): Set<number> {
  const T = face.length;
  const up = Int32Array.from({ length: T }, (_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  const seen = new Map<string, number>();
  for (let t = 0; t < T; t++)
    for (let k = 0; k < 3; k++) {
      const o = 9 * t + 3 * k;
      const key = `${Math.round(tri[o] * 500)},${Math.round(tri[o + 1] * 500)},${Math.round(tri[o + 2] * 500)}`;
      const was = seen.get(key);
      if (was === undefined) seen.set(key, t);
      else up[root(t)] = root(was);
    }
  const vol = new Map<number, number>();
  for (let t = 0; t < T; t++) {
    const p = (i: number) => tri[9 * t + i];
    const v = p(0) * (p(4) * p(8) - p(5) * p(7)) + p(1) * (p(5) * p(6) - p(3) * p(8)) + p(2) * (p(3) * p(7) - p(4) * p(6));
    const r = root(t);
    vol.set(r, (vol.get(r) ?? 0) + v);
  }
  const out = new Set<number>();
  for (let t = 0; t < T; t++) if (vol.get(root(t))! < 0) out.add(face[t]);
  return out;
}

/** mapa s tlakem ve vrcholech [Pa] → tlak v těžištích trojúhelníků a součet sil [N] */
export function skinOf(m: Map3, skip: ReadonlySet<number>): { skin: NonNullable<Loads["skin"]>; force: V3; faces: number[]; area: number; hi: number; lo: number } {
  const x: number[] = [];
  const f: number[] = [];
  const p: number[] = [];
  const far: number[] = [];
  const sum = new Map<number, number>();
  const force: V3 = [0, 0, 0];
  let [area, hi, lo] = [0, -Infinity, Infinity];
  for (let g = 0; g < m.g.length; g += 3) {
    if (skip.has(m.g[g + 2])) continue;
    for (let i = m.g[g]; i < m.g[g] + m.g[g + 1]; i += 3) {
      const [a, b, c] = [m.t[i], m.t[i + 1], m.t[i + 2]];
      const P = (q: number) => [m.x[3 * q], m.x[3 * q + 1], m.x[3 * q + 2]];
      const [A, B, C] = [P(a), P(b), P(c)];
      const [u, v] = [B.map((q, k) => q - A[k]), C.map((q, k) => q - A[k])];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const pa = (m.vm[a] + m.vm[b] + m.vm[c]) / 3;
      x.push((A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3);
      far.push(Math.max(...[A, B, C].map((q) => Math.hypot(...q.map((w, k) => w - x[x.length - 3 + k])))));
      f.push(m.g[g + 2]);
      sum.set(m.g[g + 2], (sum.get(m.g[g + 2]) ?? 0) + Math.hypot(...n) / 2);
      p.push(pa * 1e-6);
      area += Math.hypot(...n) / 2;
      for (let k = 0; k < 3; k++) force[k] -= (pa * 1e-6 * n[k]) / 2;
      for (const q of [a, b, c]) [hi, lo] = [Math.max(hi, m.vm[q]), Math.min(lo, m.vm[q])];
    }
  }
  // drobek na kraji sousední plochy (ústí kanálu) není smáčená plocha
  const real = new Set([...sum].filter(([, a]) => a > 1e-3 * area).map(([k]) => k));
  const keep = f.flatMap((k, i) => (real.has(k) ? [i] : []));
  const of = (l: number[]) => Float32Array.from(keep, (i) => l[i]);
  return { skin: { x: Float32Array.from({ length: 3 * keep.length }, (_, j) => x[3 * keep[(j / 3) | 0] + (j % 3)]), f: Int32Array.from(keep, (i) => f[i]), p: of(p), r: of(far) }, force, faces: [...real], area, hi, lo };
}

/** obvod průmětu dílu proti proudu (konvexní obálka) [mm] – vztažná délka přestupu tepla */
export function rim(tri: ArrayLike<number>, d: V3): number {
  const L = Math.hypot(...d);
  const e = d.map((v) => v / L);
  const a = Math.abs(e[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = [e[1] * a[2] - e[2] * a[1], e[2] * a[0] - e[0] * a[2], e[0] * a[1] - e[1] * a[0]];
  const lu = Math.hypot(...u);
  const v = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]];
  const P: [number, number][] = [];
  for (let i = 0; i < tri.length; i += 3) P.push([(tri[i] * u[0] + tri[i + 1] * u[1] + tri[i + 2] * u[2]) / lu, (tri[i] * v[0] + tri[i + 1] * v[1] + tri[i + 2] * v[2]) / lu]);
  P.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const half = (pts: [number, number][]) => {
    const h: [number, number][] = [];
    for (const p of pts) {
      while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop();
      h.push(p);
    }
    return h.slice(0, -1);
  };
  const h = [...half(P), ...half([...P].reverse())];
  return h.reduce((s, p, i) => s + Math.hypot(h[(i + 1) % h.length][0] - p[0], h[(i + 1) % h.length][1] - p[1]), 0);
}

/** plochy v pořadí ven: pro jádro */
export type Faces = (rule: Rule) => number[];
export type Setup = { doc: CadDoc; cmd: CoupleCmd; mech: Mech; therm: Therm | null; faces: Faces; /** ploch dílu */ count: number; budget: Budget };
export type Phase = "flow" | "heat" | "strength";

export async function couple(k: Kernel, s: Setup, o: { signal?: AbortSignal; progress?: (phase: Phase, part: number) => void } = {}): Promise<CoupleOut> {
  const t0 = Date.now();
  const { doc, cmd } = s;
  const run = { signal: o.signal, progress: (p: number) => o.progress?.("flow", p) };
  const m = mediumOfFlow(cmd.flow);
  const hold = new Set([...cmd.strength.fixed, ...cmd.strength.slide].flatMap((r) => s.faces(splitPart(r).rule)));
  const body = await bodyOf(k, doc);
  const sizes = [0, 1, 2].map((c) => {
    let [a, b] = [Infinity, -Infinity];
    for (let i = c; i < body.tri.length; i += 3) [a, b] = [Math.min(a, body.tri[i]), Math.max(b, body.tri[i])];
    return b - a;
  });
  const out: Partial<CoupleOut> & { start: number } = { m, start: cmd.heat?.start ?? START, size: Math.max(...sizes) };
  let skin: ReturnType<typeof skinOf>;
  /** přestup tepla na smáčené plochy [W/m²K] */
  let film: ((c: Carry) => { h: number; ok: boolean }) | null = null;
  let flowRate = 0;
  if (cmd.flow.way === "out") {
    const c = cmd.flow.cmd;
    const r = await runTunnel(tunnelReq(c, m, body, s.budget), run);
    if (r.why) throw new TunnelInput(tunnelWhy(r.why));
    const closed = sealed(body.tri, body.face);
    const press: Map3 = { ...r.map!, vm: r.map!.vm.map((cp) => paOf(cp, m, c.speed)) };
    skin = skinOf(press, closed);
    const F = forcesOf(r, m, c.speed);
    const total = [0, 1, 2].map((i) => F.drag * r.axes[0][i] + F.side * r.axes[1][i] + F.lift * r.axes[2][i]) as V3;
    Object.assign(out, { tunnel: r, press, force: total, rub: total.map((v, i) => v - skin.force[i]) as V3, du: F.ok ? Math.max(r.du, 0.02) : Math.max(r.du, 0.3), sure: F.ok });
    const L = skin.area / rim(body.tri, r.axes[0]) / 1000;
    film = (q) => outside(c.speed, L, m.rho, m.mu, q);
  } else {
    const c = cmd.flow.cmd;
    const q = mediumFor(c);
    const cav = await cavityOf(k, doc);
    const req = channelReq(c, q, cav, s.budget);
    const r = await runChannel(req, run);
    if (r.why) throw new TunnelInput(channelWhy(r));
    const press: Map3 = { ...r.map!, vm: r.map!.vm.map((cp) => paIn(cp, r, q.rho)) };
    // mapa bere i čelo, ze kterého otvor vede; to je venku a tekutina na něj netlačí
    skin = skinOf(press, new Set(cav.openings.map((q) => q.face - 1)));
    const e = errOf(r);
    // nejistá je ztráta tlaku; zadaný tlak na výstupu je přesný
    const top = Math.max(Math.abs(skin.hi), Math.abs(skin.lo), 1);
    Object.assign(out, { channel: r, ports: req.ports, press, force: skin.force, rub: [0, 0, 0], du: Math.max(0.02, Math.min(1, (e.du * Math.abs(r.loss)) / top)), sure: e.ok || (e.du * Math.abs(r.loss)) / top < 0.1 });
    flowRate = r.ports.reduce((a, p, i) => a + (req.ports[i].flow !== undefined ? p.q : 0), 0);
    const d = (4 * r.volume) / skin.area / 1000;
    const len = skin.area / 1e6 / (Math.PI * d);
    film = (x) => inside((4 * flowRate) / (Math.PI * d * d), d, len, q.rho, q.mu, x);
  }
  Object.assign(out, { hi: skin.hi, lo: skin.lo });
  const mech = { E: s.mech.E, nu: s.mech.nu, rho: s.mech.rho, alpha: s.mech.alpha };
  const base = strengthReq(cmd.strength, s.mech, s.faces);
  const wet = skin.faces.filter((f) => !hold.has(f));
  const rub = out.rub!;
  const loads: Loads = { ...(base.loads ?? {}), skin: skin.skin, ...(Math.hypot(...rub) > 1e-9 ? { force: [...(base.loads?.force ?? []), { faces: wet, f: rub }] } : {}) };
  // teplota tekutiny u stěny: rychlý vzduch se o stěnu ohřeje
  const gas = cmd.flow.cmd.fluid.kind === "air";
  const kind = cmd.flow.cmd.fluid.kind === "own" ? "liquid" : cmd.flow.cmd.fluid.kind;
  const carryAt = m.t === undefined ? null : carryOf({ kind }, m.t);
  const extra = !!cmd.heat && (!!cmd.heat.bounds.length || !!cmd.heat.source);
  if (warmOf(cmd.flow) || cmd.heat) {
    if (m.t === undefined || !carryAt) throw new TunnelInput(noCarry());
    out.tf = gas && cmd.flow.way === "out" ? recovery(m.t, cmd.flow.cmd.speed, carryAt) : m.t;
  }
  const size = cmd.strength.size ?? cmd.heat?.size;
  if (extra && carryAt) {
    if (!s.therm) throw new TunnelInput(tr("souběh: u materiálu dílu program nezná vodivost – zadejte lambda= a c= za slovem teplo"));
    const f = film!(carryAt);
    const given = new Set(cmd.heat!.bounds.flatMap((b) => (b.rule.length === 1 && /^(ostatni|rest|ubrige)$/i.test(b.rule[0].normalize("NFD").replace(/[̀-ͯ]/g, "")) ? [] : s.faces(b.rule))));
    const film2 = wet.filter((q) => !given.has(q));
    if (!film2.length) throw new TunnelInput(tr("souběh: všechny obtékané plochy už mají jinou tepelnou podmínku, tekutina by díl nechladila ani nehřála"));
    out.h = { ...f, area: skin.area, e: H_ERR[cmd.flow.way === "out" ? "outside" : "inside"] };
    const prep = heatReq({ ...cmd.heat!, bounds: [...cmd.heat!.bounds, { kind: "conv", rule: ["\u0000"], h: f.h, t: out.tf! }], ...(size ? { size } : {}) }, s.therm, s.mech, s.count, (r) => (r[0] === "\u0000" ? film2 : s.faces(r)));
    prep.req.stress = { mat: mech, supports: base.supports, loads, free: false };
    let bulk = out.tf!;
    for (let pass = 0; ; pass++) {
      o.progress?.("heat", pass / 3);
      const r = await k.heat(doc, prep.req);
      if (r.why) throw new TunnelInput(heatWhy(r.why));
      out.heat = r;
      if (cmd.flow.way !== "in") break;
      // kapalina se cestou ohřeje: stěna vidí střední teplotu
      const into = r.flows[r.flows.length - 1].w;
      out.rise = -into / (m.rho * flowRate * carryAt.cp);
      const next = out.tf! + out.rise / 2;
      if (pass === 2 || Math.abs(next - bulk) < 0.5) break;
      bulk = next;
      const last = prep.req.bounds[prep.req.bounds.length - 1];
      if (last.kind === "conv") last.t = bulk;
    }
    const r = out.heat!;
    out.strength = { runs: r.runs.map((q) => ({ h: q.h, nodes: q.nodes, cells: q.cells, max: q.vm ?? 0, error: q.error ?? 0, ...(q.clear !== undefined ? { clear: q.clear } : {}) })), mass: r.volume * s.mech.rho * 1e-9, volume: r.volume, thick: r.thick, stat: r.stat, ...(r.map && r.stress ? { map: { ...r.map, vm: r.stress } } : {}), ms: r.ms };
  } else {
    const dT = out.tf === undefined ? 0 : out.tf - out.start;
    if (Math.abs(dT) >= 0.5) out.dT = dT;
    o.progress?.("strength", 0);
    const r = await k.strength(doc, { ...base, mat: mech, loads: { ...loads, ...(out.dT ? { dT } : {}) }, ...(size ? { size } : {}) });
    if (r.why) throw new TunnelInput(whyText(r.why, r.bad));
    out.strength = r;
  }
  if (!base.loads && out.strength!.stat) {
    const want = out.force!;
    const have = out.strength!.stat.reaction;
    const scale = Math.hypot(...want);
    const ref = Math.max(scale, 0.02 * skin.area * Math.max(Math.abs(skin.hi), Math.abs(skin.lo)) * 1e-6);
    if (ref > 0) out.carry = Math.hypot(...want.map((v, i) => v + have[i])) / ref;
  }
  return { ...(out as CoupleOut), ms: Date.now() - t0 };
}
