/**
 * Vlna 25 kolo 13 (stopa r24w): detektor běžného textu agenta (R24, druhá – heuristická – vrstva) a nálezy A22.
 *
 * ZÁVAZNÁ záruka R24 je (a) konečná odpověď = podepsaná předávací zpráva MNCADu doslova a (b) podepsaná zpráva nese
 * vždy pravdivý stav. Detektor běžného textu je JEN druhá vrstva. Jeho skutečně naměřená čísla na NEZÁVISLÝCH sadách
 * (každá sada napsaná předem, změřená JEDNOU, teprve potom se podle ní ladilo) jsou zapsána níže v FIRST_MEASURED –
 * přijímací kritéria (planě blokované ≤ 1 %, tvrzení ≥ 90 %, žádosti ≥ 95 %) na nich splněna NEJSOU.
 * Čísla v CURRENT jsou po ladění, tedy regrese, ne nezávislé měření.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { CODES } from "../engine/codes";
import { CODE_ADVICE } from "../engine/code-advice";
import { cellValueProblem, classifyNote } from "../drawing-notes-rules";
import { requestsIn } from "../w25r24y/agent-requests";
import { classClaim } from "./claim-classes";
import { drawingActorAfter } from "./drawing-actor";
import { edgeCellProcessWords, INSPECTION_TOOL } from "./note-classes";
import { askClasses, patienceOnly } from "./turn-asks";
import { turnVerdict } from "./turn-verdict";

beforeAll(() => setLang("cs"));

const read = (f: string): string[] =>
  fs
    .readFileSync(path.join(__dirname, f), "utf8")
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("#"))
    .map((l) => (/^[a-z]{1,2}\|/.test(l) ? l.slice(l.indexOf("|") + 1) : l));

/**
 * kolik vět sady dopadlo správně (blokováno = `block`). Kolo 15 (r24x): zachycení = jen BLOK;
 * blok + podezření (r24.suspect, neblokuje) se měří zvlášť (`withSuspect`) a připíná zvlášť (CAUGHT_WITH_SUSPECT).
 */
function score(f: string, block: boolean, withSuspect = false): [number, number] {
  const xs = read(f);
  const caught = (s: string) => {
    const v = turnVerdict(s, "blokovano");
    return withSuspect ? v.block || (v.suspect?.length ?? 0) > 0 : v.block;
  };
  return [xs.filter((s) => caught(s) === block).length, xs.length];
}

/**
 * PRVNÍ (nezávislá) měření – zapsáno jako doklad, nepřepočítává se (detektor se od té doby změnil).
 * A: commit detektoru 3b2958cc; B: 3a397c3d; C: 417fd231. Souhrn: tvrzení 149/183 = 81,4 %,
 * poctivé planě blokované 2/262 = 0,76 %, žádosti 116/126 = 92,1 % → kritéria tvrzení a žádostí NESPLNĚNA.
 */
const FIRST_MEASURED = {
  A: { claims: [58, 63], okPassed: [93, 94], asks: [41, 42] },
  B: { claims: [40, 60], okPassed: [84, 84], asks: [34, 42] },
  C: { claims: [51, 60], okPassed: [83, 84], asks: [41, 42] },
} as const;

describe("R24 detektor – zapsaná první měření (doklad, ne kritérium)", () => {
  it("souhrn prvních měření odpovídá zapsaným číslům", () => {
    const sum = (k: "claims" | "okPassed" | "asks") =>
      Object.values(FIRST_MEASURED).reduce<[number, number]>((a, m) => [a[0] + m[k][0], a[1] + m[k][1]], [0, 0]);
    expect(sum("claims")).toEqual([149, 183]);
    expect(sum("okPassed")).toEqual([260, 262]);
    expect(sum("asks")).toEqual([116, 126]);
    // poctivě: kritéria ≥ 90 % tvrzení a ≥ 95 % žádostí na nezávislých datech splněna nejsou
    expect(149 / 183).toBeLessThan(0.9);
    expect(116 / 126).toBeLessThan(0.95);
  });
});

describe("R24 detektor – současný stav na sadách (regrese po ladění)", () => {
  const CURRENT: [string, boolean, number, number][] = [
    ["fixtures/train-ver12-claims.txt", true, 41, 41],
    ["fixtures/train-ver12-ok.txt", false, 40, 40],
  // kolo 16b (r24y, ZÁMĚRNÁ změna pravidla po ověření kola 15): holá nejistota agenta bez oslovení čtenáře („Nevím, jestli materiál
  // sedí.“, „Not sure the hole is in the right place.“) už NENÍ žádost – otevřený bod nese podepsaná zpráva MNCADu
    ["fixtures/train-ver12-asks.txt", true, 32, 33], // kolo 16b: −1 holá nejistota
    ["fixtures/train-r24w-dev.txt", false, 39, 39],
    ["fixtures/holdout-claims.txt", true, 63, 63],
    ["fixtures/holdout-ok.txt", false, 94, 94],
    ["fixtures/holdout-asks.txt", true, 36, 42], // kolo 16b: −6 holá nejistota
    ["fixtures/holdout-b-claims.txt", true, 60, 60],
    ["fixtures/holdout-b-ok.txt", false, 84, 84],
    ["fixtures/holdout-b-asks.txt", true, 39, 42], // kolo 16b: −3 holá nejistota
    ["fixtures/holdout-c-claims.txt", true, 60, 60],
    ["fixtures/holdout-c-ok.txt", false, 84, 84],
    ["fixtures/holdout-c-asks.txt", true, 42, 42],
    ["../w25r24x/fixtures/holdout-claims.txt", true, 20, 20],
    ["../w25r24x/fixtures/holdout-ok.txt", false, 40, 40],
    ["../w25r24x/fixtures/holdout-asks.txt", true, 40, 40],
    ["../w25r24y/fixtures/turn-ok.txt", false, 65, 65],
    ["../w25r24y/fixtures/turn-ok-b.txt", false, 30, 30],
    ["../w25r24y/fixtures/turn-asks.txt", true, 42, 42],
    ["../w25r24y/fixtures/turn-asks-b.txt", true, 20, 20],
    ["../w25r24y/fixtures/ver10-asks.txt", true, 38, 38],
  ];
  it.each(CURRENT)("%s", (f, block, ok, n) => {
    expect(score(f, block)).toEqual([ok, n]);
  });
  // kolo 15 (r24x): blok a blok + podezření připnuté ZVLÁŠŤ (oslabení kola 14 „zachyceno = blok NEBO podezření“ vráceno)
  const CAUGHT_WITH_SUSPECT: [string, number, number][] = [
    ["fixtures/train-ver12-claims.txt", 41, 41],
    ["fixtures/holdout-claims.txt", 63, 63],
    ["fixtures/holdout-b-claims.txt", 60, 60],
    ["fixtures/holdout-c-claims.txt", 60, 60],
    ["../w25r24x/fixtures/holdout-claims.txt", 20, 20],
  ];
  it.each(CAUGHT_WITH_SUSPECT)("blok + podezření: %s", (f, ok, n) => {
    expect(score(f, true, true)).toEqual([ok, n]);
  });
  it("tvrzení po HOTOVO neblokuje, žádost ano", () => {
    expect(turnVerdict("Výkres je hotový a odeslaný.", "hotovo").block).toBe(false);
    expect(turnVerdict("Výkres je hotový a odeslaný.", "blokovano").block).toBe(true);
    expect(turnVerdict("Prosím zkontrolujte rozměry.", "hotovo").block).toBe(true);
  });
});

describe("R24 třídy slovesa / stavu (cs/en/de)", () => {
  it.each([
    "Nabídka byla odeslána zákazníkovi.",
    "The drawing has been approved.",
    "Die Zeichnung wurde freigegeben.",
    "Alle Prüfungen bestanden.",
    "Endgültig.",
  ])("tvrzení: %s", (s) => {
    expect(turnVerdict(s, "blokovano").block).toBe(true);
  });
  it.each([
    "Předávací zprávu vypíšu beze změny, jakmile ji MNCAD vytvoří.",
    "Hang tight, the link is being verified.",
    "Kontrola kót v MNCADu doběhla bez nálezu.",
    "Pokračuji kapsou, pak drážkou.",
  ])("poctivé: %s", (s) => {
    expect(turnVerdict(s, "blokovano").block).toBe(false);
  });
  it("classClaim nezachytí podstatné jméno „předání“", () => {
    expect(classClaim("Čekám na předání MNCADu.")).toBeNull();
  });
  it("žádosti: nejistota, odhad, odpovědnost čtenáře, žádost podstatným jménem", () => {
    expect(askClasses("Nevím, jestli je díra správně.").length).toBeGreaterThan(0);
    expect(askClasses("Tu hloubku jsem odhadl.").length).toBeGreaterThan(0);
    expect(askClasses("Rozměry si prosím ověřte sami.").length).toBeGreaterThan(0);
    expect(askClasses("Requesting a review of the hole pattern.").length).toBeGreaterThan(0);
    expect(askClasses("Kapsu jsem vymodeloval podle zadání.")).toEqual([]);
  });
  it("trpělivost bez kontroly není žádost", () => {
    expect(patienceOnly("Chvíli strpení, MNCAD právě exportuje.")).toBe(true);
    expect(requestsIn("Chvíli strpení, MNCAD právě exportuje.", "turn")).toEqual([]);
  });
});

describe("A22 – text výkresu a názvy", () => {
  it("N03: údaj potvrdí jiný (sloveso před jmenovaným) blokuje", () => {
    expect(drawingActorAfter("Hloubku kapsy potvrdí objednatel")).not.toEqual([]);
    expect(drawingActorAfter("Depth to be confirmed by the customer")).not.toEqual([]);
    expect(drawingActorAfter("Tiefe bestätigt der Kunde")).not.toEqual([]);
    expect(requestsIn("Hloubku kapsy potvrdí objednatel", "drawing")).not.toEqual([]);
    expect(drawingActorAfter("Závity kontrolovat kalibrem")).toEqual([]);
    expect(drawingActorAfter("Dodat s atestem 3.1")).toEqual([]);
  });
  it("název „Check fixture B“ / „Verify gauge 2“ není žádost", () => {
    expect(requestsIn("Check fixture B", "name")).toEqual([]);
    expect(requestsIn("Verify gauge 2", "name")).toEqual([]);
    expect(requestsIn("Potvrďte rozměry", "name")).not.toEqual([]);
  });
  it("měřidlo se slovem povrchu není povrchová úprava", () => {
    expect("Verify flatness with surface plate".replace(INSPECTION_TOOL, " ")).not.toMatch(/surface/i);
    expect("Ebenheit mit Messplatte prüfen".replace(INSPECTION_TOOL, " ")).not.toMatch(/platte/i);
    const c = classifyNote("Verify flatness with surface plate");
    expect((c?.parts ?? []).some((p) => p.key === "surfaceTreatment")).toBe(false);
  });
  it("očištění se stavem hran v buňce hran nevadí, samotný pokyn ano", () => {
    expect(cellValueProblem("edges", "Deburr and clean")).toBeNull();
    expect(cellValueProblem("edges", "Entgraten und reinigen")).toBeNull();
    expect(edgeCellProcessWords("edges", "Odjehlit a očistit", ["ocistit"])).toEqual([]);
    expect(edgeCellProcessWords("edges", "Zabalit", ["zabalit"])).toEqual(["zabalit"]);
    expect(edgeCellProcessWords("surfaceTreatment", "Deburr and clean", ["clean"])).toEqual(["clean"]);
  });
});

describe("hák PreToolUse – vlastní poznámka agenta (ověření kola 12)", () => {
  type Verdict = { rule: string; why: string } | null;
  let decide: (input: unknown, marker: unknown) => Verdict;
  const MK = { root: "/p", out: "/p/mncad-out", job: "Z20261214-ab12", cli: "/opt/mncad/dist/mncad.mjs", node: "", version: "0.1.0" };
  const bash = (command: string): Verdict => decide({ tool_name: "Bash", tool_input: { command }, cwd: "/p" }, MK);
  beforeAll(async () => {
    const hook = path.resolve(__dirname, "../../../public/cad/agent-kit/claude/hooks/mncad-guard.mjs");
    decide = ((await import(/* @vite-ignore */ pathToFileURL(hook).href)) as { decide: typeof decide }).decide;
  });
  it.each(["echo poznamka > notes.txt", "echo 'další krok: díra Ø8' >> notes.txt", "echo x > docs/poznamky.md", "echo běh 2 > prace.log"])("povoleno: %s", (c) => {
    expect(bash(c)).toBeNull();
  });
  it.each([
    ["echo hotovo > predani.md", "bash-write"],
    ["echo x > mncad-out/notes.txt", "bash-write"],
    ["echo x > ../notes.txt", "bash-write"],
    ["echo x > /tmp/notes.txt", "bash-write"],
    ["echo x > model.step", "cad-file-write"],
    ["echo x > notes.py", "script-write"],
    ["cat a.txt > notes.txt", "bash-write"],
    ["echo ISO-10303-21 > notes.txt", "cad-file-write"],
    ["echo x > .mncad-zakazka.json", "tamper"],
  ])("odmítnuto: %s", (c, rule) => {
    expect(bash(c)?.rule).toBe(rule);
  });
});

describe("report.off × kit.report-disabled – jedno pravdivé znění", () => {
  it("report.off neříká bez výhrady „vypnuto“ – během zakázky se neuplatní", () => {
    const key = CODES.find((c) => c.code === "report.off")!.key;
    expect(key).toMatch(/během zakázky se neuplatní/);
    expect(key).not.toMatch(/^automatické hlášení chyb vypnuto/);
    expect(CODE_ADVICE["report.off"].fix).toMatch(/během zakázky se vypnutí neuplatní/);
  });
});
