/** Vlna 28, SI28-08 – točivé stroje proti publikovaným měřením, nezávislým vzorcům a limitám. Vlastní výstup jako vzor neslouží. */
import { describe, expect, it } from "vitest";
import { axial, rms } from "./axial";
import { ducted, propeller, type Blades, type Medium } from "./blade";
import { engine, ENGINE0, type Point } from "./engine";
import { flightEngine, simpleBurn, simpleThrust } from "./flight";
import { FOILS, ownFoil } from "./foil";
import { AIR as air, ARGON, isa, RAD, TurboError } from "./gas";
import { gulich, pump, type PumpIn } from "./pump";
import { radial, wiesner, type RadIn } from "./radial";
import { turbine, type TuIn } from "./turbine";

const AIR: Medium = { rho: 1.225, mu: 1.79e-5, a: 340.3 };
const rpm = (n: number) => (n * Math.PI) / 30;
const off = (got: number, want: number) => Math.abs(got / want - 1);

/** vrtule 9 palců, 15°: geometrie a měření UIUC Propeller Data Site, sv. 2 (Deters, Ananda, Selig) */
const NR: readonly (readonly [number, number, number])[] = [[0.3, 0.1061, 32.091], [0.35, 0.1228, 29.631], [0.4, 0.1382, 27.052], [0.45, 0.1489, 24.286], [0.5, 0.1529, 22.047], [0.55, 0.1513, 20.101], [0.6, 0.1469, 18.497], [0.65, 0.1404, 17.14], [0.7, 0.1328, 16.012], [0.75, 0.123, 15], [0.8, 0.1131, 14.193], [0.85, 0.1019, 13.435], [0.9, 0.089, 12.796], [0.95, 0.0753, 12.222], [1, 0.0605, 11.662]];
const R = 0.1143;
const nr = (n = 2): Blades => ({ n, R, hub: 0.2 * R, chord: NR.map((p) => [p[0] * R, p[1] * R]), twist: NR.map((p) => [p[0] * R, p[2] * RAD]), foil: FOILS["clark-y"]() });
const coef = (b: Blades, J: number, turn: number) => {
  const n = turn / 60;
  const D = 2 * b.R;
  const d = propeller(b, J * n * D, n * 2 * Math.PI, AIR);
  const [ct, cp] = [d.T / (AIR.rho * n ** 2 * D ** 4), d.P / (AIR.rho * n ** 3 * D ** 5)];
  return { ct, cp, eta: (J * ct) / cp };
};
describe("vrtule proti měření v tunelu", () => {
  it("dvoulistá na místě: tah do 5 %, příkon do 14 %", () => {
    const c = coef(nr(), 0, 6457);
    expect(off(c.ct, 0.0891)).toBeLessThan(0.05);
    expect(off(c.cp, 0.0374)).toBeLessThan(0.14);
  });
  // J, cT, cP, účinnost z měření při 6068 ot/min; výpočet tah podhodnotí o 15 až 20 %
  it.each([[0.444, 0.0462, 0.0324, 0.632], [0.494, 0.0371, 0.0287, 0.639], [0.549, 0.0263, 0.0236, 0.612]])("dvoulistá za letu, J = %s", (J, ct, cp, eta) => {
    const c = coef(nr(), J, 6068);
    expect(off(c.ct, ct)).toBeLessThan(0.21);
    expect(off(c.cp, cp)).toBeLessThan(0.17);
    expect(Math.abs(c.eta - eta)).toBeLessThan(0.04);
  });
  it("tah zmizí při stejné postupné rychlosti jako v měření (J 0,67 až 0,68)", () => {
    expect(coef(nr(), 0.655, 6068).ct).toBeGreaterThan(0);
    expect(coef(nr(), 0.7, 6068).ct).toBeLessThan(0);
  });
  it("třílistá: na místě do 11 %, za letu do 17 %", () => {
    const s = coef(nr(3), 0, 6053);
    expect(off(s.ct, 0.109)).toBeLessThan(0.11);
    expect(off(s.cp, 0.0478)).toBeLessThan(0.11);
    const a = coef(nr(3), 0.4419, 6053);
    expect(off(a.ct, 0.0506)).toBeLessThan(0.17);
    expect(off(a.cp, 0.0369)).toBeLessThan(0.17);
  });
  // rotor R 762 mm, tětiva 50,8 mm, 960 ot/min – NACA TN 626 (Knight, Hefner); součinitele přepočtené z ½ρ
  it.each([[2, 6, 0.00221], [2, 8, 0.00325], [2, 10, 0.00424], [2, 12, 0.00495], [4, 6, 0.003225], [4, 8, 0.0049], [4, 10, 0.00691], [4, 12, 0.008725]])("rotor na místě, %s listy, %s°: tah do 11 %%", (n, deg, ct) => {
    const b: Blades = { n, R: 0.762, hub: 0.13, chord: [[0, 0.0508]], twist: [[0, deg * RAD]], foil: FOILS["0012"]() };
    const d = propeller(b, 0, rpm(960), AIR);
    expect(off(d.T / (AIR.rho * Math.PI * 0.762 ** 2 * (rpm(960) * 0.762) ** 2), ct)).toBeLessThan(0.11);
  });
  it("široký list na místě výpočet nadhodnotí o 25 až 45 % (NASA TM 81232), proto ta věta v mezích", () => {
    for (const [deg, ct] of [[5, 0.00213], [8, 0.00459], [12, 0.00796]]) {
      const b: Blades = { n: 2, R: 1.143, hub: 0.17, chord: [[0, 0.1905]], twist: [[0, deg * RAD]], foil: FOILS["0012"]() };
      const r = propeller(b, 0, rpm(1250), AIR).T / (AIR.rho * Math.PI * 1.143 ** 2 * (rpm(1250) * 1.143) ** 2) / ct;
      expect(r).toBeGreaterThan(1);
      expect(r).toBeLessThan(1.45);
    }
  });
});
describe("vrtule: limity", () => {
  // profil bez závislosti na Re a Mach, aby platila přesná podobnost
  const same = ownFoil([[-10, -1, 0.02], [0, 0, 0.01], [5, 0.5, 0.0125], [10, 1, 0.02]], 5e5);
  const b = (k = 1): Blades => ({ n: 3, R: 0.5 * k, hub: 0.1 * k, chord: [[0.1 * k, 0.08 * k], [0.5 * k, 0.05 * k]], twist: [[0.1 * k, 40 * RAD], [0.5 * k, 15 * RAD]], foil: same });
  const m: Medium = { rho: 1.2, mu: 1.8e-5, a: 1e6 };
  it("podobnost: tah roste s n²D⁴ a příkon s n³D⁵", () => {
    const a = propeller(b(), 10, 100, m);
    const c = propeller(b(), 20, 200, { ...m, mu: 2 * m.mu });
    expect(off(c.T / a.T, 4)).toBeLessThan(1e-6);
    expect(off(c.P / a.P, 8)).toBeLessThan(1e-6);
    const d = propeller(b(2), 20, 100, { ...m, mu: 4 * m.mu });
    expect(off(d.T / a.T, 16)).toBeLessThan(1e-6);
    expect(off(d.P / a.P, 32)).toBeLessThan(1e-6);
  });
  it("na místě ani za letu nedá víc, než dovolí hybnost proudu (Rankine, Froude)", () => {
    for (const V of [0, 4, 8, 12]) {
      const d = propeller(b(), V, 150, m);
      const A = Math.PI * 0.25;
      const v = V / 2 + Math.sqrt(V * V / 4 + d.T / (2 * m.rho * A));
      expect(d.T).toBeGreaterThan(0);
      expect(d.P).toBeGreaterThan(d.T * v);
    }
  });
  it("ventilátor: práce kola = zvýšení tlaku + rotace + odpor profilu (Euler)", () => {
    const d = ducted({ ...b(), n: 8 }, 12, 150, m, 0, 60);
    // tlak krát průtok nikdy víc než příkon a bez odporu se účinnost blíží jedné minus rotace
    expect(d.dp * 12).toBeLessThan(d.P);
    expect(d.dp * 12).toBeGreaterThan(0.4 * d.P);
    const full = ducted({ ...b(), n: 8, foil: ownFoil([[-10, -1, 1e-6], [0, 0, 1e-6], [5, 0.5, 1e-6], [10, 1, 1e-6]], 5e5) }, 12, 150, m, 1, 60);
    expect(off(full.dp * 12, full.P)).toBeLessThan(0.02);
  });
});
describe("osový kompresor a turbína: učebnicové úlohy (Saravanamuttoo, Rogers, Cohen: Gas Turbine Theory)", () => {
  // U 266,6 m/s, Ca 150 m/s, ΔT 20 K, součinitel práce 0,98
  const rm = 266.6 / (250 * 2 * Math.PI);
  const ann = (A: number): [number, number] => {
    const s = 8 * rm * rm;
    const d = (4 * A) / Math.PI;
    return [Math.sqrt((s - d) / 2), Math.sqrt((s + d) / 2)];
  };
  it("první stupeň: úhly proudu, zvýšení teploty a stlačení", () => {
    const from = ann(0.1205);
    expect(rms(...from)).toBeCloseTo(rm, 6);
    const q = (A: number) => axial({ gas: air(), T0: 288, p0: 101_000, m: 20, om: 500 * Math.PI, pre: 0, from, to: ann(A), gap: 0, flow: true, work: 0.98, stages: [{ rotor: { n: 37, c: 0.035, in: 60.64 * RAD, out: 51.67 * RAD }, stator: { n: 40, c: 0.035, in: 27.15 * RAD, out: 0 } }] });
    // úloha drží osovou rychlost stálou, výstupní průřez se k tomu dohledá
    let [lo, hi] = [0.08, 0.12];
    for (let i = 0; i < 40; i++) {
      const A = (lo + hi) / 2;
      if (q(A).stages[0].out.ca > 150) lo = A;
      else hi = A;
    }
    const s = q((lo + hi) / 2).stages[0];
    expect(Math.abs(s.in.ca - 150)).toBeLessThan(1);
    expect(Math.abs(s.rotor.beta1 / RAD - 60.64)).toBeLessThan(0.2);
    expect(Math.abs(s.alpha2 / RAD - 27.15)).toBeLessThan(0.3);
    expect(off(s.dT, 20)).toBeLessThan(0.02);
    // učebnice předpokládá účinnost 0,90 → 1,236; ztráty tady vyjdou výpočtem
    expect(off(s.pr, 1.236)).toBeLessThan(0.015);
  });
  const g = ARGON();
  /** dvoustupňová turbína v argonu, NASA CR (19680005170); úhly z uvedených rychlostních trojúhelníků */
  const two = (gap: number): TuIn => {
    const c = (z: number, k: number) => (2 * Math.PI * 0.107 * k) / z;
    return { gas: g, T0: 936.11, p0: 48_260, m: 0.277, om: rpm(12_000), from: [0.246 - 0.0638, 0.246], to: [0.249 - 0.0638, 0.249], gap, stages: [{ stator: { n: 44, c: c(44, 1.57), in: 0, out: 68.7 * RAD }, rotor: { n: 36, c: c(36, 1.5), in: -1 * RAD, out: 68.3 * RAD } }, { stator: { n: 40, c: c(40, 1.56), in: 0, out: 68.7 * RAD }, rotor: { n: 36, c: c(36, 1.5), in: -1 * RAD, out: 68.3 * RAD } }] };
  };
  it("dvoustupňová turbína proti měření: účinnost do 4 bodů a pokles se spárou", () => {
    const [a, b] = [turbine(two(0.0106 * 0.0319)), turbine(two(0.0247 * 0.0319))];
    expect(Math.abs(a.eta - 0.845)).toBeLessThan(0.04);
    expect(Math.abs(b.eta - 0.8)).toBeLessThan(0.03);
    expect(a.eta).toBeGreaterThan(b.eta);
  });
  it("energie: příkon = průtok × cp × rozdíl teplot; podobnost podle upravených otáček a průtoku", () => {
    const q = two(0);
    const t = turbine(q);
    expect(off(t.P, q.m * g.cp * (q.T0 - t.T0))).toBeLessThan(1e-9);
    // Re se mění s tlakem, proto stejný tlak dělený odmocninou teploty a velká tolerance jen na účinnost
    const k = 1.44;
    const u = turbine({ ...q, T0: q.T0 * k, om: q.om * Math.sqrt(k), m: q.m / Math.sqrt(k) });
    expect(off(u.er, t.er)).toBeLessThan(0.01);
  });
});
describe("odstředivý kompresor proti měření v argonu", () => {
  const base = { gas: ARGON(), T0: 288.17, p0: 101_350, n: 15, split: 0, pre: 0, vaned: true };
  const six = (m: number): RadIn => ({ ...base, m, om: rpm(37_900), hub: 0.04719, tip: 0.08961, D2: 0.15179, b2: 0.00551, back: 0, gap: 0.000254, D3: 0.167, open: 0.86 });
  const four = (m: number): RadIn => ({ ...base, m, om: rpm(51_176), hub: 0.0366, tip: 0.066, D2: 0.108, b2: 0.00521, back: 30 * RAD, gap: 0.0002, D3: 0.1188 });
  const back = (m: number): RadIn => ({ ...base, m, om: rpm(37_900), hub: 0.0556, tip: 0.1, D2: 0.164, b2: 0.0079, back: 30 * RAD, gap: 0.00025, D3: 0.1804 });
  // NASA CR (19680020561, 19710002734, 19710014183): stlačení a účinnost celého stupně
  it.each([["kolo 152 mm, 0,69 kg/s", six(0.69), 2.3, 0.765], ["kolo 152 mm, 0,61 kg/s", six(0.61), 2.35, 0.78], ["kolo 108 mm", four(0.263), 1.92, 0.795], ["kolo 164 mm, 0,69 kg/s", back(0.69), 2.28, 0.8], ["kolo 164 mm, 0,65 kg/s", back(0.65), 2.33, 0.808]])("%s: stlačení do 7 %%, účinnost do 5 bodů", (_, q, pr, eta) => {
    const r = radial(q);
    expect(off(r.pr, pr)).toBeLessThan(0.07);
    expect(Math.abs(r.eta - eta)).toBeLessThan(0.05);
  });
  it("skluz podle Wiesnera a energie", () => {
    expect(wiesner(0, 17)).toBeCloseTo(1 - 17 ** -0.7, 12);
    const q = six(0.65);
    const r = radial(q);
    expect(off(r.P, q.m * q.gas.cp * (r.T0 - q.T0))).toBeLessThan(1e-9);
  });
});
describe("čerpadlo", () => {
  const p: PumpIn = { rho: 998, mu: 1e-3, pv: 2340, om: rpm(1450), q: 0.03, hub: 0, eye: 0.13, D2: 0.25, b2: 0.02, n: 7, b1: 18 * RAD, out: 25 * RAD, t: 0.004, stages: 1, ps: 1e5, level: 0, lossS: 0 };
  it("teoretická výška podle Eulera s ručně spočteným skluzem", () => {
    const r = pump({ ...p, t: 0 });
    const U = rpm(1450) * 0.125;
    const sigma = 1 - Math.sqrt(Math.sin(25 * RAD)) / 7 ** 0.7;
    const cm = (0.03 / r.etaV) / (Math.PI * 0.25 * 0.02);
    expect(off(r.euler, (U * (sigma * U - cm / Math.tan(25 * RAD))) / 9.80665)).toBeLessThan(0.01);
  });
  it("účinnost u rozměrově běžných čerpadel do 5 bodů od korelace Gülicha z mnoha vyrobených", () => {
    const r = pump(p);
    expect(Math.abs(r.eta - gulich(p.q, r.nq))).toBeLessThan(0.05);
  });
  it("podobnost při změně otáček a průměru: výška n²D², příkon n³D⁵, NPSH n²D²", () => {
    // stejné Reynoldsovo číslo; účinnost podle Gülicha s velikostí o málo roste, odtud zbytek do 1 %
    const k = 1.3;
    const a = pump(p);
    const n = pump({ ...p, om: p.om * k, q: p.q * k, mu: p.mu * k });
    expect(off(n.H / a.H, k ** 2)).toBeLessThan(0.01);
    expect(off(n.P / a.P, k ** 3)).toBeLessThan(0.01);
    expect(off(n.npshr / a.npshr, k ** 2)).toBeLessThan(0.01);
    const d = pump({ ...p, D2: p.D2 * k, b2: p.b2 * k, eye: p.eye * k, t: p.t * k, q: p.q * k ** 3, mu: p.mu * k ** 2 });
    expect(off(d.H / a.H, k ** 2)).toBeLessThan(0.02);
    expect(off(d.P / a.P, k ** 5)).toBeLessThan(0.02);
  });
  it("energie: užitečný výkon dělený účinností je příkon", () => {
    const r = pump(p);
    expect(off((998 * 9.80665 * 0.03 * r.H) / r.eta, r.P)).toBeLessThan(1e-6);
  });
});
describe("dvouproudový motor", () => {
  // Saravanamuttoo, příklad 3.2: 215 kg/s, obtok 5, 1,65, 25, 1550 K, 1 bar a 288 K → 71 463 N a 0,0402 kg/(h·N)
  const g = engine({ ...ENGINE0, m: 215, bpr: 5, fpr: 1.65, opr: 25, T4: 1550, pd: 1, pb: 0.94, pn: 0.9667, pnf: 0.974, etaB: 0.99, etaM: 0.99, eF: 0.9, eL: 0.9, eH: 0.9, eTH: 0.9, eTL: 0.9 });
  const T = (p: Point, id: string) => p.stations.find((s) => s.id === id)!.T;
  it("publikovaný příklad: teploty kompresoru do 0,5 %, tah a spotřeba do 3 %", () => {
    const d = g.design;
    expect(off(T(d, "13"), 337.7)).toBeLessThan(0.005);
    expect(off(T(d, "3"), 800.1)).toBeLessThan(0.005);
    // příklad zanedbává hmotu paliva v turbíně (asi 2 %), tady se počítá
    expect(off(T(d, "5"), 877.8)).toBeLessThan(0.02);
    expect(off(T(d, "5"), 892.6)).toBeLessThan(0.003);
    expect(off(d.F, 71_463)).toBeLessThan(0.03);
    // stejný příklad přepočtený ručně se započteným palivem: jádro 20 583 N, obtok 52 532 N
    expect(off(d.F, 73_115)).toBeLessThan(0.005);
    expect(off(d.sfc * 3600, 0.0402)).toBeLessThan(0.03);
  });
  it("energie a výkon hřídelů sedí v celém rozsahu výšky, rychlosti a páky", () => {
    for (const h of [0, 5000, 11_000]) for (const M of [0, 0.4, 0.8]) for (const x of [0, 0.3, 0.7, 1]) {
      const a = isa(h);
      const p = g.at(a, M * a.a, x);
      expect(Math.abs(p.energy), `${h} ${M} ${x}`).toBeLessThan(1e-6);
      expect(off(0.99 * p.work.thp, p.work.hp)).toBeLessThan(1e-6);
      expect(off(0.99 * p.work.tlp, p.work.lp)).toBeLessThan(1e-6);
    }
  });
  it("návrhový bod se při plném plynu vrátí, tah roste s pákou a klesá s výškou", () => {
    const a = isa(0);
    expect(off(g.at(a, 0, 1).F, g.design.F)).toBeLessThan(1e-3);
    const x = [0, 0.25, 0.5, 0.75, 1].map((k) => g.at(a, 0, k).F);
    x.slice(1).forEach((f, i) => expect(f).toBeGreaterThan(x[i]));
    expect(x[0]).toBeGreaterThan(0);
    const h = [0, 3000, 6000, 9000, 11_000].map((z) => g.at(isa(z), 150, 1).F);
    h.slice(1).forEach((f, i) => expect(f).toBeLessThan(h[i]));
  });
  it("bez obtoku a bez rychlosti je pohonná účinnost nula, Mach 1 a víc odmítne", () => {
    expect(g.design.etaP).toBe(0);
    const a = isa(5000);
    expect(() => g.at(a, a.a * 1.01, 1)).toThrow(TurboError);
  });
  it("rozhraní pro let: tah na místě souhlasí s obvodem, vlastní funkce sedí s oběhem, vzorec letu jen přibližně", () => {
    const f = flightEngine(g);
    const s = isa(0);
    expect(off(f.T0, g.at(s, 0, 1).F)).toBeLessThan(1e-9);
    const c = isa(9000);
    const V = 0.7 * c.a;
    const p = g.at(c, V, 1);
    expect(off(f.thrustMax(c, V), p.F)).toBeLessThan(1e-9);
    expect(off(f.burn(c, V, p.F), p.mf)).toBeLessThan(1e-3);
    expect(off(simpleThrust(f.T0, s, 0), f.T0)).toBeLessThan(0.02);
    expect(off(simpleBurn(f.sfc, s, 0, f.T0), g.at(s, 0, 1).mf)).toBeLessThan(0.02);
  });
});
it("atmosféra: tabulka ISO 2533 v 11 km", () => {
  const a = isa(11_000);
  expect(a.T).toBeCloseTo(216.65, 2);
  expect(off(a.p, 22_632)).toBeLessThan(1e-3);
});
