/** SI28-02: příkazy potrubí a hydraulika od textu po závěr v protokolu – bez dílu, s trubkou z modelu a s grafem. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(async () => void (await realKernel()), 60_000);
const lines = (r: { entries: { level: string; code?: string; text: string; detail?: string }[] }) => r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}\n${e.detail ?? ""}`).join("\n");
const data = (t: string, k: string) => new RegExp(`(?:^|\\s)${k.replace(".", "\\.")}=(\\S+)`).exec(t)?.[1] ?? "";

describe("příkazy potrubí a hydraulika", { timeout: 120_000 }, () => {
  it("vyhovuje, nevyhovuje s místem a důvodem, neposouzeno; graf jako soubor", async () => {
    const r = await runReal('potrubí voda 20 průtok 50 l/min průměr 25 délka 12 koleno 3 dovoleno 0.5 bar graf', {}, new MemoryWorkspace());
    const t = lines(r);
    expect(t).not.toMatch(/✗|flow\.fail/);
    expect(data(t, "verdict")).toBe("ok");
    // v = Q/A
    expect(parseFloat(data(t, "v"))).toBeCloseTo(50 / 60_000 / (Math.PI * 0.0125 ** 2), 2);
    expect(t).toMatch(/Graf ztráty: .*\.svg/);
    const u = lines(await runReal('potrubí voda 20 průtok 50 l/min průměr 25 délka 12 úsek průměr 12 délka 6 dovoleno 0.5 bar\npotrubí voda průtok 50 průměr 25 délka 12', {}, new MemoryWorkspace()));
    expect(u).toMatch(/flow\.fail .*nejvíc ubírá úsek 2/);
    expect(u).toMatch(/NEPOSOUZENO/);
    expect(u).toMatch(/teplota nezadána/);
  });
  it("trubka z modelu: průměr, délka a ohyby", async () => {
    const t = lines(await runReal('nový díl "T"\ntrubka ohýbaná 30 26 r 90 body 0 0 0; 0 0 300; 200 0 300\npotrubí olej 46 průtok 40 trubka\nhydraulika válec 63/36 tlak 160 bar průtok 40 l/min', {}, new MemoryWorkspace()));
    expect(t).not.toMatch(/✗/);
    expect(t).toMatch(/rozměry z trubky .*26 mm, délka 461 mm, ohybů 1/);
    expect(parseFloat(data(t, "out.force"))).toBeCloseTo(49876, -1);
    expect(lines(await runReal("potrubí voda průtok 40 trubka", {}, new MemoryWorkspace()))).toMatch(/✗ .*není ohýbaná trubka/);
  });
});
