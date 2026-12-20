/**
 * Kolo 18 vlny 25 – stopa „fronta“: regresní testy chyb z fronty hlášení (neutrální syntetické vstupy, vlastní texty).
 */
import { describe, expect, it } from "vitest";
import { titleDataIn } from "../drawing-notes-rules";
import { parseMotionText, type MotionCmd } from "../agent-motion";
import type { MotionViewCmd } from "../agent-motion-view";
import { pickSection, sectionPart } from "./section-pick";
import type { Vec3 } from "../types";
import "../draft/index";
import { applyDraftText } from "../draft/agent";
import { emptyDraftDoc } from "../draft/doc";

const keys = (t: string) => titleDataIn(t).map((p) => p.key);

describe("F1/F7 údaj razítka – materiál jen ze skutečného označení", () => {
  it("otáčky a identifikátor nejsou materiál", () => {
    expect(keys("Provoz 12 345 ot/min")).not.toContain("material");
    expect(keys("Otáčky 11 200 rpm")).not.toContain("material");
    expect(keys("Poloha C01")).not.toContain("material");
    expect(titleDataIn("C01", [], true).map((p) => p.key)).not.toContain("material");
  });
  it("skutečné označení materiálu zůstává", () => {
    expect(keys("Materiál C45")).toContain("material");
    expect(keys("C45E")).toContain("material");
    expect(keys("Ocel 11 523")).toContain("material");
    expect(keys("S235")).toContain("material");
  });
});

describe("F5 pohyb pohled uložit – vlastní kamera", () => {
  const view = (line: string): MotionViewCmd => {
    const c = parseMotionText(line);
    expect(c.op, line).toBe("view");
    return (c as Extract<MotionCmd, { op: "view" }>).cmd;
  };
  it("kamera směr … cíl … výška bez předvolby", () => {
    expect(view('pohyb pohled uložit "Celek" bez řezu kamera směr 1 -1.5 2 cíl 0 0 30 výška 400')).toEqual({ k: "save", name: "Celek", section: null, camera: { dir: [1, -1.5, 2], target: [0, 0, 30], height: 400 } });
    expect(view('pohyb pohled uložit "Celek" kamera přední')).toMatchObject({ camera: { view: "front" } });
    expect(() => view('pohyb pohled uložit "Celek" kamera bokem')).toThrow(/kamera/);
  });
});

describe("F4 výkres z modelu – výchozí řez tělesem", () => {
  const bb = (a: Vec3, b: Vec3): [Vec3, Vec3] => [a, b];
  it("válec mimo Y = 0: řez osou", () => {
    const p = pickSection([{ type: "cylinder", axis: "z", position: [0, 10.5, 0], mode: "new" }], bb([-5, 5.5, 0], [5, 15.5, 20]))!;
    expect(p).toMatchObject({ plane: "XZ", coord: 10.5, by: "axis" });
    expect(sectionPart(p)).toBe("řez XZ odsazení -10.5");
  });
  it("osa Y: rovina YZ osou", () => {
    expect(pickSection([{ type: "cylinder", axis: "y", position: [7, 0, 0], mode: "new" }], bb([2, 0, -5], [12, 30, 5]))).toMatchObject({ plane: "YZ", coord: 7, by: "axis" });
  });
  it("hranol mimo počátek: řez středem obálky", () => {
    expect(pickSection([{ type: "extrude" }], bb([0, 5.5, 0], [60, 15.5, 20]))).toMatchObject({ plane: "XZ", coord: 10.5, by: "center" });
  });
  it("osa díry mimo těleso se nevybere", () => {
    expect(pickSection([{ type: "cylinder", axis: "z", position: [0, 0, 0], mode: "cut" }], bb([0, 5, 0], [10, 9, 4]))).toMatchObject({ coord: 7, by: "center" });
  });
});

describe("F12 pružina – zdvih větší, než dá: hláška nabídne L0 / n", () => {
  const base = { d: 2.5, De: 18, ends: "ground", material: "SH", nu: "0.5" };
  const sugg = (t: string) => {
    const m = /L0 ([\d,]+) mm, n ([\d,]+)/.exec(t);
    return m ? { L0: Number(m[1].replace(",", ".")), n: Number(m[2].replace(",", ".")) } : null;
  };
  it("vzpěr: návrh je ověřený výpočtem (zdvih bez vzpěru a nad Ln + Sa)", async () => {
    const { calcCompression } = await import("../springs/compression");
    const r = calcCompression({ ...base, L0: 120, n: 20, L1: 110, L2: 80 } as never);
    const w = r.issues.find((i) => /vybočí/.test(i.text))!;
    const s = sugg(w.text)!;
    expect(s).not.toBeNull();
    const q = calcCompression({ ...base, L0: s.L0, n: s.n, L2: s.L0 - 40 } as never);
    expect(q.issues.filter((i) => /vybočí|doraz|Ln \+ Sa/.test(i.text))).toEqual([]);
  });
  it("pracovní délka pod Ln: návrh dá požadovaný zdvih", async () => {
    const { calcCompression } = await import("../springs/compression");
    const r = calcCompression({ ...base, L0: 60, n: 15, L2: 30 } as never);
    const e = r.issues.find((i) => /kratší než délka na doraz/.test(i.text))!;
    const s = sugg(e.text)!;
    const q = calcCompression({ ...base, L0: s.L0, n: s.n, L2: s.L0 - 30 } as never);
    expect(q.issues.filter((i) => i.level === "error" || /vybočí|Ln \+ Sa/.test(i.text))).toEqual([]);
  });
});

describe("F1 2D příkazy z fronty: křivka s opakovaným režimem, text s údajem, kód pravidla", () => {
  it("křivka: oblouk za obloukem, úsečka za úsečkou, uzavřít – jedna entita", async () => {
    const r = await applyDraftText(emptyDraftDoc("T"), "křivka 0,0 10,0 úsečka 20,0 oblouk druhý 25,5 20,10 oblouk druhý 15,15 10,10 úsečka 0,10 uzavřít; šrafa vzor ANSI31 měřítko 1.4 úhel 0 5,5");
    expect(r.results.map((x) => [x.ok, x.error ?? ""])).toEqual([[true, ""], [true, ""]]);
    const pl = r.doc.draft!.entities.find((e) => e.type === "polyline") as { pts: unknown[]; closed?: boolean };
    expect(pl.pts).toHaveLength(6);
    expect(pl.closed).toBe(true);
  });
  it("text s otáčkami / identifikátorem projde, skutečný materiál ne – a nese kód pravidla", async () => {
    const r = await applyDraftText(emptyDraftDoc("T"), 'text 10,10 3 0 "Provoz 12 345 ot/min"; text 10,20 3 0 "Poloha C01"; text 10,30 3 0 "Ocel 11 523"');
    expect(r.results.map((x) => x.ok)).toEqual([true, true, false]);
    expect(Object.values(r.logCode ?? {})).toEqual(["drawing.note-title-data"]);
  });
});
