/**
 * Vlna 24, kolo 4, stopa v – výkres z protokolů TEXT/GUI (4. 12.) se skutečným jádrem in-process (cesta CLI / HTTP / konzole;
 * GUI „Doplnit“ / „Doplnit vše“ volá tutéž funkci fillDims – e2e cad-w24r4-v):
 *  * TG2-VYK-48 / VYK-ROZ-08: ukázková příruba (165 × 165 × 48, sražení 1,5 všech hran), list A4 horní + pravý bez kót →
 *    dokótování vloží výšku 48 (ne 46,5 z vrcholu sražení), polohu horní plochy desky Z 18, bez duplicity; opakování nic nepřidá;
 *  * VYK-ROZ-07: doplnění jediné položky Ø88 (náboj) ji skutečně přidá a kontrola ji započte;
 *  * ruční kóta s konci přesně na dně a na vrcholu (−82,5 0 → −82,5 48) se nepřichytí k vrcholu sražení (48, ne 46,5).
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { exampleFlange } from "../defaults";
import type { DrawingAnnotation } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const SHEET = ["výkres A4 na výšku pohledy horní,pravý", "kótovat nic"];
const dimsOf = (ws: MemoryWorkspace) => (ws.present().drawings?.[0]?.annotations ?? []).filter((a): a is Extract<DrawingAnnotation, { type: "dim" }> => a.type === "dim");
/** svislá kóta v pohledu (souřadnice pohledu, y dolů): hodnota = |Δy| */
const vval = (a: Extract<DrawingAnnotation, { type: "dim" }>) => ("a" in a && "b" in a ? Math.abs((a.b as number[])[1] - (a.a as number[])[1]) : NaN);

describe("stopa v kolo 4 – výkres z protokolů (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const flange = () => {
    const ws = new MemoryWorkspace();
    ws.commit(exampleFlange());
    return ws;
  };
  afterEach(() => clearDrawingMemo());

  it("TG2-VYK-48 / VYK-ROZ-08: dokótování příruby vloží výšku 48 (ne 46,5), polohu Z 18, bez duplicit; opakování nic nepřidá", async () => {
    const ws = flange();
    const r = await runScript(ws, [...SHEET, "výkres kontrola kót", "výkres dokótovat", "výkres dokótovat", "výkres stav"].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/chybí: 165 \(délka X\).*48 \(výška Z\)/);
    expect(txt).toMatch(/doplněno kót: \d+ – .*a\d+ 48 \(48 \(výška Z\)\)/);
    expect(txt).toMatch(/a\d+ 18 \(poloha plochy F\d+ – Z 18\)/);
    expect(txt).not.toMatch(/46,5/);
    expect(txt).toMatch(/Úplnost kót po dokótování: velikosti 8\/8 · polohy 5\/5/);
    expect(txt).toMatch(/ℹ žádná kóta nedoplněna/);
    expect(txt).toMatch(/Duplicity: žádné/);
    expect(txt).not.toMatch(/nejde doplnit automaticky/);
    const d = dimsOf(ws);
    const h = d.filter((a) => a.view === "right" && a.kind === "vertical");
    expect(h.map(vval).sort((x, y) => x - y)).toEqual([18, 48]);
    // konce výšky 48 leží na vrcholech pohledu (dno a horní hrana náboje), ne ve volném rohu obálky
    const h48 = h.find((a) => vval(a) === 48)!;
    expect(h48).toBeTruthy();
    // opakování: stejný počet kót (žádná druhá chybná kóta)
    const n1 = d.length;
    const r2 = await runScript(ws, ["výkres dokótovat", "výkres doplnit kóty"].join("\n"), hostOf());
    expect(formatConsole(r2)).not.toMatch(/doplněno kót: [1-9]/);
    expect(dimsOf(ws).length).toBe(n1);
  }, 240_000);

  it("VYK-ROZ-07: doplnit jedinou položku Ø88 (náboj) – kóta přibude a kontrola ji započte", async () => {
    const ws = flange();
    const r = await runScript(ws, [...SHEET, "výkres kontrola kót"].join("\n"), hostOf());
    const txt = formatConsole(r);
    const n = /(\d+)\. Ø88 \(/.exec(txt)?.[1];
    expect(n).toBeTruthy();
    const before = /Kontrola kót: velikosti (\d+)\/(\d+)/.exec(txt)!;
    const r2 = await runScript(ws, [`výkres doplnit kóty ${n}`, "výkres kontrola kót"].join("\n"), hostOf());
    const t2 = formatConsole(r2);
    expect(t2).toMatch(/doplněno kót: 1 – a\d+ Ø88 \(Ø88\)/);
    const after = /Kontrola kót: velikosti (\d+)\/(\d+)/.exec(t2.split("doplněno kót")[1] ?? "")!;
    expect(Number(after[1])).toBe(Number(before[1]) + 1);
    // Ø88 už mezi chybějícími není (ani v souhrnu, ani v seznamu ✗)
    expect((t2.split("doplněno kót")[1] ?? "").match(/✗ \d+\. Ø88/)).toBeNull();
    expect(dimsOf(ws).filter((a) => /Ø/.test(a.prefix ?? "") || a.kind === "diameter")).toHaveLength(1);
  }, 240_000);

  it("TG2-VYK-48: ruční kóta svisle s konci přesně na dně a ve výšce 48 se nepřichytí k vrcholu sražení", async () => {
    const ws = flange();
    const r = await runScript(ws, [...SHEET, "výkres kóta svisle pohled pravý -82,5 0 -82,5 48", "výkres kóta svisle pohled pravý 82,5 0 42,5 48"].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/kóta 48 \(pravý, svisle/);
    expect(txt).not.toMatch(/kóta 46,5/);
    expect(dimsOf(ws).map(vval)).toEqual([48, 48]);
  }, 240_000);
});
