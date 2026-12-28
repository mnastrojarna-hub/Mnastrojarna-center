/** Vlna 27, druhá dávka hlášení: slova ploch u vazeb, volba kolizí u dynamiky, opora ve směru gravitace, souhrn výsledků kontrol. Syntetická geometrie. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseAsmText, pickFace, type CompFaceRow } from "../agent-asm";
import { parseMotionText } from "../agent-motion";
import { AutoReporter, memoryStore, type DayLedger } from "../auto-report";
import { regionHint } from "../compare-report";
import type { Entry, RunReport } from "../engine/protocol-types";
import type { CadIssueRequest } from "../issue-report";
import { setLang } from "../i18n";
import type { FaceGeo, GeoProvider } from "../mates";
import { motionMotorNotes } from "../motion";
import { runDynamic } from "../motion-dynamic";
import type { CompInertia } from "../motion-mass";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MotionStudy, type Vec3 } from "../types";
import { candidatesFromRun } from "../auto-report";
import { materialConflicts } from "../material-designation";
import { fileLedger } from "./day-ledger";

afterEach(() => setLang("cs"));

describe("vazba: strany slovem", () => {
  const rows: CompFaceRow[] = ([[0, -1, 0], [0, 1, 0], [-1, 0, 0], [1, 0, 0], [0, 0, -1], [0, 0, 1]] as Vec3[]).map((normal, face) => ({ face, kind: "plane", normal, origin: normal.map((x) => x * 5) as Vec3, area: 100 }) as unknown as CompFaceRow);
  const mate = (l: string) => parseAsmText("assembly", l) as Extract<ReturnType<typeof parseAsmText>, { k: "mate" }>;
  it.each([
    ['sestava vazba vzdálenost "A" přední "B" zadní hodnota 5', 0, 1],
    ['sestava vazba vzdálenost "A" levá "B" pravá hodnota 5', 2, 3],
    ['sestava vazba kontakt "A" dolní "B" horní', 4, 5],
    ['assembly mate distance "A" front "B" back value 5', 0, 1],
    ['assembly mate distance "A" left "B" right value 5', 2, 3],
    ['baugruppe verknüpfung abstand "A" vorne "B" hinten wert 5', 0, 1],
    ['baugruppe verknüpfung abstand "A" links "B" rechts wert 5', 2, 3],
  ])("%s", (line, fa, fb) => {
    const m = mate(line);
    expect([m.a, m.b]).toEqual(["A", "B"]);
    expect(pickFace(m.faceA, rows, "plane", "A").row.face).toBe(fa);
    expect(pickFace(m.faceB, rows, "plane", "B").row.face).toBe(fb);
  });
  it("nerozpoznané slovo jmenuje hláška, ne název druhé komponenty", () => {
    expect(() => mate('sestava vazba vzdálenost "A" šikmá "B" zadní hodnota 5')).toThrow(/„šikmá“ za komponentou „A“ není plocha/);
  });
  it("mechanická vazba: levý / left dál znamená smysl závitu", () => {
    const m = parseAsmText("assembly", 'assembly mate screw "A" F1 "B" F2 pitch 2 left') as unknown as { flip: boolean; faceB: { rule: string[] } };
    expect(m.flip).toBe(true);
    expect(m.faceB.rule).toEqual([]);
  });
});

describe("pohyb dynamika … kolize", () => {
  it.each([["pohyb dynamika čas 0,1 kolize", true], ["pohyb dynamika kolize vyp", false], ["motion dynamics collisions", true], ["bewegung dynamik kollision aus", false]])("%s", (l, on) => {
    expect(parseMotionText(l)).toMatchObject({ cmd: { k: "on", collisions: on } });
  });
});

/* ── opora ve směru gravitace ── */
const cyl = (origin: Vec3, normal: Vec3, radius: number): FaceGeo => ({ kind: "cylinder", origin, normal, radius });
const plane = (origin: Vec3, normal: Vec3): FaceGeo => ({ kind: "plane", origin, normal });
const comp = (id: string, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, ...(fixed ? { fixed: true } : {}) });
const G: Record<string, FaceGeo> = { "Rám:0": cyl([0, 0, 0], [0, 0, 1], 5), "Rám:1": plane([0, 0, 0], [0, 0, 1]), "Hřídel:0": cyl([0, 0, 0], [0, 0, 1], 5), "Hřídel:1": plane([0, 0, 0], [0, 0, -1]) };
const geo: GeoProvider = (r) => G[`${r.compId}:${r.face}`] ?? null;
const inertia = (): CompInertia => ({ mass: 1, com: [0, 0, 10], I: [100, 0, 0, 0, 100, 0, 0, 0, 100], source: "manual", box: [[-5, -5, 0], [5, 5, 20]] });
const study = (o: Partial<MotionStudy> = {}): MotionStudy => ({ id: "s", name: "S", motors: [], duration: 0.3, steps: 30, collisions: true, mode: "dynamic", dyn: { dt: 0.001 }, ...o }) as unknown as MotionStudy;
const con: Mate = { id: "m1", type: "concentric", a: { compId: "Hřídel", face: 0 }, b: { compId: "Rám", face: 0 } } as Mate;
const asm = (mates: Mate[], more: AsmComponent[] = []): CadDoc => ({ ...emptyDoc("S"), kind: "assembly", components: [comp("Rám", true), comp("Hřídel"), ...more], mates }) as CadDoc;

describe("dynamika: díl bez opory ve směru gravitace", () => {
  it("hřídel jen na souososti: ⚠ s hotovým příkazem, opuštění obálky a konec počítání kolizí", async () => {
    const doc = asm([con]);
    let collided = 0;
    const res = await runDynamic(doc, geo, study(), { inertia, collide: async () => (collided++, []) } as never);
    expect(res.dynamic.loose?.map((l) => l.id)).toEqual(["Hřídel"]);
    const left = res.dynamic.left![0];
    expect(left).toMatchObject({ id: "Hřídel" });
    expect(left.t).toBeGreaterThan(0.05);
    expect(collided).toBeLessThanOrEqual(left.step);
    const notes = motionMotorNotes(res, doc);
    expect(notes[0].text).toContain('sestava vazba závěs "Hřídel" F1 <dosedací plocha> "Rám" F1 <dosedací plocha>');
    expect(notes[1].text).toMatch(/opustily obálku sestavy: Hřídel .* kolize se od toho snímku nepočítají/);
  });
  it.each<[string, Mate[], Partial<MotionStudy>]>([
    ["dosedací plocha (Kontakt)", [con, { id: "m2", type: "coincident", a: { compId: "Hřídel", face: 1 }, b: { compId: "Rám", face: 1 } } as Mate], {}],
    ["mez vzdálenosti pod dílem", [con, { id: "m2", type: "limitDistance", a: { compId: "Hřídel", face: 1 }, b: { compId: "Rám", face: 1 }, min: 0, max: 50 } as unknown as Mate], {}],
    ["gravitace vypnutá", [con], { dyn: { dt: 0.001, gravity: null } } as unknown as Partial<MotionStudy>],
    ["gravitace napříč osou (kyvadlo drží čep)", [con], { dyn: { dt: 0.001, gravity: [1, 0, 0] } } as unknown as Partial<MotionStudy>],
  ])("%s: bez varování", async (_n, mates, o) => {
    const res = await runDynamic(asm(mates), geo, study({ duration: 0.02, steps: 2, collisions: undefined, ...o }), { inertia });
    expect(res.dynamic.loose).toBeUndefined();
    expect(res.dynamic.left).toBeUndefined();
  });
});

/* ── souhrn výsledků vyžádaných kontrol ── */
const run = (entries: Partial<Entry>[]): RunReport => ({ v: 1, ok: false, strict: false, ms: 5, lang: "cs", counts: { lines: 1, ops: 1, ok: 0, notes: 0, warnings: 0, errors: 0 }, entries: entries.map((e) => ({ line: 1, level: "warn", text: "x", ...e })) as Entry[], docs: [], files: [], timing: [], peakMB: 1, protocol: "" });
function reporter(ledger?: DayLedger, day = "2026-12-27") {
  const calls: CadIssueRequest[] = [];
  let n = 0;
  const rep = new AutoReporter({ source: "cli", version: "9.9.9", store: memoryStore(), transport: async (r) => (calls.push(r), { id: r.p_request_id }), uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, today: () => day, ...(ledger ? { ledger } : {}) });
  return { rep, codes: () => calls.map((c) => c.p_report.code), calls };
}
const RESULTS: Partial<Entry>[] = [{ code: "clash.real", text: "Deska A × Čep 12 mm³" }, { code: "clash.clearance", text: "vůle Deska A" }, { level: "error", code: "compare.mismatch", text: "Deska A" }];

describe("výsledky vyžádaných kontrol = jeden souhrn", () => {
  it("tři výsledky → report.results-summary bez textu; nejistý výsledek a selhání dál jednotlivě", async () => {
    const r = reporter();
    await r.rep.observe(run([...RESULTS, { code: "clash.uncertain", text: "y" }, { level: "error", code: "clash.failed", text: "z" }]), { script: "kolize", path: "cli" });
    expect(r.codes().sort()).toEqual(["clash.failed", "clash.uncertain", "report.results-summary"]);
    const s = r.calls.find((c) => c.p_report.code === "report.results-summary")!.p_report;
    expect(s.actual).toContain("clash.clearance×1 ⚠ · clash.real×1 ⚠ · compare.mismatch×1 ✗");
    expect(JSON.stringify(s)).not.toContain("Deska A");
  });
  it("jiná výstupní složka týž den nic neposílá, další den ano (kniha dne)", async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mncad-ledger-")), "x", "days.json");
    const go = async (day: string) => {
      const r = reporter(fileLedger(file), day);
      const out = await r.rep.observe(run(RESULTS), { script: "kolize", path: "cli" });
      return [r.codes().length, out.unreported];
    };
    expect(await go("2026-12-27")).toEqual([1, 0]);
    expect(await go("2026-12-27")).toEqual([0, 0]);
    expect(await go("2026-12-28")).toEqual([1, 0]);
    expect(fs.readFileSync(file, "utf8")).not.toContain("Deska");
    fs.rmSync(path.dirname(path.dirname(file)), { recursive: true, force: true });
  });
});

describe("porovnání: význam oblasti", () => {
  const g = (o: object) => regionHint({ n: 1, side: "extra", volume: 1000, size: [12, 12, 8], center: [0, 0, 0], bbox: [[0, 0, 0], [12, 12, 8]], surfaces: [], ...o } as unknown as Parameters<typeof regionHint>[0]);
  it("malé zaoblení na velké oblasti není chybějící drážka", () => {
    expect(g({ surfaces: [{ kind: "torus", r: 0.2, n: 1 }, { kind: "cylinder", r: 6, n: 1 }] })).toMatch(/větší než reference.*R0,2/);
    expect(g({ side: "missing", surfaces: [{ kind: "torus", r: 0.4, n: 1 }] })).toMatch(/menší než reference/);
  });
  it("skutečná drážka zůstává drážkou", () => {
    expect(g({ size: [20, 20, 2], surfaces: [{ kind: "torus", r: 1, n: 1 }] })).toMatch(/chybí drážka \/ zápich R1/);
  });
});

describe("materiál katalogového dílu a výpadek úložiště odkazů", () => {
  const part = (o: object) => ({ kind: "part", name: "Nástroj", materialName: "HSS-E-PM", material: "ocel", ...o });
  it("rychlořezná ocel u třídy ocel není rozpor; hliník ano; vlastní hmotnost nebo hustota třídu nepoužívá", () => {
    expect(materialConflicts(part({}))).toEqual([]);
    expect(materialConflicts(part({ material: "hlinik" })).map((x) => x.note.code)).toEqual(["material.class-conflict"]);
    expect(materialConflicts(part({ material: "hlinik", massEach: 0.2 }))).toEqual([]);
    expect(materialConflicts(part({ material: "hlinik", density: 8.1 }))).toEqual([]);
  });
  it("sdílet na řádku a --share na konci = jeden otisk hlášení", () => {
    const e = (line: number | null) => ({ level: "warn", code: "share.fallback-link", line, text: `krátký odkaz se nepodařil – použit dlouhý odkaz (${line ?? 5} znaků)` }) as unknown as Entry;
    const run = { entries: [e(1), e(null)], docs: [], counts: { errors: 0, warnings: 2, ops: 1 }, ms: 5 } as unknown as RunReport;
    const c = candidatesFromRun(run, { script: "sdílet model bez omezení", path: "cli", source: "cli", version: "0.1.0-x" } as Parameters<typeof candidatesFromRun>[1]);
    expect(new Set(c.map((x) => x.fp)).size).toBe(1);
    expect(new Set(c.map((x) => x.report.operation)).size).toBe(1);
  });
});
