/**
 * Vlna 25 kolo 13 (integrace, A18 parita cs/en/de): hlášky v němčině radí „zeichnung neu berechnen“ (drawing.link-detached,
 * handover.blocked), parser to ale četl jako `zeichnung neu "berechnen"` = NOVÝ výkres – předání pak STOP / BLOKOVÁNO
 * „VERKNÜPFUNG ZUM MODELL GETRENNT“. Nález souhry doplňku zadání (a21j) v němčině. Syntetická deska, skutečné jádro.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { clearProofs } from "../provenance";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("int13: DE „zeichnung neu berechnen“ = výkres přepočítat", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines: string[]) => {
    setLang("de");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-14T10:00:00Z") };
    return formatConsole(await runScript(new MemoryWorkspace(), lines.join("\n"), h));
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const base = [
    'auftrag beginnen modell "Platte"',
    'vorgabe "Platte 100 × 60 × 10, eine Durchgangsbohrung Ø20 bei 50; 30. Werkstoff Stahl."',
    "quader 100 60 10",
    "bohrung 20 durch bei 50 30",
    "zeichnung aus modell",
    "zeichnung vollbemaßen",
    'vorgabe ergänzen "Anweisung des Kunden: Bohrung von Ø20 auf Ø22 vergrößern, sonst unverändert."',
    'bearbeiten "Bohrung 1" diameter=22',
  ];

  it("doplněk zadání + úprava + „zeichnung neu berechnen“ → FERTIG, žádný druhý výkres", async () => {
    const t = await run([...base, "zeichnung neu berechnen", "übergeben"]);
    expect(t).not.toMatch(/neue Zeichnung „berechnen/);
    const proto = t.slice(t.lastIndexOf("ÜBERGABEPROTOKOLL"));
    expect(proto).not.toMatch(/VERKNÜPFUNG ZUM MODELL GETRENNT/);
    expect(proto).toMatch(/^ÜBERGABEPROTOKOLL \(R24\) · Z\d{8}-\w{4} – Zustand FERTIG/);
  }, 600_000);

  it("„zeichnung neu berechnen alle“ přepočte všechny listy; „zeichnung neu \"Detail\"“ dál založí nový výkres", async () => {
    const t = await run([...base, "zeichnung neu berechnen alle", 'zeichnung neu "Detail"', "zeichnung zeichnungen"]);
    expect(t).not.toMatch(/neue Zeichnung „berechnen/);
    expect(t).toMatch(/neue Zeichnung „Detail“/);
  }, 600_000);
});
