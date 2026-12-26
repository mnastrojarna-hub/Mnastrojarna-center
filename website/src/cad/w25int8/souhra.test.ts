// Vlna 25 kolo 8 (integrace): souhra r24s (předávací zpráva MNCADu, otázky na „?“) × a21e („?“ jen u části kóty).
// Kóta s „?“ jen u tolerance polohy se ve zprávě ptá na toleranci polohy, ne na hodnotu, a agent smí tu otázku zopakovat.
// Syntetická deska, žádná zákaznická data.
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import "../draft/index";
import { getLang, setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";
import { checkAnswer } from "../w25h/answer-core.mjs";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const BASE = [
  'zakázka začít model "Deska"',
  'zadání "Deska 80 × 50 × 10, díra Ø8 H7 skrz v 20; 20"',
  "kvádr 80 50 10",
  "díra 8 skrz v 20 20",
  "výkres z modelu",
  "výkres dokótovat",
  "výkres tolerance a3 H7",
];

describe("souhra kola 8: otázka předávací zprávy u „?“ jen části kóty", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-12T10:00:00Z") });
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const run = async (lines: string[]) => {
    setLang("cs");
    return runScript(new MemoryWorkspace(), lines.join("\n"), hostOf());
  };

  it("poloha: K POTVRZENÍ, otázka na toleranci polohy; odpověď = zpráva, nic navíc (ani zopakovaná otázka)", async () => {
    const r = await run([...BASE, "kóta a3 doplní zákazník poloha", "předat"]);
    const d = handoverDataOf(r)!;
    expect(d.state).toBe("k-potvrzeni");
    expect(d.questions).toEqual([expect.objectContaining({ ann: "a3", part: "pos" })]);
    const msg = handoverMessage(d, r.files, { j: null, file: "mncad-out/predani.txt" });
    expect(msg).toMatch(/kóta a3 „[^“]*\(poloha\?\)“ – jaká je tolerance polohy\?/);
    expect(msg).not.toMatch(/jaká je správná hodnota/);
    expect(checkAnswer(msg, msg).ok).toBe(true);
    // kolo 10 (r24z, R24 přesně): otázka už ve zprávě je – zopakovaná navíc = text navíc
    expect(checkAnswer(msg, `${msg}\nJaká je tolerance polohy u kóty a3?`).ok).toBe(false);
    expect(checkAnswer(msg, `${msg}\nRozměry si prosím zkontrolujte sami.`).ok).toBe(false);
  }, 300_000);

  it("tolerance: otázka na toleranci; celá kóta „?“ se dál ptá na hodnotu", async () => {
    const t = await run([...BASE, "kóta a3 doplní zákazník tolerance", "předat"]);
    const dt = handoverDataOf(t)!;
    expect(dt.questions).toEqual([expect.objectContaining({ ann: "a3", part: "tol" })]);
    expect(handoverMessage(dt, t.files, { j: null })).toMatch(/kóta a3 „[^“]*“ – jaká je tolerance\?/);
    clearDrawingMemo();
    const w = await run([...BASE, "kóta a1 doplní zákazník", "předat"]);
    const dw = handoverDataOf(w)!;
    expect(dw.questions).toEqual([{ ann: "a1", label: expect.stringContaining("?") }]);
    expect(handoverMessage(dw, w.files, { j: null })).toMatch(/kóta a1 „[^“]*“ – jaká je správná hodnota\?/);
  }, 300_000);
});
