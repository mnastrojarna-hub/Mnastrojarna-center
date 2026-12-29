/** Vlna 26 (M1, M26-08 / A21): změna jen druhu materiálu a směr natočení děr – dřív falešné HOTOVO. */
import { describe, expect, it } from "vitest";
import { materialFindings } from "../w25a21f/brief-material";
import type { Feature } from "../types";
import { briefRepeats, modelRepeats, repeatVerdict } from "./pocet-prvku";
import { turnDirection } from "./smer-natoceni";

const kinds = (brief: string, name: string, material = "ocel") => materialFindings([brief], { material, materialName: name }).map((f) => f.kind);
describe("změna druhu materiálu bez označení", () => {
  it.each(["Deska 100 × 60 × 12, materiál S235. Materiál nově hliník.", "Deska 100 × 60 × 12, materiál S235. Místo S235 použít hliník.", "Plate 100 × 60 × 12, material S235. Change the material to aluminium.", "Platte 100 × 60 × 12, Werkstoff S235. Werkstoff jetzt Aluminium."])("%s", (b) => {
    expect(kinds(b, "S235")).toEqual(["mismatch"]);
    expect(kinds(b, "AlMg3", "hlinik")).toEqual([]);
  });
  it("pozdější označení druh zase zruší; bez věty změny platí označení", () => {
    const b = "Deska, materiál S235. Materiál nově hliník. Materiál změnit na 1.4301.";
    expect(kinds(b, "1.4301", "nerez")).toEqual([]);
    expect(kinds(b, "AlMg3", "hlinik")).toEqual(["mismatch"]);
    expect(kinds("Deska z oceli S235 k hliníkovému rámu.", "S235")).toEqual([]);
  });
});
describe("směr natočení", () => {
  it("cs / en / de", () => {
    for (const t of ["pootočené o 15° proti směru hodinových ručiček", "rotated 15° counter-clockwise", "um 15° gegen den Uhrzeigersinn gedreht"]) expect(turnDirection(t), t).toBe(1);
    for (const t of ["pootočené o 15° po směru hodinových ručiček", "rotated 15° clockwise", "um 15° im Uhrzeigersinn gedreht"]) expect(turnDirection(t), t).toBe(-1);
    expect(turnDirection("pootočené o 15°")).toBeNull();
  });
});

describe("počet lopatek, žeber a drážek", () => {
  const feats = (...xs: object[]) => xs.map((x, i) => ({ id: `f${i}`, name: `f${i}`, ...x })) as unknown as Feature[];
  const open = (brief: string, fs: Feature[]) => {
    const v = { open: [] as string[], pending: 0 };
    repeatVerdict(v as never, [brief], { features: fs });
    return v.open.length;
  };
  it("čte cs / en / de; rozměr ani počet děr není počet prvků", () => {
    expect(briefRepeats(["Kolo, 16 hladkých lopatek"])).toEqual([{ n: 16, word: "lopatek" }]);
    expect(briefRepeats(["wheel with 12 blades", "Rad mit 8 Schaufeln", "4 žebra tl. 5"]).map((x) => x.n)).toEqual([12, 8, 4]);
    expect(briefRepeats(["drážka 8 × 30", "4 díry Ø8, drážka šířky 6", "deska 100 × 60 slot 8"])).toEqual([]);
  });
  it("model bez lopatek = otázka; pole, samostatné prvky i import ne", () => {
    const disk = { type: "cylinder" };
    expect(open("Kolo, 16 lopatek", feats(disk, { type: "hole" }))).toBe(1);
    expect(open("Kolo, 16 lopatek", feats(disk, { type: "hole" }, { type: "pattern", kind: "circular", featureId: "f1", count: 16 }))).toBe(1); // 16 děr nejsou lopatky
    expect(open("Kolo, 16 lopatek", feats(disk, { type: "loft" }, { type: "pattern", kind: "circular", featureId: "f1", count: 16 }))).toBe(0);
    expect(open("Deska, 3 žebra", feats({ type: "box" }, { type: "rib" }, { type: "rib" }, { type: "rib" }))).toBe(0);
    expect(modelRepeats(feats({ type: "import" }))).toBeNull();
  });
});
