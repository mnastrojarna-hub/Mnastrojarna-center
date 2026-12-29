/**
 * Vlna 26 (Q26-06): `výkres kontrola kót` vypisuje položky po řádcích se stavem („  ✗ 3. poloha …“). Konzole brala každý
 * takový řádek jako chybu (✗ msg.error) – vedle jednoho oprávněného drawing.dims-incomplete tak vzniklo N falešných ✗
 * a N hlášení. Číslovaná položka výpisu se stavovou značkou je řádek výpisu, verdikt nese kód drawing.dims-incomplete.
 * Syntetická geometrie (deska se čtyřmi děrami), bez sítě.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { candidatesFromRun } from "../auto-report";
import { ConsoleLog } from "../engine/console";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { ReportBuilder } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { makeKernelClient } from "../kernel-client";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

describe("Q26-06 – konzole: číslovaná položka výpisu není chyba", () => {
  it("odsazené „✗ N. …“ / „✓ N. …“ ve výpisu = řádky výpisu; skutečné ✗ a odsazené ✗ bez čísla zůstávají chybou", () => {
    const rb = new ReportBuilder({ lang: "cs", lines: 3 });
    const log = new ConsoleLog(rb);
    log.push(3, "drawingCmd", ["Kontrola kót: velikosti 1/2 · polohy 0/1", "Velikosti:", "  ✓ 1. šířka 100", "  ✗ 2. průměr 8", "Polohy:", "  ✗ 3. poloha Díra 1 – X 10", "Poznámka na konec."]);
    const es = rb.entries;
    expect(es.filter((e) => e.level === "error")).toEqual([]);
    expect(es.filter((e) => e.level === "ok")).toEqual([]);
    expect(es.length).toBe(1);
    expect(es[0].text).toContain("✗ 3. poloha Díra 1 – X 10");
    expect(log.text()).toContain("  ✗ 2. průměr 8");
    // beze změny: ✗ na začátku řádku a odsazené ✗ bez čísla položky jsou dál chyba
    const rb2 = new ReportBuilder({ lang: "cs", lines: 3 });
    const log2 = new ConsoleLog(rb2);
    log2.push(1, "drawingCmd", ["Výpis:", "  ✗ skutečná závada bez čísla", "✗ 2. chyba na začátku řádku", "  ⚠ 4. odsazené varování"]);
    expect(rb2.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual(["skutečná závada bez čísla", "2. chyba na začátku řádku"]);
    expect(rb2.entries.filter((e) => e.level === "warn").map((e) => e.text)).toEqual(["4. odsazené varování"]);
  });
});

describe("Q26-06 – výkres kontrola kót na listu s chybějícími kótami", async () => {
  setLang("cs");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

  it("0 msg.error, právě jedno drawing.dims-incomplete a jedno hlášení; výpis položek zůstane v konzoli", async () => {
    const LINE = 8;
    const script = ["kvádr 100 60 10", "díra 8 skrz v 10 10 10", "díra 8 skrz v 90 10 10", "díra 8 skrz v 10 50 10", "díra 8 skrz v 90 50 10", "výkres A4 pohledy přední,horní", "výkres smazat a2 a3 a4 a5 a6", "výkres kontrola kót"].join("\n");
    const r = await runScript(new MemoryWorkspace(), script, host());
    const onLine = r.entries.filter((e) => e.line === LINE);
    expect(onLine.filter((e) => e.code === "msg.error" || e.code === "msg.warn").map((e) => e.text)).toEqual([]);
    expect(onLine.filter((e) => e.code === "drawing.dims-incomplete").length).toBe(1);
    expect(onLine.filter((e) => e.level === "error").length).toBe(1);
    const listing = onLine.find((e) => /^ {2}✗ \d+\. /m.test(`${e.text}\n${e.detail ?? ""}`));
    expect(listing, JSON.stringify(onLine.map((e) => [e.level, e.code]))).toBeTruthy();
    const c = candidatesFromRun(r, { script, path: "cli", source: "cli", version: "0.0.0" }).filter((x) => x.report.step === LINE);
    expect(c.map((x) => x.report.code)).toEqual(["drawing.dims-incomplete"]);
  }, 300_000);
});
