/** SI28-05/15: proudění v kanálech proti vzorcům laminárního proudění. TUNEL_LOG=<soubor> vypíše naměřená čísla. */
import { appendFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { V3 } from "../w28tunel/job";
import { channel, type ChannelReq, type Port } from "./job";
import type { Opening } from "./openings";

type Ring = V3[];
const area = (p: number[][]) => Math.abs(p.reduce((a, v, i) => a + v[0] * p[(i + 1) % p.length][1] - v[1] * p[(i + 1) % p.length][0], 0) / 2);
const circle = (d: number, n = 64) => Array.from({ length: n }, (_, i) => [(d / 2) * Math.cos((2 * Math.PI * i) / n), (d / 2) * Math.sin((2 * Math.PI * i) / n)]);
/** natočení kolem dvou os – kanál nesmí ležet v ose sítě */
const turn = (p: V3, a: number, b: number): V3 => {
  const [x, y, z] = [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
  return [x * Math.cos(b) + z * Math.sin(b), y, -x * Math.sin(b) + z * Math.cos(b)];
};
const opening = (id: number, loop: Ring, out: V3, flat: number[][]): Opening => {
  const a = area(flat);
  const around = flat.reduce((s, v, i) => s + Math.hypot(v[0] - flat[(i + 1) % flat.length][0], v[1] - flat[(i + 1) % flat.length][1]), 0);
  return { id, face: id, inner: [], edges: [], loop, at: [0, 1, 2].map((c) => loop.reduce((s, p) => s + p[c], 0) / loop.length) as V3, out, area: a, dh: (4 * a) / around };
};
/** kanál stálého průřezu podél x od 0 do délky L; normála stěny míří z materiálu do tekutiny */
function tube(flat: number[][], L: number, a: number, b: number) {
  const ring = (x: number): Ring => flat.map(([y, z]) => turn([x, y, z], a, b));
  const [p, q] = [ring(0), ring(L)];
  const tri: number[] = [];
  p.forEach((v, i) => {
    const j = (i + 1) % p.length;
    tri.push(...v, ...q[i], ...p[j], ...p[j], ...q[i], ...q[j]);
  });
  // obrys otvoru se bere proti směru plochy s otvorem: zvenku vypadá po směru hodin
  return { tri: Float32Array.from(tri), face: new Int32Array(tri.length / 9), ends: [opening(1, p, turn([-1, 0, 0], a, b), flat), opening(2, [...q].reverse(), turn([1, 0, 0], a, b), flat)] };
}
/** osazený kanál: úseky [délka, průměr] za sebou podél x, mezi nimi rovné mezikruží */
function bored(steps: [number, number][], a: number, b: number) {
  const tri: number[] = [];
  const ring = (x: number, d: number): Ring => circle(d).map(([y, z]) => turn([x, y, z], a, b));
  const join = (p: Ring, q: Ring) =>
    p.forEach((v, i) => {
      const j = (i + 1) % p.length;
      tri.push(...v, ...q[i], ...p[j], ...p[j], ...q[i], ...q[j]);
    });
  let x = 0;
  steps.forEach(([l, d], i) => {
    if (i) join(ring(x, steps[i - 1][1]), ring(x, d));
    join(ring(x, d), ring(x + l, d));
    x += l;
  });
  const [d0, d1] = [steps[0][1], steps[steps.length - 1][1]];
  return { tri: Float32Array.from(tri), face: new Int32Array(tri.length / 9), ends: [opening(1, ring(0, d0), turn([-1, 0, 0], a, b), circle(d0)), opening(2, ring(x, d1).reverse(), turn([1, 0, 0], a, b), circle(d1))] };
}
const req = (t: ReturnType<typeof tube>, ports: Port[], o: Partial<ChannelReq> = {}): ChannelReq => ({ tri: t.tri, face: t.face, openings: t.ends, ports, rho: 870, mu: 0.04, quality: "quick", bytes: 400e6, seconds: 120, ...o });

const log = (...t: unknown[]) => void (process.env.TUNEL_LOG && appendFileSync(process.env.TUNEL_LOG, `${t.join(" ")}\n`));

describe("proudění v kanálu proti vzorcům (SI28-05)", { timeout: 300_000 }, () => {
  it.each([[10, 0, 0], [100, 0.5, 0.4], [1000, 0.5, 0.4]])("trubka Re %i: ztráta podle Hagena a Poiseuille", async (re, a, b) => {
    const [d, L] = [10, 40];
    const t = tube(circle(d), L, a, b);
    const v = (re * 0.04) / 870 / 0.01;
    const q = v * area(circle(d)) * 1e-6;
    const r = await channel(req(t, [{ opening: t.ends[0], flow: q }, { opening: t.ends[1], p: 2e5 }]));
    const want = (32 * 0.04 * v * 0.04) / 0.01 ** 2;
    log(re, r.why, (r.loss / want).toFixed(4), (r.drop / want).toFixed(4), "err", r.err.toFixed(3), r.doubts.join(), "q", r.ports.map((p) => (p.q / q).toFixed(4)).join(), "vmax", (r.vMax / v).toFixed(3), r.runs.map((g) => `${g.n}:${(g.loss / want).toFixed(4)}:${g.steps}:${Math.round(g.ms)}ms`).join(" "), "V", (r.volume / (area(circle(d)) * L)).toFixed(3));
    expect(r.why).toBeUndefined();
    expect(Math.abs(r.loss / want - 1)).toBeLessThan(0.07);
    expect(Math.abs(r.loss / want - 1)).toBeLessThan(r.err);
    expect(-r.ports[1].q / q).toBeCloseTo(1, 6);
    expect(r.ports[1].p).toBeCloseTo(2e5, 0);
    expect(r.volume / (area(circle(d)) * L)).toBeCloseTo(1, 1);
    // hrubá síť se při Re 1000 za spolehlivou nevydává
    expect(r.doubts).toEqual(re > 500 ? ["grid"] : []);
  });
  it("čtvercový kanál: f·Re = 56,91", async () => {
    const [d, L, v] = [10, 40, 0.5];
    const sq = [[-5, -5], [5, -5], [5, 5], [-5, 5]];
    const t = tube(sq, L, 0.3, 0.2);
    const r = await channel(req(t, [{ opening: t.ends[0], flow: v * 1e-4 }, { opening: t.ends[1], p: 0 }]));
    const want = (56.91 * 0.04 * v * (L / 1000)) / (2 * (d / 1000) ** 2);
    log("ctverec", r.why, (r.loss / want).toFixed(4), r.err.toFixed(3), r.doubts.join(), (r.vMax / v).toFixed(3), r.runs.map((g) => `${g.n}:${(g.loss / want).toFixed(4)}:${Math.round(g.ms)}ms`).join(" "), r.ports.map((p) => (p.q / v / 1e-4).toFixed(4)).join());
    expect(Math.abs(r.loss / want - 1)).toBeLessThan(0.06);
  });
  it("rozšíření 10 → 16 při Re 635", async () => {
    const t = bored([[30, 10], [10, 16]], 0, 0);
    const r = await channel(req(t, [{ opening: t.ends[0], flow: 5e-6 }, { opening: t.ends[1], p: 0 }], { rho: 998, mu: 1.0016e-3 }));
    log("osazeni", r.why, r.loss.toFixed(3), r.drop.toFixed(3), r.err.toFixed(3), r.doubts.join(), r.runs.map((g) => `${g.n}:${g.loss.toFixed(3)}:${g.steps}:${Math.round(g.ms)}ms`).join(" "));
    // paprsek z užší trubky za rozšířením: celková ztráta je menší než kinetická energie parabolického proudu, obě sítě se shodnou
    expect(r.doubts).toEqual([]);
    expect(r.loss).toBeGreaterThan(0.5);
    expect(r.loss).toBeLessThan(1.1);
    expect(Math.abs(r.runs[1].loss / r.runs[0].loss - 1)).toBeLessThan(0.15);
  });
});
