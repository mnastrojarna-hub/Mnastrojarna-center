/**
 * Vlna 25 kolo 17b (mask, P3 z ověření kola 16): důvod bloku háku Stop je cs + en + de a řádek v jazyce zakázky jde první.
 * Jazyk zakázky = 1. řádek podepsané předávací zprávy (MCAD ji píše v jazyce zakázky), bez zprávy MCAD_LANG.
 * Kontrola odpovědi je tu podvržená malým skriptem místo svazku CLI (vrací JSON jako `mcad odpoved --json`); skutečný
 * svazek pokrývají w25r24m/stop-hook-kit.test.ts a další *-kit testy.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error – modul kitu bez typů (čistý JS pro Node 18+)
import { jobLang, runStopHook } from "../../../public/cad/agent-kit/claude/hooks/mcad-stop.mjs";

let proj: string;
let out: string;
let fake: string;
beforeEach(() => {
  proj = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mcad-stoplang-")));
  out = path.join(proj, "mcad-out");
  fs.mkdirSync(out);
  fake = path.join(proj, "fake-cli.mjs");
  // podvržená kontrola: stav z proměnné prostředí, rozdíl jeden řádek navíc
  fs.writeFileSync(fake, `const st = process.env.FAKE_STATE || "mismatch"; process.stdout.write(JSON.stringify({ state: st, diff: st === "mismatch" ? [{ op: "remove", line: "Hallo zusammen" }] : [] }) + "\\n");`);
  fs.writeFileSync(path.join(proj, ".mcad-zakazka.json"), JSON.stringify({ v: 1, job: "Z20261219-sl01", kind: "model", out, file: path.join(out, "a.mcad"), cli: fake, node: process.execPath, started: "" }));
});
afterEach(() => fs.rmSync(proj, { recursive: true, force: true }));

const FIRST = { cs: "MCAD – předávací zpráva", en: "MCAD – handover message", de: "MCAD – Übergabenachricht" } as const;
const msg = (l: keyof typeof FIRST) => fs.writeFileSync(path.join(out, "predani.txt"), `${FIRST[l]}\nDíl: X\n`);
const env = (o: Record<string, string> = {}) => ({ PATH: process.env.PATH ?? "", HOME: proj, ...o });
const stop = (e: Record<string, string>) => JSON.parse(String(runStopHook(JSON.stringify({ session_id: "s", cwd: proj, hook_event_name: "Stop", stop_hook_active: false, last_assistant_message: "Hallo zusammen" }), e))) as { decision?: string; reason?: string };

const CS = /odpověď uživateli neprošla kontrolou MCADu|ještě nebylo PŘEDÁNÍ|liší od poslední zprávy/;
const EN = /during job|has no handover yet/;
const DE = /Im Auftrag|noch keine ÜBERGABE|Beenden ist gesperrt/;

describe("hák Stop: důvod bloku cs + en + de podle jazyka zakázky", () => {
  it("jazyk zakázky z předávací zprávy, jinak MCAD_LANG, výchozí cs", () => {
    const m = { out };
    expect(jobLang(m, {})).toBe("cs");
    expect(jobLang(m, { MCAD_LANG: "de-DE" })).toBe("de");
    msg("en");
    expect(jobLang(m, { MCAD_LANG: "de" })).toBe("en");
    msg("de");
    expect(jobLang(m, {})).toBe("de");
    msg("cs");
    expect(jobLang(m, { MCAD_LANG: "en" })).toBe("cs");
  });

  it("zakázka de: neshoda → první řádek německy, rozdíl „entfernen:“, cs i en zůstanou", () => {
    msg("de");
    const r = stop(env());
    expect(r.decision).toBe("block");
    const lines = String(r.reason).split("\n");
    expect(lines[0]).toMatch(DE);
    expect(r.reason).toMatch(/entfernen: „Hallo zusammen“/);
    expect(r.reason).toMatch(CS);
    expect(r.reason).toMatch(EN);
  });

  it("zakázka cs: české řádky první, en a de souhrn na konci", () => {
    msg("cs");
    const r = stop(env());
    const lines = String(r.reason).split("\n");
    expect(lines[0]).toMatch(CS);
    expect(r.reason).toMatch(/odstraň: „Hallo zusammen“/);
    expect(lines.at(-2)).toMatch(EN);
    expect(lines.at(-1)).toMatch(DE);
  });

  it("zakázka en: anglický řádek první, „remove:“; de je také", () => {
    msg("en");
    const lines = String(stop(env()).reason).split("\n");
    expect(lines[0]).toMatch(EN);
    expect(lines.join("\n")).toMatch(/remove: „Hallo zusammen“/);
    expect(lines.join("\n")).toMatch(DE);
  });

  it("bez předání (zakázka de podle MCAD_LANG): připomenutí německy první, cs + en také", () => {
    const r = stop(env({ FAKE_STATE: "none", MCAD_LANG: "de" }));
    expect(r.decision).toBe("block");
    const lines = String(r.reason).split("\n");
    expect(lines[0]).toMatch(/noch keine ÜBERGABE/);
    expect(r.reason).toMatch(/ještě nebylo PŘEDÁNÍ/);
    expect(r.reason).toMatch(/has no handover yet/);
    // bez MCAD_LANG: cs první, de souhrn na konci
    const c = String(stop(env({ FAKE_STATE: "none" })).reason).split("\n");
    expect(c[0]).toMatch(/ještě nebylo PŘEDÁNÍ/);
    expect(c.at(-1)).toMatch(/noch keine ÜBERGABE/);
  });
});
