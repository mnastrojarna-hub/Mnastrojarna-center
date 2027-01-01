/** Vlna 28, SI28-08 – příkaz `stroj`: zápis ve třech jazycích, chyby, závěry, okno, návaznost na soustavu a měření lopatek z dílu. */
import { readCycle } from "../w28let/cycle";
import { describe, expect, it } from "vitest";
import { runSystem } from "../w28soustava/run";
import { parseSystemLine } from "../w28soustava/parse";
import { fields, formLine, kinds, limits, start } from "./form";
import { RAD, TurboError } from "./gas";
import { measure } from "./measure";
import { isTurbo, parseTurboLine, TURBO_COMMANDS } from "./parse";
import { runTurbo } from "./run";
import { bothSvg, viewTurbo } from "./view";

const go = (l: string) => runTurbo(parseTurboLine(l)!);
const kv = (s: string): Record<string, string> => Object.fromEntries([...s.matchAll(/([\w.]+)=("[^"]*"|\S+)/g)].map((m) => [m[1], m[2].replace(/"/g, "")]));
const n = (s: string, k: string) => parseFloat(kv(s)[k]);
/** opis zadání motoru je slovy toho, kdo ho psal; porovnává se, co znamená */
const means = (c: ReturnType<typeof parseTurboLine>) => JSON.stringify(c, (k, v) => (k === "text" ? readCycle(v).cycle : v));
const plain = (s: string) => s.replace(/ \[([^\]]*)\]/g, "$1");
const PROP = "stroj vrtule průměr 1800 náboj 260 lopatek 2 tětiva 0.2:130 0.6:150 1:70 úhel 0.2:48 0.5:27 0.75:19 1:14 profil 4412 otáčky 2400 rychlost 50 m/s výška 1000 m";

describe("zápis", () => {
  it("řádky příručky se dají spustit a ve všech jazycích znamenají totéž", () => {
    for (const c of TURBO_COMMANDS) {
      const a = parseTurboLine(plain(c.cmd));
      expect(a, c.cmd).not.toBeNull();
      expect(means(parseTurboLine(plain(c.en))), c.en).toBe(means(a));
      expect(means(parseTurboLine(plain(c.de))), c.de).toBe(means(a));
      if (!/díl/.test(c.cmd)) expect(runTurbo(a!).lines.length).toBeGreaterThan(5);
    }
  });
  it("jiný příkaz nechá být a chybu řekne i s opravou", () => {
    expect(parseTurboLine("soustava w = skok 1")).toBeNull();
    expect(isTurbo("Stroj")).toBe(true);
    for (const [l, t] of [
      ["stroj", /druh stroje/], ["stroj kosa", /neznám stroj/], ["stroj vrtule průměr 1800 lopatek 2 tětiva 100 úhel 20", /otáčky/], ["stroj vrtule lopatek 2 tětiva 100 úhel 20 otáčky 2400", /průměr/],
      ["stroj vrtule průměr 1800 lopatek 2 tětiva 100 úhel 20 otáčky 2400 rychlost 50 kg", /kg/], [`${PROP} profil 2312`, /profil/], ["stroj ventilátor průměr 500 lopatek 8 tětiva 80 úhel 30 otáčky 1450", /průtok/],
      ["stroj turbína průřez 180/250 otáčky 14000 průtok 3 kg/s; stupeň stator 44 tětiva 30 úhly 0/65 rotor 50 tětiva 25 úhly 30/62", /vstup/], ["stroj čerpadlo kolo 250 šířka 20 sání 130 lopatek 7 úhly 18/25 otáčky 1450", /průtok/], ["stroj motor průtok 120 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K; let Mach 1.2", /podzvukový/],
    ] as const) expect(() => parseTurboLine(l), l).toThrow(t);
  });
});
describe("závěr", () => {
  it("vrtule: mez splněná, nesplněná a bez meze", () => {
    expect(go(`${PROP}; mez tah nejméně 900 N`).verdict.state).toBe("ok");
    expect(go(`${PROP}; mez tah nejméně 5 kN`).verdict.state).toBe("bad");
    expect(go(PROP).kv).toContain("machine=propeller");
  });
  it("přetažená lopatka odtrhne proud, nadzvuková špička se odmítne, mimo rozsah profilu není ověřeno", () => {
    expect(go("stroj vrtule průměr 1800 lopatek 2 tětiva 120 úhel 45 profil 4412 otáčky 2000").verdict.state).toBe("bad");
    expect(() => go(PROP.replace("2400", "4000"))).toThrow(/nadzvukov/);
    const r = go("stroj vrtule průměr 1800 lopatek 2 tětiva 120 stoupání 1400 profil clark-y otáčky 2400 rychlost 40 m/s");
    expect(kv(r.kv).reliable).toBe("no");
    expect(r.verdict.text).toMatch(/orientační/);
  });
  it("vrtule: výkon tahu a účinnost souhlasí, tah roste s natočením", () => {
    const r = go(PROP).kv;
    expect(n(r, "thrust") * 50 / n(r, "power")).toBeCloseTo(n(r, "eta"), 3);
    expect(n(r, "torque") * 2400 * Math.PI / 30 / n(r, "power")).toBeCloseTo(1, 3);
    expect(n(go(`${PROP} natočení 2`).kv, "thrust")).toBeGreaterThan(n(r, "thrust"));
  });
  it("ventilátor: pracovní bod leží na odporu sítě", () => {
    const r = go("stroj ventilátor průměr 500 náboj 250 lopatek 8 tětiva 80 úhel 250:38 500:20 otáčky 1450 síť 120 Pa při 1.5 m3/s").kv;
    expect(n(r, "dp") / (120 * (n(r, "q") / 1.5) ** 2)).toBeCloseTo(1, 3);
  });
  it("kompresor s prudkým ohnutím a turbína s nárazem nevyhoví, nadzvukový proud se odmítne nebo označí", () => {
    const ax = (rotor: string, turn = 10500) => `stroj kompresor osový průřez 300/450 na 320/450 otáčky ${turn} průtok 15 kg/s; stupeň rotor 31 tětiva 40 úhly ${rotor} stator 37 tětiva 40 úhly 30/5`;
    expect(go(ax("52/40")).verdict.state).toBe("ok");
    expect(go(ax("52/5")).verdict.state).toBe("bad");
    expect(() => go(ax("70/60", 20000))).toThrow(TurboError);
    expect(go("stroj turbína průřez 180/250 otáčky 14000 průtok 3.5 kg/s vstup 1100 K 4 bar; stupeň stator 44 tětiva 30 úhly 0/65 rotor 50 tětiva 25 úhly 10/62").verdict.state).toBe("bad");
  });
  it("čerpadlo: sací výška a horká voda přinesou kavitaci", () => {
    const p = "stroj čerpadlo kolo 250 šířka 20 sání 130 lopatek 7 úhly 18/25 otáčky 1450 průtok 30 l/s";
    expect(go(`${p}; hladina -2 m ztráta 0.1 bar`).verdict.state).toBe("ok");
    const bad = go(`${p} voda 80; hladina -6 m ztráta 0.1 bar`);
    expect(bad.verdict.state).toBe("bad");
    expect(bad.verdict.text).toMatch(/kavit/);
    // ručně: 101 325 Pa − 0,1 bar − tlak par 2 339 Pa nad 998,2 kg/m³ bez 2 m sání = 7,09 m
    expect(n(go(`${p}; hladina -2 m ztráta 0.1 bar`).kv, "npsh.a")).toBeCloseTo((101_325 - 10_000 - 2339) / (998.2 * 9.80665) - 2, 1);
  });
});
describe("motor z částí", () => {
  const M = "stroj motor průtok 20 kg/s obtok 4 dmychadlo 1.5 stlačení 6 teplota 1300 K";
  it("vysokotlaký kompresor z rozměrů nahradí zadané stlačení", () => {
    const r = go(`${M}; část vysokotlaký [kompresor odstředivý kolo 300 šířka 14 sání 90/170 lopatek 17 úhel 55 sklon 30 spára 0.3 otáčky 24000 difuzor 340 lopatkový]`);
    const q = kv(r.kv);
    expect(parseFloat(q.opr)).not.toBeCloseTo(6, 2);
    expect(r.lines.join("\n")).toMatch(/z rozměrů: stlačení/);
  });
  it("turbína, která kompresor neutáhne, nevyhoví; chyba v části řekne která", () => {
    const hpt = (m: string) => `${M}; část vysokotlaký turbína [turbína průřez 160/220 na 156/224 otáčky 20000; stupeň stator 44 tětiva 25 úhly 0/${m} rotor 50 tětiva 22 úhly 20/55]`;
    expect(go(hpt("55")).verdict.state).toBe("bad");
    expect(() => go(`${M}; část vysokotlaký [kompresor odstředivý kolo 300 šířka 14 sání 90/170 lopatek 17 sklon 30 otáčky 90000 difuzor 340]`)).toThrow(/vysokotlaký kompresor/);
  });
});
describe("okno", () => {
  it("výchozí zadání každého stroje se spočítá a vyhoví nebo čeká jen na mez", () => {
    for (const k of kinds()) {
      const line = formLine(k.id, start(k.id));
      // zadání i výsledek projdou do vlákna a zpět
      const v = structuredClone(viewTurbo(structuredClone({ line, lang: "cs", width: 430 })));
      expect(["ok", "open"], `${line}: ${v.verdict.text}`).toContain(v.verdict.state);
      expect(v.picture ?? v.chart).toContain("<svg");
      expect(fields(k.id).every((f) => f.label)).toBe(true);
      for (const l of limits(k.id)) expect(parseTurboLine(formLine(k.id, { ...start(k.id), limit: { id: l.id, v: 10 } }))!.goals).toHaveLength(1);
    }
  });
  it("rozměry z dílu: bez otevřeného dílu se nic nedomýšlí", () => {
    const l = formLine("prop", { ...start("prop"), from: true });
    expect(l).toContain("díl");
    expect(() => go(l)).toThrow(/není otevřený/);
  });
});
describe("návaznost na soustavu", () => {
  it("vrtule na setrvačníku se usadí na otáčkách, kde moment motoru drží moment vrtule", () => {
    const r = go(PROP);
    const load = r.hand.find((h) => /tabulka/.test(h.line))!.line;
    const Q = n(r.kv, "torque");
    const s = parseSystemLine(`soustava R = setrvačník 0.5 kgm2; T = konst ${Q}; Zt = moment R T; ${load}; čas 12 s`)!;
    const out = kv(runSystem(s).kv);
    expect(Math.abs(parseFloat(out["y1.end"]) / (2400) - 1) < 0.02 || Math.abs(parseFloat(out["y1.end"]) / (80 * Math.PI) - 1) < 0.02, JSON.stringify(out)).toBe(true);
  });
  it("řádek turbíny je platný", () => {
    const t = go(formLine("turbine", start("turbine"))).hand[0].line;
    expect(parseSystemLine(`soustava R = setrvačník 0.5 kgm2; ${t}; čas 1 s`)).not.toBeNull();
  });
});
type P = [number, number, number];
/** kolo: náboj jako hranol a lopatky z čočkového profilu; poloměry mm, úhel od roviny otáčení */
function wheel(o: { n: number; R: number; hub: number; c: (x: number) => number; a: (x: number) => number; thick?: number; spin?: (i: number) => number; scale?: (i: number) => number; shift?: P; rim?: boolean; /** rovný plech místo profilu */ plate?: boolean }): Float32Array {
  const tri: number[] = [];
  const quad = (a: P, b: P, c: P, d: P) => tri.push(...a, ...b, ...c, ...a, ...c, ...d);
  const M = 12;
  const S = 30;
  for (let i = 0; i < o.n; i++) {
    const spin = o.spin?.(i) ?? (2 * Math.PI * i) / o.n;
    const ring = (k: number): P[] => {
      const r = o.hub + ((o.R - o.hub) * k) / S;
      const c = o.c(r / o.R) * (o.scale?.(i) ?? 1);
      const b = o.a(r / o.R) * RAD;
      return Array.from({ length: o.plate ? 2 * M + 2 : 2 * M }, (_, j): P => {
        const u = j <= M ? j / M : o.plate ? (2 * M + 1 - j) / M : 2 - j / M;
        const t = (j <= M ? 1 : -1) * (o.plate ? 0.5 : 2 * u * (1 - u)) * (o.thick ?? 0.1) * c;
        const [x, z] = [(u - 0.5) * c, t];
        const [y, h] = [x * Math.cos(b) - z * Math.sin(b), x * Math.sin(b) + z * Math.cos(b)];
        // bod na válci o poloměru r, ať řez válcem dá přesně profil
        const f = spin + y / r;
        return [r * Math.cos(f), r * Math.sin(f), h];
      });
    };
    for (let k = 0; k < S; k++) {
      const [p, q] = [ring(k), ring(k + 1)];
      p.forEach((v, j) => quad(v, p[(j + 1) % p.length], q[(j + 1) % p.length], q[j]));
    }
    for (const [k, flip] of [[0, true], [S, false]] as const) {
      const p = ring(k);
      for (let j = 1; j < p.length - 1; j++) tri.push(...p[0], ...(flip ? p[j + 1] : p[j]), ...(flip ? p[j] : p[j + 1]));
    }
  }
  const tube = (r: number, h: number) => {
    const at = (j: number, z: number): P => [r * Math.cos((j * Math.PI) / 32), r * Math.sin((j * Math.PI) / 32), z];
    for (let j = 0; j < 64; j++) {
      quad(at(j, -h), at(j + 1, -h), at(j + 1, h), at(j, h));
      tri.push(0, 0, h, ...at(j, h), ...at(j + 1, h), 0, 0, -h, ...at(j + 1, -h), ...at(j, -h));
    }
  };
  tube(o.hub, 60);
  if (o.rim) tube(o.R * 1.1, 40);
  const s = o.shift ?? [0, 0, 0];
  return Float32Array.from(tri, (v, i) => v + s[i % 3]);
}
describe("měření lopatek z dílu", () => {
  const c = (x: number) => 150 - 80 * x;
  const a = (x: number) => 50 - 35 * x;
  const at = (v: readonly [number, number][], r: number) => v.reduce((m, p) => (Math.abs(p[0] - r) < Math.abs(m[0] - r) ? p : m));
  it.each([2, 3, 5])("%s listy mimo počátek: průměr, počet, tětiva a úhel do 1 %%", (k) => {
    const m = measure(wheel({ n: k, R: 900, hub: 130, c, a, shift: [300, -120, 40] }));
    expect(m.n).toBe(k);
    expect(m.axis).toBe("z");
    expect(Math.abs(m.D / 1.8 - 1)).toBeLessThan(0.005);
    expect(m.hub).toBeGreaterThan(0.25);
    expect(m.hub).toBeLessThan(0.34);
    for (const x of [0.3, 0.5, 0.75, 0.95]) {
      const [r, v] = at(m.chord, x * 0.9);
      expect(Math.abs(v * 1000 / c(r / 0.9) - 1)).toBeLessThan(0.01);
      const [q, w] = at(m.twist, x * 0.9);
      expect(Math.abs(w / RAD - a(q / 0.9))).toBeLessThan(0.5);
    }
    expect(m.thick).toBeCloseTo(0.1, 2);
  });
  it("levotočivé kolo dá stejný úhel", () => {
    const m = measure(wheel({ n: 3, R: 900, hub: 130, c, a: (x) => -a(x) }));
    expect(at(m.twist, 0.675)[1]).toBeGreaterThan(0);
  });
  it("rovný plech: úhel je podél plechu, ne po úhlopříčce", () => {
    const m = measure(wheel({ n: 3, R: 250, hub: 40, c: () => 60, a: () => 20, plate: true }));
    expect(m.plate).toBe(true);
    for (const [, v] of m.twist.filter((x) => x[0] > 0.04)) expect(Math.abs(v / RAD - 20)).toBeLessThan(0.3);
    for (const [, v] of m.chord.filter((x) => x[0] > 0.04)) expect(Math.abs(v * 1000 - 60)).toBeLessThan(0.6);
    expect(measure(wheel({ n: 3, R: 900, hub: 130, c, a })).plate).toBe(false);
  });
  it("odmítne nestejné a nerovnoměrné lopatky, obruč, jednu lopatku a holý válec", () => {
    const w = { n: 3, R: 900, hub: 130, c, a };
    expect(() => measure(wheel({ ...w, scale: (i) => (i ? 1 : 1.2) }))).toThrow(/spolehlivě/);
    expect(() => measure(wheel({ ...w, spin: (i) => i * 1.9 }))).toThrow(/spolehlivě/);
    expect(() => measure(wheel({ ...w, rim: true }))).toThrow(/spolehlivě/);
    expect(() => measure(wheel({ ...w, n: 1 }))).toThrow(/spolehlivě/);
    expect(() => measure(wheel({ ...w, n: 0 }))).toThrow(/spolehlivě/);
  });
});
it("obrázky a grafy jdou do jednoho souboru", () => {
  const s = bothSvg(go(PROP))!;
  expect(s.match(/<svg/g)!.length).toBeGreaterThan(0);
  expect(s).not.toMatch(/NaN|undefined|Infinity/);
});
