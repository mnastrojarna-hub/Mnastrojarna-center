/**
 * Vlna 28 (RZ28-01, 04, 05): vlastní razítko na skutečném výkresu – A4 až A0, soubory PDF, DXF, DWG a SVG přečtené zpět,
 * skript tam a zpět, legenda bezvýkresové dokumentace. RAZITKO_OUT=složka uloží soubory k prohlédnutí.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { drawingFile } from "../drawing-export";
import { compareSheet } from "../drawing-outcheck";
import { readDrawingFile } from "../drawing-readback";
import { docToScript } from "../doc-script";
import type { DrawingMeta } from "../drawing";
import { testKit } from "../w26vykres/testkit";
import { sameLayout } from "./file";
import { layoutOf } from "./layout";
import { leafletTitle } from "./leaflet";

const LOGO = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect x="5" y="5" width="50" height="50" fill="#e03930"/><circle cx="90" cy="30" r="24" fill="#e03930"/></svg>').toString("base64")}`;
const PART = ['nový díl "Základní deska"', "kvádr 120 80 20", "díra 9 skrz v 15 15 20", "díra 9 skrz v 105 65 20", "materiál 1.0577"];
const T = "výkres vzhled-razítka";
const STAMP = [
  `${T} začít prázdné šířka=170 výška=52 sloupců=5 řádků=5`,
  `${T} sloučit A1:B2`,
  `${T} políčko A1 obrázek="${LOGO}"`,
  `${T} sloučit C1:E1`,
  `${T} políčko C1 údaj=název písmo=5 tučně=ano druh=úzké`,
  `${T} políčko C2 údaj=číslo tučně=ano barva=červená`,
  `${T} políčko D2 údaj=revize zarovnání=střed`,
  `${T} políčko E2 údaj=list zarovnání=střed`,
  `${T} políčko A3 údaj=materiál`,
  `${T} políčko B3 údaj=hmotnost`,
  `${T} políčko C3 údaj=měřítko zarovnání=střed`,
  `${T} políčko D3 údaj=formát zarovnání=střed`,
  `${T} políčko E3 údaj=promítání`,
  `${T} políčko A4 údaj=kreslil`,
  `${T} políčko B4 údaj=datum`,
  `${T} políčko C4 údaj=schválil`,
  `${T} políčko D4 vlastní="Číslo zakázky"`,
  `${T} políčko E4 údaj=firma barva=bílá výplň=#272425`,
  `${T} sloučit A5:E5`,
  `${T} políčko A5 text="Výkres je majetkem firmy. Kopírovat jen se souhlasem." zarovnání=střed druh=patkové výplň=#f2f2f2 písmo=2,8 nahoře=1`,
  `${T} údaj "Číslo zakázky" "Z-26-118"`,
  'výkres razítko číslo="D-26-014" kreslil="J. Vzor" schválil="P. Příklad" firma="Vzorová firma s.r.o."',
];
const save = (n: string, d: Uint8Array | string) => process.env.RAZITKO_OUT && fs.writeFileSync(path.join(process.env.RAZITKO_OUT, n), d);

describe("vlastní razítko na výkresu", async () => {
  const run = await testKit();
  it("A4 až A0 ve všech formátech: soubor nese celé razítko a nic se nekryje", async () => {
    for (const f of ["A4", "A3", "A2", "A1", "A0"]) {
      const x = await run([...PART, `výkres auto ${f}`, ...STAMP, "výkres stav", "výkres export pdf"]);
      expect(x.errors.map((q) => q.text), f).toEqual([]);
      const meta = x.doc.drawings![0].meta as Partial<DrawingMeta>;
      expect(layoutOf(meta), f).toBeTruthy();
      expect(x.txt, f).toMatch(/vlastní razítko firmy 170×52 mm/);
      expect(x.txt, f).not.toMatch(/přes sebe.*razítk/);
      const pdf = [...x.files].filter(([n]) => n.endsWith(".pdf")).pop()!;
      save(`${f}.pdf`, pdf[1].data as Uint8Array);
      const { renderSheet } = await import("../drawing-export");
      const r = await renderSheet(x.doc, 0, run.kernel.drawing as never);
      expect(r.out.titleBlock, f).toMatchObject({ own: true });
      for (const fmt of ["pdf", "dxf", "dwg", "svg"] as const) {
        const file = await drawingFile(r.out, fmt, { base: "x", title: r.name });
        save(`${f}.${fmt}`, file.data);
        const page = (await readDrawingFile(fmt, file.data, [r.out.sheet]))[0];
        const c = compareSheet(r.name, r.out, page, fmt);
        expect([...c.missing, ...c.clipped], `${f} ${fmt}`).toEqual([]);
        // bílé písmo na tmavém políčku čtečka PDF nevidí (počítá s bílým papírem)
        for (const s of ["Z-26-118", "D-26-014", ...(fmt === "pdf" ? [] : ["Vzorová firma s.r.o."])]) expect(page.texts.some((t) => t.s.trim() === s), `${f} ${fmt} ${s}`).toBe(true);
      }
    }
  }, 600_000);
  it("skript tam a zpět drží vlastní razítko i vlastní údaj; hodnocení najde údaje bez popisků normy", async () => {
    const x = await run([...PART, "výkres auto A3", ...STAMP]);
    const s = docToScript(x.doc);
    const text = typeof s === "string" ? s : (s as { text: string }).text;
    const y = await run(text.split("\n"));
    const [a, b] = [x, y].map((q) => q.doc.drawings![0].meta as Partial<DrawingMeta>);
    expect(sameLayout(layoutOf(a), layoutOf(b))).toBe(true);
    expect(b.own).toEqual({ "Číslo zakázky": "Z-26-118" });
    const z = await run([...PART, "výkres auto A3", ...STAMP, `${T} políčko C2 popisek="Č. v."`, "výkres hodnocení"]);
    expect(z.txt).not.toMatch(/razítko nemá buňku „Číslo výkresu“|chybí hlavní měřítko|chybí značka promítání/);
    const leaf = leafletTitle(x.doc, "own")!;
    expect(leaf.texts.some((t) => t.s === "Základní deska")).toBe(true);
    expect(Math.max(...leaf.polys.flatMap((p) => p.pts.map((q) => q[1])))).toBeLessThanOrEqual(297 - 16 + 0.01);
    expect(leafletTitle(x.doc, "fixed")!.texts.some((t) => t.s === "MCAD software")).toBe(true);
    expect(leafletTitle({ ...x.doc, drawings: [] }, "own")).toBeNull();
    // celá legenda jako PDF
    const MBD = ['tolerance plocha "Díra 1" H7', 'tolerance plocha spodní základna A', 'tolerance obecná ISO 2768-mK Ra 3,2', 'barvy odmítnout vše'];
    const pk = await run([...PART, ...MBD, "výkres auto A3", ...STAMP, "bez výkresu balíček legenda"]);
    const pdf = [...pk.files].find(([n]) => /legenda\.pdf$/.test(n));
    expect(pdf, pk.txt.slice(-900)).toBeTruthy();
    save("legenda.pdf", pdf![1].data as Uint8Array);
    const { readPdfPages } = await import("../drawing-readback");
    expect((await readPdfPages(pdf![1].data as Uint8Array)).some((g) => g.texts.some((t) => t.s === "Z-26-118"))).toBe(true);
  }, 400_000);
});
