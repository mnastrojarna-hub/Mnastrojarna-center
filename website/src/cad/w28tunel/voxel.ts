/**
 * Vlna 28, SI28-04 – těleso v síti tunelu: z trojúhelníků povrchu (v okách) se pro každý uzel u stěny změří vzdálenost ke stěně
 * ve směrech, kterými výpočet přenáší vzduch. Tekutina je všechno, kam se od kraje sítě dá dojít bez průchodu stěnou; zbytek je těleso
 * i s uzavřenými dutinami. Na překrytí dílů sestavy ani na orientaci trojúhelníků proto nezáleží.
 */
import type { LevelPlan } from "./plan";

export const DIRS: readonly (readonly [number, number, number])[] = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 0], [-1, -1, 0], [1, -1, 0], [-1, 1, 0], [1, 0, 1], [-1, 0, -1], [1, 0, -1], [-1, 0, 1], [0, 1, 1], [0, -1, -1], [0, 1, -1], [0, -1, 1]];

export type Walls = {
  /** 1 = tekutina, 0 = těleso */
  mask: Float32Array;
  from: Int32Array;
  to: Int32Array;
  dir: Int32Array;
  q: Float32Array;
  /** podíl osových spojů, které projdou stěnou tenčí než oko (dva uzly tekutiny, mezi nimi stěna) */
  thin: number;
  solid: number;
  /** SI28-05: číslo ústí, do kterého spoj míří (−1 = stěna) */
  port?: Int32Array;
  /** SI28-05: proudění dosáhlo kraje sítě – dutina není uzavřená */
  leak?: boolean;
};
/** SI28-05: proudění uvnitř dílu – pro každý trojúhelník číslo ústí (−1 = stěna) a ústí, od kterých se dutina hledá; normála víčka míří ven */
export type Inside = { port: Int32Array; from: readonly number[] };

export function wallsOf(tri: ArrayLike<number>, l: LevelPlan, flat = false, inside?: Inside): Walls {
  const [nx, ny, nz] = l.n;
  const N = nx * ny * nz;
  const st = [1, nx, nx * ny];
  const off = DIRS.map((c) => c[0] * st[0] + c[1] * st[1] + c[2] * st[2]);
  const hit = new Map<number, Float32Array>(); // uzel u stěny → vzdálenosti po směrech
  const portAt = new Map<number, Int8Array>();
  const seeds = new Map<number, number[]>(); // uzel → směry, kterými je hned za ním vstupní ústí
  const lo = l.lo;
  for (let t = 0; t < tri.length; t += 9) {
    const a = [tri[t] - lo[0], tri[t + 1] - lo[1], tri[t + 2] - lo[2]];
    const u = [tri[t + 3] - tri[t], tri[t + 4] - tri[t + 1], tri[t + 5] - tri[t + 2]];
    const v = [tri[t + 6] - tri[t], tri[t + 7] - tri[t + 1], tri[t + 8] - tri[t + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(n[0], n[1], n[2]);
    if (!(len > 1e-14)) continue;
    const min = a.map((p, k) => p + Math.min(0, u[k], v[k]));
    const max = a.map((p, k) => p + Math.max(0, u[k], v[k]));
    const lim = 1.4143 * len;
    const box = [0, 1, 2].map((k) => [Math.max(1, Math.ceil(min[k] - 1)), Math.min(l.n[k] - 2, Math.floor(max[k] + 1))]);
    for (let z = box[2][0]; z <= box[2][1]; z++)
      for (let y = box[1][0]; y <= box[1][1]; y++)
        for (let x = box[0][0]; x <= box[0][1]; x++) {
          const h = (x - a[0]) * n[0] + (y - a[1]) * n[1] + (z - a[2]) * n[2];
          if (h > lim || h < -lim) continue;
          const id = x + nx * (y + ny * z);
          let q: Float32Array | undefined;
          for (let i = 1; i < 19; i++) {
            const c = DIRS[i];
            const dn = c[0] * n[0] + c[1] * n[1] + c[2] * n[2];
            const s = -h / dn;
            if (!(s >= 0 && s <= 1)) continue;
            const p = [x + s * c[0] - a[0], y + s * c[1] - a[1], z + s * c[2] - a[2]];
            // poloha v trojúhelníku přes smíšené součiny; malý přesah zavře spáry mezi sousedy
            const e = (p[1] * v[2] - p[2] * v[1]) * n[0] + (p[2] * v[0] - p[0] * v[2]) * n[1] + (p[0] * v[1] - p[1] * v[0]) * n[2];
            const f = (u[1] * p[2] - u[2] * p[1]) * n[0] + (u[2] * p[0] - u[0] * p[2]) * n[1] + (u[0] * p[1] - u[1] * p[0]) * n[2];
            const g = len * len;
            if (e < -1e-6 * g || f < -1e-6 * g || e + f > (1 + 1e-6) * g) continue;
            q ??= hit.get(id);
            if (!q) hit.set(id, (q = new Float32Array(19).fill(2)));
            if (s < q[i]) {
              q[i] = s;
              if (inside) {
                let a = portAt.get(id);
                if (!a) portAt.set(id, (a = new Int8Array(19).fill(-1)));
                a[i] = inside.port[t / 9];
                if (a[i] >= 0 && dn > 0 && inside.from.includes(a[i])) seeds.set(id, [...(seeds.get(id) ?? []), i]);
              }
            }
          }
        }
  }
  // co je spojené s proudem: od kraje sítě přes spoje, které neprotínají stěnu
  const open = new Uint8Array(N);
  const stack: number[] = [];
  const push = (id: number) => {
    if (!open[id]) {
      open[id] = 1;
      stack.push(id);
    }
  };
  const edge = (id: number): boolean => {
    const [x, y, z] = [id % nx, Math.floor(id / nx) % ny, Math.floor(id / st[2])];
    return x === 0 || y === 0 || x === nx - 1 || y === ny - 1 || (!flat && (z === 0 || z === nz - 1));
  };
  if (inside) {
    for (const [id, dirs] of seeds) if (dirs.some((i) => inside.from.includes(portAt.get(id)![i]))) push(id);
  } else for (let id = 0; id < N; id++) if (edge(id)) push(id);
  while (stack.length) {
    const id = stack.pop()!;
    if (inside && edge(id)) return { mask: new Float32Array(0), from: new Int32Array(0), to: new Int32Array(0), dir: new Int32Array(0), q: new Float32Array(0), thin: 0, solid: 0, leak: true };
    const q = hit.get(id);
    const x = id % nx;
    const y = Math.floor(id / nx) % ny;
    const z = Math.floor(id / st[2]);
    for (let i = 1; i < 7; i++) {
      const c = DIRS[i];
      if (flat && c[2]) continue;
      const [a, b, d] = [x + c[0], y + c[1], z + c[2]];
      if (a < 0 || b < 0 || d < 0 || a >= nx || b >= ny || d >= nz || (q && q[i] <= 1)) continue;
      push(id + off[i]);
    }
  }
  const mask = new Float32Array(N);
  let solid = 0;
  for (let id = 0; id < N; id++) {
    mask[id] = open[id];
    if (!open[id]) solid++;
  }
  const [from, to, dir, dist]: [number[], number[], number[], number[]] = [[], [], [], []];
  const ports: number[] = [];
  let thin = 0;
  let axis = 0;
  const near = new Set(hit.keys());
  for (let id = 0; id < N; id++) if (!open[id]) for (let i = 1; i < 19; i++) if (open[id + off[i]]) near.add(id + off[i]);
  for (const id of [...near].sort((a, b) => a - b)) {
    if (!open[id] || (edge(id) && !flat)) continue;
    const z = Math.floor(id / st[2]);
    if (flat && z !== 1) continue;
    const q = hit.get(id);
    for (let i = 1; i < 19; i++) {
      const wall = !open[id + off[i]];
      if (!wall && !(q && q[i] <= 1)) continue;
      if (i < 7) {
        axis++;
        if (!wall && !(inside && portAt.get(id)![i] >= 0)) thin++;
      }
      from.push(id);
      to.push(id + off[i]);
      dir.push(i);
      if (inside) ports.push(q && q[i] <= 1 ? portAt.get(id)![i] : -1);
      // spoj do tělesa bez průsečíku (hrana přesně na uzlu) = stěna uprostřed; druhý bod pro měření musí být v tekutině
      let d = q && q[i] <= 1 ? q[i] : 0.5;
      const back = id - off[i];
      if (d < 0.5 && (!open[back] || (q && q[i % 2 ? i + 1 : i - 1] <= 1))) d = 0.5;
      dist.push(d);
    }
  }
  return { mask, from: Int32Array.from(from), to: Int32Array.from(to), dir: Int32Array.from(dir), q: Float32Array.from(dist), thin: axis ? thin / axis : 0, solid, ...(inside ? { port: Int32Array.from(ports) } : {}) };
}
