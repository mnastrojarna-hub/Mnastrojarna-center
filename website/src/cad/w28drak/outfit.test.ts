/** LT28-12 – celé letadlo: výbava, otvory a hmotnosti bez jádra; stavbu na jádře hlídá outfit-kernel.test.ts. */
import { describe, expect, it } from "vitest";
import { deckOf } from "../w28let/cycle";
import { parseFlightLine } from "../w28let/parse";
import { resolveFlight, type Drawn } from "../w28let/craft";
import { runFlight } from "../w28let/run";
import { checkCraft } from "./check";
import { craftText } from "./form";
import { outfit, podFlow } from "./outfit";
import { parseAirframeLine, parseCraft } from "./parse";
import { buildCraft } from "./solids";

const full = parseCraft("celé");
describe("celé letadlo", () => {
  it("tři jazyky a text z okna dají totéž, ukázka zůstává, jaká byla", () => {
    checkCraft(full);
    const doc = JSON.stringify(buildCraft(full).components);
    for (const l of ["drak celé letadlo", "airframe complete", "flugwerk komplett"]) expect(JSON.stringify(buildCraft((parseAirframeLine(l) as { craft: typeof full }).craft).components), l).toBe(doc);
    expect(JSON.stringify(buildCraft(parseCraft(craftText(full))).components)).toBe(doc);
    const plain = parseCraft("ukázka");
    expect(outfit(plain)).toEqual({ parts: [], holes: { body: [], surf: {}, runs: {} }, notes: [] });
    expect(buildCraft(plain).components).toHaveLength(44);
  });
  it("motor: díly dají dohromady zadanou hmotnost, lopatek je 20 na motor a sdílejí tvar", () => {
    const e = outfit(full).parts.filter((p) => p.group === "engine");
    expect(e.reduce((v, p) => v + p.kg, 0)).toBeCloseTo(15_000, 6);
    const blades = e.filter((p) => /lopatka/.test(p.name));
    expect(blades).toHaveLength(40);
    expect(new Set(blades.map((p) => JSON.stringify(p.f))).size).toBe(1);
    expect(new Set(blades.slice(0, 20).map((p) => p.at!.rotation![0])).size).toBe(20);
  });
  it("dmychadlo se musí do gondoly vejít", () => {
    const small = parseCraft('celé; gondola "M" průměr 2,6 m');
    expect(podFlow(small.pods[0])).toBeLessThan(1000);
    expect(() => checkCraft(small)).toThrow(/zvětši průměr gondoly aspoň na (\d\.\d) m/);
    // rada platí: s doporučeným průměrem už projde
    const need = (() => { try { checkCraft(small); return ""; } catch (x) { return /na (\d\.\d) m/.exec((x as Error).message)![1]; } })();
    expect(podFlow(parseCraft(`celé; gondola "M" průměr ${need} m`).pods[0])).toBeGreaterThanOrEqual(1000);
  });
  it("každé kormidlo má válec, obě vedení jdou ke každé ploše, pravá a levá strana jsou zrcadlové", () => {
    const o = outfit(full);
    const names = o.parts.map((p) => p.name);
    expect(names.filter((n) => /^Hydraulický válec/.test(n))).toHaveLength(9);
    for (const k of ["A", "B"]) for (const w of ["pravé křídlo", "levé křídlo", "pravá výškovka", "levá výškovka", "směrovka"]) expect(names).toContain(`Vedení okruhu ${k}: ${w}`);
    const kg = (n: string) => o.parts.find((p) => p.name === n)!.kg;
    expect(kg("Vedení okruhu A: pravé křídlo")).toBeCloseTo(kg("Vedení okruhu A: levé křídlo"), 9);
    expect(o.holes.surf.wing1).toHaveLength(o.holes.surf["wing-1"].length);
    expect(o.notes).toEqual([]);
  });
  it("co se nevejde, se řekne", () => {
    expect(() => outfit(parseCraft('"Malý"; trup délka 7 m průměr 1,1 m stěna 2; kabina'))).toThrow(/kabina pro dva se do trupu nevejde/);
    const o = outfit(parseCraft('"Křídlo"; křídlo v 0 0 0 hloubka 1500 profil 2412 stěna 1,5; úsek 5000 hloubka 900; klapka "K" od 20 do 70; soustavy'));
    expect(o.notes.join()).toMatch(/nemá trup/);
    expect(() => parseCraft("ukázka; motory průtok 5")).toThrow(/hranatých závorek/);
    expect(() => parseCraft("ukázka; motory [nesmysl]")).toThrow(/motor ze stroje/);
    expect(() => checkCraft(parseCraft('"T"; trup délka 10 m průměr 1,5 m stěna 2; motory [průtok 100 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K]'))).toThrow(/nemají gondolu/);
  });
  it("let s celým letadlem bere motory z jeho zadání", () => {
    // zvážené letadlo z CLI (drak celé)
    const w: Drawn["w"] = { total: 200190.3, model: 45600, given: 154590.3, cog: [27665.6, 0, -763.2], I: [9672729, 8348909, 16877991, -37, 908364, -24], bad: [] };
    const f = resolveFlight(parseFlightLine("let drak; výška 11 km; rychlost M 0.78")!, { text: full.text, w });
    expect(f.job.plane.engines).toHaveLength(2);
    const d = deckOf(f.job.plane.engines[0].cycle!);
    expect(f.job.plane.engines[0].T0).toBe(d.T0);
    expect(f.job.plane.from!.find((q) => q.key === "engine")!.how).toBe("given");
    const r = runFlight(f);
    expect(r.kv).toMatch(/verdict=(ok|warn)/);
  }, 60_000);
});
