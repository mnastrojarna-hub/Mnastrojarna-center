/** Vlna 28 (RZ28-04): vlastní razítko ve 2D výkresech – atributy, hodnoty, výška, tisk a pevné razítko verze zdarma. */
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import "../draft/index";
import { draftImport, draftExport } from "../draft/io";
import { findBlock } from "../draft/layout/blocks";
import { addLayout, parseSheet, SHEET_NAMES, TITLE_BLOCK, titleHeight } from "../draft/layout/sheets";
import { pagesToPdf } from "../draft/layout/pdf";
import { setHostAssets } from "../host-assets";
import { checkDraftPdf } from "../w26pohyb/draft-outcheck";
import { plotLayout } from "../draft/layout/plot";
import type { DInsert, DViewport } from "../draft/layout/types";
import { newDraftModel } from "../draft/doc";
import type { DraftModel } from "../draft/model";
import { setDraftTitle, withDraftRight, type DraftTitle } from "./draft";
import { blankLayout, mergeCells, setCell, setSide } from "./edit";
import { overlaps } from "./test-util";

const T = (): DraftTitle => {
  let l = blankLayout(150, 60, 3, 5);
  l = mergeCells(l, { r0: 0, c0: 0, r1: 1, c1: 0 });
  l = setCell(l, 0, 0, { k: "brand" });
  l = setCell(l, 0, 1, { k: "name", size: 5, bold: true });
  l = setCell(l, 1, 1, { k: "number", align: "center" });
  l = setCell(l, 0, 2, { k: "own", text: "Číslo zakázky" });
  l = setCell(l, 1, 2, { k: "scale" });
  l = setCell(l, 2, 0, { k: "format" });
  l = setCell(l, 2, 1, { k: "text", text: "Kopírování zakázáno", bg: "#eeeeee" });
  l = setCell(l, 2, 2, { k: "projection" });
  l = setSide(l, 0, 1, ["b"], 1);
  return { name: "Naše firma", layout: l, company: "Naše firma s.r.o." };
};
let n = 0;
const nid = () => `e${++n}`;
let m: DraftModel;
let id: string;
beforeEach(() => {
  const r = addLayout(newDraftModel(), { size: "A3", values: { NAZEV: "Deska", CISLO_VYKRESU: "D-1", TVRDOST: "58 HRC" } }, nid);
  m = r.model;
  id = r.id;
});
const ins = (x: DraftModel) => x.layouts![0].entities.find((e) => e.type === "insert" && (e as DInsert).block === TITLE_BLOCK) as DInsert;
const val = (x: DraftModel, tag: string) => ins(x).attribs!.find((a) => a.tag === tag)?.value;
const texts = (x: DraftModel) => plotLayout(x, id, { style: "color" }).items.flatMap((i) => (i.k === "text" ? [String((i as { s?: string }).s ?? "")] : []));

describe("vlastní razítko ve 2D", () => {
  it("hodnoty zůstanou, údaj bez políčka se vypíše nad razítkem a výřez uhne vyššímu razítku", () => {
    const o = setDraftTitle(m, T());
    expect(titleHeight(o)).toBeGreaterThanOrEqual(60);
    expect([val(o, "NAZEV"), val(o, "CISLO_VYKRESU"), val(o, "TVRDOST"), val(o, "MERITKO"), val(o, "FORMAT")]).toEqual(["Deska", "D-1", "58 HRC", val(m, "MERITKO"), "A3"]);
    expect(val(o, "CISLO_ZAKAZKY")).toBe("");
    const vp = (x: DraftModel) => x.layouts![0].entities.find((e) => e.type === "viewport") as DViewport;
    expect(vp(o).h).toBeLessThan(vp(m).h);
    const back = setDraftTitle(o, null);
    expect([val(back, "NAZEV"), val(back, "TVRDOST"), titleHeight(back)]).toEqual(["Deska", "58 HRC", 48]);
    expect(vp(back).h).toBeCloseTo(vp(m).h, 6);
    const all = texts(o);
    for (const s of ["Deska", "D-1", "58 HRC", "Kopírování zakázáno", "Naše firma s.r.o.", "Číslo zakázky"]) expect(all.join("|")).toContain(s);
  });
  it("A4 až A0: razítko leží celé na listu a texty se v něm nepřekrývají", () => {
    for (const s of SHEET_NAMES)
      for (const landscape of [true, false]) {
        const r = addLayout(setDraftTitle(newDraftModel(), T()), { size: s, landscape, values: { NAZEV: "Příruba", CISLO_VYKRESU: "MN-1", CISLO_ZAKAZKY: "Z-26-118" } }, nid);
        const b = findBlock(r.model, TITLE_BLOCK)!;
        const p = parseSheet(s)!;
        const i = ins(r.model);
        expect(i.p).toEqual([(landscape ? p.h : p.w) - 10, 10]);
        expect(overlaps(b, r.model, i)).toEqual([]);
      }
  });
  it("DXF a DWG: razítko se po uložení a novém otevření přečte i s hodnotami", async () => {
    const o = setDraftTitle(m, T());
    for (const f of ["dxf", "dwg"] as const) {
      const file = await draftExport(o, f, { name: "x" });
      const back = (await draftImport(file.name, file.data, { worker: false })).model;
      const i = back.layouts!.flatMap((l) => l.entities).find((e) => e.type === "insert" && (e as DInsert).block === TITLE_BLOCK) as DInsert;
      const v = Object.fromEntries((i.attribs ?? []).map((a) => [a.tag, a.value]));
      expect(v, f).toMatchObject({ NAZEV: "Deska", CISLO_VYKRESU: "D-1", TVRDOST: "58 HRC" });
    }
  });
  it("verze zdarma: tisk a soubory mají razítko MCAD software, výkres se nemění", () => {
    const o = setDraftTitle(m, T());
    expect(withDraftRight(o, "own")).toBe(o);
    const f = withDraftRight(o, "fixed");
    const all = texts(f).join("|");
    expect(all).toContain("MCAD software");
    expect(all).not.toContain("Naše firma");
    expect(all).toContain("Deska");
    expect(findBlock(o, TITLE_BLOCK)!.title).toBeTruthy();
    expect(texts(m).join("|")).toContain("Mnástrojárna s.r.o.");
  });
  it("bílé podbarvení se ve 2D nevytiskne černě", () => {
    const t = T();
    const bg = (c: string) => setDraftTitle(m, { ...t, layout: setCell(t.layout, 2, 1, { bg: c }) });
    const fills = (x: DraftModel) => plotLayout(x, x.layouts![0].id)!.items.filter((i) => i.k === "fill").length;
    expect(fills(bg("#ffffff"))).toBe(fills(bg("#eeeeee")) - 1);
  });
  it("tisk PDF se přečte zpět i s bílým písmem na tmavém políčku", async () => {
    setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.resolve(__dirname, "../../../public/fonts", name))).buffer });
    const t = T();
    const own = setDraftTitle(m, { ...t, layout: setCell(t.layout, 2, 1, { color: "#ffffff", bg: "#272425" }) });
    const items = plotLayout(own, own.layouts![0].id)!.items;
    expect(items.find((i) => i.k === "text" && i.s === "Kopírování zakázáno")).toMatchObject({ color: [242, 242, 242] }); // ne černě na tmavém
    const pages = [plotLayout(own, own.layouts![0].id)!];
    const pdf = await pagesToPdf(pages, { title: "x" });
    const data = pdf instanceof Uint8Array ? pdf : new Uint8Array(await (pdf as Blob).arrayBuffer());
    if (process.env.RAZITKO_OUT) fs.writeFileSync(path.join(process.env.RAZITKO_OUT, "2d.pdf"), data);
    expect((await checkDraftPdf("a.pdf", data, pages)).errors).toEqual([]);
  });
});
