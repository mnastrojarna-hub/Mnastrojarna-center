/**
 * Vlna 24, kolo 2, stopa m1 – vazby, pole a komponenty sestavy (neutrální geometrie):
 *  B96 Dráha po oblouku · B97 preferovaná strana z opačného dorazu · B98/B99 hodnota převodu / posuvu · B101 vačka rovina/rovina ·
 *  B115 pole · B116 odebrání komponenty · U113 název instance · U115 změna kroku průvodce · U118/U119 meze · U120 flip ·
 *  U121 odchylka převodu ve stupních · U124 souhrn otáček · U125/U122/U126 vysvětlení v průvodci · U127 konflikt · U151 odklon ploch.
 */
import { describe, expect, it } from "vitest";
import { finishContextEdit, type AsmEnv } from "./asm-agent";
import { emptyAssembly, partComponent, patternComponent, patternIssue, removeComponents, transformPoint } from "./assembly";
import { KIN_SPEC, kinLimitsIssue, kinRefIssue, kinValueIssue, mateHasFlip, pickSlot, resetSlot } from "./mate-spec";
import { kinCtx, measureMate, solveMates, type FaceGeo, type GeoProvider, type PendingMate } from "./mates";
import { conflictText, solveStatic } from "./mates-static";
import { curveNearest, poseOf } from "./mates-kin";
import { groupLines } from "./motion-groups";
import { devText, mateDev } from "./motion-quasi";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MateRef, type Placement, type Vec3 } from "./types";

type Geos = Record<string, Record<string, FaceGeo>>;
const provider = (G: Geos): GeoProvider => (r) => G[r.compId]?.[`f${r.face}`] ?? null;
const P = (position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });
const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
const asm = (comps: AsmComponent[], mates: Mate[]): CadDoc => ({ ...emptyDoc("T"), kind: "assembly", components: comps, mates });
const f = (compId: string, face: number): MateRef => ({ compId, face });
const plane = (origin: Vec3, normal: Vec3): FaceGeo => ({ kind: "plane", origin, normal });
const cyl = (origin: Vec3, normal: Vec3, radius: number): FaceGeo => ({ kind: "cylinder", origin, normal, radius });
const at = (r: { components: AsmComponent[] }, id: string) => r.components.find((c) => c.id === id)!.placement;
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** půlkruh R10 se středem (80,40,10) v rovině XY, konce (80,50,10) → (90,40,10) → (80,30,10) */
const halfArc = (): FaceGeo => {
  const pts: Vec3[] = [];
  for (let i = 0; i <= 32; i++) {
    const a = Math.PI / 2 - (Math.PI * i) / 32;
    pts.push([80 + 10 * Math.cos(a), 40 + 10 * Math.sin(a), 10]);
  }
  return { kind: "circle", origin: [80, 40, 10], normal: [0, 0, 1], radius: 10, pts };
};

describe("vazby – vlna 24, kolo 2 (m1)", () => {
  it("B96: Dráha po oblouku – bod mimo rozsah hrany na bližší konec, výsledek leží na vybrané půlce", () => {
    const arc = halfArc();
    expect(curveNearest(arc, [60, 40, 10])!.q[0]).toBeGreaterThan(79.999); // dřív (70,40,10) na protější půlce
    expect(dist(curveNearest(arc, [100, 41, 10])!.q, [90, 41 - 0, 10])).toBeLessThan(1.1);
    const G: Geos = { B: { f0: arc }, A: { f0: { kind: "point", origin: [0, 0, 0], normal: [0, 0, 1] } } };
    const r = solveMates(asm([comp("B", P(), true), comp("A", P([60, 40, 0]))], [{ id: "m", type: "path", a: f("A", 0), b: f("B", 0) }]), provider(G));
    const p = transformPoint(at(r, "A"), [0, 0, 0]);
    expect(r.status.m).toBe("ok");
    expect(Math.abs(dist(p, [80, 40, 10]) - 10)).toBeLessThan(1e-4);
    expect(p[0]).toBeGreaterThan(80 - 1e-4); // na vybraném půlkruhu (X 80…90), ne (70,40,10)
  });

  it("B97: preferovaná strana meze z opačného dorazu díl přesune (min → max i max → min)", () => {
    const G: Geos = { B: { f0: plane([0, 0, 10], [0, 0, 1]) }, A: { f0: plane([0, 0, 0], [0, 0, -1]) } };
    for (const [z, pref, want] of [[15, "max", 25], [25, "min", 15], [20, "max", 25]] as const) {
      const m: Mate = { id: "m", type: "limitDistance", a: f("A", 0), b: f("B", 0), min: 5, max: 15, prefer: pref };
      const r = solveStatic(asm([comp("B", P(), true), comp("A", P([0, 0, z]))], [m]), provider(G), null, { equilibrium: true });
      expect(at(r, "A").position[2], `${z} → ${pref}`).toBeCloseTo(want, 4);
      expect(r.status.m).toBe("ok");
    }
  });

  it("B98 / B99: poměr ozubení kladný, posuv hřebene a stoupání nenulové – stejné pravidlo pro vytvoření i editaci", () => {
    expect(kinValueIssue("gear", 0)).toMatch(/kladné číslo/);
    expect(kinValueIssue("gear", -2)).toMatch(/Smysl otáčení/);
    expect(kinValueIssue("gear", 2)).toBeNull();
    expect(kinValueIssue("rack", 0)).toMatch(/nesmí být 0/);
    expect(kinValueIssue("rack", -120)).toBeNull(); // záporný posuv = obrácený směr (zdokumentováno)
    expect(kinValueIssue("screw", 0)).toMatch(/nesmí být 0/);
    expect(kinValueIssue("slot", 0)).toBeNull();
  });

  it("B101: vačka rovina na rovinné ploše = plošný dotyk (bez naklopení a mezery)", () => {
    const top = { ...plane([50, 40, 10], [0, 0, 1]), pts: [[0, 0, 10], [100, 0, 10], [100, 80, 10], [0, 80, 10]] as Vec3[], tris: [0, 1, 2, 0, 2, 3] };
    const G: Geos = { B: { f0: top }, A: { f0: plane([0, 0, 0], [0, 0, -1]) } };
    const r = solveMates(asm([comp("B", P(), true), comp("A", P([50, 20, 0]))], [{ id: "m", type: "cam", a: f("A", 0), b: f("B", 0) }]), provider(G));
    expect(r.status.m).toBe("ok");
    const pl = at(r, "A");
    expect(Math.abs(pl.rotation[0]) + Math.abs(pl.rotation[1])).toBeLessThan(1e-6);
    expect(pl.position[2]).toBeCloseTo(10, 6);
  });

  it("B115: pole s nulovým směrem, nulovou roztečí / úhlem nebo necelým počtem se odmítne s vysvětlením", () => {
    const d: CadDoc = { ...emptyAssembly("S"), components: [comp("A", P([50, 40, 50]))] };
    expect(() => patternComponent(d, "A", { kind: "linear", count: 3, spacing: 50, direction: [0, 0, 0] })).toThrow(/nulový vektor/);
    expect(patternIssue({ kind: "linear", count: 3, spacing: 0, direction: [1, 0, 0] })).toMatch(/Rozteč.*0/);
    expect(patternIssue({ kind: "circular", count: 4, angle: 0, axis: "Z", center: [0, 0, 0] })).toMatch(/Úhel.*0°/);
    expect(patternIssue({ kind: "linear", count: 2.5, spacing: 10, direction: [1, 0, 0] })).toMatch(/celé číslo/);
    expect(patternComponent(d, "A", { kind: "linear", count: 3, spacing: 50, direction: [1, 0, 0] }).components).toHaveLength(3);
  });

  it("B116: odebrání komponenty odebere i vazby, které na ni odkazují (i odkazem c / d)", () => {
    const mates: Mate[] = [
      { id: "m1", type: "mate", a: f("A", 0), b: f("B", 0) },
      { id: "m2", type: "symmetric", a: f("C", 0), b: f("B", 1), c: f("A", 2) },
      { id: "m3", type: "mate", a: f("C", 0), b: f("B", 0) },
    ];
    const r = removeComponents(asm([comp("A", P()), comp("B", P()), comp("C", P())], mates), ["A"]);
    expect(r.doc.components!.map((c) => c.id)).toEqual(["B", "C"]);
    expect(r.doc.mates!.map((m) => m.id)).toEqual(["m3"]);
  });

  it("U113: instance s výchozím názvem převezme po návratu z úpravy název dílu, přejmenovaná instance si název nechá", async () => {
    const src = { ...emptyDoc("Nový díl"), kind: "part" as const };
    const a = { ...partComponent(src), id: "a" };
    const b = { ...partComponent(src), id: "b", name: "Moje jméno" };
    const top = { asm: { ...emptyAssembly("S"), components: [a, b] }, key: (await import("./assembly")).sourceKey(a.source) };
    const env: AsmEnv = { parts: async (list) => list.map((p) => ({ key: p.key, result: null })), mateFace: async () => null, cylFace: async () => -1, geo: new Map(), faceLists: new Map(), stack: [] };
    const r = await finishContextEdit(top, { ...src, name: "Základna" }, env);
    expect(r.doc.components!.map((c) => c.name)).toEqual(["Základna", "Moje jméno"]);
  });

  it("U115: Změnit u 1. kroku nesmaže 2. a 3. výběr; nový cíl zruší jen nepřípustné pozdější výběry", () => {
    const p: PendingMate = { mode: "symmetric", compId: "A", a: f("A", 1), b: f("B", 2), c: f("C", 3) };
    expect(resetSlot(p, "a")).toEqual({ a: undefined, skip: [] });
    const w: PendingMate = { mode: "width", compId: "A", a: f("A", 1), c: f("A", 2), b: f("B", 1), d: f("B", 2) };
    expect(pickSlot({ ...w, b: undefined }, "b", f("B", 5))).toEqual({ b: f("B", 5) }); // stejný cíl: 2. stěna zůstane
    expect(pickSlot({ ...w, b: undefined }, "b", f("C", 5))).toEqual({ b: f("C", 5), d: undefined }); // jiný cíl: stěna jiného dílu pryč
  });

  it("U118 / U119: obrácený interval a úhlová mez mimo 0–180° odmítnuty s vysvětlením; nesoulad normál má vlastní odchylku", () => {
    expect(kinLimitsIssue("limitDistance", 20, 15)).toMatch(/Minimum 20 je větší než maximum 15/);
    expect(kinLimitsIssue("limitAngle", -30, -10)).toMatch(/od 0° do 180°/);
    expect(kinLimitsIssue("limitAngle", 190, 200)).toMatch(/od 0° do 180°/);
    expect(kinLimitsIssue("limitAngle", 10, 30)).toBeNull();
    const G: Geos = { B: { f0: plane([0, 0, 10], [0, 0, 1]) }, A: { f0: plane([0, 0, 0], [0, 0, -1]) } };
    const poses = new Map([["A", poseOf(P([0, 0, 25]))], ["B", poseOf(P())]]);
    const m: Mate = { id: "m", type: "limitDistance", a: f("A", 0), b: f("B", 0), min: 5, max: 15, flip: true };
    const d = mateDev(m, kinCtx(poses, provider(G)), "Mez");
    expect(d.unit).toBe("°");
    expect(d.dev).toBeCloseTo(180, 4);
    expect(devText(d)).toMatch(/nemají požadovanou orientaci/);
  });

  it("U120: Otočit (flip) se nenabízí u vazeb, kde nic neobrací", () => {
    for (const t of ["limitAngle", "perpendicular", "coincident", "width", "path", "slot", "hinge", "cam", "universal", "fixed"] as const) expect(mateHasFlip(t), t).toBe(false);
    for (const t of ["distance", "angle", "tangent", "limitDistance", "gear", "rack", "screw", "concentric"] as const) expect(mateHasFlip(t), t).toBe(true);
  });

  it("U121: odchylka převodu = natočení kola B ve stupních (ne mm)", () => {
    const G: Geos = { A: { f0: cyl([0, 0, 0], [0, 0, 1], 10) }, B: { f0: cyl([0, 0, 0], [0, 0, 1], 20) } };
    const poses = new Map([["A", poseOf(P([0, 0, 0], [0, 0, 30]))], ["B", poseOf(P([30, 0, 0]))]]);
    const m: Mate = { id: "g", type: "gear", a: f("A", 0), b: f("B", 0), value: 2, phase: [0, 0] };
    const d = mateDev(m, kinCtx(poses, provider(G)), "Ozubení");
    expect(d.unit).toBe("°");
    expect(Math.abs(d.want!)).toBeCloseTo(15, 4);
    expect(devText(d)).toMatch(/natočení B \(A ±?-?−?30°/);
    expect(devText(d)).not.toMatch(/mm/);
  });

  it("U124: dvě otáčky – souhrn uvede celkovou úhlovou dráhu a počet otáček zvlášť od největšího odklonu", () => {
    const line = groupLines({ moving: [{ root: "A", name: "A", ids: ["A"], n: 1, delta: [0, 0, -16], end: [0, 0, -16], travel: 16, turn: 180, path: 720, locked: false }], still: [] }, (id) => id)[0];
    expect(line).toMatch(/natočení celkem 720° \(2 ot\.\), největší odklon od výchozí polohy 180°/);
    const one = groupLines({ moving: [{ root: "A", name: "A", ids: ["A"], n: 1, delta: [0, 0, 0], end: [0, 0, 0], travel: 0, turn: 30, path: 60, locked: false }], still: [] }, (id) => id)[0];
    expect(one).toMatch(/natáčí se 30°/);
  });

  it("U122 / U125 / U126: průvodce vysvětlí vedení hřebene, kolize u vačky a singularitu kardanu; kolmé osy kardanu odmítnuty", () => {
    expect(KIN_SPEC.rack.hint).toMatch(/roztečný průměr/);
    expect(KIN_SPEC.rack.hint).toMatch(/veďte další vazbou/);
    expect(KIN_SPEC.cam.hint).toMatch(/ne kolize/);
    expect(KIN_SPEC.universal.hint).toMatch(/singulární/);
    const ax = (n: Vec3) => cyl([0, 0, 0], n, 5);
    expect(kinRefIssue("universal", { a: f("A", 0), b: f("B", 0) }, (k) => (k === "a" ? ax([0, 0, 1]) : ax([1, 0, 0])))).toMatch(/singulární/);
    expect(kinRefIssue("universal", { a: f("A", 0), b: f("B", 0) }, (k) => (k === "a" ? ax([0, 0, 1]) : ax([0, Math.sin(0.5), Math.cos(0.5)])))).toBeNull();
  });

  it("U127: hlášení konfliktu jmenuje nejdřív nesplněnou vazbu, splněné odděleně", () => {
    const G: Geos = { B: { f0: plane([0, 0, 0], [0, 0, 1]) }, A: { f0: plane([0, 0, 0], [0, 0, -1]) } };
    const mates: Mate[] = [
      { id: "m10", name: "Deset", type: "distance", a: f("A", 0), b: f("B", 0), value: 10 },
      { id: "m20", name: "Dvacet", type: "distance", a: f("A", 0), b: f("B", 0), value: 20 },
    ];
    const r = solveStatic(asm([comp("B", P(), true), comp("A", P([0, 0, 10]))], mates), provider(G));
    expect(r.conflict).toBeDefined();
    const t = conflictText(r.conflict!);
    expect(t).toMatch(/^vazby si odporují: „Dvacet/);
    expect(t).toMatch(/omezují ji splněné vazby: „Deset/);
  });

  it("U151: nerovnoběžné plochy Vzdálenosti – měření vrátí odklon (text pak neslibuje zachování polohy)", () => {
    expect(measureMate("distance", plane([0, 0, 20], [0, 0, -1]), plane([0, 0, 0], [0, 0, 1])).skew).toBeUndefined();
    const s = Math.sin((20 * Math.PI) / 180);
    const c = Math.cos((20 * Math.PI) / 180);
    expect(measureMate("distance", plane([0, 0, 20], [0, s, -c]), plane([0, 0, 0], [0, 0, 1])).skew).toBeCloseTo(20, 3);
  });
});
