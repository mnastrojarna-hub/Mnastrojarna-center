/**
 * Vlna 24, kolo 2, stopa m2 (sestava: pohybová studie, motory, pružiny v sestavě) – regresní testy s neutrální geometrií.
 */
import { describe, expect, it } from "vitest";
import type { FaceGeo, GeoProvider } from "./mates";
import { motionFindings, motionIssues, runMotion } from "./motion";
import { phaseProblems } from "./motion-phases";
import { springLite } from "./asm-spring-between";
import { buildMotor, fitDuration, motorAt, motorRangeText, motorSpan } from "./motor-model";
import { emptyDoc, type AsmComponent, type CadDoc, type Mate, type MateRef, type Placement, type Vec3 } from "./types";

type Geos = Record<string, Record<string, FaceGeo>>;
const provider = (G: Geos): GeoProvider => (r) => G[r.compId]?.[`f${r.face}`] ?? null;
const P = (position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0]): Placement => ({ position, rotation });
const comp = (id: string, placement: Placement, fixed = false): AsmComponent => ({ id, name: id, source: { kind: "part", doc: emptyDoc(id) }, placement, ...(fixed ? { fixed: true } : {}) });
const f = (compId: string, face: number): MateRef => ({ compId, face });
const cyl = (origin: Vec3, normal: Vec3, radius: number): FaceGeo => ({ kind: "cylinder", origin, normal, radius });
const Z: Vec3 = [0, 0, 1];

/** deska s uzavřenou drážkou (konce X20 a X80, Y40), čep Ø20 vedený drážkou */
function slotRig(value?: number) {
  const G: Geos = { A: { f0: cyl([0, 0, 0], Z, 10) }, B: { f1: cyl([20, 40, 0], Z, 10), f2: cyl([80, 40, 0], Z, 10) } };
  const m: Mate = { id: "s", type: "slot", a: f("A", 0), b: f("B", 1), c: f("B", 2), ...(value !== undefined ? { value } : {}) };
  const doc: CadDoc = { ...emptyDoc("T"), kind: "assembly", components: [comp("B", P(), true), comp("A", P([20, 40, 30]))], mates: [m] };
  return { doc, geo: provider(G) };
}

describe("QA3-B106: motor v Drážce nepřejede fyzické konce vedení", () => {
  for (const value of [undefined, 0]) {
    it(`drážka ${value === undefined ? "bez polohy" : "s polohou"}: 0→90 mm se zastaví na X80, 0→−30 na X20`, async () => {
      for (const [to, end] of [[90, 80], [60, 80], [-30, 20]] as const) {
        const { doc, geo } = slotRig(value);
        const res = await runMotion(doc, geo, { motors: [{ id: "mo", kind: "linear", mate: "s", from: 0, to }], duration: 1, steps: 36 });
        const xs = res.steps.map((s) => s.place.A.position[0]);
        expect(Math.max(...xs), `${to}`).toBeLessThan(80 + 1e-6);
        expect(Math.min(...xs), `${to}`).toBeGreaterThan(20 - 1e-6);
        expect(xs.at(-1)!, `${to}`).toBeCloseTo(end, 5);
        // za koncem vedení: motor stojí na mezi (ne „vše splněno“)
        if (to !== 60) {
          expect(motionIssues(res, doc).length, `${to}`).toBeGreaterThan(0);
          // QA3-U137: brání konec vedení, ne „(nezjištěno)“
          const lim = motionFindings(res, doc).find((x) => x.code === "motion.motor-limit")!;
          expect(lim.text).toMatch(value === undefined ? /brání: „Drážka A → B“ .* na mezi/ : /brání: konec drážky „Drážka“ – čep dojel na konec vedení/);
          expect(lim.text).not.toMatch(/nezjištěno/);
        }
        else expect(res.conflictSteps).toBe(0);
      }
    });
  }
});

describe("QA3-B108: ručně zadaná tuhost platí i pro kontrolu napětí", () => {
  it("d2 De20 L0 50 n8 v montážní délce 40 mm, R = 10 N/mm: F 100 N, τ = 8·F·D/(π·d³) = 572,958 MPa", () => {
    const s = { d: 2, De: 20, L0: 50, n: 8, material: "SH" };
    const auto = springLite(s, 40);
    const man = springLite(s, 40, false, 10);
    expect(auto.tauSeat!).toBeCloseTo((8 * auto.R * 10 * 18) / (Math.PI * 8), 6);
    expect(man.tauSeat!).toBeCloseTo((8 * 100 * 18) / (Math.PI * 8), 6);
    expect(man.taukSeat! / man.tauSeat!).toBeCloseTo(auto.taukSeat! / auto.tauSeat!, 9);
    // na dorazu Ln = 20 mm: F = 10·30 = 300 N
    expect(man.tauLn).toBeCloseTo((8 * 300 * 18) / (Math.PI * 8), 6);
    // geometrická tuhost (náhled v poli) zůstává
    expect(man.R).toBeCloseTo(auto.R, 9);
    expect(springLite(s, 40, false, null).tauSeat).toBeCloseTo(auto.tauSeat!, 9);
  });
});

describe("QA3-B102: délka studie u rozsahu rychlostí se zpožděným začátkem", () => {
  it("0..180° při 30 ot/min od 0,5 s: studie 1,5 s, motor v konci na 180°; dvě motory = maximum", () => {
    const mo = { id: "m", kind: "rotary" as const, mate: "x", from: 0, to: 180, speed: 30, ranged: true as const, window: { t0: 0.5 } };
    const fit = fitDuration({ motors: [mo], duration: 2, steps: 36 }, 0);
    expect(fit.duration).toBeCloseTo(1.5, 9);
    expect(motorAt(mo, 1.5, fit.duration)).toBeCloseTo(180, 6);
    expect(motorAt(mo, 0.5, fit.duration)).toBeCloseTo(0, 6);
    // druhý motor se zpožděním 1 s ve studii 1,5 s → prodloužení na 2 s
    const ext = fitDuration({ motors: [mo, { ...mo, id: "n", window: { t0: 1 } }], duration: 1.5, steps: 36 }, 1);
    expect(ext.duration).toBeCloseTo(2, 9);
    expect(ext.note?.code).toBe("motion.duration-extended");
  });
});

describe("QA3-B103 / U129: okno a úseky motoru se tiše neopravují", () => {
  const o = { id: "m", mate: "x", abs: false, current: 0 };
  it("konec okna před začátkem, záporný začátek i konec → chyba; 0 = bez konce okna", () => {
    expect(() => buildMotor({ kind: "rotary", from: 30, to: 90, window: { t0: 0.5, t1: 0.25 } }, o)).toThrow(/konec okna 0,25 s není po začátku 0,5 s/);
    expect(() => buildMotor({ kind: "rotary", from: 30, to: 90, window: { t0: 0.5, t1: 0.5 } }, o)).toThrow(/není po začátku/);
    expect(() => buildMotor({ kind: "rotary", from: 0, to: 90, window: { t0: -1 } }, o)).toThrow(/začátek -1 s je záporný/);
    expect(() => buildMotor({ kind: "rotary", from: 0, to: 90, window: { t1: -1 } }, o)).toThrow(/konec okna -1 s je záporný/);
    expect(buildMotor({ kind: "rotary", from: 0, to: 90, window: { t0: 0.5, t1: 1 } }, o).window).toEqual({ t0: 0.5, t1: 1 });
  });
  it("úseky: záporný čas, nulový čas s posunem, záporná a nulová rychlost – každá s vlastní hláškou", () => {
    expect(() => buildMotor({ kind: "rotary", from: 0, extra: [{ to: 90, time: -0.5 }] }, o)).toThrow(/úsek 1 – čas -0,5 s je záporný/);
    expect(() => buildMotor({ kind: "rotary", from: 0, extra: [{ to: 90, time: 0 }] }, o)).toThrow(/čas 0 s – okamžitý skok/);
    expect(() => buildMotor({ kind: "rotary", from: 0, extra: [{ to: 90, speed: -15 }] }, o)).toThrow(/rychlost -15 je záporná; zadejte velikost rychlosti, směr určuje cíl/);
    expect(() => buildMotor({ kind: "rotary", from: 0, extra: [{ to: 90, speed: 0 }] }, o)).toThrow(/rychlost musí být nenulová/);
    // prodleva 0 s bez posunu i kladné úseky projdou
    expect(buildMotor({ kind: "rotary", from: 0, extra: [{ to: 90, time: 0.5 }, { to: 90, time: 0 }, { to: 0, speed: 15 }] }, o).legs?.length).toBe(3);
  });
});

describe("QA3-U128: rychlost bez konce se zpožděným začátkem", () => {
  it("−30 ot/min od 0,5 s ve studii 2 s: popis s rychlostí a koncem −270°, ne „0 → 0° · otočení 0°“", () => {
    const mo = buildMotor({ kind: "rotary", speed: -30, window: { t0: 0.5 } }, { id: "m", mate: "x", abs: false, current: 0 });
    const sp = motorSpan(mo, 2);
    expect(sp.mode).toBe("open");
    expect(sp.endAt).toBeCloseTo(-270, 6);
    const t = motorRangeText(mo, 2);
    expect(t).toMatch(/rychlostí 30 ot\/min/);
    expect(t).toMatch(/na -270°/);
    expect(t).toMatch(/od 0,5 s/);
    expect(t).not.toMatch(/otočení 0°/);
  });
});

describe("QA3-B104 / U132: rozpory fází odmítnuty před výpočtem", () => {
  const mates: Mate[] = [{ id: "k", type: "universal", a: f("A", 0), b: f("B", 0) }, { id: "h", type: "hinge", a: f("A", 1), b: f("B", 1) }];
  const mo = { id: "m1", kind: "rotary" as const, mate: "h", from: 0, to: 90 };
  it("B104: tatáž vazba zapnout i potlačit → chyba s číslem a názvem vazby", () => {
    const p = phaseProblems({ motors: [mo], duration: 2, steps: 10, phases: [{ id: "p1", name: "A" }, { id: "p2", name: "B", enable: ["k"], suppress: ["k"] }] }, mates);
    expect(p.join()).toMatch(/fáze 2 „B“: vazbu 1 „Kardan“ nejde zároveň zapnout i potlačit/);
  });
  it("U132: fáze čeká na motor, který začíná s touto fází → kruh hlášen při uložení", () => {
    const st = { motors: [{ ...mo, phase: "p2" }], duration: 2, steps: 10, phases: [{ id: "p1", name: "A" }, { id: "p2", name: "B", start: { motor: "m1", op: ">=" as const, value: 45 } }] };
    expect(phaseProblems(st, mates).join()).toMatch(/motor 1 začíná s touto fází a fáze čeká, až motor 1 dosáhne hodnoty – kruh/);
    // motor od začátku studie: v pořádku
    expect(phaseProblems({ ...st, motors: [mo] }, mates)).toEqual([]);
  });
});

describe("QA3-B107: lineární motor na Šroubu bez meze – žádný falešný konflikt", () => {
  for (const [to, steps] of [[16, 36], [-16, 36], [16, 72]] as const) {
    it(`posuv ${to} mm v ${steps} krocích: šroub stoupání 8 → dvě otáčky, vše splněno`, async () => {
      const G: Geos = { A: { f0: cyl([0, 0, 20], Z, 5) }, B: { f0: cyl([0, 0, 0], Z, 5) } };
      const m: Mate = { id: "s", type: "screw", a: f("A", 0), b: f("B", 0), value: 8, phase: [0, 0] };
      const doc: CadDoc = { ...emptyDoc("T"), kind: "assembly", components: [comp("B", P(), true), comp("A", P())], mates: [m] };
      const res = await runMotion(doc, provider(G), { motors: [{ id: "mo", kind: "linear", mate: "s", from: 0, to }], duration: 2, steps });
      expect(res.conflictSteps).toBe(0);
      expect(motionIssues(res, doc)).toEqual([]);
      const z0 = res.steps[0].place.A.position[2];
      expect(res.steps.at(-1)!.place.A.position[2] - z0).toBeCloseTo(to, 6);
      // dvě celé otáčky: natočení na konci stejné jako na začátku
      expect(res.steps.at(-1)!.place.A.rotation[2]).toBeCloseTo(res.steps[0].place.A.rotation[2], 4);
    });
  }
});

describe("QA3-U136: dva rozporné motory v režimu stop – popis kompromisu, ne „stojí na mezi“", () => {
  it("Vzdálenost 10→40 a souosý posuv −10: text říká, že poloha je kompromis obou motorů", async () => {
    const plane = (origin: Vec3, normal: Vec3): FaceGeo => ({ kind: "plane", origin, normal });
    const G: Geos = { A: { f0: plane([0, 0, 0], [0, 0, -1]), f1: cyl([0, 0, 0], Z, 5) }, B: { f0: plane([0, 0, 0], Z), f1: cyl([0, 0, 0], Z, 5) } };
    const mates: Mate[] = [
      { id: "d", type: "distance", a: f("A", 0), b: f("B", 0), value: 20 },
      { id: "c", type: "concentric", a: f("A", 1), b: f("B", 1) },
    ];
    const doc: CadDoc = { ...emptyDoc("T"), kind: "assembly", components: [comp("B", P(), true), comp("A", P([0, 0, 20]))], mates };
    const res = await runMotion(doc, provider(G), { motors: [{ id: "m1", kind: "linear", mate: "d", from: 20, to: 40 }, { id: "m2", kind: "linear", mate: "c", from: 0, to: -10 }], duration: 2, steps: 10 });
    const lim = motionFindings(res, doc).filter((x) => x.code === "motion.motor-limit");
    expect(lim.length).toBeGreaterThan(0);
    expect(lim[0].text).toMatch(/v rozporu s jiným motorem/);
    expect(lim[0].text).toMatch(/KOMPROMIS/);
    expect(lim[0].text).not.toMatch(/poslední dosažitelné poloze/);
  });
});

describe("QA3-U131: fáze na hranici kroku zachytí polohu v okamžiku začátku, ne v předchozím kroku", () => {
  it("motor 10→100 mm za 0,5 s, od t = 0,5 s potlačený zámek: unášený díl zůstane na 100 mm při 36 i 72 krocích", async () => {
    const plane = (origin: Vec3, normal: Vec3): FaceGeo => ({ kind: "plane", origin, normal });
    const G: Geos = { A: { f0: plane([0, 0, 0], [0, 0, -1]), f1: cyl([0, 0, 0], Z, 5) }, B: { f0: plane([0, 0, 0], Z), f1: cyl([0, 0, 0], Z, 5) } };
    const mates: Mate[] = [
      { id: "d", type: "distance", a: f("A", 0), b: f("B", 0), value: 10 },
      { id: "c", type: "concentric", a: f("A", 1), b: f("B", 1) },
      { id: "z", type: "lock", a: f("C", -1), b: f("A", -1) },
    ];
    const ends: number[] = [];
    for (const steps of [36, 72]) {
      const doc: CadDoc = { ...emptyDoc("T"), kind: "assembly", components: [comp("B", P(), true), comp("A", P([0, 0, 10])), comp("C", P([50, 0, 10]))], mates };
      const res = await runMotion(doc, provider(G), {
        motors: [{ id: "m", kind: "linear", mate: "d", from: 10, to: 100, keys: [{ t: 0, v: 10 }, { t: 0.5, v: 100 }] }],
        duration: 3,
        steps,
        phases: [{ id: "p1", name: "Jízda" }, { id: "p2", name: "Uvolnění", start: { t: 0.5 }, suppress: ["z"] }],
      });
      ends.push(res.steps.at(-1)!.place.C.position[2]);
    }
    expect(ends[0]).toBeCloseTo(100, 6);
    expect(ends[1]).toBeCloseTo(100, 6);
  });
});
