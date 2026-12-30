/** SI28-15: tunel proti publikovaným hodnotám. Každý případ má svou mez; čísla z posledního běhu jsou v komentáři u případu. */
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shapes } from "./bodies";
import { tunnel, type TunnelReq } from "./job";
import { LBM_SOURCE } from "./lbm.wasm";
import { planOf, type LevelPlan } from "./plan";
import { Tunnel } from "./tunnel";
import { DIRS, wallsOf, type Walls } from "./voxel";

const schiller = (re: number) => (24 / re) * (1 + 0.15 * re ** 0.687);
const req = (tri: Float32Array, re: number, d: number, o: Partial<TunnelReq> = {}): TunnelReq => ({ tri, face: new Int32Array(tri.length / 9), dir: [1, 0, 0], up: [0, 0, 1], speed: 1, rho: 1000, mu: (1000 * d) / re, quality: "quick", bytes: 520e6, seconds: 300, ...o });

/** rovinné obtékání obrysu délky `n` ok: vrací sílu po krocích a síť */
async function flat(pts: number[][], n: number, re: number, u: number, o: { fine: [number, number, number]; far: number }) {
  const p = pts.map(([x, y]) => [0.137 + n * x, 0.291 + n * y]);
  const min = [0, 1].map((k) => Math.min(...p.map((q) => q[k])));
  const max = [0, 1].map((k) => Math.max(...p.map((q) => q[k])));
  const plan = planOf({ lo: [min[0], min[1], 0], hi: [max[0], max[1], 2] }, n, { fine: o.fine, far: [o.far, 1.6 * o.far, o.far] }, true);
  const last = plan.levels[plan.levels.length - 1];
  const t = await Tunnel.open({ plan, walls: wallsOf(shapes.prism(p, -9, 9), last, true), u, nu: (u * n) / re });
  const s = plan.levels[0].s;
  const per = Math.round(n / u / s);
  const run = (cycles: number) => {
    const f: number[] = [];
    for (let left = Math.round(cycles * per); left > 0; left -= 1000) f.push(...t.run(Math.min(1000, left)));
    return f;
  };
  const q = 0.5 * u * u * n;
  const mean = (f: number[], c: number) => f.reduce((a, v, i) => (i % 3 === c ? a + v : a), 0) / (f.length / 3) / q;
  return { t, plan, last, run, mean, q, dt: s };
}
/** délka zpětného proudění za válcem v průměrech */
function wake(r: Awaited<ReturnType<typeof flat>>, n: number): number {
  r.t.forget();
  r.t.run(1);
  r.t.sample();
  // osa válce leží v 0,137; 0,291 – úplav se hledá mezi dvěma řadami uzlů
  for (let k = r.plan.levels.length - 1; k >= 0; k--) {
    const l = r.plan.levels[k];
    const [, mx] = r.t.mean(k);
    const y = (0.291 - l.lo[1]) / l.s;
    const at = (i: number) => [0, 1].reduce((a, e) => a + (e ? y - Math.floor(y) : 1 - y + Math.floor(y)) * mx[i + l.n[0] * (Math.floor(y) + e + l.n[1])], 0);
    for (let i = Math.max(1, Math.ceil((0.137 + 0.5 * n - l.lo[0]) / l.s) + 1); i < l.n[0] - 1; i++) if (at(i) >= 0 && at(i - 1) < 0) return ((i - 1 + at(i - 1) / (at(i - 1) - at(i))) * l.s + l.lo[0] - 0.137) / n - 0.5;
  }
  return NaN;
}
const log = (t: string) => void (process.env.TUNEL_LOG && appendFileSync(process.env.TUNEL_LOG, `${t}\n`));

describe("tunel proti literatuře (SI28-15)", { timeout: 600_000 }, () => {
  it("přeložené jádro odpovídá zdroji lbm.c (jinak node scripts/cad-lbm-build.mjs)", () => {
    expect(createHash("sha256").update(readFileSync("src/cad/w28tunel/lbm.c")).digest("hex").slice(0, 16)).toBe(LBM_SOURCE);
  });

  it("rovinná Poiseuille: chyba klesá aspoň se čtvercem jemnosti, i když stěna neleží na uzlu", async () => {
    const error = async (rows: number, a: number, b: number) => {
      const [nx, ny] = [6, rows + 4];
      const l: LevelPlan = { s: 1, lo: [0, 0, 0], n: [nx, ny, 3] };
      const mask = new Float32Array(nx * ny * 3).map((_, i) => (Math.floor(i / nx) % ny >= 2 && Math.floor(i / nx) % ny < rows + 2 ? 1 : 0));
      const [from, to, dir, q]: [number[], number[], number[], number[]] = [[], [], [], []];
      for (let x = 1; x < nx - 1; x++)
        for (const [y, side, d] of [[2, -1, a], [rows + 1, 1, b]])
          DIRS.forEach((c, i) => {
            if (c[1] !== side) return;
            const id = x + nx * (y + ny);
            from.push(id);
            to.push(id + c[0] + nx * (c[1] + ny * c[2]));
            dir.push(i);
            q.push(d);
          });
      const walls: Walls = { mask, from: Int32Array.from(from), to: Int32Array.from(to), dir: Int32Array.from(dir), q: Float32Array.from(q), thin: 0, solid: 0 };
      const H = rows - 1 + a + b;
      const nu = 0.1;
      const peak = 0.4 / H; // stálé Re i podobnost při zjemnění
      const g = (8 * nu * peak) / H ** 2;
      const t = await Tunnel.open({ plan: { levels: [l], cells: nx * ny * 3, work: nx * ny * 3, flat: true }, walls, u: 0, nu, wrap: 1, push: g });
      for (let i = 0; i < Math.ceil((3 * H * H) / nu / 1000); i++) t.run(1000);
      t.sample();
      const [, mx] = t.mean(0);
      let [e, s] = [0, 0];
      for (let j = 0; j < rows; j++) {
        const y = a + j;
        const want = (4 * peak * y * (H - y)) / H ** 2;
        e += (mx[2 + nx * (j + 2 + ny)] - want) ** 2;
        s += want ** 2;
      }
      return Math.sqrt(e / s);
    };
    for (const [a, b] of [[0.5, 0.5], [0.2, 0.85]]) {
      const [e1, e2, e3] = [await error(8, a, b), await error(16, a, b), await error(32, a, b)];
      log(`Poiseuille ${a}/${b}: ${[e1, e2, e3].map((e) => (100 * e).toFixed(4) + " %").join(", ")}; řád ${Math.log2(e1 / e2).toFixed(2)} ${Math.log2(e2 / e3).toFixed(2)}`);
      expect(e1).toBeLessThan(0.02);
      expect(e3).toBeLessThan(0.0015);
      expect(Math.log2(e1 / e3) / 2).toBeGreaterThan(1.7);
    }
  });

  it.each([
    // Re, odpor a délka úplavu: Re 20 z rozsahu 2,00–2,14 a 0,91–0,95; Re 40 z 1,49–1,56 a 2,13–2,35 (Dennis & Chang 1970, Fornberg 1980)
    [20, [2.0, 2.14], [0.9, 0.95]],
    [40, [1.49, 1.56], [2.13, 2.35]],
  ])("válec při Re %d: odpor i délka úplavu v rozsahu literatury", async (re, cd, len) => {
    const r = await flat(shapes.circle(0.5, 240), 20, re, 0.08, { fine: [0.6, 1.2, 0.6], far: 30 });
    r.run(re === 20 ? 45 : 70);
    const c = r.mean(r.run(1), 0);
    const w = wake(r, 20);
    log(`válec Re ${re}: Cd ${c.toFixed(3)}, úplav ${w.toFixed(3)} D`);
    expect(c).toBeGreaterThan(cd[0]);
    expect(c).toBeLessThan(cd[1]);
    expect(w).toBeGreaterThan(len[0]);
    expect(w).toBeLessThan(len[1]);
  });

  it("válec při Re 100: Strouhalovo číslo proti Williamsonovi (0,1643) a střední odpor", async () => {
    const r = await flat(shapes.circle(0.5, 240), 20, 100, 0.1, { fine: [0.6, 1.2, 0.6], far: 25 });
    r.run(90);
    const f = r.run(50);
    const lift = f.filter((_, i) => i % 3 === 1);
    const up: number[] = [];
    for (let i = 1; i < lift.length; i++) if (lift[i - 1] < 0 && lift[i] >= 0) up.push(i - lift[i] / (lift[i] - lift[i - 1]));
    const st = 20 / 0.1 / r.dt / ((up[up.length - 1] - up[0]) / (up.length - 1));
    const c = r.mean(f, 0);
    log(`válec Re 100: St ${st.toFixed(4)}, Cd ${c.toFixed(3)}, Cl ± ${(Math.max(...lift) / r.q).toFixed(3)}`);
    expect(up.length).toBeGreaterThan(5);
    expect(Math.abs(st / 0.1643 - 1)).toBeLessThan(0.03);
    expect(c).toBeGreaterThan(1.3);
    expect(c).toBeLessThan(1.4);
  });

  it("NACA 0012 při Re 500 bez náběhu: odpor proti 0,178 (jen vazké proudění, ne provozní Re)", async () => {
    const r = await flat(shapes.naca(0.12, 160), 120, 500, 0.1, { fine: [0.15, 0.4, 0.15], far: 12 });
    r.run(14);
    const f = r.run(2);
    const c = r.mean(f, 0);
    log(`NACA 0012 Re 500: Cd ${c.toFixed(4)}, Cl ${r.mean(f, 1).toFixed(4)}`);
    expect(Math.abs(c / 0.178 - 1)).toBeLessThan(0.05);
    expect(Math.abs(r.mean(f, 1))).toBeLessThan(0.002);
  });

  it("koule při Re 10 a 100 celou cestou programu: shoda se Schiller–Naumannem v mezích nejistoty", async () => {
    for (const re of [10, 100]) {
      const r = await tunnel(req(shapes.sphere(10, 32), re, 0.02));
      log(`koule Re ${re}: Cd ${r.cd.toFixed(3)} ± ${(100 * r.du).toFixed(1)} %, S–N ${schiller(re).toFixed(3)}, cp ${r.cpMax.v.toFixed(3)}, ${r.runs.map((g) => `${g.n.toFixed(1)}: ${g.cd.toFixed(3)}`)}, ${(r.ms / 1000).toFixed(0)} s, ${(r.bytes / 1e6).toFixed(0)} MB, ${r.doubts}`);
      expect(r.why).toBeUndefined();
      expect(Math.abs(r.cd / schiller(re) - 1)).toBeLessThan(0.075);
      expect(Math.abs(r.cd - schiller(re))).toBeLessThan(r.du * r.cd + 0.05 * schiller(re)); // vztah sám kolísá kolem měření o 5 %
      expect(Math.abs(r.cl)).toBeLessThan(0.02 * r.cd);
      expect(r.doubts.filter((d) => d === "re")).toEqual(re === 100 ? ["re"] : []); // rychlá síť má mez Re 56
      // náběžný bod: tlak se od nestlačitelného 1 liší jen o vazkost
      expect(r.cpMax.v).toBeGreaterThan(0.95);
      expect(r.cpMax.p[0]).toBeLessThan(-9.5);
    }
  });
});
