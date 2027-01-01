/**
 * Let nakresleného draku (LT28-08 → LT28-09): letadlo ze zváženého modelu a tabulky z vírové mříže. Vlastní kmity se porovnávají
 * s výpočtem napsaným jen tady: pohybové rovnice přímo nad `coefAt` (čtení tabulky v modulu součinitelů), jiné osy, jiná derivace
 * a kořeny z determinantu – s letem má společná jen čísla v tabulce.
 */
import { describe, expect, it } from "vitest";
import { aeroTable, coefAt, defaults, isa, type AeroTable } from "../w28drak/aero";
import { parseCraft } from "../w28drak/parse";
import { resolveFlight, withoutFuel, type Drawn } from "./craft";
import { isa as isaLet } from "./atmos";
import { AeroForce, AeroTable as AeroTable6 } from "./force";
import { joinAero, type AeroSource } from "./join";
import { parseFlightLine } from "./parse";
import { loadAt, RAD } from "./plane";
import { runFlight } from "./run";
import { solveFlight } from "./result";
import { viewFlight } from "./view";

/** zvážený ukázkový drak ze sestaveného CLI */
const DRAWN: Drawn = { text: "ukázka", w: { total: 200075.6, model: 45175.6, given: 154900, cog: [27708.6, 0, -734.6], I: [9492729, 7687568, 16109960, 0, 831249, 0], bad: [] } };
const go = (line: string) => resolveFlight(parseFlightLine(line)!, DRAWN);
const H = 3000;
const M0 = 0.45;
const V0 = M0 * isa(H).a;

type Cx = [number, number];
const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: Cx, b: Cx): Cx => ((d) => [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d] as Cx)(b[0] ** 2 + b[1] ** 2);
/** determinant komplexní matice A − λ·E */
function det(A: number[][], E: number[][], l: Cx): Cx {
  const m = A.map((r, i) => r.map((v, j): Cx => [v - l[0] * E[i][j], -l[1] * E[i][j]]));
  let d: Cx = [1, 0];
  for (let k = 0; k < m.length; k++) {
    let p = k;
    for (let i = k; i < m.length; i++) if (Math.hypot(...m[i][k]) > Math.hypot(...m[p][k])) p = i;
    if (p !== k) ([m[p], m[k]] = [m[k], m[p]]), (d = [-d[0], -d[1]]);
    d = mul(d, m[k][k]);
    for (let i = k + 1; i < m.length; i++) {
      const f = div(m[i][k], m[k][k]);
      for (let j = k; j < m.length; j++) m[i][j] = [m[i][j][0] - mul(f, m[k][j])[0], m[i][j][1] - mul(f, m[k][j])[1]];
    }
  }
  return d;
}
/** kořen determinantu sečnou od odhadu */
function rootNear(A: number[][], E: number[][], g: Cx): Cx {
  let [a, b]: [Cx, Cx] = [[g[0] * 1.02 + 1e-4, g[1] * 1.02], g];
  let [fa, fb] = [det(A, E, a), det(A, E, b)];
  for (let i = 0; i < 60; i++) {
    const s = div(mul(fb, [b[0] - a[0], b[1] - a[1]]), [fb[0] - fa[0], fb[1] - fa[1]]);
    if (!Number.isFinite(s[0])) break;
    [a, fa] = [b, fb];
    b = [b[0] - s[0], b[1] - s[1]];
    fb = det(A, E, b);
    if (Math.hypot(...s) < 1e-12) break;
  }
  return b;
}
function tables(): AeroTable[] {
  const c = parseCraft("ukázka");
  return [0.3, 0.45, 0.6].map((mach) => aeroTable(c, { ...defaults(), alphas: [1, 2, 3, 4, 5, 6], mach, h: H, ref: DRAWN.w.cog as [number, number, number] }).table);
}
/** zrychlení v osách proudu a rotace přímo z tabulky; x = V, α, q, θ, h, β, p, r, φ */
function motion(ts: AeroTable[], x: number[], de: number, T: number, zT: number): number[] {
  const [V, al, q, th, h, be, p, r, ph] = x;
  const air = isa(h);
  const mach = V / air.a;
  const k = mach < ts[1].mach ? 0 : 1;
  const u = (mach - ts[k].mach) / (ts[k + 1].mach - ts[k].mach);
  const { S, b, c } = ts[0];
  const at = (t: AeroTable) => coefAt(t, { alpha: al / RAD, beta: be / RAD, p: (p * b) / (2 * V), q: (q * c) / (2 * V), r: (r * b) / (2 * V), defl: { "Výškové kormidlo": de / RAD } });
  const [A, B] = [at(ts[k]), at(ts[k + 1])];
  const C = (n: "CL" | "CD" | "CY" | "Cl" | "Cm" | "Cn") => A[n] + u * (B[n] - A[n]);
  const Q = 0.5 * air.rho * V * V * S;
  const m = DRAWN.w.total;
  const [Ix, Iy, Iz, , Ixz] = DRAWN.w.I;
  const g = 9.80665;
  const gam = th - al;
  const [L, D, Y] = [Q * C("CL"), Q * C("CD"), Q * C("CY")];
  const [l, M, n] = [Q * b * C("Cl"), Q * c * C("Cm") + T * zT, Q * b * C("Cn")];
  // tabulka má x dozadu a z nahoru, deviační moment ∫xz dm je v obou osách stejný
  const [a1, a2] = [l + Ixz * p * q - (Iz - Iy) * q * r, n - Ixz * q * r - (Iy - Ix) * p * q];
  const J = Ix * Iz - Ixz * Ixz;
  return [
    (T * Math.cos(al) - D) / m - g * Math.sin(gam),
    q - (L + T * Math.sin(al)) / (m * V) + (g / V) * Math.cos(gam),
    M / Iy,
    q,
    V * Math.sin(gam),
    Y / (m * V) + p * Math.sin(al) - r * Math.cos(al) + (g / V) * Math.cos(th) * ph - (T * Math.cos(al) * be) / (m * V),
    (Iz * a1 + Ixz * a2) / J,
    (Ix * a2 + Ixz * a1) / J,
    p + r * Math.tan(th),
  ];
}

describe("let nakresleného draku", { timeout: 120_000 }, () => {
  it("palivo vyjmuté z celku a znovu přidané dá změřenou hmotnost, těžiště i setrvačnost", () => {
    const tanks = [{ at: [27.5, 8, -0.8] as [number, number, number], kg: 30_000 }, { at: [27.5, -8, -0.8] as [number, number, number], kg: 30_000 }];
    const mass = withoutFuel(DRAWN.w, tanks);
    const back = loadAt({ name: "", mass, tanks, aero: null as never, ctrls: {}, engines: [], gear: [] }, 0);
    expect(back.m).toBeCloseTo(DRAWN.w.total, 6);
    back.cog.forEach((v, i) => expect(v).toBeCloseTo(DRAWN.w.cog[i] / 1000, 9));
    back.I.forEach((v, i) => expect(Math.abs(v - DRAWN.w.I[i])).toBeLessThan(1e-3));
  });
  it("vyvážení a vlastní kmity souhlasí s nezávislým výpočtem z téže tabulky", () => {
    const cmd = go(`let drak; výška ${H} m; rychlost ${V0} m/s`);
    const r = solveFlight(cmd);
    const ts = tables();
    const zT = -(-3.3 - DRAWN.w.cog[2] / 1000);
    // vyvážení: α, výškovka, tah
    let x = [3 * RAD, 0, 2e5];
    const f = (v: number[]) => ((d) => [d[0], d[1], d[2]])(motion(ts, [V0, v[0], 0, v[0], H, 0, 0, 0, 0], v[1], v[2], zT));
    for (let it = 0; it < 30; it++) {
      const y = f(x);
      const J = [1e-6, 1e-6, 1].map((h, j) => f(x.map((v, i) => (i === j ? v + h : v))).map((v, i) => (v - y[i]) / h));
      const D = (a: number[], b: number[], c: number[]) => a[0] * (b[1] * c[2] - b[2] * c[1]) - b[0] * (a[1] * c[2] - a[2] * c[1]) + c[0] * (a[1] * b[2] - a[2] * b[1]);
      const d = D(J[0], J[1], J[2]);
      x = [x[0] - D(y, J[1], J[2]) / d, x[1] - D(J[0], y, J[2]) / d, x[2] - D(J[0], J[1], y) / d];
    }
    const near = (a: number, b: number, tol: number, what: string) => expect(Math.abs(a / b - 1), `${what}: ${a} / ${b}`).toBeLessThan(tol);
    expect(Math.abs(r.trim!.alpha - x[0]) / RAD).toBeLessThan(0.02);
    expect(Math.abs(r.trim!.u.e - x[1]) / RAD).toBeLessThan(0.05);
    near(r.trim!.tell.T, x[2], 0.01, "tah");
    const x0 = [V0, x[0], 0, x[0], H, 0, 0, 0, 0];
    const step = [1e-2, 1e-5, 1e-5, 1e-5, 1, 1e-5, 1e-5, 1e-5, 1e-5];
    const A = x0.map(() => x0.map(() => 0));
    step.forEach((h, j) => {
      const [u, d] = [1, -1].map((s) => motion(ts, x0.map((v, i) => (i === j ? v + s * h : v)), x[1], x[2], zT));
      u.forEach((v, i) => (A[i][j] = (v - d[i]) / (2 * h)));
    });
    // zpoždění srázu: α̇ na pravé straně rovnic pro α a q
    const E = x0.map((_, i) => x0.map((__, j) => (i === j ? 1 : 0)));
    const q = 0.5 * isa(H).rho * V0 * V0 * ts[1].S;
    const lag = ts[1].lag!;
    E[1][1] += (q * lag.CLad * ts[1].c) / (2 * V0) / (DRAWN.w.total * V0);
    E[2][1] -= (q * ts[1].c * lag.Cmad * ts[1].c) / (2 * V0) / DRAWN.w.I[1];
    const all = r.modes.map((m) => ({ name: m.name, let: [m.l.re, m.l.im] as Cx, own: rootNear(A, E, [m.l.re, m.l.im]) }));
    const by = (n: string) => all.find((m) => m.name === n)!;
    for (const [n, tol] of [["short", 0.01], ["dutch", 0.01], ["roll", 0.01], ["phugoid", 0.03]] as const) {
      const m = by(n);
      const size = Math.hypot(...m.own);
      expect(Math.hypot(m.let[0] - m.own[0], m.let[1] - m.own[1]) / size, `${n}: ${m.let} / ${m.own}`).toBeLessThan(tol);
    }
    expect(Math.abs(by("spiral").let[0] - by("spiral").own[0])).toBeLessThan(3e-4);
  });
  it("příčné momenty sedí s tabulkou i mimo úhel, ve kterém vznikla, a zpoždění srázu se měří na natočeném ocasu", () => {
    const ts = tables();
    const { aero } = joinAero([ts[1]] as unknown as AeroSource[]);
    const f = new AeroForce(new AeroTable6(aero));
    const air = isaLet(H);
    for (const alpha of [1.5, 3, 4.7]) {
      const [a, b] = [alpha * RAD, 2 * RAD];
      const [p, r] = [0.01, -0.01];
      f.run(air, V0 * Math.cos(a) * Math.cos(b), V0 * Math.sin(b), V0 * Math.sin(a) * Math.cos(b), (p * 2 * V0) / aero.b, 0, (r * 2 * V0) / aero.b, { e: 0, a: -3 * RAD, r: RAD, f: 0, s: 0, gear: 0 });
      const want = coefAt(ts[1], { alpha, beta: 2, p, q: 0, r, defl: { Křidélko: 3, "Směrové kormidlo": 1 } });
      const Q = 0.5 * air.rho * V0 * V0 * aero.S * aero.b;
      expect(Math.abs(f.M[0] / Q / want.Cl - 1)).toBeLessThan(0.001);
      expect(Math.abs(f.M[2] / Q - want.Cn)).toBeLessThan(1e-6);
    }
    // dε/dα jinak: o kolik se musí ocas natočit proti změně náběhu, aby se jeho vztlak nezměnil
    const c = parseCraft("ukázka");
    const tail = (alpha: number, turn: number) => {
      const q = { ...c, body: undefined, surfs: c.surfs.map((s) => (s.kind === "htail" ? { ...s, twist: s.twist + turn } : s)) };
      const t = aeroTable(q, { ...defaults(), mach: M0, h: H, alpha, alphas: [alpha, alpha + 1] }).table;
      return t.loads.filter((l) => l.surf === "htail").reduce((v, l) => v + l.f[2], 0);
    };
    const [z0, z1, z2] = [tail(2, 0), tail(3, 0), tail(2, 1)];
    const eps = 1 - (z1 - z0) / (z2 - z0);
    expect(Math.abs(ts[1].lag!.eps - eps), `${ts[1].lag!.eps} / ${eps}`).toBeLessThan(0.03);
  });
  it("celý let: zatáčka sedí s kružnicí, po výpadku motoru letadlo zatáčí k němu a autopilot ho udrží", () => {
    const turn = solveFlight(go("let drak; výška 3 km; rychlost 150 m/s; náklon 25°; čas 30 s"));
    expect(turn.doubts).toEqual([]);
    const t = turn.trim!;
    expect(Math.abs(t.turn / ((9.80665 * Math.tan(25 * RAD)) / t.V) - 1)).toBeLessThan(0.02);
    const psi = turn.traces.find((x) => x.key === "psi")!;
    expect(Math.abs((psi.end - psi.start) / (t.turn * 30) - 1)).toBeLessThan(0.02);
    const out = solveFlight(go("let drak; výška 3 km; rychlost 150 m/s; výpadek motor 1 v 2 s; čas 20 s"));
    expect(out.traces.find((x) => x.key === "psi")!.end).toBeLessThan(0);
    const held = solveFlight(go("let drak; výška 3 km; rychlost 150 m/s; autopilot; tlumič vybočení; výpadek motor 1 v 5 s; směrovka skok -4° v 6 s; čas 60 s"));
    expect(Math.abs(held.traces.find((x) => x.key === "h")!.end - 3000)).toBeLessThan(15);
    expect(Math.abs(held.traces.find((x) => x.key === "psi")!.end)).toBeLessThan(5 * RAD);
  });
  it("mimo ověřený rozsah je výsledek jen orientační", () => {
    const no = (line: string, why: RegExp) => {
      const r = runFlight(go(line));
      expect(r.kv, line).toContain("reliable=no");
      expect(r.verdict.state).not.toBe("ok");
      expect(r.r.doubts.join("; ")).toMatch(why);
    };
    expect(runFlight(go("let drak; výška 3 km; rychlost 150 m/s")).kv).toContain("reliable=yes");
    expect(() => runFlight(go("let drak; výška 3 km; rychlost 110 m/s"))).toThrow(/nejde vyvážit/);
    no("let drak; výška 3 km; rychlost 150 m/s; poryv svislý 15 m/s; čas 10 s", /úhel náběhu byl o .* za mezí/);
    no("let drak; výška 6 km; rychlost M 0.72", /nad odhadem kritického/);
    no("let drak; výška 3 km; rychlost 130 m/s; klapky 20°", /výchylka 20° je nad 15°/);
    const land = runFlight(go("let drak; přistání; klapky 30°; palivo 10 t"));
    expect(land.kv).toContain("reliable=no");
    expect(land.r.flight!.events.map((e) => e.what)).toEqual(["touch", "stop"]);
  });
  it("u každého údaje je napsané, odkud je; zadaný tah nahradí odhad na nakreslených místech", () => {
    const how = (line: string) => Object.fromEntries(go(line).job.plane.from!.map((s) => [s.key, s.how]));
    expect(how("let drak")).toEqual({ mass: "model", inertia: "model", fuel: "given", wing: "model", coef: "calc", drag: "estimate", controls: "model", engine: "estimate", legs: "estimate" });
    const own = go("let drak; motor 300 kN; součinitele Clb -0.3; rychlost 150 m/s");
    expect(own.job.plane.from!.find((s) => s.key === "engine")!.how).toBe("given");
    expect(own.job.plane.engines.map((e) => [e.T0, e.at[1]])).toEqual([[300_000, -9.6], [300_000, 9.6]]);
    expect(own.job.plane.aero.sets[0].tab!.c.Clb).toBeUndefined();
    const r = runFlight(go("let drak; rychlost 150 m/s"));
    expect(r.kv).toContain("src.mass=model");
    expect(r.kv).toContain("src.engine=estimate");
    expect(r.lines.join("\n")).toMatch(/Motory – odhad: .*368 kN/);
    const v = viewFlight({ cmd: parseFlightLine("let drak; rychlost 150 m/s")!, drawn: DRAWN, lang: "cs", width: 400 });
    expect(v.verdict.text).toBe(r.verdict.text);
    expect(v.more!.find((m) => m.title === "Odkud jsou údaje")!.rows).toHaveLength(9);
    expect(() => runFlight(parseFlightLine("let drak")!)).toThrow(/otevři sestavu draku/);
    expect(() => parseFlightLine("let ukázka; drak")).toThrow(/najednou/);
  });
});
