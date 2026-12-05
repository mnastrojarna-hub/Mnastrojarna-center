/**
 * Vlna 24 r4, stopa n – SURF-39-SKRYT: tlačítko „Skrýt barvy a hřebeny“ (panel Návaznost a křivost hran) má textovou cestu
 * `analýza skrýt` (EN `analyze hide`, DE `analyse ausblenden`). Aplikace skryje překryv (obarvení hran, hřebeny) a mapu ploch
 * nechá; v CLI bez 3D okna ℹ ui.no-view (ne ✗ „jen v aplikaci“). Obraz ve 3D okně ověřuje e2e cad-w24r4-n (WebGL).
 */
import { describe, expect, it } from "vitest";
import { AGENT_COMMANDS, parseAgentText } from "../agent";
import { AGENT_CHEATSHEET } from "../agent-cheatsheet";
import { AGENT_GUIDE } from "../agent-guide";
import type { ApiCmd } from "../agent-api";
import { memoryFileSink, memoryFileSource, type EngineHost, type UiApiResult } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import type { BuildResult, CadDoc } from "../types";

const api = (line: string) => {
  const ops = parseAgentText(line).ops as { k: string; cmd?: ApiCmd }[];
  return ops.find((o) => o.k === "api")?.cmd;
};
const kernel = {
  generation: () => 1,
  build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: null, ms: 1 }) as unknown as BuildResult,
  check: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), paramErrors: [], solid: true }),
} as unknown as KernelApi;

describe("SURF-39: analýza skrýt", () => {
  it("rozbor česky, anglicky, německy; nic za příkazem", () => {
    for (const l of ["analýza skrýt", "analyza skryt", "analyze hide", "analysis hide", "analyse ausblenden", "analyse verbergen"]) expect(api(l), l).toEqual({ kind: "analyze", what: "hide" });
    expect(parseAgentText("analýza skrýt hrany").errors[0]?.message).toMatch(/^analýza skrýt: za příkazem nic nepatří/);
    // „vyp“ zůstává vypnutím všech barevných analýz
    expect(api("analýza vyp")).toEqual({ kind: "analyze", what: "off" });
  });

  it("CLI: ℹ ui.no-view, běh pokračuje; aplikace dostane příkaz a vypíše ✓", async () => {
    const cli: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 };
    const r = await runScript(new MemoryWorkspace(), "nový díl Plocha\nkvádr 10 10 10\nanalýza skrýt", cli);
    expect(r.entries.some((e) => e.code === "ui.no-view" && e.level === "note")).toBe(true);
    expect(r.entries.some((e) => e.level === "error")).toBe(false);
    const got: ApiCmd[] = [];
    const app: EngineHost = { ...cli, ui: { api: async (c: ApiCmd): Promise<UiApiResult> => (got.push(c), { log: ["✓ skryto"] }) } } as EngineHost;
    const r2 = await runScript(new MemoryWorkspace(), "nový díl Plocha\nkvádr 10 10 10\nanalyze hide", app);
    expect(got).toEqual([{ kind: "analyze", what: "hide" }]);
    expect(r2.console).toMatch(/✓ skryto/);
  });

  it("návod, tahák a nápověda CLI příkaz uvádějí (R14)", () => {
    expect(AGENT_COMMANDS.some((c) => c.cmd === "analýza skrýt" && c.en === "analyze hide" && c.de === "analyse ausblenden")).toBe(true);
    expect(AGENT_GUIDE).toMatch(/`analýza skrýt`/);
    expect(AGENT_CHEATSHEET.cs).toMatch(/`analýza skrýt`/);
    expect(AGENT_CHEATSHEET.en).toMatch(/`analyze hide`/);
    expect(AGENT_CHEATSHEET.de).toMatch(/`analyse ausblenden`/);
  });
});
