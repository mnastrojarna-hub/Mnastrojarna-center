/** LT28-02: příkaz hydraulika v čase od textu po závěr v protokolu. Očekávaná čísla jsou z ručních vzorců v poznámkách. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";
import { parseHydroLine } from "./parse";
import { runHydro } from "./run";
import { viewHydro } from "./view";

const out = (t: string) => runHydro(parseHydroLine(t)!);
const word = (t: string, k: string) => new RegExp(`(?:^|\\s)${k.replace(/\./g, "\\.")}=(\\S+)`).exec(t)?.[1] ?? "";
const data = (t: string, k: string) => parseFloat(word(t, k));
const S1 = (Math.PI / 4) * 0.063 ** 2;
const S2 = (Math.PI / 4) * (0.063 ** 2 - 0.036 ** 2);

describe("příkaz hydraulika v čase", () => {
  it("zlatý příklad: válec 63/36 se zátěží 30 kN, čerpadlo 40 l/min → doba zdvihu S·s/Q do 2 %", () => {
    // ručně: 3117,2 mm²·400 mm / (40 l/min) = 1,870 s; zpět 2099,4 mm² → 1,260 s (čerpadlo bez vnitřní netěsnosti)
    const r = out("hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min rozvaděč 60 l/min 5 bar objemová 100 přestavení 0 ms síla 30 kN tření 0 dovoleno 2 s nejvýš 250 bar");
    const q = 40 / 60_000;
    expect(Math.abs(data(r.kv, "out.time") / ((S1 * 0.4) / q) - 1)).toBeLessThan(0.02);
    expect(Math.abs(data(r.kv, "in.time") / ((S2 * 0.4) / q) - 1)).toBeLessThan(0.02);
    // užitečná práce 30 kN · 0,4 m = 12 kJ
    expect(Math.abs(data(r.kv, "work") / 12_000 - 1)).toBeLessThan(0.02);
    expect(Math.abs(data(r.kv, "shaft") - data(r.kv, "work") - data(r.kv, "heat"))).toBeLessThan(0.02 * data(r.kv, "shaft"));
    expect(data(r.kv, "oil.balance")).toBeLessThan(1e-6);
    expect(r.lines[0]).not.toMatch(/^NEVYHOVUJE/);
    expect(r.chart!()).toMatch(/^<svg/);
  });
  it("válec, který sílu nepřetlačí, a válec, který nestihne dobu, nevyhoví s důvodem", () => {
    // ručně: 160 bar · 3117,2 mm² = 49,9 kN < 60 kN
    const weak = out("hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min síla 60 kN vysunout");
    expect(word(weak.kv, "out.done")).toBe("no");
    expect(weak.lines[0]).toMatch(/^NEVYHOVUJE/);
    expect(out("hydraulika válec 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min vysunout dovoleno 1 s").lines[0]).toMatch(/^NEVYHOVUJE: .*1 s/);
  });
  it("akumulátor 10 l / 90 bar, 160 → 100 bar: objem podle plynu a čas s rozptylem", () => {
    // ručně (absolutně 91,01; 161,01; 101,01 bar): izoterm. 10·91,01·(1/101,01 − 1/161,01) = 3,357 l;
    // adiabaticky od nabití: V160 = 5,652 l, V100 = 5,652·(161,01/101,01)^(1/1,4) = 7,885 l → 2,232 l
    const r = out("hydraulika akumulátor 10 l plnicí 90 bar z 160 bar na 100 bar clona 5 potřeba 2 l");
    expect(Math.abs(data(r.kv, "oil.isothermal") / 3.357 - 1)).toBeLessThan(0.02);
    expect(Math.abs(data(r.kv, "oil.adiabatic") / 2.232 - 1)).toBeLessThan(0.02);
    expect(data(r.kv, "time.min")).toBeLessThanOrEqual(data(r.kv, "time.max"));
    const no = out("hydraulika akumulátor 10 l plnicí 90 bar z 160 bar na 100 bar adiabaticky potřeba 4 l");
    expect(no.lines[0]).toMatch(/^NEVYHOVUJE/);
    // objem roste úměrně velikosti: 10·4/2,232 = 17,9 l
    expect(Math.abs(data(no.kv, "size.min") / 17.92 - 1)).toBeLessThan(0.02);
  });
  it("ráz: náhlé zavření dá ρ·a·v, návrat vlny 2L/a; nevyhovující zavření dostane bezpečnou dobu", () => {
    const r = out("hydraulika ráz trubka 12 délka 10 průtok 40 l/min tlak 100 bar dovoleno 130 bar");
    const v = 40 / 60_000 / ((Math.PI / 4) * 0.012 ** 2); // 5,895 m/s
    expect(data(r.kv, "v")).toBeCloseTo(v, 3);
    expect(data(r.kv, "echo")).toBeCloseTo(20_000 / data(r.kv, "a"), 2);
    expect(r.lines[0]).toMatch(/^NEVYHOVUJE/);
    const safe = data(r.kv, "close.safe");
    expect(safe).toBeGreaterThan(data(r.kv, "echo"));
    expect(out(`hydraulika ráz trubka 12 délka 10 průtok 40 l/min tlak 100 bar dovoleno 130 bar zavření ${(1.02 * safe).toFixed(2)} ms`).lines[0]).not.toMatch(/^NEVYHOVUJE/);
  });
  it("servo: dojezd do tolerance podle soustavy 1. řádu; přílišné zesílení se rozkmitá a nevyhoví", () => {
    // ručně: krok 20 mm, zesílení 10 1/s, tolerance 1 mm → ln(20)/10 = 0,300 s
    const r = out("hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 60 l/min regulace ventil 40 l/min 70 bar frekvence 200 Hz objemová 100 z 200 na 220 zesílení 10 přesnost 1 tření 0");
    expect(Math.abs(data(r.kv, "time") / 0.2996 - 1)).toBeLessThan(0.05);
    expect(word(r.kv, "stable")).toBe("yes");
    const wild = out("hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 60 l/min regulace ventil 100 l/min 70 bar z 200 na 210 zesílení 400 hmotnost 2000 tření 0");
    expect(word(wild.kv, "stable")).toBe("no");
    expect(wild.lines[0]).toMatch(/^NEVYHOVUJE/);
  });
  it("kroky A+ B+ B- A-: cyklus je součet kroků a souhlasí s objemy lomeno průtokem", () => {
    const r = out("hydraulika kroky A+ B+ B- A- tlak 160 bar čerpadlo 40 l/min rozvaděč 60 l/min 5 bar objemová 100 přestavení 0 ms tření 0 válec A 63/36 zdvih 400 válec B 40/22 zdvih 200 dovoleno 5 s");
    const V = (S1 + S2) * 0.4 + (Math.PI / 4) * (2 * 0.04 ** 2 - 0.022 ** 2) * 0.2;
    expect(Math.abs(data(r.kv, "cycle") / (V / (40 / 60_000)) - 1)).toBeLessThan(0.03);
    expect(word(r.kv, "sequence")).toBe("A+,B+,B-,A-");
  });
  it("zadání mimo ověřený rozsah je označené jako orientační", () => {
    const r = out("hydraulika válec 63/36 zdvih 400 tlak 450 bar čerpadlo 40 l/min vysunout");
    expect(word(r.kv, "reliable")).toBe("no");
    expect(r.lines[0]).toMatch(/jen orientační/);
  });
  it("okno dostane stejný závěr jako příkaz a všechno projde jako prostá data", () => {
    for (const t of ["hydraulika ráz trubka 12 délka 10 průtok 40 tlak 100", "hydraulika akumulátor 10 l plnicí 90 bar z 160 bar na 100 bar clona 5"]) {
      const v = viewHydro(parseHydroLine(t)!, 400);
      expect(v.verdict).toEqual(out(t).verdict);
      expect(structuredClone(v)).toEqual(v);
      expect(v.rows.every((r) => r.length === 2 && r.every(Boolean))).toBe(true);
    }
  });
});

describe("v protokolu", { timeout: 120_000 }, () => {
  beforeAll(async () => void (await realKernel()), 60_000);
  it("závěr, kód hydro.fail, řádek pro stroj a graf jako soubor; starý ustálený příkaz běží dál", async () => {
    const r = await runReal("hydraulika ráz trubka 12 délka 10 průtok 40 tlak 100 dovoleno 130 graf\nhydraulika akumulátor 10 l plnicí 90 bar z 160 bar na 100 bar clona 5 potřeba 2 l dovoleno 10 s\nhydraulika válec 63/36 tlak 160 bar průtok 40 l/min zdvih 400", {}, new MemoryWorkspace());
    const t = r.entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}\n${e.detail ?? ""}`).join("\n");
    expect(t).not.toMatch(/✗/);
    expect(t).toMatch(/hydro\.fail hydraulika nevyhovuje/);
    expect(t).toMatch(/Graf hydrauliky: .*\.svg/);
    expect(t).toMatch(/verdict=ok/);
  });
});
