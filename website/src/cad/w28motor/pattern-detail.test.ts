import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "@/cad/w26drobnosti/real-run";
import type { DrawingAnnotation, Vec2 } from "../types";

/** disk s 12 souměrnými zubatými drážkami (vymyšlené rozměry) */
const DISK = `nový díl "Disk VTT 1. stupně"
materiál Inconel 718
skica XZ: čára -22 287.494 -22 328 22 328 22 287.494 9 272.921 9 190 28 160 28 82 -28 82 -28 160 -9 190 -9 205 -66.2 205 -66.2 240 -9 240 -9 272.921 uzavřít
rotovat osa X
skica YZ odsazení -60: čára -7.095 333.3 -7.095 328.8 -6.221 321.805 -9.719 317.141 -9.136 314.809 -4.472 309.563 -7.387 305.482 -6.804 303.151 -3.598 299.353 3.598 299.353 6.804 303.151 7.387 305.482 4.472 309.563 9.136 314.809 9.719 317.141 6.221 321.805 7.095 328.8 7.095 333.3 uzavřít
vysunout 120 odebrat
pole kruhové 12 osa X
výkres auto
výkres stav
`;

describe("MO28-36: profil opakované drážky v detailu", () => {
  it("automatický výkres založí detail se šířkami přes osu a úhly jen na jedné straně", async () => {
    await realKernel();
    const ws = new MemoryWorkspace();
    const r = JSON.stringify(await runReal(DISK, {}, ws));
    expect(r).not.toContain("dims-incomplete");
    expect(r).not.toContain("drawing.overlap");
    const sheet = ws.listDocs().map((d) => d.doc).flatMap((d) => (d as unknown as { drawings?: { options: { details?: { label: string }[] }; annotations: DrawingAnnotation[] }[] }).drawings ?? [])[0];
    expect(sheet.options.details).toHaveLength(1);
    const inDet = sheet.annotations.filter((a) => (a as { det?: unknown }).det) as unknown as { kind: string; det: { p1: Vec2; p2: Vec2 } }[];
    const width = inDet.filter((a) => a.kind !== "angle");
    const angs = inDet.filter((a) => a.kind === "angle");
    expect(width.length).toBeGreaterThanOrEqual(7);
    // šířky jsou souměrné k ose výskytu, v pohledu nezůstal jediný úhel
    for (const w of width) expect(Math.min(Math.abs(w.det.p1[0] + w.det.p2[0]), Math.abs(w.det.p1[1] + w.det.p2[1]))).toBeLessThan(0.01);
    expect(angs).toHaveLength(7);
    expect(sheet.annotations.filter((a) => a.type === "dim" && a.kind === "angle" && a.view !== "sheet")).toHaveLength(0);
  }, 240_000);

  it("úhel dvou hran jde v detailu zadat i příkazem", async () => {
    await realKernel();
    const r = JSON.stringify(await runReal(`nový díl "Klín"\nmateriál C45\nskica XZ: čára 0 0 60 0 60 20 40 20 30 10 0 10 uzavřít\nvysunout 20\nvýkres A3 měřítko 1:1 pohledy přední\nvýkres detail přední v 35 15 poloměr 12 měřítko 2:1\nvýkres kóta úhel pohled detail A 30 10 40 20 30 10 24 10\nvýkres stav\n`));
    expect(r).toMatch(/kóta (135|45)° \(detail A/);
  }, 120_000);

  it("MO28-40: drobný souměrný zámek na konci dlouhého dílu dostane detail se šířkami přes osu", async () => {
    await realKernel();
    const ws = new MemoryWorkspace();
    const r = JSON.stringify(await runReal(`nový díl "Lopatka"\nmateriál C45\nkvádr 48 14 200 v -24 -7 20\nskica YZ odsazení -24: čára -4.7 20 -4.1 15.5 -6.5 12.3 -6.1 10.8 -3 7.2 -4.9 4.4 -4.5 2.8 -2.4 0.3 2.4 0.3 4.5 2.8 4.9 4.4 3 7.2 6.1 10.8 6.5 12.3 4.1 15.5 4.7 20 uzavřít\nvysunout 48\nvýkres auto\nvýkres stav\n`, {}, ws));
    expect(r).not.toContain("dims-incomplete");
    expect(r).not.toContain("drawing.overlap");
    const sheet = ws.listDocs().flatMap((d) => (d.doc as unknown as { drawings?: { options: { details?: { scale: number }[] }; annotations: DrawingAnnotation[] }[] }).drawings ?? [])[0];
    expect(sheet.options.details?.length).toBeGreaterThanOrEqual(1);
    expect(sheet.annotations.some((a) => a.type === "centerline")).toBe(true);
    expect(sheet.annotations.filter((a) => (a as { det?: unknown }).det && a.type === "dim" && a.kind === "angle").length).toBeGreaterThanOrEqual(6);
    // v pohledu nezůstal řebřík souřadnic
    expect(sheet.annotations.filter((a) => a.type === "dim" && (a as { ord?: boolean }).ord).length).toBeLessThan(8);
  }, 240_000);
});
