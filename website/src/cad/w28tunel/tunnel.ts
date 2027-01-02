/** Vlna 28, SI28-04 – jedna síť tunelu: paměť, těleso, krokování ve WebAssembly, síla a průměr pole v čase. */
import type { Plan } from "./plan";
import { LBM_WASM } from "./lbm.wasm";
import { DIRS, type Walls } from "./voxel";

type Core = {
  heap(): number;
  level(k: number, nx: number, ny: number, nz: number, flat: number, a0: number, a1: number, mask: number, acc: number, tau: number, cs2: number, fx: number): void;
  setup(bounds: number, ux: number, uy: number, uz: number, tmp: number): void;
  links(k: number, n: number, from: number, to: number, dir: number, q: number, v: number): void;
  nest(k: number, x: number, y: number, z: number, mx: number, my: number, mz: number, at: number): number;
  ports(k: number, n: number, idx: number, kind: number, val: number, span: number): void;
  mouth(n: number, target: number, rate: number): void;
  open(scale: number): void;
  physics(k: number, tau: number, cs2: number): void;
  start(ux: number, uy: number, uz: number): void;
  run(n: number, out: number): void;
  current(k: number): number;
  collect(): void;
  forget(): void;
};
export type TunnelIn = {
  plan: Plan;
  walls: Walls | null;
  /** rychlost proudu a vazkost v jednotkách nejjemnější sítě */
  u: number;
  nu: number;
  /** konstanta podsíťové turbulence (Smagorinskij); 0 = vypnutá */
  cs?: number;
  /** SI28-05: místo toho součinitel modelu QR, který v čistém smyku nepřidává nic (jen jediná síť) */
  qr?: number;
  /** jen zkoušky: opakování ve směrech (1 = x, 2 = y, 4 = z) a hnací síla podél x */
  wrap?: number;
  push?: number;
  /** SI28-05: proudění uvnitř dílu – spoje mířící do ústí, jejich druh (1 vstup, 2 výstup), hodnota a rozsah tekutiny v řádcích */
  ports?: { idx: Int32Array; kind: Int32Array; val: Float32Array; /** zadaná odchylka hustoty ústí (vstup 0) a rychlost, s jakou se průtok výstupu dorovnává */ target: number[]; rate: number; span: Int32Array };
};
let code: Promise<WebAssembly.Module> | null = null;
const compiled = () => (code ??= WebAssembly.compile(Uint8Array.from(atob(LBM_WASM), (c) => c.charCodeAt(0))));

export class Tunnel {
  steps = 0;
  samples = 0;
  private constructor(readonly plan: Plan, private core: Core, private mem: WebAssembly.Memory, private at: { f: [number, number][]; acc: number[]; out: number; ports: number }, readonly inp: TunnelIn) {}
  static async open(o: TunnelIn): Promise<Tunnel> {
    const { plan } = o;
    const n = plan.levels.map((l) => l.n[0] * l.n[1] * l.n[2]);
    const pad = (v: number) => (v + 63) & ~63;
    const w = o.walls;
    const face = (l: { m?: number[] }) => (l.m ? (l.m[0] + 3) * (l.m[1] + 3) + (l.m[1] + 3) * (l.m[2] + 3) + (l.m[0] + 3) * (l.m[2] + 3) : 0);
    const most = Math.max(...plan.levels.map(face));
    const need = n.reduce((a, c) => a + pad(c * 4 * 19) * 2 + pad(c * 4) + pad(c * 16) + 4096, 0) + plan.levels.reduce((a, l) => a + face(l) * 160 + 64, 0) + most * 400 + (w ? w.from.length * 20 + 512 : 0) + (o.ports ? o.ports.idx.length * 16 + o.ports.span.length * 4 + 1024 : 0) + 400_000 + 65536;
    const mem = new WebAssembly.Memory({ initial: Math.ceil(need / 65536) + 2 });
    const core = (await WebAssembly.instantiate(await compiled(), { env: { memory: mem } })).exports as unknown as Core;
    let at = pad(core.heap());
    const take = (bytes: number) => {
      const p = at;
      at = pad(at + bytes) + 64; // posun proti souběhu řádků paměti
      return p;
    };
    const acc: number[] = [];
    const pairs: [number, number][] = [];
    const last = plan.levels.length - 1;
    plan.levels.forEach((l, k) => {
      const N = n[k];
      const [a0, a1, mask, sum] = [take(N * 76), take(N * 76), take(N * 4), take(N * 16)];
      const f = new Float32Array(mem.buffer, mask, N);
      if (k === last && w) f.set(w.mask);
      else f.fill(1);
      acc.push(sum);
      pairs.push([a0, a1]);
      core.level(k, l.n[0], l.n[1], l.n[2], plan.flat ? 1 : 0, a0, a1, mask, sum, 0.5 + (3 * o.nu) / l.s, o.qr ? -o.qr : (o.cs ?? 0) ** 2, k ? 0 : (o.push ?? 0));
    });
    plan.levels.forEach((l, k) => {
      if (l.at && l.m) at = pad(core.nest(k, ...l.at, ...l.m, at)) + 64;
    });
    core.setup(o.ports ? 8 : (o.wrap ?? 0), o.u, 0, 0, take(most * 400));
    let ports = 0;
    if (w) {
      const put = (a: Int32Array | Float32Array) => {
        const p = take(a.length * 4);
        new Uint8Array(mem.buffer).set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), p);
        return p;
      };
      core.links(last, w.from.length, put(w.from), put(w.to), put(w.dir), put(w.q), take(w.from.length * 4));
      if (o.ports) {
        const both = new Float32Array(2 * o.ports.val.length); // druhá polovina = naměřený odtok
        both.set(o.ports.val);
        ports = put(both);
        core.ports(last, o.ports.idx.length, put(o.ports.idx), put(o.ports.kind), ports, put(o.ports.span));
        o.ports.target.forEach((a, k) => core.mouth(k, a, o.ports!.rate));
      }
    }
    const out = take(3 * 4 * 1024);
    core.start(o.wrap || o.ports ? 0 : o.u, 0, 0);
    return new Tunnel(plan, core, mem, { f: pairs, acc, out, ports }, o);
  }
  get bytes(): number {
    return this.mem.buffer.byteLength;
  }
  /** `n` kroků největší sítě (nejvýš 1024); vrací sílu na těleso po každém z nich [jednotky sítě] */
  run(n: number): Float32Array {
    this.core.run(n, this.at.out);
    this.steps += n;
    return new Float32Array(this.mem.buffer, this.at.out, 3 * n).slice();
  }
  /**
   * SI28-05: počáteční stav nejjemnější sítě z už známého řešení – rovnovážné rozdělení z hybnosti a odchylky hustoty [jednotky sítě];
   * `at` vrací null tam, kde se nic neví (zůstane klid)
   */
  seed(at: (x: number, y: number, z: number) => ArrayLike<number> | null): void {
    const k = this.plan.levels.length - 1;
    const [nx, ny, nz] = this.plan.levels[k].n;
    const N = nx * ny * nz;
    const mask = this.mask();
    const [a, b] = this.at.f[k].map((p) => new Float32Array(this.mem.buffer, p, 19 * N));
    for (let z = 0, id = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, id++) {
      if (!(mask[id] > 0)) continue;
      const m = at(x, y, z);
      if (!m) continue;
      const uu = 1.5 * (m[0] * m[0] + m[1] * m[1] + m[2] * m[2]);
      for (let i = 0; i < 19; i++) {
        const c = DIRS[i];
        const cu = 3 * (c[0] * m[0] + c[1] * m[1] + c[2] * m[2]);
        a[i * N + id] = b[i * N + id] = (i ? (i < 7 ? 1 / 18 : 1 / 36) : 1 / 3) * (m[3] + cu + 0.5 * cu * cu - uu);
      }
    }
  }
  /** SI28-05: otevření vstupu a výstupu (0–1); pozvolný rozběh nedělá tlakové rázy */
  open(scale: number): void {
    this.core.open(scale);
  }
  /** SI28-05: co proteklo spoji do ústí od posledního čtení (kladné = ven), průměr na krok */
  drained(steps: number): Float32Array {
    const n = this.inp.ports!.idx.length;
    const a = new Float32Array(this.mem.buffer, this.at.ports + 4 * n, n);
    const out = a.map((v) => v / steps);
    a.fill(0);
    return out;
  }
  /** maska nejjemnější sítě: 1 = tekutina */
  mask(): Float32Array {
    return this.inp.walls?.mask ?? new Float32Array(0);
  }
  sample(): void {
    this.core.collect();
    this.samples++;
  }
  forget(): void {
    this.core.forget();
    this.samples = 0;
  }
  /** průměr v čase: odchylka hustoty a hybnost v síti `k` (čtyři pole po sobě) */
  mean(k: number): [Float32Array, Float32Array, Float32Array, Float32Array] {
    const N = this.plan.levels[k].n[0] * this.plan.levels[k].n[1] * this.plan.levels[k].n[2];
    return [0, 1, 2, 3].map((i) => new Float32Array(this.mem.buffer, this.at.acc[k] + 4 * i * N, N).map((v) => v / Math.max(1, this.samples))) as [Float32Array, Float32Array, Float32Array, Float32Array];
  }
}
