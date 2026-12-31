/**
 * Vlna 24 kolo 4 – integrace, třetí část (INT2-R22-ASM): list sestavy, jejíž vyráběné díly nemají výkres.
 *
 * Dřív: `výkres stav` dal ✗ drawing.asm-incomplete („chybí: výkres dílu …“), ale brána exportu R22 brala jen obsah listu –
 * export listu agenta prošel a `výkres ověřit výstup` dal HOTOVO, ač návod (R22) říká „u agenta export odmítnut“.
 * Teď jeden verdikt podle návodu a vzoru drawing.gear-table-missing:
 *  - agent (text = CLI / HTTP / řádek JSON dokumentu, window.mcad.exportDrawing): ✗ a export odmítnut, `výkres ověřit
 *    výstup` nikdy HOTOVO;
 *  - člověk (GUI, list člověka): ⚠ a výstup PRACOVNÍ s otevřeným bodem „výkres dílu …“ – soubor se zapíše (export je jeho
 *    volba), a to jak u jednoho listu (výkresové prostředí), tak u všech listů;
 *  - po `výkresy dílů` + `sestava obnovit vše` export projde.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { drawExtras } from "../engine/asm-status";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import type { RunReport } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import { clearDrawingMemo, drawingMemo } from "../engine/sheet-eval";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { CadDoc } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const errs = (r: RunReport, code: string) => codes(r, code).filter((e) => e.level === "error");
const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));

/** dva vyráběné díly bez výkresu a sestava s listem (kusovník a pozice ano – obsah listu je úplný) */
const ASM = ['nový díl "Deska R22"', "kvádr 100 60 12", 'nový díl "Čep R22"', "válec 20 30", 'nová sestava "Stojan R22"', 'vložit "Deska R22" v 0 0 0 ukotvit jako "D1"', 'vložit "Čep R22" v 25 30 12 jako "K1"', "výkres A3 pohledy přední,horní,iso", "výkres kusovník ano"]; // kolo 6 (vk2 R4O1-15, int4): + horní – list sestavy jen přední + iso = ✗ celkové rozměry 2/3

describe("vlna 24 kolo 4 – R22: list sestavy bez výkresů dílů, jeden verdikt (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());
  const run = async (lines: string[]) => {
    const host = hostOf();
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, lines.join("\n"), host);
    return { r, host, ws, txt: formatConsole(r) };
  };
  const asmDoc = (ws: MemoryWorkspace): CadDoc => ws.tabs().map((t) => ws.docOf(t.id)).find((x) => x?.kind === "assembly")!;

  it("agent (text / CLI / HTTP): `výkres stav` ✗, `výkres export pdf` ✗ odmítnut (žádné PDF), `výkres ověřit výstup` ne HOTOVO", async () => {
    const { r, host, txt } = await run([...ASM, "výkres stav", "výkres export pdf", "výkres ověřit výstup"]);
    expect(txt).toMatch(/výkresy vyráběných dílů 0\/2/);
    const e = errs(r, "drawing.asm-incomplete");
    // výkres stav: chybí výkresy dílů
    expect(e.some((x) => /výkres dílu: Deska R22, Čep R22/.test(x.text) && !/export odmítnut/.test(x.text)), txt).toBe(true);
    // export i export do paměti v `výkres ověřit výstup` odmítnut se stejným důvodem (řádky skriptu za ASM: stav, export, ověřit)
    expect(e.some((x) => /export odmítnut/.test(x.text) && /výkres dílu: Deska R22, Čep R22/.test(x.text)), txt).toBe(true);
    for (const ln of [ASM.length + 2, ASM.length + 3]) expect(txt).toMatch(new RegExp(`✗ řádek ${ln}: list List 1: export odmítnut – list sestavy neúplný – chybí: výkres dílu: Deska R22, Čep R22`));
    expect(pdfs(host.files)).toEqual([]);
    expect(codes(r, "drawing.output-ready"), txt).toEqual([]);
    expect(txt).not.toMatch(/HOTOVO pro výrobu/);
  }, 240_000);

  it("agent (window.mcad.exportDrawing): stejné ✗ drawing.asm-incomplete, soubor nevznikne", async () => {
    const { ws } = await run(ASM);
    const d = asmDoc(ws);
    expect(d.drawings?.[0]?.by).toBe("agent");
    const { exportDrawing } = await import("../drawing-export");
    const extras = await drawExtras(ws, kernel, d, { flat: true });
    const err = await exportDrawing(d, "pdf", {}, drawingMemo(kernel), extras).then(
      () => null,
      (x: unknown) => x as { code?: string; message?: string },
    );
    expect(err?.code).toBe("drawing.asm-incomplete");
    expect(String(err?.message)).toMatch(/export odmítnut – list sestavy neúplný – chybí: výkres dílu: Deska R22, Čep R22/);
  }, 240_000);

  it("člověk (GUI): list člověka – ⚠ otevřený bod, výstup PRACOVNÍ (jeden list i všechny listy), soubor se zapíše", async () => {
    const { ws } = await run(ASM);
    const d0 = asmDoc(ws);
    const d: CadDoc = { ...d0, drawings: d0.drawings!.map((s) => ({ ...s, by: "user" as const })) };
    const { drawingSheetsOut, drawingFile, guiSheetPoints } = await import("../drawing-export");
    const { gateOutput } = await import("../drawing-outgate");
    const { sheetOptions } = await import("../drawing-agent");
    const extras = await drawExtras(ws, kernel, d, { flat: true });
    // všechny listy (výkresové prostředí „vše“, drawingSheetsOut bez agenta): bez výjimky, bod v hlášení listu
    const sheets = await drawingSheetsOut(d, "all", drawingMemo(kernel), extras, {});
    expect(sheets[0].warnings.some((w) => /výkres dílu: Deska R22, Čep R22/.test(w)), sheets[0].warnings.join("\n")).toBe(true);
    const all = await gateOutput(sheets, "svg", async (ss) => drawingFile(ss[0].out, "svg", { base: "x", title: "x" }), { agent: false });
    expect(all.gate.state.state).toBe("pracovní");
    expect(all.gate.state.open.some((o) => /výkres dílu: Deska R22, Čep R22/.test(o))).toBe(true);
    expect(all.file.data.length).toBeGreaterThan(0);
    // jeden list (výkresové prostředí – hotový list z obrazovky + body R22 téhož listu)
    const s = d.drawings![0];
    const pts = guiSheetPoints(d, s, s.name, sheets[0].out, sheetOptions(s));
    expect(pts.some((x) => /výkres dílu: Deska R22, Čep R22/.test(x)), pts.join("\n")).toBe(true);
    const one = await gateOutput([{ out: sheets[0].out, name: s.name, warnings: [...sheets[0].out.warnings, ...pts] }], "svg", async (ss) => drawingFile(ss[0].out, "svg", { base: "x", title: "x" }), { agent: false });
    expect(one.gate.state.state).toBe("pracovní");
    expect(one.gate.state.open.some((o) => /výkres dílu/.test(o))).toBe(true);
  }, 240_000);

  it("po `výkresy dílů` + `sestava obnovit vše` list sestavy agenta projde a PDF se zapíše", async () => {
    const { r, host, txt } = await run([...ASM, "výkresy dílů", 'záložka "Stojan R22"', "sestava obnovit vše", "výkres stav", "výkres export pdf"]);
    expect(txt).toMatch(/výkresy vyráběných dílů 2\/2/);
    expect(errs(r, "drawing.asm-incomplete"), txt).toEqual([]);
    expect(pdfs(host.files)).toHaveLength(1);
  }, 240_000);

  it("`výkresy dílů`: kopie lišící se jen novým výkresem si ho převezme sama – bez ⚠ starší kopie", async () => {
    const { r, ws, txt } = await run([...ASM, "výkresy dílů", "výkres stav"]);
    expect(codes(r, "asm.stale-copy"), txt).toEqual([]);
    expect(asmDoc(ws).components!.map((c) => (c.source.kind === "part" ? c.source.doc.drawings?.length : 0))).toEqual([1, 1]);
  }, 240_000);
  it("starší kopie, jejíž díl v záložce výkres má (bez `sestava obnovit`): R22 ji nepočítá jako „bez výkresu“ – stav i export stejně, rada obnovit (22g)", async () => {
    const { r, host, ws, txt } = await run([...ASM, 'záložka "Deska R22"', "výkres A4", 'záložka "Čep R22"', "výkres A4", 'záložka "Stojan R22"', "výkres stav", "výkres export pdf"]);
    expect(txt).toMatch(/výkresy vyráběných dílů 2\/2/);
    expect(errs(r, "drawing.asm-incomplete"), txt).toEqual([]);
    expect(txt).not.toMatch(/chybí: výkres dílu/);
    expect(codes(r, "asm.stale-copy").length, txt).toBeGreaterThan(0);
    expect(pdfs(host.files)).toHaveLength(1);
    // výstup ze starší kopie není hotový pro výrobu (kusovník z vložení) – PRACOVNÍ s radou obnovit
    expect(txt).not.toMatch(/HOTOVO pro výrobu/);
    // window.mcad.exportDrawing: doplňky hostitele (drawExtras) nesou totéž – export projde
    const d = asmDoc(ws);
    const extras = await drawExtras(ws, kernel, d, { flat: true });
    expect([...(extras.partDrawings ?? [])].sort()).toEqual(expect.arrayContaining(["Deska R22", "Čep R22"]));
    const { exportDrawing } = await import("../drawing-export");
    await expect(exportDrawing(d, "pdf", {}, drawingMemo(kernel), extras)).resolves.toBeTruthy();
  }, 240_000);
});
