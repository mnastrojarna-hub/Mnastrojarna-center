/** LT28-06: příkaz soustava od textu po závěr. Očekávaná čísla jsou z ručních vzorců v poznámkách. */
import { beforeAll, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { parseSystemLine } from "./parse";
import { runSystem } from "./run";
import { Sim } from "./sim";
import { viewSystem } from "./view";

const out = (t: string) => runSystem(parseSystemLine(t)!);
const word = (t: string, k: string) => new RegExp(`(?:^|\\s)${k.replace(/\./g, "\\.")}=(\\S+)`).exec(t)?.[1] ?? "";
const data = (t: string, k: string) => parseFloat(word(t, k));

describe("příkaz soustava", () => {
  it("hmota s pružinou a tlumičem: přejezd a ustálená poloha podle vzorce, první řádek je závěr", () => {
    // m = 2 kg, k = 200 N/m, c = 8 Ns/m, F = 20 N: ustáleně 100 mm; ω = 10, ζ = 8/(2·√400) = 0,2; přejezd e^(−π·0,2/√0,96) = 52,662 %
    const r = out("soustava M = hmota 2 kg; K = pružina M 200 N/m; B = tlumič M 8 Ns/m; F = síla M 20 N; čas 4 s; cíl M.x 100 mm ±5 %");
    expect(data(r.kv, "goal1.over")).toBeCloseTo(52.662, 1);
    expect(data(r.kv, "y1.tmax")).toBeCloseTo(Math.PI / (10 * Math.sqrt(0.96)), 2);
    // obálka 5 %: t = −ln(0,05·√0,96)/2 = 1,508 s je horní odhad doby ustálení
    expect(data(r.kv, "goal1.settle")).toBeLessThan(1.508);
    expect(data(r.kv, "goal1.settle")).toBeGreaterThan(1.508 - Math.PI / (10 * Math.sqrt(0.96)));
    expect(r.lines[0]).toMatch(/^VYHOVUJE/);
    expect(word(r.kv, "reliable")).toBe("yes");
    // dodaná práce F·x = 2 J, pružina ½·k·x² = 1 J, zbytek teplo 1 J (na konci ještě nepatrně kmitá)
    expect(data(r.kv, "energy.in")).toBeCloseTo(2, 2);
    expect(data(r.kv, "energy.stored")).toBeCloseTo(1, 2);
    expect(data(r.kv, "energy.loss")).toBeCloseTo(1, 2);
  });
  it("nesplněný cíl, mez a bez zadání cíle", () => {
    const base = "soustava M = hmota 2 kg; K = pružina M 200 N/m; B = tlumič M 8 Ns/m; F = síla M 20 N; čas 4 s";
    expect(out(`${base}; cíl M.x 100 mm do 0.5 s`).lines[0]).toMatch(/^NEVYHOVUJE: M\.x na 100 mm: ustálí se za .*dovoleno je 500 ms/);
    expect(out(`${base}; cíl M.x 100 mm přejezd 10 %`).lines[0]).toMatch(/^NEVYHOVUJE: .*přejede o 52,7 mm, dovoleno je 10 mm/);
    expect(out(`${base}; cíl M.x 120 mm`).lines[0]).toMatch(/^NEVYHOVUJE: .*neustálí.*vedle o 20 mm/);
    expect(out(`${base}; mez M.x nejvýš 140 mm`).lines[0]).toMatch(/^NEVYHOVUJE: M\.x největší 153 mm/);
    expect(out(base).lines[0]).toMatch(/^NEPOSOUZENO/);
  });
  it("nestabilní regulace se pozná, tabulka mimo rozsah zruší důvěru", () => {
    // P regulátor na dvojitém integrátoru s dopravním zpožděním: fáze pod −180° při každém zesílení → rozkmit roste
    const r = out("soustava w = skok 100 mm; e = w - M.x; d = zpoždění e 20 ms; u = zesílení d 400; M = hmota 2 kg; F = síla M u; čas 3 s");
    expect(r.lines[0]).toMatch(/^NEVYHOVUJE: .*nestabilní/);
    const t = out("soustava w = rampa 5 za 1 s; y = tabulka w 0:0 2:4; čas 1 s");
    expect(word(t.kv, "reliable")).toBe("no");
    expect(t.lines[0]).toMatch(/tabulk/);
  });
  it("servo s třením neuvázne na utržení pístu: událost přesně na nule se provede (v prohlížeči dřív stálo)", () => {
    // tahle čtyři zadání před opravou řešiče stála na místě a skončila po vyčerpání kroků
    for (const k of [3, 37, 78, 145]) {
      const c = parseSystemLine(`soustava w = skok 300 mm; e = w - V.x; u = zesílení e 20; V = hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min ventil 40 l/min 70 bar hmotnost ${500 + k * 1e-6} řízení u počátek 100; f = skok -10 kN v 1.5 s; Z = síla V f; čas 2 s`)!;
      const s = new Sim(c.sys, { tol: 2e-5, maxSteps: 5000 });
      s.advance(2);
      expect(Math.abs(s.get("V.x") - 0.3)).toBeLessThan(0.0003);
    }
  });
  it("dvoupolohový regulátor: perioda spínání podle vzorce", () => {
    // ohřev k 120, T = 200 s, meze 76 a 80: první sepnutí trvá 200·ln(120/40) = 219,722 s, chladnutí 200·ln(80/76) = 10,2587 s, ohřev 200·ln(44/40) = 19,0620 s
    const r = out("soustava r = relé T 80 76 výstup 0 1000; q = zesílení r 0.12; T = přenos q 1 / 200 1; čas 600 s; sleduj T r");
    const sw = r.r.traces[1].pts.filter((p, i, all) => i > 0 && p[1] !== all[i - 1][1]).map((p) => p[0]);
    expect(sw[0]).toBeCloseTo(219.722, 2);
    expect(sw[1] - sw[0]).toBeCloseTo(10.2587, 2);
    expect(sw[2] - sw[1]).toBeCloseTo(19.062, 2);
    expect(r.r.checks.some((c) => c.id === "sway")).toBe(false);
  });
  it("páka nad 15° se označí za orientační", () => {
    // 40 mm / rameno 80 mm = 0,5 rad = 28,6°
    const r = out("soustava M = hmota 1 kg rychlost 1 m/s dorazy 0 40 mm; L = páka M rameno 80 mm setrvačnost 0.001 kgm2; čas 0.1 s");
    expect(word(r.kv, "reliable")).toBe("no");
    expect(r.lines[0]).toMatch(/páka se natočí o 28,6°/);
  });
  it("obrázky: schéma má všechny prvky, graf čas a cíl; okno dostane totéž", () => {
    const t = "soustava w = skok 100 mm; e = w - M.x; u = pid e P 400 I 1500 D 40; M = hmota 2 kg; K = pružina M 200 N/m; F = síla M u; čas 2 s; cíl M.x 100 mm";
    const r = out(t);
    const s = r.scheme();
    expect([...s.matchAll(/data-block="(\w+)"/g)].map((m) => m[1])).toEqual(["w", "e", "u", "M", "K", "F"]);
    expect(s).not.toMatch(/NaN|Infinity/);
    expect(r.chart()).not.toMatch(/NaN|Infinity/);
    const v = viewSystem(parseSystemLine(t)!, 360);
    expect(v.verdict).toEqual(r.verdict);
    expect(v.rows.length).toBe(r.r.traces.length);
    expect(structuredClone(v)).toEqual(v);
  });
});

describe("hmota z modelu", () => {
  beforeAll(realKernel, 120_000);
  it("ocelový válec ⌀40 × 100: hmotnost a moment setrvačnosti jako ze vzorce", async () => {
    // V = π·20²·100 = 125 664 mm³; I podél osy = ½·m·r², příčně m·(3r² + h²)/12
    const r = await runReal('nový "Píst"\nmateriál ocel\nválec 40 100\nsoustava M = hmota díl "Píst"; R = setrvačník díl osa z; S = setrvačník díl "Píst" osa x; F = síla M 10 N; čas 0.1 s');
    const text = JSON.stringify(r);
    const m = Number(/hmotnost ([\d.]+) kg z/.exec(text)?.[1]);
    const rho = m / 1.256637e-4;
    expect(rho).toBeGreaterThan(7700);
    expect(rho).toBeLessThan(7900);
    const I = [...text.matchAll(/moment setrvačnosti ([\d.e-]+) kg·m²/g)].map((q) => Number(q[1]));
    expect(I[0] / (0.5 * m * 0.02 ** 2)).toBeCloseTo(1, 2);
    expect(I[1] / ((m * (3 * 0.02 ** 2 + 0.1 ** 2)) / 12)).toBeCloseTo(1, 2);
  }, 120_000);
  it("součást sestavy a celá sestava: dvě stejné součásti 100 mm od sebe podle Steinerovy věty", async () => {
    // I celku ke svislé ose těžištěm = 2·(½·m·r² + m·(50 mm)²)
    const text = JSON.stringify(await runReal('nový díl "Čep"\nmateriál ocel\nválec 40 100\nnová sestava "Kříž"\nvložit "Čep" ukotvit jako "A"\nvložit "Čep" v 100 0 0 jako "B"\nsoustava M = hmota díl "B"; C = hmota díl; R = setrvačník díl osa z; F = síla M 10 N; čas 0.1 s'));
    const [b, all] = [...text.matchAll(/hmotnost ([\d.]+) kg z/g)].map((q) => Number(q[1]));
    expect(all / b).toBeCloseTo(2, 3);
    const I = Number(/moment setrvačnosti ([\d.e-]+) kg·m²/.exec(text)?.[1]);
    expect(I / (2 * b * (0.5 * 0.02 ** 2 + 0.05 ** 2))).toBeCloseTo(1, 2);
  }, 120_000);
  it("příkaz projde celým strojem: kód pro stroj, graf a schéma jako soubory", async () => {
    expect(parseAgentText("soustava w = skok 1; y = filtr w 50 ms; čas 1 s").ops.map((o) => o.k)).toEqual(["system"]);
    const r = JSON.stringify(await runReal("soustava w = skok 1; y = filtr w 50 ms; čas 1 s; cíl y 1 ±5 % do 0.1 s; graf; schéma"));
    // ustálení na 5 %: 50 ms · ln 20 = 149,8 ms > 100 ms
    expect(r).toMatch(/NEVYHOVUJE: y na 1: ustálí se za 150 ms, dovoleno je 100 ms/);
    expect(r).toMatch(/system\.fail/);
    expect(r).toMatch(/soustava\.svg/);
    expect(r).toMatch(/schema\.svg|schéma\.svg/);
  }, 120_000);
});
