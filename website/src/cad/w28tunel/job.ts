/**
 * Vlna 28, SI28-04 – aerodynamický tunel: nestlačitelné obtékání dílu nebo sestavy. Dvě sítě po sobě (hrubší a jemnější) dají
 * nejistotu z jemnosti; strop paměti a času platí vždy. Běží ve vlastním vlákně prohlížeče (tunnel.worker.ts), v Node přímo.
 *
 * Co se počítá: nestlačitelné proudění kolem pevného tělesa ve volném proudu. Mez věrohodnosti: vrstva u stěny musí mít aspoň tři
 * oka (`reMax`); nad ní se zapne podsíťová turbulence, obraz proudění je použitelný, ale číslo odporu je jen orientační.
 */
import type { StrengthOut } from "../w28pevnost/job";
import { bytesOf, planOf, type Box, type Plan, type Room } from "./plan";
import { Tunnel } from "./tunnel";
import { wallsOf } from "./voxel";

export type V3 = [number, number, number];
export type Quality = "quick" | "normal" | "fine";
export type TunnelReq = {
  /** trojúhelníky povrchu [mm]: 9 čísel na trojúhelník, normála ven; `face` = číslo plochy (u sestavy dílu) */
  tri: Float32Array;
  face: Int32Array;
  /** směr proudu a směr vztlaku v modelu */
  dir: V3;
  up: V3;
  /** m/s, kg/m³, Pa·s */
  speed: number;
  rho: number;
  mu: number;
  /** vztažná plocha [mm²] a délka [mm]; chybí = průmět proti proudu a jeho kratší rozměr */
  area?: number;
  length?: number;
  quality: Quality;
  /** strop paměti [B] a času [s] */
  bytes: number;
  seconds: number;
};
export type GridRun = { /** ok na vztažný rozměr */ n: number; cells: number; cd: number; cl: number; cs: number; steps: number; ms: number };
/** pole kolem dílu na pravidelné síti v souřadnicích proudu: u, v, w (násobky rychlosti proudu) a cp; NaN = těleso */
export type Field = { o: V3; h: number; n: V3; v: Float32Array };
/** proč číslo není spolehlivé */
export type Doubt = "re" | "thin" | "single" | "grid" | "unsettled" | "time";
export type TunnelOut = {
  why?: "empty" | "slow" | "slender" | "diverged" | "simd" | "memory";
  /** osy proudu v modelu: po proudu, do strany, vztlak */
  axes: [V3, V3, V3];
  re: number;
  reMax: number;
  length: number;
  area: number;
  areaOwn: boolean;
  /** součinitele: odpor, vztlak, boční síla; z toho odpor tlakem */
  cd: number;
  cl: number;
  cs: number;
  cdp: number;
  /** relativní nejistota odporu a absolutní nejistota součinitele vztlaku */
  du: number;
  dl: number;
  /** kolísání odporu a vztlaku v čase (±) */
  swingD: number;
  swingL: number;
  steady: boolean;
  runs: GridRun[];
  doubts: Doubt[];
  cpMin: { v: number; p: V3; face: number };
  cpMax: { v: number; p: V3; face: number };
  vMax: number;
  /** povrch s cp v `vm` */
  map?: NonNullable<StrengthOut["map"]>;
  field?: Field;
  bytes: number;
  ms: number;
};
export type Watch = { progress?: (part: number) => void; /** přeruší výpočet výjimkou */ check?: () => void };

export const CELLS: Record<Quality, number> = { quick: 12, normal: 20, fine: 32 };
const RATIO = 1.5;
/** nejvyšší Re, při kterém má vrstva u přední stěny na síti s `n` oky aspoň tři oka */
export const reMax = (n: number): number => (n / 1.6) ** 2;
/** obvyklá rychlost výpočtu na jednom jádru [milionů uzlů za sekundu]; skutečná se změří na první síti */
const USUAL = 18;
const now = () => performance.now();
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l) as V3;
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function axesOf(dir: V3, up: V3): [V3, V3, V3] {
  const x = unit(dir);
  const k = dot(up, x);
  let z = up.map((v, i) => v - k * x[i]) as V3;
  if (Math.hypot(...z) < 1e-6) z = Math.abs(x[2]) < 0.9 ? ([0, 0, 1].map((v, i) => v - x[2] * x[i]) as V3) : ([1, 0, 0].map((v, i) => v - x[0] * x[i]) as V3);
  z = unit(z);
  return [x, cross(z, x), z];
}
/** průmět proti proudu [mm²] v rastru */
export function shadow(p: Float64Array, box: Box): number {
  const [w, h] = [box.hi[1] - box.lo[1], box.hi[2] - box.lo[2]];
  const s = Math.max(w, h) / 900;
  const [nx, ny] = [Math.ceil(w / s), Math.ceil(h / s)];
  const on = new Uint8Array(nx * ny);
  let c = 0;
  for (let t = 0; t < p.length; t += 9) {
    const q = [0, 3, 6].map((k) => [(p[t + k + 1] - box.lo[1]) / s - 0.5, (p[t + k + 2] - box.lo[2]) / s - 0.5]);
    const det = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
    if (Math.abs(det) < 1e-12) continue;
    const at = (k: number, f: (...v: number[]) => number) => f(q[0][k], q[1][k], q[2][k]);
    for (let y = Math.max(0, Math.ceil(at(1, Math.min))); y <= Math.min(ny - 1, at(1, Math.max)); y++)
      for (let x = Math.max(0, Math.ceil(at(0, Math.min))); x <= Math.min(nx - 1, at(0, Math.max)); x++) {
        if (on[y * nx + x]) continue;
        const [dx, dy] = [x - q[0][0], y - q[0][1]];
        const a = (dx * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * dy) / det;
        const b = ((q[1][0] - q[0][0]) * dy - dx * (q[1][1] - q[0][1])) / det;
        if (a >= -1e-9 && b >= -1e-9 && a + b <= 1 + 1e-9) {
          on[y * nx + x] = 1;
          c++;
        }
      }
  }
  return c * s * s;
}

type Setup = { tri: Float64Array; box: Box; len: number; size: number; long: number; re: number; area: number };
type Grid = { t: Tunnel; plan: Plan; h: number; shift: V3; u: number; c: V3; swing: V3; drift: V3; steady: boolean; settled: boolean; late: boolean; thin: number; run: GridRun };
const SHIFT: V3 = [0.137, 0.291, 0.173];

function layout(s: Setup, n: number): Plan {
  const h = s.len / n;
  const k = Math.max(1, s.size / s.len);
  const far = (s.re < 20 ? 20 : 12) * k;
  const room: Room = { fine: [0.55, 1, 0.55], far: [far, 1.6 * far, far] };
  return planOf({ lo: s.box.lo.map((v, i) => v / h + SHIFT[i]) as V3, hi: s.box.hi.map((v, i) => v / h + SHIFT[i]) as V3 }, n, room);
}
/** počet přechodů proudu přes těleso a okno pro průměr; u dlouhého dílu projde proud za celý výpočet aspoň čtyřikrát celou délkou */
const cycles = (s: Setup) => ({ max: s.re < 50 ? 24 : 36, win: s.re < 50 ? 2 : 4, unit: Math.max(s.len, 0.75 * s.len + s.long / 8) });

/** doba výpočtu na síti [s] při rychlosti `mlups` (miliony uzlů za sekundu) */
function guess(s: Setup, p: Plan, n: number, mlups: number): number {
  const c = cycles(s);
  return (((c.max * (s.re < 200 ? 0.6 : 1) * c.unit) / s.len) * n * p.work) / flowSpeed(s.re, n) / mlups / 1e6;
}
/** rychlost v jednotkách sítě: malá kvůli nestlačitelnosti, u vazkého proudění ještě menší kvůli době relaxace */
const flowSpeed = (re: number, n: number) => Math.min(0.1, re / (6 * n));

async function solve(s: Setup, n: number, until: number, w: Watch, part: [number, number]): Promise<Grid | "diverged"> {
  const t0 = now();
  const h = s.len / n;
  const plan = layout(s, n);
  const tri = Float64Array.from(s.tri, (v, i) => v / h + SHIFT[i % 3]);
  const walls = wallsOf(tri, plan.levels[plan.levels.length - 1]);
  const u = flowSpeed(s.re, n);
  const t = await Tunnel.open({ plan, walls, u, nu: (u * n) / s.re, cs: s.re > reMax(n) ? 0.1 : 0 });
  const c = cycles(s);
  const top = plan.levels[0].s;
  const perWin = Math.max(4, Math.round((c.win * c.unit) / h / u / top));
  const q = 0.5 * u * u * (s.area / h / h);
  const chunk = Math.max(1, Math.min(8, Math.floor(perWin / 4)));
  const wins: { m: V3; sd: V3 }[] = [];
  const most = Math.round(c.max / c.win);
  let steady = false;
  let settled = false;
  let late = false;
  let kept = 0;
  let last = now();
  for (let k = 0; k < most && !settled && !late; k++) {
    const f: number[] = [];
    // ustálený stav stačí průměrovat v posledním okně, kolísavý od poloviny běhu
    if (k <= most / 2 || steady) {
      t.forget();
      kept = k;
    }
    for (let i = 0; i < perWin; i += chunk) {
      const m = Math.min(chunk, perWin - i);
      f.push(...t.run(m));
      t.sample();
      if (now() - last > 60) {
        w.check?.();
        w.progress?.(part[0] + (part[1] - part[0]) * Math.min(1, (k + i / perWin) / most));
        await new Promise((r) => setTimeout(r, 0));
        last = now();
        if (now() > until) {
          late = true;
          break;
        }
      }
    }
    const m = [0, 0, 0];
    const v = [0, 0, 0];
    const cnt = f.length / 3;
    for (let i = 0; i < f.length; i++) m[i % 3] += f[i] / cnt;
    for (let i = 0; i < f.length; i++) v[i % 3] += (f[i] - m[i % 3]) ** 2 / cnt;
    if (!m.every(Number.isFinite) || Math.abs(m[0] / q) > 1e3) return "diverged";
    wins.push({ m: m.map((x) => x / q) as V3, sd: v.map((x) => Math.sqrt(x) / q) as V3 });
    if (wins.length > 2) {
      const [a, b, d] = wins.slice(-3);
      const ref = Math.max(0.05, Math.abs(d.m[0]));
      const same = [0, 1, 2].every((i) => Math.abs(d.m[i] - b.m[i]) < 0.003 * ref && Math.abs(d.m[i] - a.m[i]) < 0.008 * ref && d.sd[i] < 0.004 * ref);
      if (same) steady = settled = true;
    }
  }
  // kolísavé proudění: průměr oken od poloviny běhu a jejich rozptyl jako nejistota
  const use = settled ? wins.slice(-1) : wins.slice(Math.min(kept, wins.length - 1));
  const cm = [0, 1, 2].map((i) => use.reduce((a, x) => a + x.m[i], 0) / use.length) as V3;
  const drift = [0, 1, 2].map((i) => (use.length > 1 ? (2 * Math.sqrt(use.reduce((a, x) => a + (x.m[i] - cm[i]) ** 2, 0) / (use.length - 1))) / Math.sqrt(use.length) : settled ? 0.003 * Math.abs(cm[0]) : 0.3 * Math.abs(cm[0]))) as V3;
  if (!settled && use.length >= 3 && drift[0] < 0.05 * Math.abs(cm[0])) settled = true;
  const swing = [0, 1, 2].map((i) => Math.max(...use.map((x) => x.sd[i])) * Math.SQRT2) as V3;
  return { t, plan, h, shift: SHIFT, u, c: cm, swing, drift, steady, settled, late, thin: walls.thin, run: { n, cells: plan.cells, cd: cm[0], cl: cm[2], cs: cm[1], steps: t.steps * top, ms: now() - t0 } };
}

/** hodnoty průměrného pole v místě (souřadnice proudu v mm) */
export function sampler(g: Pick<Grid, "plan" | "t" | "h" | "shift" | "u">) {
  const lv = g.plan.levels.map((l, k) => ({ l, f: g.t.mean(k) }));
  const mask = g.t.mask();
  const cu = 1 / g.u;
  const cp = 2 / 3 / g.u / g.u;
  return (p: ArrayLike<number>, pressureOnly = false): V3 | [number, number, number, number] | null => {
    for (let k = lv.length - 1; k >= 0; k--) {
      const { l, f } = lv[k];
      const x = [0, 1, 2].map((i) => (p[i] / g.h + g.shift[i] - l.lo[i]) / l.s);
      if (x.some((v, i) => v < 0 || v >= l.n[i] - 1)) continue;
      const i0 = x.map(Math.floor);
      const d = x.map((v, i) => v - i0[i]);
      const o = [0, 0, 0, 0];
      let wp = 0;
      let fluid = 0;
      for (let c = 0; c < 8; c++) {
        const e = [c & 1, (c >> 1) & 1, c >> 2];
        const id = i0[0] + e[0] + l.n[0] * (i0[1] + e[1] + l.n[1] * (i0[2] + e[2]));
        const wt = (e[0] ? d[0] : 1 - d[0]) * (e[1] ? d[1] : 1 - d[1]) * (e[2] ? d[2] : 1 - d[2]);
        const free = k < lv.length - 1 || mask[id] > 0;
        if (!free) continue;
        fluid++;
        wp += wt;
        o[3] += wt * f[0][id];
        if (!pressureOnly) for (let i = 0; i < 3; i++) o[i] += wt * f[i + 1][id];
      }
      if (!fluid || wp < 1e-3) return null;
      return [o[0] * cu, o[1] * cu, o[2] * cu, (o[3] / wp) * cp];
    }
    return null;
  };
}

const MAX_TRI = 90_000;
/** povrch dílu rozdělený na malé trojúhelníky s cp ve vrcholech; vrací i odpor tlakem */
export function surface(req: Pick<TunnelReq, "dir" | "up" | "face">, s: { tri: Float64Array; area: number }, g: Parameters<typeof sampler>[0]) {
  const at = sampler(g);
  let area = 0;
  const T = s.tri.length / 9;
  const n = new Float64Array(3 * T);
  for (let t = 0; t < T; t++) {
    const a = s.tri.subarray(9 * t, 9 * t + 9);
    const c = cross([a[3] - a[0], a[4] - a[1], a[5] - a[2]], [a[6] - a[0], a[7] - a[1], a[8] - a[2]]);
    const l = Math.hypot(...c);
    area += l / 2;
    for (let i = 0; i < 3; i++) n[3 * t + i] = l > 0 ? c[i] / l : 0;
  }
  const side = Math.max(1.5 * g.h, Math.sqrt((4 * area) / MAX_TRI));
  const x: number[] = [];
  const cp: number[] = [];
  const tr: number[] = [];
  const groups: number[] = [];
  const [ax, ay, az] = axesOf(req.dir, req.up);
  const none = { v: 0, p: [0, 0, 0] as V3, face: -1 };
  let [lo, hi] = [{ ...none, v: Infinity }, { ...none, v: -Infinity }];
  let drag = 0;
  for (let t = 0; t < T; t++) {
    const start = tr.length;
    const a = s.tri.subarray(9 * t, 9 * t + 9);
    const e = Math.max(Math.hypot(a[3] - a[0], a[4] - a[1], a[5] - a[2]), Math.hypot(a[6] - a[0], a[7] - a[1], a[8] - a[2]), Math.hypot(a[6] - a[3], a[7] - a[4], a[8] - a[5]));
    const k = Math.max(1, Math.min(200, Math.ceil(e / side)));
    const base = x.length / 3;
    const sub = Math.hypot(...cross([a[3] - a[0], a[4] - a[1], a[5] - a[2]], [a[6] - a[0], a[7] - a[1], a[8] - a[2]])) / 2 / (k * k);
    for (let i = 0; i <= k; i++)
      for (let j = 0; j <= k - i; j++) {
        const [u, v] = [i / k, j / k];
        const p = [0, 1, 2].map((c) => a[c] + u * (a[3 + c] - a[c]) + v * (a[6 + c] - a[c])) as V3;
        let val: number | null = null;
        for (const d of [1, 1.8, 0.3]) {
          const r = at([0, 1, 2].map((c) => p[c] + d * g.h * n[3 * t + c]), true);
          if (r) {
            val = r[3] as number;
            break;
          }
        }
        const m = [0, 1, 2].map((c) => p[0] * ax[c] + p[1] * ay[c] + p[2] * az[c]) as V3;
        x.push(...m);
        cp.push(val ?? 0);
        if (val !== null) {
          if (val < lo.v) lo = { v: val, p: m, face: req.face[t] };
          if (val > hi.v) hi = { v: val, p: m, face: req.face[t] };
        }
      }
    const id = (i: number, j: number) => base + i * (k + 1) - (i * (i - 1)) / 2 + j;
    for (let i = 0; i < k; i++)
      for (let j = 0; j < k - i; j++) {
        const f = (p: number, q: number, r: number) => {
          tr.push(p, q, r);
          drag -= (n[3 * t] * sub * (cp[p] + cp[q] + cp[r])) / 3;
        };
        f(id(i, j), id(i + 1, j), id(i, j + 1));
        if (j < k - i - 1) f(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
      }
    const last = groups[groups.length - 1];
    if (groups.length && last === req.face[t]) groups[groups.length - 2] += tr.length - start;
    else groups.push(start, tr.length - start, req.face[t]);
  }
  return { map: { x: Float32Array.from(x), u: new Float32Array(x.length), vm: Float32Array.from(cp), t: Uint32Array.from(tr), g: Int32Array.from(groups) }, cdp: drag / s.area, lo, hi };
}
const MAX_FIELD = 180_000;
function fieldOf(s: Setup, g: Grid): { field: Field; vMax: number } {
  const at = sampler(g);
  const d = Math.max(s.len, 0.6 * s.size);
  const lo = [s.box.lo[0] - 1.2 * d, s.box.lo[1] - 0.9 * d, s.box.lo[2] - 0.9 * d] as V3;
  const hi = [s.box.hi[0] + 3.5 * d, s.box.hi[1] + 0.9 * d, s.box.hi[2] + 0.9 * d];
  const size = hi.map((v, i) => v - lo[i]);
  const h = Math.max(g.h, Math.cbrt((size[0] * size[1] * size[2]) / MAX_FIELD));
  const n = size.map((v) => Math.ceil(v / h) + 1) as V3;
  const v = new Float32Array(4 * n[0] * n[1] * n[2]).fill(NaN);
  let vMax = 0;
  for (let k = 0, id = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++, id += 4) {
        const r = at([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
        if (!r) continue;
        v.set(r, id);
        vMax = Math.max(vMax, Math.hypot(r[0], r[1], r[2]));
      }
  return { field: { o: lo, h, n, v }, vMax };
}

export async function tunnel(req: TunnelReq, w: Watch = {}): Promise<TunnelOut> {
  const t0 = now();
  const axes = axesOf(req.dir, req.up);
  const nv = req.tri.length / 3;
  const tri = new Float64Array(3 * nv);
  const box: Box = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < nv; i++)
    for (let k = 0; k < 3; k++) {
      const v = dot(axes[k], req.tri.subarray(3 * i, 3 * i + 3));
      tri[3 * i + k] = v;
      box.lo[k] = Math.min(box.lo[k], v);
      box.hi[k] = Math.max(box.hi[k], v);
    }
  const out: TunnelOut = {
    axes, re: 0, reMax: 0, length: 0, area: 0, areaOwn: req.area !== undefined, cd: 0, cl: 0, cs: 0, cdp: 0, du: 0, dl: 0, swingD: 0, swingL: 0, steady: false, runs: [], doubts: [],
    cpMin: { v: 0, p: [0, 0, 0], face: -1 }, cpMax: { v: 0, p: [0, 0, 0], face: -1 }, vMax: 0, bytes: 0, ms: 0,
  };
  const fail = (why: TunnelOut["why"]) => ({ ...out, why, ms: now() - t0 });
  if (!nv || !box.lo.every(Number.isFinite)) return fail("empty");
  const own = shadow(tri, box);
  if (!(own > 0)) return fail("empty");
  const wide = [box.hi[1] - box.lo[1], box.hi[2] - box.lo[2]];
  const len = Math.min(Math.sqrt((4 * own) / Math.PI), ...wide);
  const re = (req.rho * req.speed * len) / 1000 / req.mu;
  // součinitele ve výpočtu se vztahují na průmět, na zadanou plochu a délku se převedou až na konci
  const s: Setup = { tri, box, len, size: Math.max(...wide), long: box.hi[0] - box.lo[0], re, area: own };
  Object.assign(out, { re, length: len, area: own });
  if (re < 0.5) return fail("slow");
  let n = CELLS[req.quality];
  // obě sítě mohou být v paměti naráz
  const fits = (k: number) => bytesOf(layout(s, k)) + bytesOf(layout(s, Math.max(7, k / RATIO))) <= req.bytes;
  while (n > 8 && !fits(n)) n--;
  if (!fits(n)) return fail("slender");
  const end = t0 + 1000 * req.seconds;
  // plochý nebo dlouhý díl: obě sítě se mají vejít do času, jinak by první spotřebovala všechen a nejistota by se neurčila
  const both = (k: number) => [k, Math.max(7, k / RATIO)].reduce((a, v) => a + guess(s, layout(s, v), v, USUAL), 0);
  while (n > 9 && both(n) > 0.9 * req.seconds) n--;
  const first = Math.max(7, n / RATIO);
  let a: Grid | "diverged";
  try {
    a = await solve(s, first, t0 + 450 * req.seconds, w, [0.02, 0.25]);
  } catch (e) {
    if (e instanceof WebAssembly.CompileError) return fail("simd");
    if (e instanceof RangeError) return fail("memory"); // zařízení paměť nedalo – uživatel dostane větu, ne chybu programu
    throw e;
  }
  if (a === "diverged") return fail("diverged");
  out.runs.push(a.run);
  const mlups = (a.run.steps * a.plan.work) / a.run.ms / 1000;
  // jemnější síť, která se vejde do zbytku času
  const left = (end - now()) / 1000;
  const time = (k: number) => guess(s, layout(s, k), k, mlups);
  while (n > 1.2 * first && time(n) > 0.9 * left) n = Math.max(1.2 * first, n - 1);
  const room = time(n) <= left;
  let best = a;
  if (room && n >= 1.2 * first - 1e-9 && !a.late) {
    const bytes = a.t.bytes;
    const b = await solve(s, n, end, w, [0.25, 0.95]).catch((e) => {
      if (e instanceof RangeError) return null; // paměť na jemnější síť není – výsledek z hrubší nese důvod „single“
      throw e;
    });
    if (b === "diverged") return fail("diverged");
    if (b) {
      out.runs.push(b.run);
      best = b;
      out.bytes = bytes + b.t.bytes;
    }
  }
  out.bytes ||= a.t.bytes;
  const g = best;
  out.reMax = reMax(g.run.n);
  const two = out.runs.length > 1;
  const r = two ? out.runs[1].n / out.runs[0].n : 1;
  // nejistota z jemnosti: dvě sítě, řád 2, bezpečnostní součinitel 3 (Roache); k tomu kolísání v čase a 2 % za okraje a stlačitelnost
  const gci = (d: number) => (two ? (3 * Math.abs(d)) / (r * r - 1) : 0.3 * Math.hypot(...g.c));
  const eD = Math.hypot(gci(two ? out.runs[1].cd - out.runs[0].cd : 0), g.drift[0], 0.02 * Math.abs(g.c[0]));
  const eL = Math.hypot(gci(two ? out.runs[1].cl - out.runs[0].cl : 0), g.drift[2], 0.02 * Math.hypot(g.c[0], g.c[2]));
  const surf = surface(req, s, g);
  w.progress?.(0.97);
  const fl = fieldOf(s, g);
  if (re > out.reMax) out.doubts.push("re");
  if (g.thin > 0.05) out.doubts.push("thin");
  if (!two) out.doubts.push("single");
  if (g.late) out.doubts.push("time");
  else if (!g.settled) out.doubts.push("unsettled");
  const du = eD / Math.max(1e-9, Math.abs(g.c[0]));
  if (two && du > 0.15) out.doubts.push("grid");
  const k = own / (req.area ?? own);
  return {
    ...out,
    re: req.length ? (re * req.length) / len : re,
    reMax: req.length ? (out.reMax * req.length) / len : out.reMax,
    length: req.length ?? len,
    area: req.area ?? own,
    cd: g.c[0] * k, cl: g.c[2] * k, cs: g.c[1] * k, cdp: surf.cdp * k, du, dl: eL * k, swingD: g.swing[0] * k, swingL: g.swing[2] * k,
    steady: g.steady,
    runs: out.runs.map((q) => ({ ...q, cd: q.cd * k, cl: q.cl * k, cs: q.cs * k })),
    cpMin: surf.lo, cpMax: surf.hi, vMax: fl.vMax, map: surf.map, field: fl.field,
    ms: now() - t0,
  };
}
