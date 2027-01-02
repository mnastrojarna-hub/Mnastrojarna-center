/** RE28-04: zápis příkazu `řemenový pohon`, tři jazyky, zápis z okna zpět do téhož zadání a závěr z běhu programu. */
import { afterAll, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { setLang } from "../i18n";
import { runReal } from "../w26drobnosti/real-run";
import { beltLine, parseBeltLine } from "./parse";
import { solveBelt } from "./belt";
import { beltKv } from "./text";

afterAll(() => setLang("cs"));
const text = async (l: string) => (await runReal(l)).entries.map((e) => `${e.code ?? ""} ${e.text}`).join("\n");
const CS = "řemenový pohon 5.5 kW otáčky 1450 na 720 profil SPA osa 500 zátěž těžká hodin 8 rozběh těžký";

describe("řemenový pohon – zápis", () => {
  it("tři jazyky dají totéž, příkaz nepatří jinam", () => {
    const want = { p: 5.5, n1: 1450, n2: 720, profile: "SPA", a: 500, load: "heavy", hours: 8, hard: true };
    for (const l of [CS, "belt drive 5.5 kW speed 1450 to 720 profile SPA centre 500 load heavy hours 8 start heavy", "riementrieb 5.5 kW drehzahl 1450 auf 720 profil SPA achsabstand 500 belastung schwer stunden 8 anlauf schwer"]) {
      const q = parseBeltLine(l)!;
      expect({ ...q, n1: Math.round(q.n1), n2: Math.round(q.n2!) }, l).toEqual(want);
      expect(parseAgentText(l)).toMatchObject({ errors: [], ops: [{ k: "belt" }] });
    }
    for (const l of ["řemenový", "belt", "řemenový převod 5M"]) expect(() => parseBeltLine(l), l).toThrow(/^řemenový pohon 5\.5 kW/);
    expect(parseBeltLine("normálie řemen SPA 1250")).toBeNull();
  });
  it("jednotky, průměry, zuby, převod", () => {
    expect(parseBeltLine("řemenový pohon výkon 750 W otáčky 1450 řemenice 90/180 řemen spz délka 1,2 m řemenů 2")).toMatchObject({ p: 0.75, w1: 90, w2: 180, L: 1200, count: 2, profile: "SPZ" });
    expect(parseBeltLine("řemenový pohon 4 kW otáčky 1450 převod 2:1 profil 8M z1 32 osa 400 šířka 30")).toMatchObject({ i: 2, w1: 32, width: 30 });
  });
  it("chyba řekne, co chybí nebo si odporuje", () => {
    const say = (l: string) => { try { parseBeltLine(l); return ""; } catch (e) { return (e as Error).message; } };
    expect(say("řemenový pohon otáčky 1450 na 720 profil SPA osa 500")).toMatch(/chybí výkon/);
    expect(say("řemenový pohon 5 kW otáčky 1450 na 720 osa 500")).toMatch(/chybí profil řemene: klínové SPZ.*ozubené 5M/);
    expect(say("řemenový pohon 5 kW otáčky 1450 na 720 profil XL osa 500")).toMatch(/profil „XL“ neznám/);
    expect(say("řemenový pohon 5 kW otáčky 1450 na 720 profil SPA")).toMatch(/chybí osová vzdálenost/);
    expect(say("řemenový pohon 5 kW otáčky 1450 profil SPA osa 500")).toMatch(/chybí otáčky hnané/);
    expect(say("řemenový pohon 5 kW otáčky 1450 na 720 profil 8M osa 500 řemenice 100/200")).toMatch(/zadejte zuby/);
    expect(say("řemenový pohon 5 kW otáčky 1450 na 720 profil SPA osa 500 osa 400")).toMatch(/zadáno dvakrát/);
    expect(say("řemenový pohon 5 kW otáčky 1450 na 720 profil SPA osa 500 banán")).toMatch(/nerozumím „banán“/);
  });
  it("řádek z okna dá totéž zadání i výsledek", () => {
    for (const l of [CS, "řemenový pohon 4 kW otáčky 1450 převod 2 profil 8M zuby 32/64 osa 400 šířka 30".replace(" převod 2", ""), "řemenový pohon 50 kW otáčky 2400 na 1500 profil XPB d1 140 délka 1600 c2 1.3 řemenů 4"]) {
      const a = parseBeltLine(l)!;
      const b = parseBeltLine(beltLine(a))!;
      expect(beltKv(solveBelt(b), b), l).toBe(beltKv(solveBelt(a), a));
    }
  });
});

describe("řemenový pohon – běh", () => {
  it("vyhovující výsledek s protokolem, nevyhovující hlásí o kolik", async () => {
    const good = await text("řemenový pohon 50 kW otáčky 2400 na 1500 profil XPB řemenice 140/224 délka 1600 c2 1.3");
    expect(good).toMatch(/profile=XPB belts=5 .*verdict=ok/);
    expect(good).toMatch(/proof .*calc=belt\.v state=verified of=cap/);
    const bad = await text("řemenový pohon 30 kW otáčky 1440 na 685 profil 14M zuby 38/80 délka 1778 c2 1.9 šířka 40");
    expect(bad).toMatch(/belt\.fail .*přenese jen .* chybí .* kW/);
    expect(bad).toMatch(/unverified=tension,mass/);
  });
  it("anglicky a německy bez českých zbytků", async () => {
    for (const lang of ["en", "de"] as const) {
      setLang(lang);
      const r = solveBelt(parseBeltLine("řemenový pohon 1 kW otáčky 1450 profil 5M zuby 20/40 osa 200 šířka 25")!);
      const { beltLines } = await import("./text");
      expect(beltLines(r, parseBeltLine("řemenový pohon 1 kW otáčky 1450 profil 5M zuby 20/40 osa 200 šířka 25")!).join("\n"), lang).not.toMatch(/[ěščřžů]/);
    }
    setLang("cs");
  });
});
