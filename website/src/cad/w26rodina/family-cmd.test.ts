import { describe, expect, it } from "vitest";
import { parseFamilyLine } from "./family-cmd";
import { formatRun } from "../engine/run-protocol";
import { runScript } from "../engine/run";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import type { BuildResult, CadDoc } from "../types";

const P = (s: string) => parseFamilyLine(s.split(" "));
describe("rodina souborů textem: rozbor cs/en/de", () => {
  it("výpis, přechod, aktualizace a automatika", () => {
    for (const s of ["rodina", "family", "familie"]) expect(P(s)).toEqual({ kind: "family", op: "show" });
    for (const s of ["rodina přejít výkres", "family go drawing", "familie gehe zeichnung"]) expect(P(s)).toEqual({ kind: "family", op: "go", to: "drawing" });
    for (const s of ["rodina přejít nahoru", "family go up", "familie gehe hoch"]) expect(P(s)).toMatchObject({ to: "up" });
    for (const s of ["rodina aktualizovat", "family update", "familie aktualisieren"]) expect(P(s)).toEqual({ kind: "family", op: "update" });
    for (const s of ["rodina automatika vypnout", "family auto off", "familie automatik aus"]) expect(P(s)).toEqual({ kind: "family", op: "auto", on: false });
  });
  it("název dílu v uvozovkách je díl, i když se jmenuje jako formát", () => {
    expect(parseFamilyLine(["rodina", "přejít", "PDF"], [false, false, true])).toEqual({ kind: "family", op: "go", name: "PDF" });
    expect(parseFamilyLine(["rodina", "přejít", "Víko 2"], [false, false, true])).toMatchObject({ name: "Víko 2" });
  });
  it("neznámé slovo je chyba s výčtem; cizí příkaz projde dál", () => {
    expect(() => P("rodina nesmysl")).toThrow(/rodina přejít/);
    expect(() => P("rodina automatika možná")).toThrow(/automatika/);
    expect(P("export step")).toBeNull();
  });
});

const doc = { id: "d", name: "Deska", units: "mm", kind: "part", features: [{ id: "b", name: "Kvádr", type: "box", position: [0, 0, 0], size: [80, 40, 10], op: "new" }] } as unknown as CadDoc;
const kernel = {
  build: async (d: CadDoc) => ({ solid: { volume: 32000, bbox: [[0, 0, 0], [80, 40, 10]] }, status: d.features.map((f) => ({ id: f.id, ok: true })), paramErrors: [], bodies: [] }) as unknown as BuildResult,
  check: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), paramErrors: [], solid: true }),
} as unknown as KernelApi;
describe("rodina souborů textem: provedení", () => {
  const run = async (text: string, ui?: EngineHost["ui"]) => {
    const host = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0, ...(ui ? { ui } : {}) } as EngineHost;
    const stale = { ...doc, outputs: [{ id: "x", format: "step", what: "model", file: "Deska.step", rev: "r·000000", at: "2026-01-01T00:00:00Z" }] } as unknown as CadDoc;
    const ws = new MemoryWorkspace();
    ws.commit(stale);
    const r = await runScript(ws, text, host);
    return `${r.console ?? ""}\n${formatRun(r, { protocol: "short" })}`;
  };
  it("výpis ukáže stav a strojovou část", async () => {
    const t = await run("rodina");
    expect(t).toMatch(/Rodina souborů: Deska/);
    expect(t).toMatch(/step=stale drawing=none pdf=none dxf=none update=1 revision=0 auto=on/);
    expect(t).toMatch(/rodina aktualizovat/);
  });
  it("aktualizace v aplikaci jde přes pruh a nic nevydává za hotové", async () => {
    const calls: string[] = [];
    const t = await run("rodina aktualizovat", { family: (op: string) => void calls.push(op) } as EngineHost["ui"]);
    expect(calls).toEqual(["update"]);
    expect(t).toMatch(/updated=0/);
  });
});
