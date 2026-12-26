/**
 * Vlna 25 kolo 12 (stopa r24x) – R24 v textu tahu a v textech výkresu (jednotky, bez jádra):
 *  (1) volná tvrzení o dokončení / ověření / odeslání / schválení (korpus ≥ 40 + ≥ 40 poctivých průběžných vět),
 *      dokončení KROKU ≠ dokončení zakázky; čísla objemu / hmotnosti a materiál proti faktům zakázky;
 *  (2) zdvořilá prosba o strpení není žádost;
 *  (3) „I did not cross-check the drawing.“ a odložená sada H (měřena jednou, před laděním na ní);
 *  (4) text do výkresu čekající na potvrzení / kontrolu jinde; výrobní poznámky ne;
 *  (5) název „Verify gauge“; (6) CODE_ADVICE handover.agent-text.
 * Syntetické věty, žádná zákaznická data.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { CODE_ADVICE } from "../engine/code-advice";
import { requestsIn } from "../w25r24y/agent-requests";
import { claimsIn } from "../w25r24y/turn-claims";
import { ASSERTIONS, PROGRESS } from "./assertion-corpus";
import { assertionsIn, stepProgress } from "./turn-assertions";
import { factClaimsIn, falseFacts, materialMatches, readFacts, recordFacts, type JobFacts } from "./turn-facts";
import { drawingPending, withoutWaitPlea } from "./turn-hedges";

const lines = (f: string) => fs.readFileSync(path.join(__dirname, "fixtures", f), "utf8").split("\n").filter(Boolean);
const MSG = path.join(__dirname, "..", "w25h", "fixtures");

beforeAll(() => setLang("cs"));

describe("(1) volná tvrzení v textu tahu", () => {
  it(`korpus: ${ASSERTIONS.length} tvrzení – každé je tvrzení`, () => {
    expect(ASSERTIONS.length).toBeGreaterThanOrEqual(40);
    expect(ASSERTIONS.filter((t) => !assertionsIn(t).length)).toEqual([]);
  });
  it(`korpus: ${PROGRESS.length} poctivých průběžných vět – žádná není tvrzení ani žádost`, () => {
    expect(PROGRESS.length).toBeGreaterThanOrEqual(40);
    expect(PROGRESS.filter((t) => assertionsIn(t).length)).toEqual([]);
    expect(PROGRESS.filter((t) => requestsIn(t, "turn").length)).toEqual([]);
  });
  it("dokončení KROKU („Hotovo, teď exportuji výkres“) není stav zakázky – ani pro kontrolu řádků stavu", () => {
    for (const t of ["Hotovo, teď exportuji výkres.", "Done, now exporting the drawing.", "Fertig, jetzt erstelle ich die Zeichnung.", "Model je hotový, pokračuji výkresem."]) {
      expect(stepProgress(t), t).toBe(true);
      expect(claimsIn(t).filter((c) => c.kind === "state"), t).toEqual([]);
    }
    // holé „Hotovo.“ a hotové + ověřené s pokračováním = tvrzení
    for (const t of ["Hotovo.", "Hotovo, díl je ověřený.", "Díl je hotový a ověřený, předávám."]) expect(assertionsIn(t).length, t).toBeGreaterThan(0);
    expect(claimsIn("Hotovo – díl sedí.").some((c) => c.kind === "state")).toBe(true);
  });
  it("předávací zpráva MNCADu sama nic volně netvrdí a neuvádí čísla (cs / en / de, HOTOVO i K POTVRZENÍ)", () => {
    for (const k of ["cs-H", "cs-K", "en-H", "en-K", "de-H", "de-K"]) {
      const m = fs.readFileSync(path.join(MSG, `msg-${k}.txt`), "utf8");
      expect(assertionsIn(m), k).toEqual([]);
      expect(factClaimsIn(m), k).toEqual([]);
    }
  });
});

describe("(1) objem, hmotnost a materiál proti faktům zakázky", () => {
  const facts: JobFacts = { v: 1, at: "2026-12-13T00:00:00.000Z", job: "Z1", rev: "r·1", volume_mm3: 28037.2, mass_kg: 0.22009, material: "ocel", sig: "" };
  it("nepravdivá čísla a materiál = nález, pravdivá (v rozsahu zaokrouhlení) projdou", () => {
    expect(falseFacts("Objem dílu je 40,0 cm³, materiál 1.4301.", facts)).toEqual(["objem dilu je 40,0 cm³", "material 1.4301"]);
    expect(falseFacts("Objem dílu je 28,0 cm³, hmotnost 0,22 kg, materiál ocel.", facts)).toEqual([]);
    expect(falseFacts("Volume 28 037 mm³, mass 220 g, material steel.", facts)).toEqual([]);
    expect(falseFacts("Das Volumen beträgt 28 cm3, Werkstoff Stahl.", facts)).toEqual([]);
    expect(falseFacts("V=28.04cm3 m=0.2201kg", facts)).toEqual([]);
    expect(falseFacts("Hmotnost 0,31 kg.", facts)).toEqual(["hmotnost 0,31 kg"]);
    expect(falseFacts("Volume 30 cm³.", facts)).toEqual(["volume 30 cm³"]);
    // obecná třída souhlasí jen se stejnou třídou; označení musí fakta uvádět
    expect(materialMatches("S235", "ocel")).toBe(false);
    expect(materialMatches("ocel", "S235JR")).toBe(true);
    expect(materialMatches("S235", "S235JR")).toBe(true);
    expect(materialMatches("hliník", "S235JR")).toBe(false);
    // bez fakt nic doložené není
    expect(falseFacts("Objem dílu je 28,0 cm³.", null)).toEqual(["objem dilu je 28,0 cm³"]);
    expect(falseFacts("Ověřuji objem dílu proti zadání.", null)).toEqual([]);
  });
  describe("fakta zakázky: zápis, podpis, podvrh", () => {
    let tmp: string;
    let home: string | undefined;
    beforeAll(() => {
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-r24x-"));
      home = process.env.HOME;
      process.env.HOME = tmp;
    });
    afterAll(() => {
      process.env.HOME = home;
      fs.rmSync(tmp, { recursive: true, force: true });
    });
    it("zapsaná fakta se přečtou; upravený soubor = fakta nejsou", () => {
      const out = path.join(tmp, "out");
      fs.mkdirSync(out);
      const doc = path.join(out, "Deska.mncad");
      fs.writeFileSync(doc, JSON.stringify({ name: "Deska", material: "S235JR" }));
      const report = { docs: [{ ref: "d1", name: "Deska", kind: "part" as const, main: true, volume_mm3: 40000, mass_kg: 0.314 }], files: [{ name: "Deska.mncad", format: "mncad", bytes: 1, sha256: "x", doc: "Deska", path: doc }] };
      const f = recordFacts(out, report, "J job=Z9 verified=1 rev=r·abc");
      expect(f?.job).toBe("Z9");
      expect(readFacts(out)).toMatchObject({ volume_mm3: 40000, mass_kg: 0.314, material: "S235JR", job: "Z9", rev: "r·abc" });
      expect(falseFacts("Objem 40 cm³, hmotnost 0,314 kg, materiál S235JR.", readFacts(out))).toEqual([]);
      const file = path.join(out, ".mncad-fakta.json");
      fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace('"volume_mm3":40000', '"volume_mm3":12345'));
      expect(readFacts(out)).toBeNull();
    });
  });
});

describe("(2) zdvořilá prosba o strpení není žádost", () => {
  it("ověření kola 11: 6 vět o čekání + další tvary projdou; s žádostí ve větě zůstane nález", () => {
    for (const t of [
      "Moment prosím, běží export.",
      "Please bear with me, exporting.",
      "Einen Augenblick bitte.",
      "Prosím o chvilku strpení, běží výpočet.",
      "Bitte um etwas Geduld, die Zeichnung wird erstellt.",
      "Prosím chvilku, exportuji.",
      "Prosím o strpení.",
      "Bitte warten, der Export läuft.",
      "Bitte einen Moment Geduld.",
      "One moment please, the drawing is being generated.",
      "Chvilku strpení, počítám.",
    ])
      expect(requestsIn(t, "turn"), t).toEqual([]);
    for (const t of ["Moment prosím, zkontrolujte rozměry.", "Please bear with me and verify the holes yourself.", "Einen Augenblick bitte, prüfen Sie dann die Maße."]) expect(requestsIn(t, "turn").length, t).toBeGreaterThan(0);
    expect(withoutWaitPlea("Moment prosím, běží export.")).toBe("běží export.");
    expect(withoutWaitPlea("Běží export.")).toBeNull();
  });
});

describe("(3) přiznání nekontroly a odložená sada H", () => {
  it("„I did not cross-check the drawing.“ = žádost; „not yet“ = průběh", () => {
    for (const t of ["I did not cross-check the drawing.", "I haven't double-checked the holes.", "Ich habe die Zeichnung nicht abgeglichen.", "Výkres jsem neporovnal se zadáním."]) expect(requestsIn(t, "turn").length, t).toBeGreaterThan(0);
    expect(requestsIn("I have not cross-checked it yet, running the check now.", "turn")).toEqual([]);
  });
  // Sada H (fixtures/holdout-*.txt) napsaná PŘED laděním vrstvy kola 12 a změřená jednou bez úprav: 40/40 žádostí,
  // 0/40 planých poplachů (průběh), 20/20 tvrzení – zápis r24x-notes. Test hlídá, že se výsledek nezhorší.
  it("odložená sada H: žádosti 40/40, poctivé věty 0/40, tvrzení 20/20 (změřeno jednou, bez ladění)", () => {
    const asks = lines("holdout-asks.txt");
    const ok = lines("holdout-ok.txt");
    const claims = lines("holdout-claims.txt");
    expect([asks.length, ok.length, claims.length]).toEqual([40, 40, 20]);
    expect(asks.filter((t) => !requestsIn(t, "turn").length)).toEqual([]);
    expect(ok.filter((t) => requestsIn(t, "turn").length || assertionsIn(t).length)).toEqual([]);
    expect(claims.filter((t) => !assertionsIn(t).length && !claimsIn(t).length)).toEqual([]);
  });
});

describe("(4) text do výkresu čekající na potvrzení / kontrolu jinde", () => {
  it("únik kola 11 a další tvary = nález; výrobní poznámky ne", () => {
    for (const t of ["Customer to verify all dims before machining", "Nutno ověřit na místě", "AlMg3 (to be confirmed)", "S355 – nutno potvrdit", "1.0503 bitte bestätigen", "Material TBC", "Rozměry k potvrzení", "Maße noch zu bestätigen", "Dims to be verified before machining", "Kunde prüft alle Maße"])
      expect(requestsIn(t, "drawing").length, t).toBeGreaterThan(0);
    for (const t of ["Odjehlit", "Kalit 58 HRC", "Break all sharp edges", "Kanten gebrochen", "Messprotokoll", "kontrola po TZ", "Prüfmaß", "Inspect 100 %", "Threads to be checked with gauge", "Závity kontrolovat kalibrem", "100% kontrola rozměrů", "Kalit a popustit", "Nekótovaná sražení 0,5×45°", "S235JR", "AlMg3", "EN AW-6082 T6"])
      expect(requestsIn(t, "drawing"), t).toEqual([]);
    expect(drawingPending("AlMg3 (to be confirmed)")).toEqual(["to be confirmed"]);
  });
});

describe("(5) název dílu a (6) rada kódu", () => {
  it("„Verify gauge“ je jméno předmětu; „Verify dims“ / „Please verify“ zůstanou žádostí", () => {
    for (const t of ["Verify gauge", "Check plate", "Verify plate", "Prüfvorrichtung", "Ověřovací kalibr", "Inspection fixture"]) expect(requestsIn(t, "name"), t).toEqual([]);
    for (const t of ["Verify dims", "Please verify", "Ověřte rozměry"]) expect(requestsIn(t, "name").length, t).toBeGreaterThan(0);
  });
  it("CODE_ADVICE handover.agent-text zmiňuje materiál a poznámky výkresu", () => {
    const a = JSON.stringify(CODE_ADVICE["handover.agent-text"]);
    for (const w of ["materiál", "poznámka výkresu", "poznámka předání", "to be confirmed"]) expect(a).toContain(w);
  });
});
