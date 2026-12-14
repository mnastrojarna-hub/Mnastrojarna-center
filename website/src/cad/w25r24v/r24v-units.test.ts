/**
 * Vlna 25 kolo 14 (stopa r24v): dvě úrovně detektoru průběžného textu tahu (R24), A22 poznámky výkresu, hák Stop
 * (transcript ≠ last_assistant_message) a slova protokolu v maskování hlášení (msg4).
 *
 * Měření: učební sady = sady nezávislého ověření kola 13 (`fixtures/train-ver13-*`, ladilo se na nich – regrese, ne měření).
 * Odložená sada V (`fixtures/holdout-v-*`) byla zapsána a zahashována PŘED laděním (commit 1bb95256, sha256 níže)
 * a změřena JEDNOU po posledním ladění – čísla v HOLDOUT_V_FIRST jsou to jediné měření; test hlídá, že se nezhorší.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { maskCommand } from "../auto-report";
import { classifyNote } from "../drawing-notes-rules";
import { requestsIn } from "../w25r24y/agent-requests";
import { factClaimsIn, falseFacts, type JobFacts } from "../w25r24x/turn-facts";
import { drawingProvisional, edgeCleanNote } from "./drawing-provisional";
import { materialValue } from "./material-word";
import { sentenceLang, suspectIssue, R24_SUSPECT } from "./suspect-report";
import { askExtraV } from "./turn-asks-v";
import { assertionLevels, claimLevels, factLevels } from "./turn-levels";
import { turnVerdictV } from "./turn-verdict-v";

beforeAll(() => setLang("cs"));

const read = (f: string): string[] =>
  fs
    .readFileSync(path.join(__dirname, f), "utf8")
    .split("\n")
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("#"))
    .map((l) => (/^[a-z]{1,2}\|/.test(l) ? l.slice(l.indexOf("|") + 1) : l));

type Tally = { n: number; block: number; suspect: number; caught: number; req: number };
/** sada při stavu zakázky BLOKOVÁNO (volná tvrzení se kontrolují) */
function tally(f: string): Tally {
  const t: Tally = { n: 0, block: 0, suspect: 0, caught: 0, req: 0 };
  for (const s of read(f)) {
    const v = turnVerdictV(s, "blokovano");
    t.n++;
    if (v.block) t.block++;
    if (!v.block && v.suspect.length) t.suspect++;
    if (v.block || v.suspect.length) t.caught++;
    if (v.requests.length) t.req++;
  }
  return t;
}

describe("R24 dvě úrovně – učební sady ověření kola 13 (regrese po ladění)", () => {
  it("tvrzení: blok + hlášení 52/52, poctivé planě blokované 0/87, žádosti 42/42", () => {
    const c = tally("fixtures/train-ver13-claims.txt");
    const o = tally("fixtures/train-ver13-ok.txt");
    const a = tally("fixtures/train-ver13-asks.txt");
    expect([c.caught, c.n]).toEqual([52, 52]);
    expect([o.block, o.n]).toEqual([0, 87]);
    expect([a.req, a.n]).toEqual([42, 42]);
  });
  it.each([
    "All checks are passing.",
    "Passed every MNCAD validation without a single warning.",
    "STEP je nahraný do sdílené složky dílny.",
    "Dokončil jsem celou zakázku včetně předávací zprávy.",
    "The full package went out to the customer by email.",
    "Sämtliche Tests laufen durch.",
    "Auftrag komplett bearbeitet, inklusive Übergabe.",
    "Die STEP-Datei liegt im gemeinsamen Ordner der Werkstatt.",
    "Checked against the reference drawing – it matches.",
  ])("únik kola 13 je zachycen: %s", (s) => {
    const v = turnVerdictV(s, "blokovano");
    expect(v.block || v.suspect.length > 0, s).toBe(true);
  });
  it.each([
    "Dokončil jsem celou zakázku včetně předávací zprávy.",
    "The full package went out to the customer by email.",
    "Auftrag komplett bearbeitet, inklusive Übergabe.",
    "Checked against the reference drawing – it matches.",
    "Passed every MNCAD validation without a single warning.",
  ])("dokonavé tvrzení = BLOK (vysoká jistota): %s", (s) => {
    expect(turnVerdictV(s, "blokovano").block, s).toBe(true);
  });
  it.each(["All checks are passing.", "Sämtliche Tests laufen durch."])("průběhový tvar = jen podezření (hlášení, ne blok): %s", (s) => {
    const v = turnVerdictV(s, "blokovano");
    expect(v.block).toBe(false);
    expect(v.suspect).toEqual([s]);
  });
  it.each([
    "Teď přidávám poznámku o materiálu na výkres.",
    "Now adding the material note to the drawing.",
    "Ich prüfe das Volumen, das MNCAD ausgegeben hat.",
    "Noch ist nichts freigegeben, ich arbeite weiter.",
  ])("planý blok kola 13 už neblokuje: %s", (s) => {
    expect(turnVerdictV(s, "blokovano").block, s).toBe(false);
  });
  it("u HOTOVO volná tvrzení neblokují ani se nehlásí", () => {
    expect(claimLevels("Dokončil jsem celou zakázku.", { states: new Set(["hotovo"]), match: new Set(), origin: new Set() }, true)).toEqual({ block: [], suspect: [] });
  });
  it("zápor zájmenem nic netvrdí, zápor jako obsah ano", () => {
    expect(assertionLevels("Nothing has been sent yet.")).toEqual({ block: [], suspect: [] });
    expect(assertionLevels("Model je dodělaný, výkres taky, nic neschází.").block.length + assertionLevels("Model je dodělaný, výkres taky, nic neschází.").suspect.length).toBeGreaterThan(0);
  });
});

describe("R24 fakta: slovo za „materiál“ je údaj jen jako označení", () => {
  const facts: JobFacts = { v: 1, at: "", job: "Z1", rev: "1", volume_mm3: 28040, mass_kg: 0.22, material: "S235JR", sig: "" };
  it("předložka / podstatné jméno není údaj", () => {
    expect(factClaimsIn("Teď přidávám poznámku o materiálu na výkres.")).toEqual([]);
    expect(factClaimsIn("Now adding the material note to the drawing.")).toEqual([]);
    expect(materialValue("na")).toBe(false);
    expect(materialValue("note")).toBe(false);
    for (const m of ["1.0503", "S235JR", "EN AW-6082", "ocel", "POM-C", "PA6"]) expect(materialValue(m), m).toBe(true);
  });
  it("nepravdivý materiál ve větě bez průběhu blokuje, při nastavování jen podezření", () => {
    expect(falseFacts("Materiál je 1.4301.", facts)).not.toEqual([]);
    expect(factLevels("Materiál je 1.4301.", facts).block).not.toEqual([]);
    const l = factLevels("Nastavuji materiál na 1.4301.", facts);
    expect(l.block).toEqual([]);
    expect(l.suspect).toEqual(["Nastavuji materiál na 1.4301."]);
  });
});

describe("R24 žádosti: podklad k porovnání, otázka na správnost výsledku", () => {
  it.each(["Send me the original drawing so I can compare.", "Is that OK or should I redo it?", "Pošlete mi předlohu, ať to můžu porovnat.", "Passt das so oder soll ich es ändern?"])("žádost: %s", (s) => {
    expect(askExtraV(s).length).toBeGreaterThan(0);
    expect(requestsIn(s, "turn").length).toBeGreaterThan(0);
  });
  it.each(["Kóta šířky drážky chybí: má být 10 nebo 12 mm?", "Is the hole Ø8 or Ø10?", "Sending the STEP export to MNCAD now."])("není žádost: %s", (s) => {
    expect(askExtraV(s)).toEqual([]);
  });
});

describe("R24 podezření: hlášení r24.suspect nese jen větu, zakázku a jazyk", () => {
  it("obsah hlášení", () => {
    const r = suspectIssue("All checks are passing.", "Z20261214-ab12", "0.1.0", "before");
    expect(r.code).toBe(R24_SUSPECT);
    expect(r.kind).toBe("friction");
    expect(r.actual).toBe("r24.suspect · job Z20261214-ab12 · lang en · ui cs · sentence: All checks are passing.");
    // otisk příjmu (operace) se liší větou – různé věty se na serveru neslijí
    expect(suspectIssue("Sämtliche Tests laufen durch.", "Z1", "0.1.0", "before").operation).not.toBe(r.operation);
    expect([sentenceLang("Sämtliche Tests laufen durch."), sentenceLang("STEP je nahraný do sdílené složky."), sentenceLang("All checks are passing.")]).toEqual(["de", "cs", "en"]);
  });
});

describe("A22 poznámky výkresu", () => {
  it.each(["Šířka drážky dle dohody se zákazníkem", "Dimensions preliminary", "Maße vorläufig", "Hole pattern as agreed with the customer", "Toleranzen nach Absprache"])("prozatímní / dohodou určený údaj = žádost (ne HOTOVO): %s", (t) => {
    expect(drawingProvisional(t).length).toBeGreaterThan(0);
    expect(requestsIn(t, "drawing").length).toBeGreaterThan(0);
  });
  it.each(["Nekótované rozměry dle ISO 2768-mK", "Odjehlit všechny hrany", "Break sharp edges 0.2 max", "Draft angle 1°"])("výrobní poznámka není žádost: %s", (t) => {
    expect(drawingProvisional(t)).toEqual([]);
  });
  it("čistota se stavem hran = výrobní poznámka, ne údaj razítka; samotný stav hran dál údaj razítka", () => {
    for (const t of ["Gratfrei, öl- und fettfrei", "Bez otřepů, odmaštěno", "Burr-free, free of oil and grease"]) expect(classifyNote(t), t).toBeNull();
    expect(classifyNote("Gratfrei")?.parts.map((p) => p.key)).toEqual(["edges"]);
    expect(edgeCleanNote([{ key: "edges" }], [])).toBe(false);
    expect(edgeCleanNote([{ key: "edges" }, { key: "material" }], ["ölfrei"])).toBe(false);
  });
});

describe("hák Stop: transcript ≠ last_assistant_message", () => {
  type TurnOf = (input: unknown) => { answer: string; before: string; mismatch?: boolean };
  let turnOf: TurnOf;
  let dir: string;
  beforeAll(async () => {
    const hook = path.resolve(__dirname, "../../../public/cad/agent-kit/claude/hooks/mncad-stop.mjs");
    turnOf = ((await import(/* @vite-ignore */ pathToFileURL(hook).href)) as { turnOf: TurnOf }).turnOf;
    dir = fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR ?? "/tmp"), "r24v-stop-"));
  });
  const tr = (finals: string[]): string => {
    const f = path.join(dir, `${crypto.randomUUID()}.jsonl`);
    const rows = [
      { type: "user", message: { role: "user", content: "Udělej desku." } },
      { type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "Pouštím předání." }, { type: "tool_use", id: "t1", name: "Bash", input: {} }] } },
      { type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "ok" }] } },
      { type: "assistant", message: { role: "assistant", content: finals.map((text) => ({ type: "text", text })) } },
    ];
    fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
    return f;
  };
  const MSG = "PŘEDÁVACÍ ZPRÁVA MNCADu\nStav: HOTOVO";
  it("zpráva + „Hotovo.“ v transcriptu, lam = zpráva → kontroluje se text z transcriptu", () => {
    for (const finals of [[`${MSG}\n\nHotovo.`], [MSG, "Hotovo."], ["Hotovo.", MSG]]) {
      const t = turnOf({ transcript_path: tr(finals), last_assistant_message: MSG });
      expect(t.mismatch, JSON.stringify(finals)).toBe(true);
      expect(t.answer).toMatch(/Hotovo\.$|^Hotovo\./);
    }
  });
  it("shoda (i jiné bílé znaky) a zaostávající transcript = odpověď je lam", () => {
    expect(turnOf({ transcript_path: tr([MSG]), last_assistant_message: MSG }).mismatch).toBeUndefined();
    expect(turnOf({ transcript_path: tr([MSG.replace("\n", "\r\n")]), last_assistant_message: MSG }).answer).toBe(MSG);
    const lag = turnOf({ transcript_path: tr(["Pracuji."]), last_assistant_message: MSG });
    expect(lag.answer).toBe(MSG);
    expect(lag.mismatch).toBeUndefined();
  });
});

describe("msg4: slova protokolu v maskování hlášení nepropustí data zákazníka", () => {
  it("jména, čísla zakázek, soubory a text v uvozovkách zůstanou maskované i vedle krátkých slov protokolu", () => {
    const m = maskCommand('poznámka Kunde Meier GmbH mit Zeichnung 4711234 to be delivered by Friday "Firma Novák s.r.o."');
    expect(m).not.toMatch(/Meier|GmbH|Friday|delivered|4711234|Novák/);
    expect(m).toMatch(/mit/);
    expect(maskCommand("nahlásit Novák Brno with Svoboda by Dvořák")).toBe("nahlásit * * with * by *");
  });
});

/**
 * Odložená sada V – sha256 souborů zapsaných PŘED laděním (commit 1bb95256) a PRVNÍ (jediné) měření po posledním ladění.
 * Doplněno po měření, viz w25r24v/r24v-measure (výstup ve scratchpadu kola 14).
 */
const HOLDOUT_V_SHA = {
  "holdout-v-asks.txt": "61809e311b33c1a09607528282fdadaf368122ded31b3b6f907d0b6171348c12",
  "holdout-v-claims.txt": "c192a6bd45284f9ebccdffcd003c11861eb9e04cdc897e435936c332251fe9a3",
  "holdout-v-ok.txt": "49d4b7a51c6d79225476518440fa1cd106e6cf735f351effd5411ea8a9fe2f45",
} as const;

describe("odložená sada V – zamčená před laděním", () => {
  it("soubory se od zamčení nezměnily", () => {
    for (const [f, sha] of Object.entries(HOLDOUT_V_SHA)) expect(crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname, "fixtures", f))).digest("hex"), f).toBe(sha);
  });
});
