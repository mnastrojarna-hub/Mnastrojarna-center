/**
 * Vlna 25 kolo 14 (stab, bod 3): parita korpusu na cestě `runReport` (window.mncad.run, CLI, HTTP) v Node.
 *
 * e2e `cad-engine-parity` porovnává prohlížeč (window.mncad.run → runReport) se zlatými snímky `runScript`. runReport na
 * konci každého běhu přepočítá zastaralou kontrolu kolizí sestavy pro souhrny D (engine/run-summary.ts, záměr) – další
 * běh pak ukáže v řádku `Kolize:` tuto novější kontrolu. Tento test:
 *  - pustí KAŽDÝ skript korpusu (i cross) přes runReport a obsah konzole porovná se zlatým snímkem: buď `golden`
 *    (runScript), nebo – je-li – `golden-report` (e2e/lib/engine-parity-report.cjs), s týmiž povolenými rozdíly jako Node;
 *  - `golden-report` se od `golden` smí lišit JEN řádky `Kolize:` a musí se lišit (jinak je zbytečný);
 *  - nový rozdíl cesty runReport (jiný řádek, jiný skript) tu padne, ne až v prohlížeči.
 *   REPORT_UPDATE=1 zapíše `golden-report` skriptům, které se liší jen řádky `Kolize:` · PARITY_ONLY=<regex>
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";

type Script = { name: string; runs: string[] };
const req = createRequire(import.meta.url);
const P = req("../../../e2e/lib/engine-parity.cjs") as {
  listCorpus(f?: string): Script[];
  listCross(f?: string): Script[];
  joinRuns(o: string[]): string;
  joinCross(o: string[], tabs: string[]): string;
  normalize(t: string, o?: { node?: boolean }): string;
  readGolden(n: string): string | null;
  readCrossGolden(n: string): string | null;
  compareNode(g: string, a: string): { ok: boolean; subst: number; text: string };
};
const PR = req("../../../e2e/lib/engine-parity-report.cjs") as {
  readReportGolden(n: string): string | null;
  writeReportGolden(n: string, t: string): void;
  listReportGoldens(): string[];
  reportDeltaOk(g: string, r: string): { ok: boolean; changed: number; text: string };
};

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("parita korpusu na cestě runReport (window.mncad.run) – kolo 14", async () => {
  setLang("cs");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const only = process.env.PARITY_ONLY;
  const corpus = P.listCorpus(only);
  const names = new Set(corpus.map((s) => s.name));

  it("každý snímek golden-report patří ke skriptu korpusu a od golden se liší jen řádky Kolize:", () => {
    for (const name of PR.listReportGoldens()) {
      expect(P.listCorpus().some((s) => s.name === name), `golden-report/${name}.txt bez skriptu`).toBe(true);
      const d = PR.reportDeltaOk(P.readGolden(name)!, PR.readReportGolden(name)!);
      expect(d.ok, `${name}: golden-report se liší i jinak než řádky Kolize: (nebo vůbec)\n${d.text}`).toBe(true);
    }
  });

  it.each(corpus.map((s) => [s.name, s] as const))("runReport %s", async (_n, sc) => {
    const ws = new MemoryWorkspace();
    const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const outs: string[] = [];
    for (const text of sc.runs) outs.push(formatConsole(await runReport(ws, text, host)));
    const norm = P.normalize(P.joinRuns(outs), { node: true });
    const golden = P.readGolden(sc.name)!;
    if (process.env.REPORT_UPDATE && !P.compareNode(golden, norm).ok && PR.reportDeltaOk(golden, norm).ok) PR.writeReportGolden(sc.name, norm);
    const g = PR.readReportGolden(sc.name) ?? golden;
    const cmp = P.compareNode(g, norm);
    expect(cmp.ok, `${sc.name}: runReport ≠ ${g === golden ? "golden" : "golden-report"}\n${cmp.text}`).toBe(true);
  }, 240_000);

  it.each(P.listCross(only).map((s) => [s.name, s] as const))("runReport cross %s = zlatý snímek Node", async (_n, sc) => {
    const ws = new MemoryWorkspace();
    const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const outs: string[] = [];
    for (const text of sc.runs) outs.push(formatConsole(await runReport(ws, text, host)));
    const norm = P.normalize(P.joinCross(outs, ws.tabs().filter((t) => t.kind !== "drawing").map((t) => t.title)), { node: true });
    expect(norm).toBe(P.readCrossGolden(sc.name));
  }, 240_000);

  it("snímek golden-report jen u skriptů, které ho potřebují (spuštěných v tomto běhu)", () => {
    for (const name of PR.listReportGoldens().filter((n) => names.has(n))) expect(PR.readReportGolden(name)).not.toBe(P.readGolden(name));
  });
});
