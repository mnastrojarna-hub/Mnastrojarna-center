/** MO28-06: rotující díly proti vzorci – celý kotouč, volný díl bez podpory, výsek disku s drážkami, nevyvážený díl. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(async () => void (await realKernel()), 60_000);
const run = async (t: string) => (await runReal(t, {}, new MemoryWorkspace())).entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}`).join("\n");
const num = (t: string, k: string) => parseFloat(new RegExp(`(?:^|\\s)${k.replace(".", "\\.")}=(\\S+)`).exec(t)?.[1] ?? "NaN");
/** kotouč s dírou: obvodové napětí u díry a posunutí obvodu */
const w = (6000 * 2 * Math.PI) / 60;
const rho = 7850e-12;
const hoop = ((rho * w * w) / 4) * (3.3 * 100 ** 2 + 0.7 * 20 ** 2);
const grow = ((rho * w * w * 100) / (4 * 210_000)) * (0.7 * 100 ** 2 + 3.3 * 20 ** 2);
const disc = `nový díl "K"\nválec 200 10\ndíra 40 skrz\nmateriál 1.0503\n`;

describe("rotující díl", { timeout: 300_000 }, () => {
  it("kotouč s dírou bez podpory: počítá se výsek, napětí i zvětšení průměru sedí se vzorcem", async () => {
    const t = await run(`${disc}pevnost otáčky 6000 osa Z`);
    expect(t).not.toMatch(/✗/);
    expect(t).toMatch(/sector=1\/\d+/);
    expect(num(t, "vm.max") / hoop).toBeGreaterThan(0.97);
    expect(num(t, "vm.max") / hoop).toBeLessThan(1.06);
    expect(num(t, "u.max") / grow).toBeGreaterThan(0.98);
    expect(num(t, "u.max") / grow).toBeLessThan(1.03);
    expect(num(t, "mass")).toBeCloseTo(2.368, 2);
  });

  it("celý kotouč ve vetknutí se spočítá (překlopený prvek u oblé stěny ho dřív zastavil)", async () => {
    const t = await run(`${disc}pevnost podpora dolní otáčky 6000 osa Z síť 5`);
    expect(t).not.toMatch(/✗/);
    expect(num(t, "vm.max")).toBeGreaterThan(5);
  });

  it("disk s drážkami: výsek podle počtu drážek; jedna díra stranou = nevyvážený díl", async () => {
    const slots = `${disc}skica XY odsazení -1: čára 92 -4 105 -4 105 4 92 4 uzavřít\nvysunout 14 odebrat\npole kruhové 12 osa Z\n`;
    const t = await run(`${slots}pevnost otáčky 6000 osa Z`);
    expect(t).not.toMatch(/✗/);
    expect(t).toMatch(/sector=1\/(4|6|8|12|24) /);
    const V = /V=/.test(t) ? 0 : num(t, "mass");
    expect(V).toBeLessThan(2.368);
    const bad = await run(`${disc}díra 20 skrz na 60 0\npevnost otáčky 6000 osa Z`);
    expect(bad).toMatch(/vyvážený/);
  });

  it("vyvážený díl bez zrcadlení: počítá se celý a pohyb dílu jako celku se odečte", async () => {
    const t = await run(`nový díl "V"\nkvádr 200 20 10 střed\nmateriál 1.0503\npevnost otáčky 3000 osa Z síť 5`);
    expect(t).not.toMatch(/✗/);
    // tyč: napětí uprostřed ρω²L²/8 (L = 200), prodloužení každé půlky ρω²L³/(24 E)
    const o = (3000 * 2 * Math.PI) / 60;
    expect(num(t, "vm.max") / ((rho * o * o * 200 ** 2) / 8)).toBeCloseTo(1, 1);
    expect(num(t, "u.max") / ((rho * o * o * 200 ** 3) / 24 / 210_000)).toBeCloseTo(1, 1);
  });

  it("tah lopatek: kotouč tažený po obvodě sedí se vzorcem; drážky stačí zadat jednou, počet se hlídá", async () => {
    const o = (6000 * 2 * Math.PI) / 60;
    const F = 12 * 0.1 * 0.12 * o * o;
    const q = F / (2 * Math.PI * 100 * 10);
    const outer = /F(\d+)/.exec((await run(`${disc}měřit plocha vše`)).split("\n").find((l) => /200/.test(l) && /F\d+/.test(l)) ?? "")?.[1];
    const t = await run(`${disc}pevnost otáčky 6000 osa Z lopatky F${outer} 12 ks 0,1 kg poloměr 120 mm`);
    expect(t).not.toMatch(/✗/);
    expect(num(t, "vm.max") / (hoop + (2 * q * 100 ** 2) / (100 ** 2 - 20 ** 2))).toBeGreaterThan(0.97);
    expect(num(t, "vm.max") / (hoop + (2 * q * 100 ** 2) / (100 ** 2 - 20 ** 2))).toBeLessThan(1.06);
    await expect(run(`${disc}pevnost lopatky F1 12 0,1 120`)).resolves.toMatch(/přidejte otáčky/);
  });

  it("tah lopatek v T drážkách tlačí na ramena drážek: totéž co ručně zadaný tlak na všechna ramena; stačí plocha jedné drážky", async () => {
    const o = (6000 * 2 * Math.PI) / 60;
    const slots = `${disc}skica XY odsazení -1: čára 84 -6 90 -6 90 -3 105 -3 105 3 90 3 90 6 84 6 uzavřít\nvysunout 14 odebrat\npole kruhové 12 osa Z\n`;
    // ramena: roviny 3 × 10 mm
    const list = (await run(`${slots}měřit plocha vše`)).split("\n").filter((l) => /type=plane area=30mm2/.test(l) && Math.abs(Math.hypot(...(/center=([-\d.]+),([-\d.]+)/.exec(l) ?? []).slice(1).map(Number)) - Math.hypot(90, 4.5)) < 0.05);
    const all = list.map((l) => /F\d+/.exec(l)![0]);
    expect(all).toHaveLength(24);
    const pull = await run(`${slots}pevnost otáčky 6000 osa Z lopatky ${all[0]} 12 0,1 120 síť 4`);
    const push = await run(`${slots}pevnost otáčky 6000 osa Z tlak ${all.join(";")} ${(0.1 * 0.12 * o * o) / 60} síť 4`);
    expect(pull + push).not.toMatch(/✗/);
    for (const k of ["vm.max", "u.max", "u.radial"]) expect(num(pull, k) / num(push, k), k).toBeCloseTo(1, 2);
    expect(num(pull, "u.radial")).toBeGreaterThan(grow);
    expect(await run(`${slots}pevnost otáčky 6000 osa Z lopatky ${all[0]} 11 0,1 120`)).toMatch(/počet lopatek nesedí/);
  });
});
