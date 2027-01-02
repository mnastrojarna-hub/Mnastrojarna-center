/**
 * Vlna 28, SI28-05 – proudění uvnitř dílu: tekutina v dutině mezi vstupy (daný průtok) a výstupy (daný tlak). Počítá stejné jádro
 * jako tunel (w28tunel/lbm.c) na jedné stejnoměrné síti; dvě sítě po sobě dají nejistotu z jemnosti. Otvory, které zadání
 * nejmenuje, jsou zazátkované. Na vstup a výstup navazuje kus trubky stejného průřezu, takže se tlak měří v ústí dílu v ustáleném
 * proudu a ne na okraji výpočtu.
 */
import type { StrengthOut } from "../w28pevnost/job";
import { sampler, surface, type Field, type Quality, type V3, type Watch } from "../w28tunel/job";
import type { Plan } from "../w28tunel/plan";
import { Tunnel } from "../w28tunel/tunnel";
import { DIRS, wallsOf, type Walls } from "../w28tunel/voxel";
import { capOf, tubeOf, type Opening } from "./openings";
import { profileOf } from "./profile";

/** ústí: vstup s průtokem [m³/s], nebo výstup s přetlakem [Pa] */
export type Port = { opening: Opening; flow?: number; p?: number };
export type ChannelReq = { tri: Float32Array; face: Int32Array; openings: Opening[]; ports: Port[]; rho: number; mu: number; quality: Quality; bytes: number; seconds: number };
/** průtok kladný dovnitř [m³/s], přetlak [Pa], celkový tlak s rychlostí [Pa], Re ústí */
export type PortOut = { q: number; v: number; p: number; total: number; re: number };
export type ChannelRun = { n: number; cells: number; /** tekutina */ fluid: number; loss: number; steps: number; ms: number };
export type ChannelDoubt = "re" | "single" | "grid" | "unsettled" | "time" | "thin" | "reverse";
export type ChannelOut = {
  why?: "leak" | "apart" | "slender" | "diverged" | "simd" | "memory" | "slow";
  /** číslo otvoru, ke kterému se hláška vztahuje */
  who?: number;
  ports: PortOut[];
  /** ztráta celkového tlaku mezi vstupy a výstupy [Pa], její poměrná nejistota, rozdíl přetlaku, ztracený výkon [W] */
  loss: number;
  err: number;
  drop: number;
  power: number;
  re: number;
  /** nejvyšší rychlost [m/s] a kde, nejnižší přetlak a kde, objem tekutiny [mm³], podíl objemu, kde tekutina skoro stojí */
  vMax: number;
  vAt: V3;
  pMin: number;
  pMinAt: V3;
  volume: number;
  dead: number;
  /** vztažná rychlost pole [m/s] */
  speed: number;
  /** přetlak, který v poli a na stěnách odpovídá nule [Pa] */
  base: number;
  runs: ChannelRun[];
  doubts: ChannelDoubt[];
  map?: NonNullable<StrengthOut["map"]>;
  field?: Field;
  bytes: number;
  ms: number;
};
/** ok na nejužší ústí */
export const CELLS: Record<Quality, number> = { quick: 14, normal: 20, fine: 28 };
/** hranice laminárního proudění v kanálu */
export const LAMINAR = 2000;
/** součinitel modelu QR (Verstappen): 1,5/π² */
const QR = 1.5 / Math.PI ** 2;
const RATIO = 1.5;
/** délka navazující trubky v hydraulických průměrech */
const LEAD = 1;
const SHIFT: V3 = [0.137, 0.291, 0.173];
const USUAL = 15;
const now = () => performance.now();

type Setup = { req: ChannelReq; tri: Float64Array; port: Int32Array; lo: V3; hi: V3; d: number; re: number; speed: number; flow: number; /** nejnižší přetlak výstupů [Pa] */ base: number };
type Grid = { t: Tunnel; plan: Plan; h: number; shift: V3; u: number; walls: Walls; idx: Int32Array; ports: PortOut[]; loss: number; drop: number; /** posun tlaku sítě na zadaný tlak výstupů [Pa] */ shiftP: number; drift: number; settled: boolean; late: boolean; scale: number; run: ChannelRun };

const planOf = (s: Setup, n: number): Plan => {
  const h = s.d / n;
  const lo = s.lo.map((v, i) => Math.floor(v / h + SHIFT[i]) - 3) as V3;
  const size = s.hi.map((v, i) => Math.ceil(v / h + SHIFT[i]) + 4 - lo[i]) as V3;
  const cells = size[0] * size[1] * size[2];
  return { levels: [{ s: 1, lo, n: size }], cells, work: cells, flat: false };
};
const bytesOf = (p: Plan) => p.cells * 190 + 2e7;

function voxels(s: Setup, n: number): { plan: Plan; walls: Walls; h: number } {
  const h = s.d / n;
  const plan = planOf(s, n);
  const from = s.req.ports.flatMap((p, i) => (p.flow !== undefined ? [i] : []));
  return { plan, h, walls: wallsOf(Float64Array.from(s.tri, (v, i) => v / h + SHIFT[i % 3]), plan.levels[0], false, { port: s.port, from }) };
}

/**
 * Jak daleko tekutina teče: nejdelší z nejkratších cest od vstupů k výstupům dutinou [oka]. Zaslepené větve ustálení nezdrží,
 * klikatý kanál je naopak delší než úhlopříčka dílu.
 */
function pathOf(w: Walls, [nx, ny]: V3, ports: Port[]): number {
  const far = new Int32Array(w.mask.length).fill(-1);
  const by = DIRS.slice(1).map((c) => c[0] + nx * (c[1] + ny * c[2]));
  let now: number[] = [];
  w.port!.forEach((p, k) => {
    if (p < 0 || ports[p].flow === undefined || far[w.from[k]] === 0) return;
    far[w.from[k]] = 0;
    now.push(w.from[k]);
  });
  for (let d = 1; now.length; d++) {
    const next: number[] = [];
    for (const id of now) for (const o of by) if (w.mask[id + o] && far[id + o] < 0) {
      far[id + o] = d;
      next.push(id + o);
    }
    now = next;
  }
  const got = ports.map(() => Infinity);
  w.port!.forEach((p, k) => p >= 0 && far[w.from[k]] >= 0 && (got[p] = Math.min(got[p], far[w.from[k]])));
  // kroky po úhlopříčce jsou delší než oko
  return Math.max(10, 1.2 * Math.max(...got.filter((v, i) => ports[i].flow === undefined && Number.isFinite(v)), 0));
}

async function solve(s: Setup, n: number, until: number, w: Watch, part: [number, number], /** hotová hrubší síť – odsud se začne místo z klidu */ from?: Grid): Promise<Grid | "diverged" | { apart: number }> {
  const t0 = now();
  const { plan, walls, h } = voxels(s, n);
  const [nx, ny, nz] = plan.levels[0].n;
  const { req } = s;
  const long = pathOf(walls, [nx, ny, nz], req.ports);
  // malá rychlost kvůli nestlačitelnosti; tlak v síti smí být o pár procent nad klidem
  let u = Math.min(0.06, s.re / (6 * n));
  const rise = 3 * (((32 * u * u * n) / s.re) * (long / n ** 2) + 2 * u * u);
  u *= Math.min(1, Math.sqrt(0.06 / rise));
  // tlak se počítá od nejnižšího výstupu: u nestlačitelné tekutiny rozhodují jen rozdíly
  const apart = Math.max(...req.ports.map((p) => (p.flow === undefined ? (p.p ?? 0) - s.base : 0)));
  u *= Math.min(1, Math.sqrt(0.06 / Math.max(0.06, (3 * apart * u * u) / (req.rho * s.speed ** 2))));
  const nu = (u * n) / s.re;
  const idx: number[] = [];
  const kind: number[] = [];
  const val: number[] = [];
  const shape = req.ports.map((p) => profileOf(p.opening, s.re > (p.flow === undefined ? 300 : LAMINAR)));
  const sum = req.ports.map(() => 0);
  const pa = 3 / (req.rho * (s.speed / u) ** 2); // Pa → odchylka hustoty
  const { lo } = plan.levels[0];
  const where = (id: number): V3 => [(id % nx) + lo[0], (Math.floor(id / nx) % ny) + lo[1], Math.floor(id / nx / ny) + lo[2]];
  walls.port!.forEach((p, k) => {
    if (p < 0) return;
    const c = DIRS[walls.dir[k]];
    const wt = walls.dir[k] < 7 ? 1 / 18 : 1 / 36;
    const q = req.ports[p];
    idx.push(k);
    kind.push(q.flow !== undefined ? 1 : 2 + 4 * p);
    const x = where(walls.from[k]).map((v, i) => (v + walls.q[k] * c[i] - SHIFT[i]) * h) as V3;
    const v = (q.flow !== undefined ? -6 : 6) * wt * (c[0] * q.opening.out[0] + c[1] * q.opening.out[1] + c[2] * q.opening.out[2]) * shape[p](x);
    val.push(v);
    sum[p] += v;
  });
  for (const [p, q] of req.ports.entries()) if (!idx.some((k) => walls.port![k] === p) || !(Math.abs(sum[p]) > 0)) return { apart: q.opening.id };
  // přesný průtok: součet přes spoje se srovná na zadání
  const lat = (q: number) => ((q * 1e9) / h ** 2 / 1000) * (u / s.speed);
  idx.forEach((k, i) => {
    const q = req.ports[walls.port![k]];
    val[i] *= (q.flow !== undefined ? lat(q.flow) : q.opening.area / h ** 2) / Math.abs(sum[walls.port![k]]);
  });
  const span = new Int32Array(2 * ny * nz);
  let fluid = 0;
  for (let r = 0; r < ny * nz; r++) {
    let [a, b] = [nx, 0];
    for (let x = 0; x < nx; x++)
      if (walls.mask[r * nx + x]) {
        fluid++;
        a = Math.min(a, x);
        b = x + 1;
      }
    if (b > a) {
      // úsek po čtyřech (jádro sčítá po čtveřicích); navíc jde jen plný materiál
      b = Math.min(nx - 1, a + 4 * Math.ceil((b - a) / 4));
      a = b - 4 * Math.ceil((b - a) / 4);
      span[2 * r] = a;
      span[2 * r + 1] = b;
    }
  }
  const t = await Tunnel.open({ plan, walls, u, nu, qr: QR, ports: { idx: Int32Array.from(idx), kind: Int32Array.from(kind), val: Float32Array.from(val), target: req.ports.map((p) => (p.flow !== undefined ? 0 : ((p.p ?? 0) - s.base) * pa)), rate: 0.2 / long, span } });
  const turn = Math.max(200, Math.min(long * 1.5, fluid / Math.max(1e-9, lat(s.flow) / u)) / u); // výměna obsahu, nejvýš průchod délkou
  const win = Math.round(Math.max(150, turn / 2));
  const ramp = Math.round(Math.max(3 * long, 0.5 * turn));
  const most = s.re > LAMINAR ? 20 : 30;
  const hist: number[] = [];
  let late = false;
  let settled = false;
  let last = now();
  let g: Omit<Grid, "drift" | "settled" | "late" | "run"> | null = null;
  const pause = async (k: number) => {
    if (now() - last < 60) return;
    w.check?.();
    w.progress?.(part[0] + (part[1] - part[0]) * Math.min(1, k));
    await new Promise((r) => setTimeout(r, 0));
    last = now();
    if (now() > until) late = true;
  };
  if (from) {
    const at = sampler(from);
    t.seed((x, y, z) => {
      const m = at([x, y, z].map((v, i) => (v + lo[i] - SHIFT[i]) * h));
      return m && [m[0] * u, m[1] * u, m[2] * u, m[3]! * 1.5 * u * u];
    });
  } else for (let i = 0; i < ramp && !late; i += 10) {
    t.open(0.5 - 0.5 * Math.cos((Math.PI * (i + 1)) / ramp));
    t.run(10);
    await pause((0.1 * i) / ramp);
  }
  t.open(1);
  let kept = 0;
  let flux: Float32Array | null = null;
  for (let k = 0; k < most && !settled; k++) {
    if (k <= most / 2) {
      t.forget();
      t.drained(1);
      flux = null;
      kept = 0;
    }
    for (let i = 0; i < win && (!late || !t.samples); i += 20) {
      t.run(20);
      t.sample();
      kept += 20;
      await pause(0.1 + (0.9 * (k + i / win)) / most);
    }
    const more = t.drained(1);
    const was: Float32Array | null = flux;
    flux = was ? more.map((v, i) => v + was[i]) : more;
    g = measure(s, { t, plan, h, shift: SHIFT, u, walls, idx: Int32Array.from(idx), scale: 1 / pa }, flux, kept);
    if (!Number.isFinite(g.loss) || Math.abs(g.loss * pa) > 3) return "diverged";
    hist.push(g.loss);
    if (late) break;
    if (k > 2) {
      const [a, b, c] = hist.slice(-3);
      const ref = Math.max(Math.abs(c), req.rho * s.speed ** 2 * 0.1);
      if (Math.abs(c - b) < 0.004 * ref && Math.abs(c - a) < 0.008 * ref) settled = true;
    }
  }
  const tail = hist.slice(-3);
  const drift = tail.length > 1 ? Math.max(...tail) - Math.min(...tail) : Math.abs(tail[0]) * 0.3;
  return { ...g!, drift, settled: settled || (hist.length >= most && drift < 0.02 * Math.abs(g!.loss)), late, run: { n, cells: plan.cells, fluid, loss: g!.loss, steps: t.steps, ms: now() - t0 } };
}
/** body v rovině ústí dílu, rovnoměrně po ploše */
function probes(o: Opening, h: number): V3[] {
  const out: V3[] = [];
  const k = Math.max(3, Math.ceil(o.dh / h));
  o.loop.forEach((p, i) => {
    const q = o.loop[(i + 1) % o.loop.length];
    const m = Math.max(1, Math.ceil(Math.hypot(...q.map((v, c) => v - p[c])) / h));
    for (let j = 0; j < k; j++) {
      const f = Math.sqrt((j + 0.5) / k); // pásy vějíře se stejnou plochou
      for (let e = 0; e < m; e++) out.push([0, 1, 2].map((c) => o.at[c] + f * (p[c] + ((e + 0.5) / m) * (q[c] - p[c]) - o.at[c])) as V3);
    }
  });
  return out;
}
/** tlaky a průtoky v ústí dílu z průměru v čase; celkový tlak je vážený průtokem */
function measure(s: Setup, g: Pick<Grid, "t" | "plan" | "h" | "shift" | "u" | "walls" | "idx" | "scale">, out: Float32Array, steps: number) {
  const at = sampler(g);
  const flux = s.req.ports.map(() => 0);
  g.idx.forEach((k, i) => (flux[g.walls.port![k]] += out[i] / steps));
  const back = (s.speed / g.u) * (g.h / 1000) ** 2; // průtok sítě → m³/s
  const half = (s.req.rho * s.speed ** 2) / 2;
  const ports = s.req.ports.map(({ opening: o }, i): PortOut => {
    const [a, n] = [{ w: 0, p: 0, q: 0, e: 0 }, o.out];
    for (const p of probes(o, g.h)) {
      const r = at(p);
      if (!r) continue;
      const un = r[0] * n[0] + r[1] * n[1] + r[2] * n[2];
      a.w++;
      a.p += r[3]!;
      a.q += un;
      a.e += un * (r[3]! + r[0] ** 2 + r[1] ** 2 + r[2] ** 2);
    }
    const q = -flux[i] * back;
    const v = Math.abs(q) / (o.area * 1e-6);
    const p = (a.p / a.w) * half;
    return { q, v, p, total: Math.abs(a.q) > 0.05 * a.w * (v / s.speed) ? (a.e / a.q) * half : p, re: (s.req.rho * v * o.dh) / 1000 / s.req.mu };
  });
  const given = ports.map((_, i) => s.req.ports[i].p ?? 0);
  const inlets = ports.filter((_, i) => s.req.ports[i].flow !== undefined);
  const outlets = ports.filter((_, i) => s.req.ports[i].flow === undefined);
  const avg = (l: PortOut[], f: (p: PortOut) => number) => l.reduce((a, p) => a + f(p) * Math.abs(p.q), 0) / Math.max(1e-30, l.reduce((a, p) => a + Math.abs(p.q), 0));
  // ztracený výkon na celkový průtok; u jednoho vstupu a výstupu prostý rozdíl
  const loss = ports.reduce((a, p) => a + p.q * p.total, 0) / s.flow;
  const drop = avg(inlets, (p) => p.p) - avg(outlets, (p) => p.p);
  const shift = avg(outlets, (p) => given[ports.indexOf(p)] - p.p); // v ústí výstupu má být zadaný tlak
  return { ...g, shiftP: shift, ports: ports.map((p) => ({ ...p, p: p.p + shift, total: p.total + shift })), loss, drop };
}

const MAX_FIELD = 220_000;
function fieldOf(s: Setup, g: Grid) {
  const at = sampler(g);
  const [nx, ny] = g.plan.levels[0].n;
  const { lo } = g.plan.levels[0];
  const f = g.t.mean(0);
  let [vMax, pMin, slow, fluid] = [0, Infinity, 0, 0];
  let [vAt, pAt]: [V3, V3] = [[0, 0, 0], [0, 0, 0]];
  const where = (id: number): V3 => [id % nx, Math.floor(id / nx) % ny, Math.floor(id / nx / ny)].map((v, i) => (v + lo[i] - g.shift[i]) * g.h) as V3;
  const [a, b]: [V3, V3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  // navazující trubky do objemu ani do extrémů nepatří
  const leads = s.req.ports.map(({ opening: o }) => ({ o, r: 1.01 * Math.max(...o.loop.map((p) => Math.hypot(...p.map((v, i) => v - o.at[i])))) + g.h }));
  const lead = (p: V3) =>
    leads.some(({ o, r }) => {
      const d = p.map((v, i) => v - o.at[i]);
      const out = d[0] * o.out[0] + d[1] * o.out[1] + d[2] * o.out[2];
      return out > 0 && out < LEAD * o.dh + 2 * g.h && Math.hypot(...d) ** 2 - out * out < r * r;
    });
  g.walls.mask.forEach((m, id) => {
    if (!m) return;
    const p = where(id);
    for (let i = 0; i < 3; i++) {
      a[i] = Math.min(a[i], p[i]);
      b[i] = Math.max(b[i], p[i]);
    }
    if (lead(p)) return;
    fluid++;
    const v = Math.hypot(f[1][id], f[2][id], f[3][id]) / (1 + f[0][id]);
    if (v > vMax) [vMax, vAt] = [v, p];
    if (f[0][id] < pMin) [pMin, pAt] = [f[0][id], p];
    if (v < 0.02 * g.u) slow++;
  });
  const size = b.map((v, i) => v - a[i] + 2 * g.h);
  const h = Math.max(g.h, Math.cbrt((size[0] * size[1] * size[2]) / MAX_FIELD));
  const n = size.map((v) => Math.ceil(v / h) + 1) as V3;
  const o = a.map((v) => v - g.h) as V3;
  const v = new Float32Array(4 * n[0] * n[1] * n[2]).fill(NaN);
  for (let k = 0, id = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++, id += 4) {
    const r = at([o[0] + i * h, o[1] + j * h, o[2] + k * h]);
    if (r) v.set(r, id);
  }
  return { field: { o, h, n, v }, vMax: (vMax / g.u) * s.speed, vAt, pMin: pMin * g.scale + g.shiftP, pMinAt: pAt, volume: fluid * g.h ** 3, dead: slow / fluid };
}
/** stěny smočené tekutinou s tlakem; plochy, kterých se tekutina nedotýká, vypadnou */
function wetted(s: Setup, g: Grid) {
  const at = sampler(g);
  const { tri, face } = s.req;
  const wet = new Set<number>();
  for (let t = 0; t < face.length; t++) {
    if (wet.has(face[t])) continue;
    const a = tri.subarray(9 * t, 9 * t + 9);
    const [u, v] = [[a[3] - a[0], a[4] - a[1], a[5] - a[2]], [a[6] - a[0], a[7] - a[1], a[8] - a[2]]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n);
    if (!l) continue;
    for (const [x, y] of [[1 / 3, 1 / 3], [0.1, 0.1], [0.8, 0.1], [0.1, 0.8]]) if (at([0, 1, 2].map((c) => a[c] + x * u[c] + y * v[c] + (g.h * n[c]) / l), true)) {
      wet.add(face[t]);
      break;
    }
  }
  const keep = [...face.keys()].filter((t) => wet.has(face[t]));
  const t = new Float64Array(9 * keep.length);
  keep.forEach((k, i) => t.set(tri.subarray(9 * k, 9 * k + 9), 9 * i));
  return surface({ dir: [1, 0, 0], up: [0, 0, 1], face: Int32Array.from(keep, (k) => face[k]) }, { tri: t, area: 1 }, g).map;
}

export async function channel(req: ChannelReq, w: Watch = {}): Promise<ChannelOut> {
  const t0 = now();
  const flow = req.ports.reduce((a, p) => a + (p.flow ?? 0), 0);
  const outs = req.ports.filter((p) => p.flow === undefined);
  const outArea = outs.reduce((a, p) => a + p.opening.area, 0);
  // vztažná rychlost a Re: nejhorší ústí, u výstupů podle rozdělení průtoku na plochu
  const speeds = req.ports.map((p) => (p.flow ?? (flow * p.opening.area) / outArea) / (p.opening.area * 1e-6));
  const speed = Math.max(...speeds);
  const d = Math.min(...req.ports.map((p) => p.opening.dh));
  const re = (req.rho * speed * d) / 1000 / req.mu;
  const caps = req.openings.flatMap((o) => {
    const port = req.ports.findIndex((p) => p.opening.id === o.id);
    const by = port < 0 ? 0 : LEAD * o.dh;
    return [{ tri: capOf(o, by), port }, ...(by ? [{ tri: tubeOf(o, by), port: -1 }] : [])];
  });
  const all = new Float64Array(req.tri.length + caps.reduce((a, c) => a + c.tri.length, 0));
  const port = new Int32Array(all.length / 9).fill(-1);
  all.set(req.tri);
  let end = req.tri.length;
  for (const c of caps) {
    all.set(c.tri, end);
    port.fill(c.port, end / 9, (end + c.tri.length) / 9);
    end += c.tri.length;
  }
  const s: Setup = { req, tri: all, port, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], d, re, speed, flow, base: Math.min(...outs.map((p) => p.p ?? 0)) };
  for (let i = 0; i < all.length; i++) {
    s.lo[i % 3] = Math.min(s.lo[i % 3], all[i]);
    s.hi[i % 3] = Math.max(s.hi[i % 3], all[i]);
  }
  const out: ChannelOut = { ports: [], loss: 0, err: 0, drop: 0, power: 0, re, vMax: 0, vAt: [0, 0, 0], pMin: 0, pMinAt: [0, 0, 0], volume: 0, dead: 0, speed, base: 0, runs: [], doubts: [], bytes: 0, ms: 0 };
  const fail = (why: ChannelOut["why"], who?: number): ChannelOut => ({ ...out, why, ...(who !== undefined ? { who } : {}), ms: now() - t0 });
  if (!(re > 0.01)) return fail("slow");
  // hrubý průchod najde dutinu; dál se počítá jen prostor kolem ní
  let rough = 6;
  while (rough > 2 && bytesOf(planOf(s, rough)) > req.bytes) rough -= 0.5;
  if (bytesOf(planOf(s, rough)) > req.bytes) return fail("slender");
  const v = voxels(s, rough);
  if (v.walls.leak) return fail("leak");
  const [nx, ny] = v.plan.levels[0].n;
  const box: [V3, V3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  let fluid = 0;
  v.walls.mask.forEach((m, id) => {
    if (!m) return;
    fluid++;
    [id % nx, Math.floor(id / nx) % ny, Math.floor(id / nx / ny)].forEach((x, i) => {
      const p = (x + v.plan.levels[0].lo[i] - SHIFT[i]) * v.h;
      box[0][i] = Math.min(box[0][i], p - 1.5 * v.h);
      box[1][i] = Math.max(box[1][i], p + 1.5 * v.h);
    });
  });
  for (const [i, p] of req.ports.entries()) if (!v.walls.port!.includes(i)) return fail("apart", p.opening.id);
  [s.lo, s.hi] = box;
  let n = CELLS[req.quality];
  const fits = (k: number) => bytesOf(planOf(s, k)) + bytesOf(planOf(s, k / RATIO)) <= req.bytes;
  while (n > 7 && !fits(n)) n -= 0.5;
  if (!fits(n)) return fail("slender");
  const way = pathOf(v.walls, v.plan.levels[0].n, req.ports) / rough;
  const guess = (k: number, mlups: number) => {
    const long = way * k;
    const u = Math.min(0.05, re / (6 * k));
    return (fluid * (k / rough) ** 3 * 9 * long) / u / mlups / 1e6;
  };
  while (n > 9 && guess(n, USUAL) + guess(n / RATIO, USUAL) > 0.9 * req.seconds) n -= 0.5;
  const first = Math.max(6, n / RATIO);
  const stop = t0 + 1000 * req.seconds;
  let g: Grid;
  try {
    const a = await solve(s, first, t0 + 450 * req.seconds, w, [0.02, 0.25]);
    if (a === "diverged") return fail("diverged");
    if ("apart" in a) return fail("apart", a.apart);
    g = a;
    out.runs.push(a.run);
    out.bytes = a.t.bytes;
    const left = (stop - now()) / 1000;
    const time = (k: number) => (a.run.ms / 1000) * (k / first) ** 4;
    while (n > 1.2 * first && time(n) > 0.9 * left) n = Math.max(1.2 * first, n - 0.5);
    if (!a.late && time(n) <= left) {
      const b = await solve(s, n, stop, w, [0.25, 0.95], a);
      if (b === "diverged") return fail("diverged");
      if (!("apart" in b)) {
        out.runs.push(b.run);
        out.bytes += b.t.bytes;
        g = b;
      }
    }
  } catch (e) {
    if (e instanceof WebAssembly.CompileError) return fail("simd");
    if (!(e instanceof RangeError)) throw e;
    if (!out.runs.length) return fail("memory"); // zařízení paměť nedalo – uživatel dostane větu, ne chybu programu
    return fail("memory");
  }
  w.progress?.(0.96);
  const two = out.runs.length > 1;
  const r = two ? out.runs[1].n / out.runs[0].n : 1;
  // ze dvou sítí (řád 2) se ztráta dopočítá na nekonečně jemnou; celá oprava je zároveň nejistota, k ní kolísání v čase
  // a 3 % za ústí a stlačitelnost sítě. Turbulentní proudění se takhle opravovat nedá, tam rozdíl sítí jen zvětší nejistotu.
  const diff = two ? (out.runs[1].loss - out.runs[0].loss) / (r * r - 1) : 0;
  const k = two && re <= LAMINAR && g.loss ? 1 + Math.max(-0.15, Math.min(0.15, diff / g.loss)) : 1;
  const loss = g.loss * k;
  // schodovitá stěna posouvá ztrátu na hrubé síti nahodile (kolem 1/4 oka na průměr); dopočet ze dvou blízkých sítí ten rozptyl
  // zesílí – bez toho dvě různé dvojice sítí dávaly výsledky, jejichž pásma nejistoty se nepotkala
  const stairs = two ? (0.25 / n) * (k === 1 ? 1 : Math.hypot(r * r, r) / (r * r - 1)) : 0;
  const err = Math.hypot(stairs * loss, two ? (k === 1 ? 1.5 : 1) * diff : 0.3 * g.loss, g.drift, 0.03 * loss) / Math.max(1e-30, Math.abs(loss));
  const base = s.base;
  // co stěny na síti ztratí (kolem 1 %), se rozdělí na výstupy, aby součet seděl
  const gone = g.ports.reduce((a, p, i) => a + (req.ports[i].flow === undefined ? -p.q : 0), 0);
  const ports = g.ports.map((p, i) => ({ ...p, ...(req.ports[i].flow === undefined && gone > 0 ? { q: (p.q * flow) / gone, v: (p.v * flow) / gone, re: (p.re * flow) / gone } : {}), p: base + (p.p - base) * k, total: base + (p.total - base) * k }));
  const fl = fieldOf(s, g);
  const reTop = Math.max(...g.ports.map((p) => p.re));
  if (reTop > LAMINAR) out.doubts.push("re");
  if (g.walls.thin > 0.05) out.doubts.push("thin");
  if (!two) out.doubts.push("single");
  if (g.late) out.doubts.push("time");
  else if (!g.settled) out.doubts.push("unsettled");
  if (two && err > 0.2) out.doubts.push("grid");
  if (g.ports.some((p, i) => req.ports[i].flow === undefined && p.q > 0)) out.doubts.push("reverse");
  return { ...out, ...fl, base: g.shiftP, ports, loss, err, drop: g.drop * k, power: loss * flow, re: reTop, map: wetted(s, g), ms: now() - t0 };
}
