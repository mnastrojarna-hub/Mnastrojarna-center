/**
 * LT28-08 – součinitele celého letounu. Čísla mimo tento kód: normální atmosféra ISO 2533; přidané hmoty elipsoidu
 * Lamb, Hydrodynamics, čl. 115 (tabulka k₁, k₂); tření desky Prandtl–Schlichting; Göthertovo pravidlo s Tuckem (1993).
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { loadLang, setLang } from "../i18n";
import { aeroTable, coefAt, defaults, isa, munk, skinFriction, type AeroSet } from "./aero";
import { parseAeroLine, settle } from "./aero-parse";
import { aeroCsv, aeroJson, aeroJudge, aeroKv, aeroLines, aeroSvg } from "./aero-text";
import { RAD } from "./craft";
import { parseCraft } from "./parse";

const near = (v: number, want: number, pct: number) => expect(Math.abs(v / want - 1) * 100, `${v} / ${want}`).toBeLessThan(pct);
const calc = (craft: string, set: Partial<AeroSet> = {}) => {
  const c = parseCraft(craft);
  return { craft: c, ...aeroTable(c, settle(c, { ...defaults(), half: 14, nc: 6, alphas: [0, 2, 4], ...set })) };
};

describe("součinitele letounu", () => {
  it("atmosféra, tření a štíhlé těleso podle veřejných hodnot", () => {
    near(isa(11_000).T, 216.65, 0.01);
    near(isa(11_000).p, 22_632, 0.05);
    near(isa(11_000).rho, 0.36392, 0.05);
    near(isa(0).a, 340.294, 0.01);
    near(skinFriction(1e7, 0), 0.003, 0.5);
    // Lamb: L/D 4 → k₂−k₁ = 0,860−0,082; 6 → 0,918−0,045; 9,97 → 0,960−0,021
    for (const [f, k] of [[3.99, 0.778], [6.01, 0.873], [9.97, 0.939]]) near(munk(f), k, 0.5);
  });
  it("stlačitelnost: sklon vztlaku obdélníku podle Göthertova pravidla", () => {
    // štíhlost 5 při M 0,6 = štíhlost 4 při M 0 dělená 0,8
    const { table: t } = calc("křídlo v 0 0 0 hloubka 1000 profil 0010; úsek 2500", { mach: 0.6, alpha: 0, half: 20, nc: 8 });
    near(t.at.d.a.CL, 3.61205 / 0.8, 1);
  });
  it("ukázkový letoun: stabilita, smysl kormidel, zatížení po pásech dává celkovou sílu", () => {
    const { table: t } = calc("ukázka", { mach: 0.5, h: 6000, ref: [27_600, 0, -700] });
    expect(t.reliable).toBe(true);
    expect(t.margin).toBeGreaterThan(10);
    expect(t.np).toBeLessThan(t.npNoBody);
    const d = t.at.d;
    expect([d.a.Cm < 0, d.b.Cn > 0, d.b.Cl < 0, d.p.Cl < 0, d.q.Cm < 0, d.r.Cn < 0]).toEqual(Array(6).fill(true));
    expect(d.ctrl["Výškové kormidlo"].Cm).toBeLessThan(-0.5); // dolů = příď dolů
    expect(d.ctrl["Křidélko"].Cl).toBeGreaterThan(0.05);
    expect(d.ctrl["Směrové kormidlo"].Cn).toBeLessThan(0); // odtoková hrana doleva: ocas jde doprava, příď doleva
    expect(d.ctrl["Klapka vnější"].CL).toBeGreaterThan(0.3);
    const [a, F] = [t.at.alpha * RAD, [0, 1, 2].map((k) => t.loads.reduce((s, l) => s + l.f[k], 0))];
    near((F[2] * Math.cos(a) - F[0] * Math.sin(a)) / t.S, t.at.CL, 0.001);
    const M = t.loads.reduce((s, l) => s + l.m[1] + (l.c4[2] - t.ref[2]) * l.f[0] - (l.c4[0] - t.ref[0]) * l.f[2], 0);
    // k silám na plochách patří ještě moment trupu: rozdíl proti Cm celku je kladný (trup zvedá příď)
    expect(t.at.Cm - M / (t.S * t.c)).toBeGreaterThan(0);
    expect(Math.abs(t.balance)).toBeLessThan(2);
  }, 30_000);
  it("tabulka pro let: dosazení stavu sedí s přímým výpočtem", () => {
    const from = calc("ukázka", { ref: [27_600, 0, -700] }).table;
    const s = { alpha: 3, beta: 2, p: 0, q: 0, r: 0, defl: { "Výškové kormidlo": -4, "Směrové kormidlo": 3 } };
    const x = coefAt(from, s);
    const y = calc("ukázka", { ref: [27_600, 0, -700], alpha: 3, beta: 2, defl: s.defl }).table.at;
    for (const k of ["CL", "CY", "Cm", "Cn"] as const) near(x[k], y[k], 2);
    expect(x.reliable).toBe(true);
    expect(coefAt(from, { ...s, alpha: 9 }).reliable).toBe(false);
  }, 30_000);
  it("mimo rozsah je výsledek orientační, nadzvuk se odmítne", () => {
    const steep = calc("ukázka", { alpha: 14 });
    expect(steep.table.reliable).toBe(false);
    expect(aeroJudge({ ...steep, t: steep.table, from: "quarter" }).text).toMatch(/^ORIENTAČNĚ/);
    expect(aeroKv({ ...steep, t: steep.table, from: "quarter" })).toMatch(/reliable=no/);
    expect(calc("ukázka", { mach: 0.85 }).table.why.join()).toMatch(/kritického/);
    expect(calc("ukázka", { defl: { "klapka vnější": 20 } }).table.why.join()).toMatch(/nad 15°/);
    expect(() => calc("ukázka", { mach: 1.2 })).toThrow(/podzvuk/);
    expect(() => calc("ukázka", { defl: { X: 2 } })).toThrow(/nemá pohyblivou část/);
    expect(() => calc("ukázka", { defl: { Křidélko: 30 } })).toThrow(/mimo meze/);
  }, 60_000);
  it("zadaný vztlak se dosáhne a výpis nese všechno v textu i souborech", async () => {
    const o = calc("ukázka", { cl: 0.5 });
    near(o.table.at.CL, 0.5, 0.01);
    const r = { craft: o.craft, t: o.table, map: o.map, from: "quarter" as const };
    expect(aeroLines(r)[0]).toMatch(/^SPOČÍTÁNO: CL 0,500/);
    const csv = aeroCsv(o.table).trim().split("\n");
    expect(new Set(csv.slice(1).map((l) => l.split(",").length)).size).toBe(1);
    expect(csv).toHaveLength(2 + 3);
    expect(JSON.parse(aeroJson(o.table))).toMatchObject({ format: "mcad-aero/1", controls: [{ kind: "flap" }, { kind: "flap" }, { kind: "aileron" }, { kind: "elevator" }, { kind: "rudder" }] });
    expect(aeroSvg(r)).not.toMatch(/NaN|Infinity/);
    await loadLang("en");
    setLang("en");
    try {
      const e = calc("ukázka", { cl: 0.5 });
      expect(aeroLines({ craft: e.craft, t: e.table, map: e.map, from: "quarter" }).join("\n")).not.toMatch(/[ěščřžůÚ]/);
    } finally {
      setLang("cs");
    }
  }, 30_000);
  it("zápis příkazu ve třech jazycích", () => {
    for (const l of ['součinitele náběh 3 mach 0,5 výška 6000 m výchylka "Klapka vnější" 10 tabulka; ukázka', 'aerocoef alpha 3 mach 0.5 altitude 6 km deflection "Klapka vnější" 10 table; sample', 'beiwerte anstellwinkel 3 mach 0,5 höhe 6000 deflection "Klapka vnější" 10 tabelle; beispiel']) {
      const c = parseAeroLine(l)!;
      expect(c).toMatchObject({ table: true, picture: false, set: { alpha: 3, mach: 0.5, h: 6000, defl: { "Klapka vnější": 10 } } });
      expect(c.craft!.surfs).toHaveLength(3);
    }
    expect(parseAeroLine("součinitele od 0 do 4 po 1 síť 30x10")!.set).toMatchObject({ alphas: [0, 1, 2, 3, 4], half: 30, nc: 10 });
    expect(parseAeroLine("drak ukázka")).toBeNull();
    expect(() => parseAeroLine("součinitele kachna")).toThrow(/nerozumím/);
    expect(() => parseAeroLine("součinitele mach 0,5 kg")).toThrow(/nerozumím|nepatří/);
    expect(parseAgentText("součinitele náběh 2").errors).toEqual([]);
  });
});
