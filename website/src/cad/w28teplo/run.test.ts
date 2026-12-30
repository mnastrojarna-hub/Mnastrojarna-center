/** SI28-03: příkaz `teplo` od textu po čísla a závěr v protokolu. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { heatLine, parseHeatLine } from "./parse";

beforeAll(async () => void (await realKernel()), 60_000);
const lines = (r: { entries: { level: string; code?: string; text: string; detail?: string }[] }) => r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}\n${e.detail ?? ""}`).join("\n");
const data = (t: string, k: string) => new RegExp(`(?:^|\\s)${k.replaceAll(".", "\\.")}=(\\S+)`).exec(t)?.[1] ?? "";
const BAR = 'nový díl "Tyč"\nkvádr 100 10 10\nmateriál S355\n';
const run = async (t: string) => lines(await runReal(BAR + t, {}, new MemoryWorkspace()));

describe("příkaz teplo", { timeout: 180_000 }, () => {
  it("rozbor: jednotky, ostatní plochy, čas, chyby se zápisem; cs/en/de", () => {
    expect(parseHeatLine("měřit těleso")).toBeNull();
    expect(parseHeatLine("teplo teplota F1 100 °C tok F3;F5 5 kW/m2 výkon -X 0,2 kW proudění ostatní 10 W/m2K 20 čas 10 min výchozí 15 dovoleno 120 lambda=45 síť 5 graf obrázek")).toEqual({
      bounds: [{ kind: "temp", rule: ["F1"], t: 100 }, { kind: "flux", rule: ["F3;F5"], q: 5000 }, { kind: "power", rule: ["-X"], p: 200 }, { kind: "conv", rule: ["ostatní"], h: 10, t: 20 }],
      given: { lambda: 45 }, picture: true, chart: true, time: 600, start: 15, limit: 120, size: 5,
    });
    expect(parseHeatLine("heat temperature F1 100 convection rest 10 20 time 5 min allowed 80 strength support -X picture")).toMatchObject({ time: 300, limit: 80, picture: true, stress: { free: false, cmd: { fixed: [["-X"]] } } });
    expect(parseHeatLine("wärme leistung F2 200 konvektion rest 10 20 zeit 1 h festigkeit frei")).toMatchObject({ time: 3600, stress: { free: true } });
    expect(() => parseHeatLine("teplo proudění +X 10")).toThrow(/teplotu okolí/);
    expect(() => parseHeatLine("teplo čas 60")).toThrow(/ohřívá nebo chladí/);
    expect(() => parseHeatLine("teplo teplota 100")).toThrow(/chybí plochy/);
    expect(() => parseHeatLine("teplo teplota F1 100 graf")).toThrow(/doplňte čas/);
    expect(() => parseHeatLine("teplo teplota F1 100 pevnost podpora -X ohřátí 50")).toThrow(/bere z výpočtu tepla/);
    for (const t of ["teplo teplota F1 100 proudění ostatní 10 20 čas 600 výchozí 15 dovoleno 120 lambda=45 síť 5 graf pevnost podpora -X", "teplo výkon F2 200 tok F3;F5 5000 proudění horní 25 20 zdroj 5 pevnost volný"]) expect(heatLine(parseHeatLine(t)!)).toBe(t);
  });

  it("tyč: tok λAΔT/L, závěr vyhovuje a nevyhovuje s místem", async () => {
    const t = await run("teplo teplota -X 100 teplota +X 20 dovoleno 120\nteplo teplota -X 100 proudění ostatní 10 20 dovoleno 80 obrázek");
    expect(t).not.toMatch(/✗/);
    expect(parseFloat(data(t, "heat.in"))).toBeCloseTo((50 * 1e-4 * 80) / 0.1, 3);
    expect(data(t, "verdict")).toBe("ok");
    expect(t).toMatch(/plochy bez podmínky \(4\) se berou jako dokonale izolované/);
    expect(t).toMatch(/heat\.fail .*100 °C je nad dovolenými 80 °C – plocha F\d/);
    expect(t).toMatch(/Obrázek teploty: .*\.png/);
  });

  it("ohřev v čase: energie, čas překročení meze, ustálení; graf", async () => {
    // 100 W do 78,5 g oceli: 100·60/(0,0785·470) = 162,6 K
    const t = await run("teplo zdroj 100 čas 60 dovoleno 100 graf");
    expect(parseFloat(data(t, "T.mean"))).toBeCloseTo(20 + (100 * 60) / (0.0785 * 470), 0);
    expect(t).toMatch(/překročí se po 29[.,]?\d* s/);
    expect(t).toMatch(/výchozí teplota nezadána, počítá se 20 °C/);
    expect(t).toMatch(/Graf teploty v čase: .*\.svg/);
    const u = await run("teplo proudění ostatní 25 20 čas 2 h výchozí 300 dovoleno 60");
    expect(u).toMatch(/díl vychladne pod dovolených 60 °C za/);
  });

  it("tepelné napětí a roztažení; ustálený stav bez odvodu tepla; neznámá vodivost", async () => {
    const t = await run("teplo teplota -X 120 teplota +X 120 pevnost volný\nteplo teplota -X 220 teplota +X 220 pevnost podpora -X podpora +X");
    expect(t).not.toMatch(/✗/);
    expect(data(t, "grow").split(",").map(Number)[0]).toBeCloseTo(12e-6 * 100 * 100, 4);
    expect(t).toMatch(/díl se volně roztáhne/);
    expect(t).toMatch(/heat\.fail .*díl nevydrží/); // EαΔT = 504 MPa > 355
    expect(await run("teplo zdroj 10")).toMatch(/✗ .*nemá kudy odejít/);
    expect(await run("materiál 1.2363\nteplo teplota -X 100 teplota +X 20")).toMatch(/✗ .*lambda=/);
    expect(await run("teplo teplota -X 100 teplota -X 20")).toMatch(/✗ .*dvakrát/);
  });
});
