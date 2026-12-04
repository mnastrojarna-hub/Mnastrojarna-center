/**
 * Vlna 24, kolo 4, stopa m – duplicity z protokolu 4. 12. ověřené na HEAD scénářem 4. 12. (vlastní neutrální data):
 *  - SV-012 (QA3-B134): kusovník řezů jäklu 50 × 30 × 3 s pokosem v rohu – panel (text) i CSV stejná konvence úhlu
 *    (0° = kolmý řez, 45° = pokos), řádek po řádku; dřív panel 90°/45°, CSV 0°/45°;
 *  - SK-039 (QA3-B30): rozložený obdélník 48 × 38 → Zaoblit roh R4 (2 × Totožnost + 2 × Tečně jako nástroj skicáře)
 *    není přeurčený; dřív „Přeurčeno – nadbytečné vazby 1“;
 *  - SPRING-01 (QA3-B14): tlačná pružina nerez 1.4310, levá, De 20, L0 50 → materiál dílu nerez a označení
 *    EN 10270-3-1.4310 i po uložení a znovuotevření (JSON);
 *  - NFC-01 (QA3-U48): dvě větve Ø6 u dílu Z 0 … 10 s výchozí hloubkou pod spodní plochou kanály díl minou – aplikace to
 *    pozná předem (nic nevyvrtá a řekne proč); „V dílu“ s hloubkou 5 leží celé v dílu.
 */
import { describe, expect, it, vi } from "vitest";
import { coolingCircuit, coolingMissesPart, coolingSpan, defaultCooling } from "../mold";
import { explode, filletLines } from "../sketch-ops";
import { analyzeSketch } from "../sketch-solver";
import { emptyDoc, type CadDoc, type Feature, type SketchConstraint, type SketchEntity, type Vec3 } from "../types";
import { newExtFeature } from "../defaults";
import "../ext/index";
import { cutList, cutListCsv, cutListText } from "../ext/weld-layout";

vi.mock("@/components/cad/springs/spring-wizard", () => ({ openSpringWizard: async () => null }));
const { springPartDoc } = await import("@/components/cad/springs/create");

describe("SV-012 (QA3-B134): kusovník řezů – jedna konvence úhlu v panelu i CSV", () => {
  it("jäkl 50 × 30 × 3 do L s pokosem: 0°/45° a 45°/0° v textu i v CSV, žádných 90°", () => {
    const d = emptyDoc("Rám L");
    const sk = { id: "s", name: "Osa", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "a", type: "line", a: [-50, 0], b: [90, 0] }, { id: "b", type: "line", a: [90, 0], b: [90, 70] }], constraints: [], dims: [] } as unknown as Feature;
    const m = newExtFeature({ ...d, features: [sk] }, "weld.member", {});
    if (m.type === "ext") m.data = { ...m.data, sketchId: "s", family: "rhs", w: 50, h: 30, t: 3, align: "center", angle: 0, corner: "mitre", gap: 0, extStart: 0, extEnd: 0, separate: true, mode: "add" };
    const doc: CadDoc = { ...d, features: [sk, m] };
    const { rows } = cutList(doc);
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => [r.angleA, r.angleB].sort())).toEqual([[0, 45], [0, 45]]);
    const text = cutListText(doc);
    expect(text).not.toMatch(/90°/);
    const csv = cutListCsv(doc).replace(/^﻿/, "").split("\r\n");
    expect(csv[0]).toContain("Řez A [° od kolmého řezu]");
    const tLines = text.split("\n").slice(2, 2 + rows.length);
    rows.forEach((r, i) => {
      const cells = csv[i + 1].split(";");
      expect([Number(cells[4]), Number(cells[5])]).toEqual([r.angleA, r.angleB]);
      expect(tLines[i]).toMatch(new RegExp(`\\s${r.angleA}°\\s+${r.angleB}°\\s`));
    });
  });
});

describe("SK-039 (QA3-B30): Zaoblit roh R4 na rozloženém obdélníku není přeurčené", () => {
  it("2 × Totožnost + 2 × Tečně (jako nástroj Zaoblit roh) – žádná nadbytečná vazba, 15 stupňů volnosti", () => {
    const lines = explode({ id: "r", type: "rect", cx: 0, cy: 0, w: 48, h: 38, r: 0, angle: 0 } as SketchEntity);
    expect(lines).toHaveLength(4);
    expect(analyzeSketch(lines, []).dof).toBe(16);
    type L = Extract<SketchEntity, { type: "line" }>;
    const top = lines.find((l) => l.type === "line" && l.a[1] === 19 && l.b[1] === 19) as L;
    const left = lines.find((l) => l.type === "line" && l.a[0] === -24 && l.b[0] === -24) as L;
    const res = filletLines(lines, top.id, left.id, 4)!;
    const arc = res.find((x) => !lines.some((o) => o.id === x.id)) as Extract<SketchEntity, { type: "arc" }>;
    expect(arc.type).toBe("arc");
    // stejné vazby jako sketcher.tsx (nástroj fillet): totožnost konců úseček s konci oblouku + tečnost obou úseček
    const near = (l: L, p: [number, number]) => (Math.hypot(l.a[0] - p[0], l.a[1] - p[1]) < Math.hypot(l.b[0] - p[0], l.b[1] - p[1]) ? "a" : "b");
    const l1 = res.find((x) => x.id === top.id) as L;
    const l2 = res.find((x) => x.id === left.id) as L;
    const cons = [
      { id: "c1", type: "coincident", refs: [{ e: top.id, k: near(l1, arc.a) }, { e: arc.id, k: "a" }] },
      { id: "c2", type: "coincident", refs: [{ e: left.id, k: near(l2, arc.c) }, { e: arc.id, k: "c" }] },
      { id: "t1", type: "tangent", refs: [{ e: top.id, k: "self" }, { e: arc.id, k: "self" }] },
      { id: "t2", type: "tangent", refs: [{ e: left.id, k: "self" }, { e: arc.id, k: "self" }] },
    ] as SketchConstraint[];
    const an = analyzeSketch(res, cons);
    expect(an.redundant).toEqual([]);
    expect(an.conflicts).toEqual([]);
    expect(an.status).toBe("under");
    expect(an.dof).toBe(15);
  });
});

describe("SPRING-01 (QA3-B14): materiál pružiny v dílu i po znovuotevření", () => {
  it("nerez 1.4310 levá, De 20, L0 50 → nerez / EN 10270-3-1.4310; po JSON uložení a načtení beze změny", () => {
    const d = springPartDoc("spring.compression", "Tlačná pružina", { d: 2, De: 20, L0: 50, n: 8, material: "1.4310", hand: "left" });
    expect([d.material, d.materialName]).toEqual(["nerez", "EN 10270-3-1.4310"]);
    const back = JSON.parse(JSON.stringify(d)) as CadDoc;
    expect([back.material, back.materialName]).toEqual(["nerez", "EN 10270-3-1.4310"]);
  });
});

describe("NFC-01 (QA3-U48): chladicí kanály, které díl minou, se nevyvrtají potichu", () => {
  const bbox: [Vec3, Vec3] = [[0, 0, 0], [120, 80, 10]];
  it("dvě větve Ø6 s výchozí hloubkou pod spodní plochou: mimo díl – akce Vrtat do dílu to pozná předem", () => {
    const p = { ...defaultCooling(bbox), diameter: 6, rows: 2 };
    expect(coolingSpan(p).fit).toBe("outside");
    expect(coolingMissesPart(p)).toBe(true);
  });
  it("„V dílu – deska s dutinou“, hloubka 5: kanály celé v dílu (Z 2 … 8)", () => {
    const p = { ...defaultCooling(bbox), diameter: 6, rows: 2, depth: 5, from: "top" as const };
    expect(coolingSpan(p)).toMatchObject({ lo: 2, hi: 8, fit: "inside" });
    expect(coolingMissesPart(p)).toBe(false);
    expect(coolingCircuit(p).features.filter((f) => f.type === "cylinder").length).toBeGreaterThanOrEqual(2);
  });
});
