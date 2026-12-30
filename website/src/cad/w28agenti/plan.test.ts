import { expect, it, describe } from "vitest";
import { parseStartWords } from "../cli/start";
import { parseAgentText } from "../agent";
import { plan, taskName } from "./plan";
import { fixTypos, smallerCandidates } from "./repair";
import { assemblyLines, partLines, SpecError, type PartSpec, type PlacedPart } from "./task-spec";

const plate: PartSpec = { shape: "plate", length: 80, width: 60, thickness: 12 };
describe("úkol → skript (AG28-01)", () => {
  it("název: pole, skript, zadání; „Díl“ za druhem úlohy je název", () => {
    expect(taskName({ script: 'nový díl "Kostka"\nkvádr 1 1 1', brief: "Držák" })).toBe("Kostka");
    expect(taskName({ script: 'nový "Kostka"' })).toBe("Kostka");
    expect(taskName({ brief: "Příruba Ø160 × 20" })).toBe("Příruba");
    for (const t of ["Díl", "Part", "Teil"]) expect(parseStartWords({ words: ["model", t] })).toMatchObject({ kind: "model", title: t });
    expect(parseStartWords({ words: ["sestava"] })).toEqual({ op: "start", kind: "assembly" });
  });
  it("skript každého tvaru projde rozborem MCADu", () => {
    const parts: PartSpec[] = [
      { ...plate, holes: [{ diameter: 9, positions: [[10, 10]], counterbore: { diameter: 15, depth: 5 } }, { thread: "M8", depth: 10, positions: [[40, 30]] }], corner_radius: 5, chamfer: 1, pockets: [{ length: 20, width: 10, depth: 4, center: [60, 30] }], material: "S235" },
      { shape: "disc", diameter: 100, thickness: 10, hub: { diameter: 50, height: 20 }, holes: [{ diameter: 9, pitch_circle: { diameter: 80, count: 6 } }] },
      { shape: "shaft", segments: [{ diameter: 20, length: 30 }, { diameter: 30, length: 50 }, { diameter: 20, length: 30 }], chamfer: 1, threads: [{ designation: "M20", length: 15, end: "right" }] },
      { shape: "tube", diameter: 50, inner_diameter: 40, length: 100 },
      { shape: "sheet_angle", length: 60, height: 40, width: 50, thickness: 2, bend_radius: 2 },
    ];
    for (const p of parts) expect(parseAgentText(partLines(p).join("\n")).errors, p.shape).toEqual([]);
  });
  it("špatný díl = místo a věta", () => {
    const at = (f: () => unknown) => {
      try {
        f();
      } catch (e) {
        return e instanceof SpecError ? e.field : e;
      }
      return "prošlo";
    };
    expect(at(() => partLines({ shape: "plate", length: -1, width: 5, thickness: 5 }))).toBe("length");
    expect(at(() => partLines({ ...plate, holes: [{ positions: [[1, 1]] }] }))).toContain("holes[0]");
    expect(at(() => partLines({ shape: "tube", diameter: 20, inner_diameter: 30, length: 5 }))).toBe("inner_diameter");
  });
  it("sestava: názvy, polohy i jedna poloha bez vnějších závorek", () => {
    const parts = [{ ...plate, name: "Deska" }, { shape: "disc", diameter: 10, thickness: 30, name: "Čep", at: [40, 30, 12] as unknown as PlacedPart["at"] }] as PlacedPart[];
    const a = assemblyLines("Uložení", parts, "ulozeni", "MCAD");
    expect(a.model).toContain('vložit "Čep" v 40 30 12 ukotvit');
    expect(parseAgentText([...a.model, ...a.drawing].join("\n")).errors).toEqual([]);
    expect(() => assemblyLines("A", [parts[0], parts[0]], "a", "MCAD")).toThrow(SpecError);
  });
  it("uložení ze zadání jde na výkres, i když ho agent do dílu nedal", () => {
    const p = plan({ goal: "package", brief: "Deska 80 × 60 × 12, díra Ø10 H7 v 40; 30", part: { ...plate, holes: [{ diameter: 10, positions: [[40, 30]] }] } }, "deska");
    expect("drawing" in p && p.drawing).toContain("výkres tolerance Ø10 H7");
  });
});
describe("oprava skriptu (AG28-02)", () => {
  it("překlep s jediným návrhem opraví, hodnotu nikdy", () => {
    const r = fixTypos("kvadrr 50 40 10\nzaoblyt 3 hrany svislé\ndíra 8 skrz v 25 20");
    expect(r.open).toEqual([]);
    expect(r.repairs).toHaveLength(2);
    expect(parseAgentText(r.script).errors).toEqual([]);
    const bad = fixTypos("kvádr 50 40\ndíra závit M7,3 skrz v 25 20");
    expect(bad.open.length).toBeGreaterThan(0);
    expect(bad.script).toContain("M7,3");
  });
  it("menší zaoblení jen jako návrh, u jiných příkazů nic", () => {
    const c = smallerCandidates("zaoblit 25 hrany svislé");
    expect(c.length).toBeGreaterThan(0);
    for (const x of c) expect(Number(/\d+(?:[.,]\d+)?/.exec(x)![0].replace(",", "."))).toBeLessThan(25);
    expect(smallerCandidates("kvádr 50 40 10")).toEqual([]);
  });
});
