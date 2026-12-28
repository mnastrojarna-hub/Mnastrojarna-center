/**
 * Evolventní drážkování DIN 5480 (`gear.spline`): rozměry hřídele a náboje podle vztahů normy, protikus se do sebe vejde
 * a rozměr přes válečky souhlasí s číselně dotlačeným válečkem (nezávisle na vzorcích `measure.ts`).
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { gearCompute, gearDataRows, gearProfile, gearValidate, KINDS, profilePolyline, type GearData } from "./index";
import type { Vec2 } from "./types";

const S = "gear.spline";
const num = (d: GearData) => gearCompute(S, d) as unknown as Record<string, number>;
const wheel = (line: string) => (parseAgentText(line).ops[0] as unknown as { feature: { ext: string; name: string; data: GearData } }).feature;

/** celý obrys (z zubů) lomenou čarou */
const outline = (d: GearData): Vec2[] => profilePolyline(gearProfile(S, d), 0.0005);

describe("drážkování DIN 5480 – rozměry", () => {
  // d_B, m, z → x₁·m = (d_B − m·z − 1,1·m)/2; hřídel d_a1 = d_B − 0,2·m; d_f1 = d_B − 2,3·m (odvalování); náboj d_a2 = d_B − 2·m, d_f2 = d_B
  it.each([
    [30, 1.25, 22, 0.5625, 29.75, 27.125, 27.5, 30],
    [30, 2, 13, 0.9, 29.6, 25.4, 26, 30],
    [25, 1.25, 18, 0.5625, 24.75, 22.125, 22.5, 25],
    [40, 2, 18, 0.9, 39.6, 35.4, 36, 40],
    [35, 2, 16, 0.4, 34.6, 30.4, 31, 35],
  ])("d_B %d × m %d × z %d", (dB, m, z, xm, da1, df1, da2, df2) => {
    const w = num({ dB, m, z, part: "shaft" });
    const n = num({ dB, m, z, part: "hub" });
    expect(w.xm).toBeCloseTo(xm, 9);
    expect([w.da, w.df]).toEqual([expect.closeTo(da1, 9), expect.closeTo(df1, 9)]);
    expect([n.da, n.df]).toEqual([expect.closeTo(da2, 9), expect.closeTo(df2, 9)]);
    // tloušťka zubu hřídele = šířka mezery náboje na roztečné kružnici: s₁ = e₂ = m·π/2 + 2·x·m·tan 30°
    const s1 = (m * Math.PI) / 2 + 2 * xm * Math.tan(Math.PI / 6);
    expect(w.sn).toBeCloseTo(s1, 9);
    expect(Math.PI * m - n.sn).toBeCloseTo(s1, 9);
    expect(gearValidate(S, { ...KINDS.spline.defaults(), dB, m, z }).issues).toEqual([]);
    expect(gearValidate(S, { ...KINDS.spline.defaults(), dB, m, z, part: "hub" }).issues).toEqual([]);
  });
  it("počet zubů 0 = podle řady normy (posunutí x v rozsahu −0,05 až 0,45)", () => {
    for (const [dB, m, z] of [[30, 1.25, 22], [30, 2, 14], [25, 1.25, 18], [28, 1.25, 21], [32, 2, 14], [35, 2, 16], [37, 2, 17], [45, 2, 21], [50, 2, 24], [20, 1.25, 14], [60, 2, 28], [120, 3, 38]]) expect(num({ dB, m, z: 0 }).z, `${dB}×${m}`).toBe(z);
  });
  it("patní průměr hřídele podle výroby: protahování 2,2·m, odvalování 2,3·m, obrážení 2,4·m", () => {
    const df = (cut: string) => num({ dB: 30, m: 2, z: 13, cut }).df;
    expect([df("broach"), df("hob"), df("shape")]).toEqual([expect.closeTo(25.6, 9), expect.closeTo(25.4, 9), expect.closeTo(25.2, 9)]);
  });
});

describe("drážkování DIN 5480 – protikus a měření", () => {
  /** vzdálenost bodu od lomené čáry */
  const near = (p: Vec2, l: Vec2[]) => {
    let best = Infinity;
    for (let k = 1; k < l.length; k++) {
      const [a, b] = [l[k - 1], l[k]];
      const [ux, uy] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / (ux * ux + uy * uy || 1)));
      best = Math.min(best, Math.hypot(p[0] - a[0] - t * ux, p[1] - a[1] - t * uy));
    }
    return best;
  };
  it("hřídel se do náboje vejde: žádný bod obrysu hřídele neleží vně mezery náboje, boky se dotýkají", () => {
    for (const [dB, m, z] of [[30, 1.25, 22], [30, 2, 13], [80, 3, 25]]) {
      const w = outline({ dB, m, z });
      const n = outline({ dB, m, z, part: "hub" });
      // poloměr obrysu náboje v úhlu (mezera náboje na +X stejně jako zub hřídele)
      const all = n.map(([x, y]) => [Math.atan2(y, x), Math.hypot(x, y)]).sort((a, b) => a[0] - b[0]);
      let gap = Infinity;
      for (const [x, y] of w) {
        const a = Math.atan2(y, x);
        if (Math.abs(a) > Math.PI - 0.1) continue; // šev úhlu
        const k = all.findIndex((q, j) => j > 0 && all[j - 1][0] <= a && a <= q[0]);
        const [p, q] = [all[k - 1], all[k]];
        const r = p[1] + ((q[1] - p[1]) * (a - p[0])) / (q[0] - p[0] || 1);
        gap = Math.min(gap, r - Math.hypot(x, y));
      }
      expect(gap, `${dB}`).toBeGreaterThan(-0.003); // tětivy lomené čáry
      expect(gap, `${dB}`).toBeLessThan(0.01);
    }
  });
  it("rozměr přes / mezi válečky souhlasí s válečkem dotlačeným do mezery (hřídel i náboj, i s úchylkou tloušťky)", () => {
    for (const part of ["shaft", "hub"])
      for (const dev of [0, 0.05])
        for (const [dB, m, z] of [[30, 1.25, 22], [30, 2, 13], [40, 2, 18]]) {
          const d: GearData = { dB, m, z, part, dev };
          const c = num(d);
          const l = outline(d);
          const mid = part === "shaft" ? Math.PI / z : 0; // osa mezery
          const at = (r: number) => near([r * Math.cos(mid), r * Math.sin(mid)], l) - c.dM / 2;
          // váleček jede z volného prostoru do mezery, dokud se nedotkne
          let [free, hit] = part === "shaft" ? [dB / 2 + 2 * c.dM, c.df / 2] : [c.da / 2 - 2 * c.dM, c.df / 2];
          for (let k = 0; k < 60; k++) {
            const r = (free + hit) / 2;
            if (at(r) > 0) free = r;
            else hit = r;
          }
          const M = 2 * free * (z % 2 ? Math.cos(Math.PI / (2 * z)) : 1) + (part === "shaft" ? 1 : -1) * c.dM;
          expect(Math.abs(c.M - M), `${part} ${dB}×${m}×${z} dev ${dev}`).toBeLessThan(0.004);
          // váleček přečnívá hlavy, jinak by se nedal změřit
          if (part === "shaft") expect(c.M).toBeGreaterThan(c.da);
          else expect(c.M).toBeLessThan(c.da);
        }
  });
  it("úchylka tloušťky zubu zeslabí zub hřídele i rozšíří mezeru náboje; průměry nemění", () => {
    const w0 = num({ dB: 30, m: 2, z: 13 });
    const w = num({ dB: 30, m: 2, z: 13, dev: 0.04 });
    expect(w0.sn - w.sn).toBeCloseTo(0.04, 9);
    const n0 = num({ dB: 30, m: 2, z: 13, part: "hub" });
    const n = num({ dB: 30, m: 2, z: 13, part: "hub", dev: 0.04 });
    expect(n0.sn - n.sn).toBeCloseTo(0.04, 9);
    expect([w.da, w.df, n.da, n.df]).toEqual([w0.da, w0.df, n0.da, n0.df]);
  });
});

describe("drážkování DIN 5480 – zadání a tabulka", () => {
  it("příkaz: označení z výkresu i jednotlivá slova", () => {
    expect(wheel("kolo drážkování 30x1,25x30x22 b 36")).toMatchObject({ ext: S, name: "Drážkování DIN 5480 – W 30 × 1,25 × 30 × 22", data: { dB: 30, m: 1.25, z: 22, part: "shaft", b: 36 } });
    expect(wheel("kolo drážkování N30x2x30x13 b 20")).toMatchObject({ ext: S, data: { dB: 30, m: 2, z: 13, part: "hub" } });
    expect(wheel("kolo drážkování db 30 m 2 náboj b 20")).toMatchObject({ data: { dB: 30, m: 2, z: 0, part: "hub" } });
    expect(wheel("gear spline W30x2x30x13 b 20")).toMatchObject({ data: { dB: 30, m: 2, z: 13, part: "shaft" } });
    expect(wheel("rad passverzahnung N30x2x30x13 b 20")).toMatchObject({ data: { part: "hub" } });
  });
  it("označení s jiným úhlem než 30° se nepřečte potichu", () => {
    expect(() => {
      const p = parseAgentText("kolo drážkování 30x2x45x13 b 20");
      const e = p.errors?.[0] as unknown as { message?: string; text?: string } | undefined;
      if (e) throw new Error(e.message ?? e.text ?? JSON.stringify(e));
    }).toThrow(/30°/);
  });
  it("posunutí profilu mimo řadu normy ohlásí varování u počtu zubů; nesmysl je chyba", () => {
    const D = KINDS.spline.defaults();
    expect(gearValidate(S, { ...D, dB: 30, m: 2, z: 12 })).toMatchObject({ ok: true, issues: [{ level: "warn", key: "z", code: "spline-x" }] });
    expect(gearValidate(S, { ...D, dB: 30, m: 2, z: 20 }).ok).toBe(false);
    expect(gearValidate(S, { ...D, dB: 30, m: 8 }).ok).toBe(false);
    expect(gearValidate(S, { ...D, dB: 30, m: 2, z: 13, part: "hub", rimD: 30 }).issues[0]).toMatchObject({ level: "error", key: "rimD" });
  });
  it("tabulka nese označení, vztažný průměr, posunutí a měření", () => {
    const rows = gearDataRows(S, { ...KINDS.spline.defaults(), dB: 30, m: 1.25, z: 22 });
    const v = (k: string) => rows.find((r) => r.key === k)?.value;
    expect(v("des")).toBe("W 30 × 1,25 × 30 × 22");
    expect([v("dB"), v("z"), v("xm"), v("da"), v("df")]).toEqual(["30,000", "22", "0,5625", "29,750", "27,125"]);
    expect(rows.map((r) => r.key)).toEqual(expect.arrayContaining(["d", "db", "sn", "Wk", "MdK", "dM"]));
  });
});
