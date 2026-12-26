/** Vlna 24, kolo 2, stopa s – skica, rozhraní dílu, nastavení a zbytky ozubení (regresní testy). */
import { describe, expect, it } from "vitest";
import { slotArcEntities } from "../sketch-tools";
import { analyzeSketch } from "../sketch-solver";
import { histCancelEdit, resultIsStale } from "../pending-edit";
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

describe("QA3-U03 / U30: Bod na křivce mimo nakreslenou úsečku / oblouk", () => {
  it("bod na prodloužení úsečky se pozná, bod na úsečce ne; oblouk podobně", async () => {
    const { pointOnCurveOutside } = await import("../sketch-tools");
    const { solveSketch } = await import("../sketch-solver");
    const line: SketchEntity = { id: "l", type: "line", a: [-30, -20], b: [-10, -20] };
    const pt: SketchEntity = { id: "p", type: "point", p: [0, -52] };
    const c: SketchConstraint = { id: "c", type: "pointOnCurve", refs: [{ e: "p", k: "p" }, { e: "l", k: "self" }] };
    const fixL: SketchConstraint = { id: "f", type: "fixed", refs: [{ e: "l", k: "self" }], value: [-30, -20, -10, -20] };
    const r = solveSketch([line, pt], [fixL, c]);
    const out = pointOnCurveOutside(r.entities, c)!;
    expect(out.curve).toBe("line");
    expect(out.p[1]).toBeCloseTo(-20, 4);
    expect(pointOnCurveOutside([line, { ...pt, p: [-20, -20] }], c)).toBeNull();
    const arc: SketchEntity = { id: "k", type: "arc", a: [10, 0], b: [0, 10], c: [-10, 0] }; // horní půlkruh
    const ca: SketchConstraint = { id: "ca", type: "pointOnCurve", refs: [{ e: "p", k: "p" }, { e: "k", k: "self" }] };
    expect(pointOnCurveOutside([arc, { ...pt, p: [0, -10] }], ca)?.curve).toBe("arc");
    expect(pointOnCurveOutside([arc, { ...pt, p: [0, 10] }], ca)).toBeNull();
  });
});

describe("QA3-U31: srozumitelná chyba vysunutí při dotyku profilů", () => {
  it("replicad „Point … not on curve CIRCLE“ → česká věta s místem a návodem", async () => {
    const { humanError } = await import("../build");
    const t = humanError(new Error("Point (-12,40) not on curve CIRCLE (4,40) - (-12,40), 0.000000000"));
    expect(t).not.toMatch(/not on curve|CIRCLE/);
    expect(t).toMatch(/\[-12; 40\]/);
    expect(t).toMatch(/kružnice nebo oblouk/);
    expect(t).toMatch(/dotýkají/);
  });
});

describe("QA3-U34: převod PDF nezaloží lomenou čáru s desítkami tisíc bodů", () => {
  it("jemně dělená křivka (20 000 úseků) se zjednoduší v toleranci, tvar zůstane do 0,01 mm", async () => {
    const { pdfPathsToEntities, simplifyRun } = await import("../pdf-vector");
    const N = 20000;
    const pts: [number, number][] = Array.from({ length: N + 1 }, (_, i) => {
      const t = (i / N) * Math.PI;
      return [40 * Math.cos(t) + 3 * Math.sin(5 * t), 30 * Math.sin(t)];
    });
    const path = { start: pts[0], segs: pts.slice(1).map((b) => ({ k: "L" as const, b })), closed: false, stroke: true, fill: false };
    const r = pdfPathsToEntities([path as never], (p) => p);
    const pl = r.entities.find((e) => e.type === "polyline") as Extract<SketchEntity, { type: "polyline" }>;
    expect(pl).toBeTruthy();
    expect(pl.points.length).toBeLessThan(800);
    // každý původní bod leží do tolerance od zjednodušené čáry
    const near = (p: [number, number]) => {
      let m = Infinity;
      for (let i = 1; i < pl.points.length; i++) {
        const a = pl.points[i - 1];
        const b = pl.points[i];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
        m = Math.min(m, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy));
      }
      return m;
    };
    for (let i = 0; i <= N; i += 97) expect(near(pts[i])).toBeLessThan(0.0105);
    // uzavřený čtverec zůstane čtvercem
    const sq: [number, number][] = [[0, 0], [5, 0], [10, 0], [10, 5], [10, 10], [5, 10], [0, 10], [0, 5]];
    expect(simplifyRun(sq, 0.01, true)).toHaveLength(4);
  });
});

describe("QA3-U45: nový stav dílu nepřebije odvozené proměnné", () => {
  it("do stavu jdou jen proměnné zadané číslem", async () => {
    const { configSnapshot } = await import("../params");
    const snap = configSnapshot([{ name: "delka", expr: "60" }, { name: "sirka", expr: "delka/2" }, { name: "t", expr: "2,5" }], { delka: 60, sirka: 30, t: 2.5 });
    expect(snap).toEqual({ delka: 60, t: 2.5 });
  });
});

describe("QA3-U54: konflikt zkratek v témže kontextu", () => {
  it("H u Díry: přiřazení H Zaoblení je konflikt; ve skice ne", async () => {
    const { shortcutConflict, DEFAULT_SHORTCUTS, DEFAULT_SKETCH_SHORTCUTS } = await import("../settings");
    const [holeId, combo] = Object.entries(DEFAULT_SHORTCUTS).find(([, v]) => v)!;
    const other = Object.keys(DEFAULT_SHORTCUTS).find((k) => k !== holeId)!;
    expect(shortcutConflict(null, "model", other, combo)).toBe(holeId);
    expect(shortcutConflict(null, "model", holeId, combo)).toBeNull();
    const skId = Object.keys(DEFAULT_SKETCH_SHORTCUTS)[0];
    expect(shortcutConflict(null, "sketch", skId, "Ctrl+Alt+Shift+F12")).toBeNull();
    expect(shortcutConflict({ [holeId]: "" }, "model", other, combo)).toBeNull(); // uvolněná klávesa
  });
});

describe("QA3-U55: šablona hlavičky uložená z Razítka je vidět v Nastavení", () => {
  it("stav aplikace bez šablon + úložiště se šablonou → šablona i výchozí převzaty", async () => {
    const { withStoredTemplates, DEFAULT_SETTINGS } = await import("../settings");
    const rec = { name: "Hlavička A", kind: "tool" } as never;
    const stored = { ...DEFAULT_SETTINGS, titleTemplates: [rec], titleTemplateDefault: "Hlavička A" };
    const r = withStoredTemplates({ ...DEFAULT_SETTINGS, display: "wireframe" } as never, stored as never);
    expect(r.titleTemplates).toEqual([rec]);
    expect(r.titleTemplateDefault).toBe("Hlavička A");
    expect((r as { display: string }).display).toBe("wireframe");
  });
});

describe("QA3-U157: automatický název pružiny jde s rozměry", () => {
  it("titul výpočtu se přepíše, uživatelský název zůstane", async () => {
    const { springAutoRename, springCalc, discOuterSizes } = await import("../springs");
    const before = { series: "A", De: 40 };
    const auto = springCalc("spring.disc", before).title;
    const De = discOuterSizes("C").slice(-1)[0];
    const n = springAutoRename("spring.disc", before, { series: "C", De }, auto);
    expect(n).toBe(springCalc("spring.disc", { series: "C", De }).title);
    expect(n).not.toBe(auto);
    expect(springAutoRename("spring.disc", before, { series: "C", De }, "Moje pružina")).toBeNull();
    expect(springAutoRename("spring.disc", before, { ns: 2 }, auto)).toBeNull();
  });
});

describe("QA3-U152: návod neslibuje obnovu záložek bez úložiště", () => {
  it("text o záložkách je podmíněný a verze je aktuální", async () => {
    const { CAD_DOCS_META } = await import("@/content/cad-docs");
    const src = JSON.stringify(await import("@/content/cad-docs"));
    expect(src).not.toContain("Záložky se pamatují i po obnovení stránky");
    expect(src).toContain("ve výchozím režimu **Neukládat** žije práce jen v této kartě");
    expect(CAD_DOCS_META.updated >= "2026-12-03").toBe(true);
  });
});

describe("QA3-B43: Tloušťka stěn nad aktuální sítí", () => {
  it("výsledek neplatí při stavbě, jiném dokumentu nebo jiné geometrii", () => {
    const r = { key: "d1", geo: "g1" };
    expect(resultIsStale(false, r, "d1", "g1")).toBe(false);
    expect(resultIsStale(true, r, "d1", "g1")).toBe(true);
    expect(resultIsStale(false, null, "d1", "g1")).toBe(true);
    expect(resultIsStale(false, r, "d2", "g1")).toBe(true);
    expect(resultIsStale(false, r, "d1", "g2")).toBe(true);
  });
});
