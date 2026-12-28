import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyDraftText } from "../draft/agent";
import { draftExportGuard } from "../draft/agent-notes";
import { plotPages } from "../draft/layout/cmd-plot";
import { resolveDimStyle, currentDimStyle } from "../draft/annot/dimstyle";
import { emptyDoc } from "../types";
import type { CadDoc } from "../types";
import { textWidth1 } from "../draft/kinds";
import { robotoWidth } from "./text-width";
import { smallTextLine } from "./notes-scale";

const run = (text: string, doc: CadDoc = emptyDoc("x"), docs: CadDoc[] = []) => applyDraftText(doc, text.replace(/^2d /gm, ""), { docs: () => docs });
const rooms = Array.from({ length: 30 }, (_, i) => `2d text ${i * 900},${(i % 5) * 700} 250 0 "1.${String(i + 1).padStart(2, "0")} Místnost ${i + 1} – ${10 + i},5 m²"`).join("\n");
const START = '2d nový "Půdorys zkouška" mm\n';

describe("ST28: stavební výkres", () => {
  it("30 místností, legenda a věty o skladbě projdou; bez účelu narazí na limit", async () => {
    const a = await run(`${START}2d účel stavba "půdorys 1. NP"\n${rooms}\n2d text 0,-900 250 0 "Dům na hraně svahu"\n2d text 0,-1300 250 0 "Skladba od povrchu: dlažba, lepidlo, potěr"\n2d text 0,-1700 250 0 "Kotvení do betonu, bez měřítka"`);
    expect(a.log.filter((l) => /^[✗⚠]/.test(l))).toEqual([]);
    expect(draftExportGuard(a.newDoc!.draft!).bad).toEqual([]);
    const b = await run(`${START}${rooms}`);
    expect(b.log.some((l) => l.startsWith("✗") && l.includes("řádků volného textu"))).toBe(true);
  });
  it("údaj strojního dílu se odmítne i na stavebním listu", async () => {
    const a = await run(`${START}2d účel stavba "půdorys 1. NP"\n2d text 0,0 250 0 "Kalit 60 HRC"\n2d text 0,500 250 0 "ISO 2768-mK"`);
    expect(a.log.filter((l) => l.startsWith("✗"))).toHaveLength(2);
  });
  it("přes 40 čar bez modelu nezastaví, s modelem v relaci zůstane ⚠ na výstupu", async () => {
    const lines = Array.from({ length: 60 }, (_, i) => `2d čára ${i * 100},0 ${i * 100},3000`).join("\n");
    const t = `${START}2d účel stavba "půdorys 1. NP"\n${lines}\n2d tisk svg model`;
    expect((await run(t)).log.filter((l) => /^[✗⚠]/.test(l))).toEqual([]);
    const part = { ...emptyDoc("Příruba"), features: [{ id: "f1", type: "box" }] } as unknown as CadDoc;
    const r = await run(t, part, [part]);
    expect(Object.values(r.logCode ?? {})).toContain("draft.manual-purpose");
    expect((await run(`${START}${lines}`)).log.some((l) => l.includes("2d účel stavba"))).toBe(true);
  });
  it("účel bez popisu se nepřijme, na okraj tisku se stavební účel nepíše", async () => {
    expect((await run(`${START}2d účel stavba`)).log.at(-1)).toMatch(/^✗/);
    const a = await run(`${START}2d účel stavba "půdorys 1. NP"\n2d čára 0,0 1000,0`);
    const pages = plotPages(a.newDoc!.draft!, { format: "svg", target: { kind: "model" } } as Parameters<typeof plotPages>[1]);
    expect(pages[0].items.some((i) => i.k === "text")).toBe(false);
  });
});

it("ST28-04: odmítnutý příkaz neposune čísla dalších objektů", async () => {
  const r = await run(`${START}2d čára 0,0 10,0\n2d text 0,0 5 0 "Kalit 60 HRC"\n2d čára 0,5 10,5\n2d smazat e3`);
  expect(r.log.some((l) => l.startsWith("✗"))).toBe(true);
  expect(r.newDoc!.draft!.entities.map((e) => e.id)).toEqual(["e1"]);
});

describe("ST28-07: šířka textu", () => {
  it("tabulka odpovídá písmu, které jde do PDF (mez 0,1 mm při 2,5 mm)", async () => {
    const { parse } = await import("opentype.js");
    const b = fs.readFileSync(path.resolve(__dirname, "../../../public/fonts/Roboto-Regular.ttf"));
    const f = parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    for (const s of ["1.01 Obývací pokoj – 24,5 m²", "Ložnice", "12 000", "Ø20 ±0,1", "Řez A–A", "Šířka €"]) {
      const real = [...s].reduce((w, c) => w + f.charToGlyph(c).advanceWidth!, 0) / f.unitsPerEm / 0.72;
      expect(Math.abs(robotoWidth(s) - real) * 2.5).toBeLessThan(0.1);
      expect(textWidth1(s, "'Roboto', Arial, sans-serif")).toBe(robotoWidth(s));
    }
  });
});

describe("ST28-06: měřítko poznámek", () => {
  const style = (d: CadDoc) => resolveDimStyle(d.draft!, currentDimStyle(d.draft!)).dimscale;
  it("1:100 změní i kótovací styl, další změna jde za ním; vlastní měřítko stylu zůstane", async () => {
    const a = (await run(`${START}2d kótovací-styl měřítko-poznámek 1:100`)).newDoc!;
    expect(style(a)).toBe(100);
    expect(style((await run("2d kótovací-styl měřítko-poznámek 1:50", a)).doc)).toBe(50);
    const own = (await run(`${START}2d kótovací-styl upravit dimscale 80\n2d kótovací-styl měřítko-poznámek 1:100`)).newDoc!;
    expect(style(own)).toBe(80);
  });
  it("výkres v metrech: 2,5 mm papíru při 1:100 = 0,25 m", async () => {
    expect(style((await run(`2d nový "M" m\n2d kótovací-styl měřítko-poznámek 1:100`)).newDoc!)).toBeCloseTo(0.1, 6);
  });
  it("nečitelné kóty na papíře se ohlásí, po nastavení měřítka zmizí", async () => {
    const g = '2d obdélník 0,0 12000,9000\n2d kóta-lineární 0,0 12000,0 6000,-800\n';
    const plot = "2d tisk svg model A3 na-šířku měřítko 1:100";
    const a = await run(`${START}2d účel stavba "půdorys 1. NP"\n${g}${plot}`);
    expect(Object.values(a.logCode ?? {})).toContain("draft.text-too-small");
    const b = await run(`${START}2d účel stavba "půdorys 1. NP"\n2d kótovací-styl měřítko-poznámek 1:100\n${g}${plot}`);
    expect(b.log.filter((l) => /^[✗⚠]/.test(l))).toEqual([]);
  });
  it("bez textů nic nehlásí", () => expect(smallTextLine([])).toBeNull());
});
