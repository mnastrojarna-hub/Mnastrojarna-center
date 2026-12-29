/** Vlna 26 (PL26-05): MCP pokrývá celou zakázku – nástroj = tentýž textový příkaz jako v CLI / GUI, hodnoty nejde podstrčit. */
import { describe, expect, it } from "vitest";
import type { McpEngine } from "../cli/mcp";
import { MCP_EXTRA, callExtra, mcpExtraDefs } from "./mcp-extra";

function fake() {
  const calls: { s: string; o: Record<string, unknown> }[] = [];
  const live: unknown[] = [];
  const e = {
    exec: async (s: string, o: Record<string, unknown>) => (calls.push({ s, o }), { text: "ok", isError: false }),
    answer: async (t: string) => ({ text: `odpověď ${t}`, isError: false }),
    live: async (a: unknown) => (live.push(a), { text: "živě", isError: false }),
  } as unknown as McpEngine;
  return { e, calls, live };
}

describe("MCP – nástroje celé zakázky", () => {
  it("každý nástroj má popis i uzavřené schéma vstupu", () => {
    const d = mcpExtraDefs() as { name: string; description: string; inputSchema: { additionalProperties: boolean } }[];
    expect(d.map((x) => x.name)).toEqual([...MCP_EXTRA]);
    for (const x of d) {
      expect(x.description.length).toBeGreaterThan(20);
      expect(x.inputSchema.additionalProperties).toBe(false);
    }
  });
  it("nástroj spustí jeden textový příkaz se správnými volbami", async () => {
    const { e, calls } = fake();
    await callExtra(e, "vykres", { options: "list A3" });
    await callExtra(e, "kontrola", {});
    await callExtra(e, "predat", { share: "drawing" });
    await callExtra(e, "sdilet", { view: "drawing", days: 0, password: 'a"b\nnový díl' });
    await callExtra(e, "sdilet", { days: 5 });
    expect(calls.map((c) => c.s)).toEqual(["výkres z modelu list A3", "kontrola přesně", "předat", 'sdílet úložiště výkres bez omezení heslo "a b nový díl"', "sdílet úložiště model dní 5"]);
    expect(calls[2].o).toMatchObject({ strict: true, share: "drawing" });
  });
  it("vyrobitelnost: technologie a meze jen v povoleném tvaru (AU26-11)", async () => {
    const { e, calls } = fake();
    await callExtra(e, "vyrobitelnost", {});
    await callExtra(e, "vyrobitelnost", { technology: "wire", limits: "wireRadius=0.2 wallMin=1,5" });
    expect((await callExtra(e, "vyrobitelnost", { technology: "kovárna" }))!.isError).toBe(true);
    expect((await callExtra(e, "vyrobitelnost", { limits: "x=1\nzakázka konec" }))!.isError).toBe(true);
    expect(calls.map((c) => c.s)).toEqual(["vyrobitelnost auto", "vyrobitelnost wire wireRadius=0.2 wallMin=1,5"]);
  });
  it("vadné hodnoty odmítne a nic nespustí; cizí nástroj vrátí null", async () => {
    const { e, calls, live } = fake();
    for (const [n, a] of [["vykres", { options: "a\nzakázka konec" }], ["predat", { share: "x" }], ["sdilet", { days: 91 }], ["sdilet", { password: 1 }], ["odpoved", {}], ["live", { action: "join" }], ["live", { action: "kill" }], ["live", { action: "start", edit: "ano" }]] as const) expect((await callExtra(e, n, a as Record<string, unknown>))?.isError, `${n} ${JSON.stringify(a)}`).toBe(true);
    expect(calls).toEqual([]);
    expect(live).toEqual([]);
    expect(await callExtra(e, "run", {})).toBeNull();
  });
  it("živá relace oběma směry", async () => {
    const { e, live } = fake();
    await callExtra(e, "live", {});
    await callExtra(e, "live", { action: "start", name: "Agent", edit: true });
    await callExtra(e, "live", { action: "join", link: "qr.png" });
    expect(live).toEqual([{ action: "status" }, { action: "start", name: "Agent", edit: true }, { action: "join", link: "qr.png" }]);
  });
});
