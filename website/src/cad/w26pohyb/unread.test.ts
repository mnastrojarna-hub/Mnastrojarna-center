/**
 * AU26-02 (vlna 26): nepřečtený text řádku nikdy neskončí jako OK – čárka místo středníku ve skice, slova a čísla navíc u
 * kteréhokoli příkazu; dokumentované příklady návodu přitom nesmějí dostat falešné varování.
 */
import { describe, expect, it } from "vitest";
import { AGENT_COMMANDS, parseAgentText } from "../agent";
import { texts } from "../w26drobnosti/real-run";
import { runPdf } from "./pdf-run";

const read = (l: string) => {
  const r = parseAgentText(l);
  return { err: r.errors.map((e) => e.message).join(" | "), warn: (r.warnings ?? []).map((w) => `${w.code} ${w.args}`).join(" | "), ents: r.ops.flatMap((o) => (o.k === "entities" ? o.entities.map((e) => e.type) : [])) };
};

describe("AU26-02 nepřečtený zbytek řádku", () => {
  it("skica: čárka před další entitou dělí stejně jako středník (hlavička, blok, další řádky, pomocná entita)", () => {
    expect(read("skica XY: obdélník 40 20, kružnice 8 v 5 5").ents).toEqual(["rect", "circle"]);
    expect(read("skica XY\nobdélník 40 20 v 0 0, kružnice 8 v 5 5, pomocná úsečka 0 0 10 0").ents).toEqual(["rect", "circle", "line"]);
    expect(read("sketch XY: rect 40 20, circle 8 at 5 5").ents).toEqual(["rect", "circle"]);
    expect(read("skizze XY: rechteck 40 20, kreis 8 bei 5 5").ents).toEqual(["rect", "circle"]);
    expect(read("skica XY: úsečka 0,5 0 60,5 0; kružnice 8,5 v 5,5 5").ents).toEqual(["line", "circle"]);
  });
  it("skica: nesrozumitelný zbytek je ✗ s radou, ne tiše zahozený", () => {
    for (const l of ["skica XY: obdélník 40 20, díra 8 v 5 5", "skica XY: obdélník 40 20 99", "kružnice 20 v 10 10 xyzzy", "čára 0 0 10 0 10 10 pokus", "mnohoúhelník 6 30 7", "drážka 40 10 5", "úsečka 0 0 10 0 20 20", "bod 1 2 3", "spline 0 0 10 10 20 0 zkus", "elipsa 30 20 5"])
      expect(read(l).err, l).toMatch(/nepřečten(?:ý zbytek|á čísla) .*středníkem/);
    expect(read("obdélník 60 40 mm").err).toBe("");
  });
  it("číslo za základní rovinou skici je její odsazení, další číslo ✗ (dřív se zahodilo)", () => {
    const off = (l: string) => parseAgentText(l).ops.map((o) => (o.k === "feature" && o.feature.type === "sketch" && o.feature.plane.kind === "base" ? o.feature.plane.offset : null))[0];
    expect(off("skica XY 30: kružnice 10")).toBe(30);
    expect(off("skica XY -12,5: kružnice 10")).toBe(-12.5);
    expect(off("sketch XZ offset 30: circle 10")).toBe(30);
    expect(off('skica XY název "Deska 2": kružnice 10')).toBe(0);
    expect(off("skica XY název Deska 2: kružnice 10")).toBe(0);
    for (const l of ["skica XY 30 40: kružnice 10", "skica XY odsazení 30 40: kružnice 10"]) expect(read(l).err, l).toMatch(/číslo „40“ navíc/);
  });
  it("ostatní příkazy: slovo i číslo navíc je aspoň ⚠ parse.unused", () => {
    for (const l of ["stav", "sestava vazby", "pohyb krok 18", "kolize tolerance 0,01", "výkres listy", "výkres zóny ano", "předloha stav", "analýza vyp", "záložky", "pohyb spustit", "pole 2 rozteč 60 směr Y", "závit M8 délka 12 v 0 0 0", "výkres revize smazat B"])
      for (const x of [" xyzzy", " 77", ", kružnice 8 v 5 5"]) {
        const r = read(l + x);
        expect(r.err || r.warn, l + x).not.toBe("");
      }
    expect(read("2d zpět xyzzy").warn).toMatch(/parse\.unused xyzzy/);
    expect(read("pohyb krok 18 77").warn).toMatch(/parse\.unused 77/);
  });
  it("dokumentované příklady (EN / DE) žádné falešné varování nedostanou", () => {
    const bad: string[] = [];
    for (const c of AGENT_COMMANDS)
      for (const line of [c.en, c.de].flatMap((x) => x.split(" · "))) {
        if (/[[\]|<>…]| \/ /.test(line)) continue; // zápis s volbami není příkaz
        const r = parseAgentText(line);
        const was = parseAgentText(line, { unread: false });
        if ((r.warnings?.length ?? 0) > (was.warnings?.length ?? 0)) bad.push(`${line}: ${r.warnings!.map((w) => w.args).join()}`);
      }
    expect(bad).toEqual([]);
  }, 60_000);
  it("deska s dírou zapsanou za čárkou má díru (objem se skutečným jádrem)", async () => {
    const b = await runPdf("nový díl \"D\"\nskica XY: obdélník 40 20, kružnice 8 v 5 5\nvysunout 10");
    expect(texts(b.r).join("\n")).toMatch(/Vysunutí 1.*přidáno 7497,3/); // 40 × 20 × 10 − π · 4² · 10
  }, 120_000);
});
