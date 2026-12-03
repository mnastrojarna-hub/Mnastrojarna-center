/** Vlna 24, kolo 2, stopa s – skica, rozhraní dílu, nastavení a zbytky ozubení (regresní testy). */
import { describe, expect, it } from "vitest";
import { slotArcEntities } from "../sketch-tools";
import { analyzeSketch } from "../sketch-solver";
import { histCancelEdit } from "../pending-edit";
import { sizeForFamily } from "../ext/weld-layout";
import { emptyDoc, type CadDoc, type SketchConstraint, type SketchEntity } from "../types";

describe("QA3-B30: drážka obloukem není přeurčená", () => {
  it.each([
    [[20, 0], [0, 20], 8],
    [[20, 0], [-20, 0], 6],
    [[10, 5], [-3, 12], 4],
  ] as const)("osa %j → %j, šířka %d: 6 stupňů volnosti, žádná nadbytečná vazba", (st, en, w) => {
    const s = slotArcEntities([0, 0], [...st], [...en], w)!;
    const an = analyzeSketch(s.entities, s.constraints);
    expect(an.redundant).toEqual([]);
    expect(an.status).toBe("under");
    expect(an.dof).toBe(6);
  });
  it("tečný oblouk z konce úsečky (Totožnost + Tečně) není přeurčený; skutečně nadbytečná vazba se dál pozná", () => {
    const line: SketchEntity = { id: "l", type: "line", a: [-20, 0], b: [0, 0] };
    const arc: SketchEntity = { id: "k", type: "arc", a: [0, 0], b: [10 * Math.SQRT1_2, 10 - 10 * Math.SQRT1_2], c: [10, 10] }; // střed [0,10]
    const cons: SketchConstraint[] = [
      { id: "c1", type: "coincident", refs: [{ e: "l", k: "b" }, { e: arc.id, k: "a" }] },
      { id: "t1", type: "tangent", refs: [{ e: "l", k: "self" }, { e: arc.id, k: "self" }] },
    ];
    const an = analyzeSketch([line, arc], cons);
    expect(an.redundant).toEqual([]);
    const over = analyzeSketch([line, arc], [...cons, { id: "t2", type: "tangent", refs: [{ e: "l", k: "self" }, { e: arc.id, k: "self" }] }]);
    expect(over.redundant).toEqual(["t2"]);
  });
});

describe("QA3-B38: Storno úpravy nenechá zrušenou změnu v historii", () => {
  const d = (n: number): CadDoc => ({ ...emptyDoc("d"), name: `v${n}` });
  it("Zpět po Stornu vede na krok před úpravou, ne na zahozenou hodnotu", () => {
    const a = d(1);
    const base = d(2);
    const e1 = d(3);
    const e2 = d(4);
    const h = histCancelEdit({ past: [a, base, e1], present: e2, future: [] }, base);
    expect(h.present).toBe(base);
    expect(h.past).toEqual([a]);
    expect(h.future).toEqual([]);
  });
  it("úprava bez změny historii nemění; základ mimo historii se jen vrátí", () => {
    const base = d(2);
    const h0 = { past: [d(1)], present: base, future: [] };
    expect(histCancelEdit(h0, base)).toBe(h0);
    const h = histCancelEdit({ past: [d(1)], present: d(5), future: [] }, base);
    expect(h.present).toBe(base);
    expect(h.past.map((x) => x.name)).toEqual(["v1", "v5"]);
  });
});

describe("QA3-B39: změna rodiny profilu sjednotí velikost", () => {
  it("IPE 600 → HEB: nejbližší velikost v tabulce HEB, platná velikost zůstane", () => {
    const heb = sizeForFamily("HEB", "600");
    expect(heb).not.toBe("600");
    expect(Number(heb)).toBeGreaterThan(0);
    expect(sizeForFamily("HEB", heb)).toBe(heb);
    expect(sizeForFamily("IPE", "600")).toBe("600");
    expect(sizeForFamily("shs", "600")).toBe("600");
  });
});

describe("B09 / PAIR-07: hypoid – automatická vůle bez průniku ve výchozí poloze", () => {
  it("vůle 0 (automaticky) = ≈ 0,28·m_mn, bez ⚠ hypoid-clash; zadaná malá vůle ⚠ ponechá", async () => {
    const { solvePair, pairDefaults } = await import("../gears");
    const auto = solvePair({ kind: "hypoid", values: { ...pairDefaults("hypoid"), hand: "left", jn: 0 } });
    expect(auto.ok).toBe(true);
    expect(auto.issues.some((x) => x.code === "hypoid-clash")).toBe(false);
    const mmn = Number(auto.rows.find((r) => r.key === "mmn")!.value.replace(",", "."));
    const jn = Number(auto.rows.find((r) => r.key === "jn")!.value.replace(",", "."));
    expect(jn).toBeGreaterThanOrEqual(0.28 * mmn - 1e-9);
    const small = solvePair({ kind: "hypoid", values: { ...pairDefaults("hypoid"), hand: "left", jn: 0.3 } });
    expect(small.issues.some((x) => x.code === "hypoid-clash")).toBe(true);
  });
});

describe("QA3-U07: soukolí z průvodce má uložení pro motor", () => {
  it("čelní soukolí: čep pro každé kolo (válec v z 0…b), Ukotvit a Závěs; kuželové bez čepů", async () => {
    const { solvePair, pairDefaults, pairScript } = await import("../gears");
    const spur = pairScript(solvePair({ kind: "spur", values: { ...pairDefaults("spur") } }), "cs", { fresh: true, frame: true });
    expect(spur.filter((l) => /^válec 9\.8 21 v 0 0 0$|^válec 29\.8 20 v 0 0 0$/.test(l))).toHaveLength(2);
    expect(spur.filter((l) => l.startsWith("sestava vazba závěs"))).toHaveLength(2);
    expect(spur.indexOf("nová sestava \"Soukolí m2 z20/z60\" nový")).toBeGreaterThan(spur.findIndex((l) => l.startsWith("válec")));
    const plain = pairScript(solvePair({ kind: "spur", values: { ...pairDefaults("spur") } }));
    expect(plain.some((l) => l.includes("Čep"))).toBe(false); // textový příkaz soukolí beze změny
    const bevel = pairScript(solvePair({ kind: "bevel", values: { ...pairDefaults("bevel") } }), "cs", { fresh: true, frame: true });
    expect(bevel.some((l) => l.includes("Čep"))).toBe(false);
  });
});

describe("QA3-B117: přepnutí jazyka předá otevřené záložky", () => {
  it("zápis → převzetí jednou, pak smazáno; staré nebo poškozené se zahodí; kvóta → false", async () => {
    const { writeHandoff, takeHandoff } = await import("../lang-handoff");
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    expect(writeHandoff(store, "t1", [{ id: "t1", kind: "part", title: "A", doc: { app: "mnastrojarna-cad" } }], 1000)).toBe(true);
    const h = takeHandoff(store, 2000)!;
    expect(h.active).toBe("t1");
    expect(h.tabs[0].title).toBe("A");
    expect(takeHandoff(store, 2000)).toBeNull();
    writeHandoff(store, "t1", [{ id: "t1", kind: "part", title: "A" }], 1000);
    expect(takeHandoff(store, 1000 + 200_000)).toBeNull();
    const full = { ...store, setItem: () => { throw new Error("QuotaExceeded"); } };
    expect(writeHandoff(full, "t1", [{ id: "t1", kind: "part", title: "A" }])).toBe(false);
    expect(writeHandoff(null, "t1", [{ id: "t1", kind: "part", title: "A" }])).toBe(false);
  });
});
