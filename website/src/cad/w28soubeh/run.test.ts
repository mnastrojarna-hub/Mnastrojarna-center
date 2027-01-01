/** SI28-10, SI28-14: příkaz souběh od textu po závěr – ručně spočtené případy, kontrola zadání, odmítnutá zadání. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { coupleLine, parseCoupleLine } from "./parse";

beforeAll(async () => void (await realKernel()), 60_000);
const lines = (r: { entries: { level: string; code?: string; text: string; detail?: string }[] }) => r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}\n${e.detail ?? ""}`).join("\n");
const data = (t: string, k: string) => new RegExp(`(?:^|\\s)${k.replaceAll(".", "\\.")}="?([^\\s"]+)`).exec(t)?.[1] ?? "";
const val = (t: string, k: string) => parseFloat(data(t, k));
const run = async (t: string) => {
  const s = lines(await runReal(t, {}, new MemoryWorkspace()));
  if (process.env.UKAZ) console.log(s);
  return s;
};
const ROD = 'nový díl "Sloupek"\nkvádr 10 10 60\nmateriál S235\n';
const TUBE = 'nový díl "Trubka"\nválec 20 60\ndíra 10 skrz v 0 0 60\nmateriál S355\n';

describe("příkaz souběh", { timeout: 400_000 }, () => {
  it("rozbor: části, meze, jazyky, zpátky na text, chyby", () => {
    expect(parseCoupleLine("tunel vzduch rychlost 10")).toBeNull();
    const a = parseCoupleLine("souběh tunel vzduch výška 3 km rychlost 40 m/s směr +X teplo zdroj 50 výchozí 15 dovoleno 80 pevnost podpora -Z síla +X 0 0 -100 bezpečnost 2 průhyb 0,2 mm obrázek")!;
    expect(a).toMatchObject({ flow: { way: "out", h: 3000, cmd: { speed: 40 } }, heat: { source: 50, start: 15, limit: 80 }, strength: { fixed: [["-Z"]] }, safety: 2, check: false, picture: true });
    expect(a.move).toBeCloseTo(0.2);
    expect(parseCoupleLine(coupleLine(a))).toEqual(a);
    expect(parseCoupleLine("souběh kontrola proudění voda 80 vstup 1 průtok 20 l/min výstup 2 tlak 6 bar teplo proudění horní 10 20 pevnost podpora F1")).toMatchObject({ check: true, flow: { way: "in" }, heat: { bounds: [{ kind: "conv" }] } });
    expect(parseCoupleLine("coupled windtunnel air 20 speed 40 m/s direction +X strength support -Z safety 1.5 deflection 0.2 mm")).toMatchObject({ flow: { way: "out" }, safety: 1.5 });
    expect(parseCoupleLine("kopplung windkanal luft 20 geschwindigkeit 40 m/s festigkeit lager -Z durchbiegung 0.2 mm")).toMatchObject({ flow: { way: "out" } });
    expect(parseCoupleLine("souběh tunel voda 60 rychlost 1 teplo výchozí 10 pevnost podpora -Z")!.heat).toMatchObject({ start: 10, bounds: [] });
    for (const [t, e] of [["souběh tunel vzduch rychlost 10", /držený/], ["souběh pevnost podpora -Z", /první slovo/], ["souběh tunel voda výška 3000 rychlost 1 pevnost podpora -Z", /jen vzduch/], ["souběh tunel vzduch rychlost 10 pevnost podpora -Z ohřátí 50", /z teploty tekutiny/], ["souběh tunel vzduch rychlost 10 pevnost podpora -Z bezpečnost", /chybí číslo/]] as const) expect(() => parseCoupleLine(t)).toThrow(e);
  });

  it("sloupek v hustém proudu: reakce = odpor z proudění, napětí podle M/W", async () => {
    const t = await run(`${ROD}souběh tunel tekutina hustota 1260 viskozita 1000 cP rychlost 2 m/s směr +X rychle pevnost podpora -Z průhyb 0,1 mm`);
    expect(t).not.toMatch(/✗/);
    expect(val(t, "force.err")).toBeLessThan(5);
    const F = Number(data(t, "force").split(",")[0]);
    expect(F).toBeGreaterThan(0);
    // rovnoměrné zatížení vetknutého prutu: σ = F·L/2 / (a³/6)
    const s = (F * 30) / (1000 / 6);
    expect(val(t, "vm.clear") / s).toBeGreaterThan(0.6);
    expect(val(t, "vm.clear") / s).toBeLessThan(1.3);
    expect(data(t, "check.stress")).toBe("ok");
    expect(data(t, "check.move")).toBe("ok");
    expect(data(t, "verdict")).toBe("ok");
    expect(t).toMatch(/VYHOVUJE: /);
  });

  it("olej pod tlakem v trubce: Lamé na vnitřní stěně; nízká mez nevyhoví a řekne kde", async () => {
    const t = await run(`${TUBE}souběh proudění olej 46 40 vstup 1 průtok 5 l/min výstup 2 tlak 100 bar rychle teplo výchozí 40 pevnost podpora -Z síť 2`);
    expect(t).not.toMatch(/✗/);
    // p = 10 MPa, ri = 5, ro = 10: σθ = 16,7, σr = −10 → von Mises 23,3 MPa
    expect(Math.abs(val(t, "vm.max") / 23.3 - 1)).toBeLessThan(0.12);
    // ohřátí 0: na volném konci je posunutí jen od tlaku, čela nesmí být zatížená
    expect(val(t, "u.max")).toBeLessThan(0.001);
    expect(data(t, "verdict")).toBe("ok");
    expect(t).toMatch(/vnější povrch je bez tlaku/);
    const u = await run(`${TUBE}souběh proudění olej 46 40 vstup 1 průtok 5 l/min výstup 2 tlak 100 bar rychle teplo výchozí 40 pevnost podpora -Z síť 2 Re=20`);
    expect(u).toMatch(/couple\.fail .*plocha F\d/);
    expect(u).toMatch(/NEVYHOVUJE: /);
  });

  it("sevřený prut v teplé vodě: E·α·ΔT; s posuvnou podporou bez napětí", async () => {
    const t = await run(`${ROD}souběh tunel voda 60 rychlost 0,02 m/s směr +X rychle teplo výchozí 20 pevnost podpora -Z podpora +Z`);
    expect(t).not.toMatch(/✗/);
    expect(val(t, "dT")).toBeCloseTo(40, 1);
    expect(Math.abs(val(t, "vm.clear") / (210_000 * 12e-6 * 40) - 1)).toBeLessThan(0.25);
  });

  it("zdroj tepla v dílu chlazeném vodou: teplo odejde přes dopočtený přestup, závěr i k teplotě", async () => {
    const t = await run(`${ROD}souběh tunel voda 20 rychlost 0,02 m/s směr +X rychle teplo zdroj 20 dovoleno 60 pevnost podpora -Z`);
    expect(t).not.toMatch(/✗/);
    // střední ohřátí povrchu = P / (h·A); smáčená plocha bez podpory 2 500 mm²
    const rise = 20 / (val(t, "htc") * 2500e-6);
    expect(val(t, "T.max") - 20).toBeGreaterThan(0.8 * rise);
    expect(val(t, "T.max") - 20).toBeLessThan(2 * rise);
    expect(data(t, "check.heat")).toMatch(/ok|warn|bad/);
  });

  it("kontrola zadání: úplné, nepřesné a chybné; souběh na chybném zadání skončí chybou", async () => {
    const t = await run(`${ROD}souběh kontrola tunel tekutina hustota 1260 viskozita 1000 cP rychlost 2 m/s pevnost podpora -Z průhyb 0,1 mm`);
    expect(t).toMatch(/ZADÁNÍ JE ÚPLNÉ/);
    expect(data(t, "verdict")).toBe("ok");
    const u = await run(`${ROD}souběh kontrola tunel vzduch výška 3000 m rychlost 150 m/s pevnost podpora -Z`);
    expect(u).toMatch(/couple\.input .*rychlosti zvuku/);
    expect(await run(`${ROD}souběh kontrola tunel vzduch 20 rychlost 40 m/s pevnost podpora -Z`)).toMatch(/nad mezí sítě/);
    expect(await run(`${ROD}souběh tunel vzduch 20 rychlost 150 m/s pevnost podpora -Z`)).toMatch(/✗ .*rychlosti zvuku/);
    expect(await run(`${ROD}souběh kontrola tunel tekutina hustota 1100 viskozita 5 cP rychlost 0,02 teplo výchozí 20 pevnost podpora -Z`)).toMatch(/vlastní tekutiny/);
  });

  it("rychlý vzduch nad mezí sítě: nikdy jisté VYHOVUJE", async () => {
    const t = await run(`${ROD}souběh tunel vzduch výška 3000 m rychlost 60 m/s rychle pevnost podpora -Z`);
    expect(t).not.toMatch(/✗/);
    expect(data(t, "reliable")).toBe("no");
    expect(t).toMatch(/NEOVĚŘENO/);
    expect(data(t, "verdict")).toBe("warn");
  });
});
