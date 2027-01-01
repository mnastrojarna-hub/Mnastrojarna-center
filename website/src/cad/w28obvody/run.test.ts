/** LT28-04: příkaz `obvod …` od textu po závěr, strojový řádek, graf a schéma v protokolu. Očekávaná čísla jsou z ručního výpočtu. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(async () => void (await realKernel()), 60_000);
const run = async (t: string) => (await runReal(t, {}, new MemoryWorkspace())).entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}\n${e.detail ?? ""}`).join("\n");
const data = (t: string, k: string) => new RegExp(`(?:^|\\s)${k.replace(".", "\\.")}=(\\S+)`).exec(t)?.[1] ?? "";
const node = (t: string, n: string) => parseFloat(new RegExp(`(?:^|,)${n}:([^,]+)`).exec(data(t, "u"))![1]);

describe("příkaz obvod", { timeout: 120_000 }, () => {
  it("dělič bez meze je neposouzený, graf a schéma se uloží", async () => {
    const t = await run("obvod U1 A 0 24 V; R1 A B 100; R2 B 0 300; schéma");
    expect(t).not.toMatch(/✗/);
    expect(node(t, "B")).toBeCloseTo(18, 6); // 24·300/400
    expect(data(t, "verdict")).toBe("open");
    expect(t).toMatch(/schéma.*\.svg/i);
    const c = await run("circuit U1 A 0 24 V; R1 A B 100; C1 B 0 100 uF; time 50 ms; chart");
    expect(node(c, "B")).toBeCloseTo(24 * (1 - Math.exp(-5)), 2); // τ = 10 ms
    expect(c).toMatch(/graf.*\.svg/i);
  });
  it("úbytek ve vedení: nevyhoví s místem a důvodem, chyba zadání řekne kde a co opravit", async () => {
    const t = await run("obvod U1 L N 230 V 50 Hz Ri 0,2; F1 L A B16; W1 A K 2x60 m 1,5 mm2 Iz 16 A; R1 K N 2 kW 230 V; dovoleno 3 %");
    // R = 0,01724·120/1,5·(1+0,00393·50) = 1,65 Ω, zátěž 26,45 Ω → asi 5,8 %
    expect(t).toMatch(/circuit\.fail .*K/);
    expect(t).toMatch(/NEVYHOVUJE/);
    const pct = parseFloat(data(t, "drop.pct"));
    expect(pct).toBeGreaterThan(5.6);
    expect(pct).toBeLessThan(6);
    expect(await run("obvod U1 A 0 24 V; R1 B C 100")).toMatch(/✗ .*cestu k nule/);
  });
});
