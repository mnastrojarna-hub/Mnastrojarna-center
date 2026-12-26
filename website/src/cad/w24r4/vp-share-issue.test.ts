/**
 * Vlna 24 kolo 4, stopa vp – se skutečným jádrem (cesta textem = CLI / HTTP / konzole):
 *  - OPP2-15 (R20): `odkaz ověřit` po změně materiálu (údaj mimo geometrii a výkres) hlásí ⚠ share.stale stejně jako `odkaz`,
 *    ne ✓ „odkaz se otevře“. Odkaz je dlouhý (`sdílet odkazem`) – bez úložiště a bez sítě.
 *  - OPP2-11 (R15d / R21): `výkres vydat zrušit` po změně modelu nesmaže stopu – list s písmenem rev. A a jiným obsahem je
 *    ⚠ drawing.stale a výstup PRACOVNÍ; `výkres vydat` (bez písmene → B) vrátí HOTOVO.
 * Neutrální geometrie (deska s dírou).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { shareChanges, shareSnap } from "../share-stale";
import { emptyDoc } from "../types";
import { issueSheet, withdrawIssue, withdrawnTrace, modelId } from "../doc-outputs";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("OPP2-15 – snímek odkazu: údaje dokumentu mimo geometrii", () => {
  it("odkaz z cizího běhu (dokument prošel JSON): změna materiálu / vlastností = změna, beze změny = shoda", () => {
    const d = { ...emptyDoc("Deska H"), material: "S235JR" };
    const inLink = JSON.parse(JSON.stringify(d)) as typeof d;
    const snap = shareSnap(inLink);
    expect(shareChanges(snap, d, { loose: true })).toEqual([]);
    expect(shareChanges(snap, { ...d, material: "C45" }, { loose: true }).join(" ")).toMatch(/materiál/);
    expect(shareChanges(snap, { ...d, props: { number: "V-1" } }, { loose: true }).length).toBe(1);
    // značka původu (načteno / agent) obsah nemění
    expect(shareChanges(snap, { ...d, materialBy: "loaded" }, { loose: true })).toEqual([]);
    // starší snímek bez `meta` (uložený dřív v prohlížeči): beze změny chování
    const { meta: _m, ...old } = snap;
    void _m;
    expect(shareChanges(old, { ...d, material: "C45" }, { loose: true })).toEqual([]);
  });
});

describe("OPP2-11 – zrušené vydání nechá stopu", () => {
  it("čisté funkce: stopa jen při stejném písmenu a jiném modelu; další písmeno; vydání stopu smaže", () => {
    const d: ReturnType<typeof emptyDoc> = { ...emptyDoc("Deska"), drawings: [{ id: "s1", name: "List 1", options: {}, meta: {}, annotations: [] }] };
    const r = issueSheet(d, d.drawings![0], { rev: "A", at: "2026-12-04T10:00:00Z" });
    const w = withdrawIssue(r.sheet);
    expect(w.issued).toBeUndefined();
    expect(w.withdrawn?.rev).toBe("A");
    // tentýž model → stopa nic nehlásí
    expect(withdrawnTrace(w, modelId(d))).toBeNull();
    const changed = { ...d, material: "C45", drawings: [w] };
    expect(withdrawnTrace(w, modelId(changed))?.rev).toBe("A");
    const b = issueSheet(changed, w);
    expect(b.rev).toBe("B");
    expect(b.sheet.withdrawn).toBeUndefined();
    // opětovné vydání téhož písmene po změně = stejné písmeno, jiný obsah → odmítnuto (R4O1-7, kolo 6)
    expect(() => issueSheet(changed, w, { rev: "A" })).toThrow(/výkres vydat B/);
  });
});

describe("OPP2-15 / OPP2-11 se skutečným jádrem", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

  it("odkaz ověřit po změně materiálu = ⚠ share.stale (jako odkaz), před změnou ✓", async () => {
    const lines = ['nový díl "Deska H"', "kvádr 100 60 10", "díra 10 skrz v 50 30", "materiál S235JR", "sdílet odkazem", "odkaz ověřit", "materiál C45", "odkaz ověřit", "odkaz"];
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), hostOf());
    const codes = (line: number) => r.entries.filter((e) => e.line === line || e.lines?.includes(line)).map((e) => e.code);
    expect(codes(6), JSON.stringify(r.entries.filter((e) => e.line === 6))).not.toContain("share.stale");
    expect(codes(6)).not.toContain("share.link-broken");
    expect(codes(8), JSON.stringify(r.entries.filter((e) => e.line === 8))).toContain("share.stale");
    expect(codes(9)).toContain("share.stale");
  }, 240_000);

  it("výkres vydat zrušit po změně modelu: ⚠ drawing.stale, export PRACOVNÍ; výkres vydat → rev. B, HOTOVO", async () => {
    const lines = [
      'nový díl "Deska E"',
      "kvádr 100 60 10",
      "díra 10 skrz v 50 30",
      "výkres A3 na šířku pohledy přední,horní",
      "výkres dokótovat",
      "výkres vydat A",
      'upravit "Díra 1" diameter=12',
      "výkres přepočítat",
      "výkres vydat zrušit", // L9
      "výkres stav", // L10
      "výkres export pdf", // L11
      "výkres vydat", // L12 → B
      "výkres export pdf", // L13
    ];
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), hostOf());
    const at = (line: number) => r.entries.filter((e) => e.line === line || e.lines?.includes(line));
    const codes = (line: number) => at(line).map((e) => e.code);
    expect(codes(9), JSON.stringify(at(9))).toContain("drawing.stale");
    expect(codes(10)).toContain("drawing.stale");
    expect(codes(11), JSON.stringify(at(11))).toContain("drawing.output-working");
    expect(codes(11)).not.toContain("drawing.output-ready");
    expect(JSON.stringify(at(11))).toMatch(/rev\. A/);
    expect(JSON.stringify(at(12))).toMatch(/rev\. B/);
    expect(codes(13), JSON.stringify(at(13))).toContain("drawing.output-ready");
    expect(codes(13)).not.toContain("drawing.output-working");
  }, 240_000);
});
