/** Vlna 26 N20-03: 2D dokument → tisk → doporučený příkaz `výkres ověřit výstup pdf` projde a najde skutečný rozdíl. */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { setPdfFont, loadPdfFont, pagesToPdf } from "../draft/layout/pdf";
import { plotPages } from "../draft/layout/cmd-plot";
import { hostOf, realKernel, texts } from "../w26drobnosti/real-run";
import type { KernelApi } from "../engine/kernel";
import { checkDraftPdf } from "./draft-outcheck";

beforeAll(() => setPdfFont(new Uint8Array(fs.readFileSync(path.join(process.cwd(), "public/fonts/Roboto-Regular.ttf")))));
const run = async (lines: string[], ws = new MemoryWorkspace()) => ({ ws, r: await runReport(ws, lines.join("\n"), hostOf((await realKernel()) as unknown as KernelApi)) });
const DOC = ['2d nový "Příruba žlutá"', "2d obdélník 0,0 120,80", "2d kružnice 60,40 15", '2d rozvržení nové "Výroba" A3 měřítko 1:1', '2d rozvržení nové "Přehled" A4'];

describe("N20-03 ověření PDF 2D dokumentu", () => {
  it("tisk všech rozvržení → výkres ověřit výstup pdf = ověřeno (strany, papír, měřítko, diakritika)", async () => {
    const { r } = await run([...DOC, "2d export-pdf", "výkres ověřit výstup pdf"]);
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    const v = r.entries.find((e) => e.code === "drawing.output-verified");
    expect(v, texts(r).join("\n")).toBeTruthy();
    expect(v!.text).toMatch(/stran 2\/2/);
    expect(v!.text).toMatch(/„Výroba“ 420 × 297 mm, měřítko 1:1/);
    expect(v!.text).toMatch(/„Přehled“ (297 × 210|210 × 297) mm/);
    expect(v!.text).toMatch(/diakritika v pořádku/);
  }, 120_000);
  it("výkres bez textů netvrdí, že je diakritika v pořádku", async () => {
    const { r } = await run(['2d nový "Kruh" mm', "2d kružnice 0,0 40", "2d tisk", "2d ověřit-pdf"]);
    const t = r.entries.map((e) => e.text).join("\n");
    expect(t).toMatch(/nemá texty, diakritika se neověřovala/);
    expect(t).not.toMatch(/diakritika v pořádku/);
  }, 120_000);
  it("`2d ověřit-pdf` po tisku i s volbami; bez tisku výkres ověřit poradí tisk", async () => {
    const { r, ws } = await run([...DOC, "2d tisk rozvržení Výroba", "2d ověřit-pdf", "2d ověřit-pdf vše"]);
    expect(r.entries.filter((e) => e.code === "drawing.output-verified"), texts(r).join("\n")).toHaveLength(2);
    // změna výkresu po tisku → soubor neodpovídá
    const b = await run(["2d export-pdf", `2d text 10,10 5 0 "Nová poznámka"`, "výkres ověřit výstup pdf"], ws);
    expect(b.r.entries.some((e) => e.code === "drawing.output-mismatch"), texts(b.r).join("\n")).toBe(true);
  }, 120_000);
  it("značky ↧ ⌴ a otočený text: kreslí se čarami a kontrola je v souboru najde; chybějící značka = neshoda", async () => {
    const T = ['2d text 10,60 5 0 "2× Ø8,5 ↧20 ⌴ Ø14 ↧9"', '2d text 100,10 5 90 "↧5"'];
    const { r, ws } = await run([...DOC, ...T, "2d tisk rozvržení Výroba", "2d ověřit-pdf"]);
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.text), texts(r).join("\n")).toEqual([]);
    const pages = plotPages(ws.present().draft!, { target: { kind: "all" }, format: "pdf" });
    const cut = pages.map((p) => ({ ...p, items: p.items.map((i) => (i.k === "text" && i.s === "↧5" ? { ...i, s: " " } : i)) }));
    expect((await checkDraftPdf("a.pdf", await pagesToPdf(pages, {}), pages)).errors).toEqual([]);
    expect((await checkDraftPdf("a.pdf", await pagesToPdf(cut, {}), pages)).ok).toBe(false);
  }, 120_000);
  it("chybný papír, měřítko, počet stran a písmo bez diakritiky se poznají", async () => {
    const { ws } = await run(DOC);
    const m = ws.present().draft!;
    const all = plotPages(m, { target: { kind: "all" }, format: "pdf" });
    const font = await loadPdfFont();
    const pdf = (p: typeof all, f = font) => pagesToPdf(p, { font: f });
    expect((await checkDraftPdf("a.pdf", await pdf(all), all)).errors).toEqual([]);
    expect((await checkDraftPdf("a.pdf", await pdf(all.slice(0, 1)), all)).line).toMatch(/počet stran: soubor 1, rozvržení k tisku 2/);
    const k = 1.05;
    const scaled = { ...all[0], items: all[0].items.map((i) => (i.k === "text" ? { ...i, p: [i.p[0] * k, i.p[1] * k] as [number, number] } : i)) };
    expect((await checkDraftPdf("a.pdf", await pdf([scaled, all[1]]), all)).line).toMatch(/měřítko v souboru neodpovídá – rozměry jsou 1,05 ×/);
    expect((await checkDraftPdf("a.pdf", await pdf([{ ...all[0], w: 297, h: 210 }, all[1]]), all)).line).toMatch(/papír v souboru 297 × 210 mm, rozvržení má 420 × 297 mm/);
    const bad = await checkDraftPdf("a.pdf", await pagesToPdf(all, { font: null }), all);
    expect(bad.line).toMatch(/diakritikou.*Roboto/);
  }, 120_000);
});
