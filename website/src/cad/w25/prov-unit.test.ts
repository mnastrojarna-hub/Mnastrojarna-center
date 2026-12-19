/**
 * Vlna 25, A10: čisté části dokladu původu bez jádra – rozbor `zakázka ověřit / deník` (cs/en/de), CLI `mncad overit`,
 * deník jako skript (běhy, přeskočené řádky, importy, otisk s počtem řádků), štítky STEP / DXF / listu a jejich rozbor,
 * štítek dokumentu (import → S IMPORTEM, bez přehrání → NEOVĚŘENO, nikdy NATIVNÍ bez dokladu relace).
 */
import { describe, expect, it } from "vitest";
import { parseJobLine, type JobLogEntry } from "../job";
import { parseArgs } from "../cli/args";
import { clearProofs, journalFingerprint, journalText, originMachine, originOf, originStampText, parseJournalText, parseOriginMachine, parseSheetStamp, rememberProof, replayScript, runsFingerprint, stampDxfOrigin, dxfOriginOf, stampStepOrigin, stepOriginOf, truncateRuns, type Origin } from "../provenance";
import { emptyDoc, type CadDoc } from "../types";
import { newJob } from "../job";

const row = (line: number, cmd: string, at = "2026-01-01T10:00:00.000Z", result: JobLogEntry["result"] = "ok"): JobLogEntry => ({ line, at, cmd, result });

describe("rozbor příkazů a CLI", () => {
  it("zakázka ověřit / deník v cs, en, de; jen argumenty v uvozovkách", () => {
    expect(parseJobLine("zakázka ověřit")).toEqual({ op: "verify" });
    expect(parseJobLine('zakázka ověřit "Deska.step" "denik.txt"')).toEqual({ op: "verify", output: "Deska.step", journal: "denik.txt" });
    expect(parseJobLine('job verify "a.pdf" "j.mncad"')).toEqual({ op: "verify", output: "a.pdf", journal: "j.mncad" });
    expect(parseJobLine('auftrag prüfen "a.dxf" "p.txt"')).toEqual({ op: "verify", output: "a.dxf", journal: "p.txt" });
    expect(parseJobLine("zakázka deník")).toEqual({ op: "journal" });
    expect(parseJobLine('job journal "j.txt"')).toEqual({ op: "journal", name: "j.txt" });
    expect(parseJobLine("auftrag protokoll")).toEqual({ op: "journal" });
  });
  it("mncad overit <výstup> <deník> [--json] (aliasy verify / prüfen); chybějící deník = chyba použití", () => {
    expect(parseArgs(["overit", "a.step", "d.txt"])).toMatchObject({ cmd: "overit", output: "a.step", journal: "d.txt", json: false });
    expect(parseArgs(["verify", "a.step", "d.txt", "--json", "--out", "x"])).toMatchObject({ cmd: "overit", json: true, out: "x" });
    expect(parseArgs(["prüfen", "a.pdf", "d.mncad"])).toMatchObject({ cmd: "overit" });
    expect(() => parseArgs(["overit", "a.step"])).toThrow(/chybí výstup nebo deník/);
  });
});

describe("deník jako skript", () => {
  const journal: JobLogEntry[] = [
    row(1, 'zakázka začít model "Zkouška"'),
    row(2, 'nový díl "Deska"'),
    row(3, "kvádr 40 30 10"),
    row(4, "díra 99 bad", undefined, "error"),
    row(5, "export step"),
    row(6, "stav"),
    row(1, "zaoblit 1", "2026-01-01T11:00:00.000Z"),
  ];
  it("běhy podle času, ✗ / STOP a výstupní / kontrolní řádky se nepřehrávají", () => {
    const s = replayScript(journal);
    expect(s.runs).toEqual([
      { at: "2026-01-01T10:00:00.000Z", lines: ['nový díl "Deska"', "kvádr 40 30 10"] },
      { at: "2026-01-01T11:00:00.000Z", lines: ["zaoblit 1"] },
    ]);
    expect(s.lines).toBe(3);
    expect(s.imports).toEqual([]);
  });
  it("text deníku ↔ rozbor: stejné běhy, otisk, id; zkrácení na N řádků = otisk v okamžiku exportu", () => {
    const job = { ...newJob("model", "Zkouška", Date.parse("2026-01-01T10:00:00Z")), journal };
    const p = parseJournalText(journalText(job));
    expect(p.id).toBe(job.id);
    expect(runsFingerprint(p.id!, p.runs)).toBe(journalFingerprint(job));
    expect(runsFingerprint(job.id, truncateRuns(p.runs, 2))).toBe(journalFingerprint(job, 2));
    expect(journalFingerprint(job, 2)).not.toBe(journalFingerprint(job));
    // změna jediného čísla = jiný otisk
    expect(journalFingerprint({ ...job, journal: journal.map((r) => (r.cmd === "kvádr 40 30 10" ? { ...r, cmd: "kvádr 40 30 11" } : r)) })).not.toBe(journalFingerprint(job));
  });
  it("importy: otevřít STEP, skica import, podklad převést", () => {
    const s = replayScript([row(1, 'otevřít "tvar.step"'), row(2, 'skica XY: import "obrys.dxf"'), row(3, "podklad převést")]);
    expect(s.imports).toEqual(expect.arrayContaining(["tvar.step", "obrys.dxf"]));
    expect(s.imports.length).toBeGreaterThanOrEqual(3);
  });
});

describe("štítek dokumentu a výstupů", () => {
  const doc = (): CadDoc => ({ ...emptyDoc("Deska"), job: { ...newJob("model", "Zkouška", 1_700_000_000_000), journal: [row(1, 'nový díl "Deska"'), row(2, "kvádr 40 30 10")] } });
  it("bez dokladu relace NEOVĚŘENO; s dokladem NATIVNÍ; import = S IMPORTEM i s dokladem", () => {
    clearProofs();
    const d = doc();
    expect(originOf(d, "r·abc123").kind).toBe("undetermined");
    expect(originOf(emptyDoc("X"), "r·abc123").kind).toBe("undetermined");
    const fp = journalFingerprint(d.job!);
    rememberProof({ ok: true, job: d.job!.id, journal: fp, rev: "r·abc123", geo: "11112222", replayGeo: "11112222", dims: null, replayDims: null, lines: 2, runs: 1, reasons: [], at: "" });
    expect(originOf(d, "r·abc123")).toMatchObject({ kind: "native", geo: "11112222", lines: 2 });
    expect(originOf(d, "r·ffffff").kind).toBe("undetermined"); // jiná revize modelu
    const imp: CadDoc = { ...d, features: [{ id: "i", name: "Import", type: "import", fileName: "tvar.step", format: "step", data: "x" } as unknown as CadDoc["features"][number]] };
    expect(originOf(imp, "r·abc123")).toMatchObject({ kind: "imported", imports: ["tvar.step"] });
    clearProofs();
  });
  const o: Origin = { kind: "native", imports: [], job: "Z20260101-ab12", journal: "0a1b2c3d", lines: 5, rev: "r·abcdef", geo: "11223344", dims: null, reasons: [] };
  it("STEP: položka FILE_DESCRIPTION, jednou; rozbor zpět", () => {
    const step = new TextEncoder().encode("ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Open CASCADE Model'),'2;1');\nENDSEC;\n");
    const s1 = stampStepOrigin(step, o);
    const t = new TextDecoder().decode(s1);
    expect(t).toContain("FILE_DESCRIPTION(('Open CASCADE Model','MNCAD origin: NATIVNI - overeno prehranim; origin=native job=Z20260101-ab12 journal=0a1b2c3d n=5 geo=11223344 dims=- rev=r.abcdef imports=-'),'2;1');");
    expect(stampStepOrigin(s1, o)).toBe(s1);
    expect(stepOriginOf(s1)).toMatchObject({ kind: "native", job: "Z20260101-ab12", journal: "0a1b2c3d", lines: 5, rev: "r·abcdef" });
  });
  it("DXF komentář 999, razítko listu se strojovou značkou, rozbor strojové části", () => {
    const dxf = stampDxfOrigin("999\nhlavička\n0\nSECTION\n", { ...o, kind: "imported", imports: ["tvar 1.step"] });
    expect(dxf.startsWith("999\nMNCAD origin: S IMPORTEM; origin=imported")).toBe(true);
    expect(dxfOriginOf(dxf)).toMatchObject({ kind: "imported", imports: ["tvar_1.step"] });
    expect(parseSheetStamp(originStampText(o))).toMatchObject({ kind: "native", job: o.job, journal: o.journal, lines: 5, geo: o.geo });
    expect(parseSheetStamp("Původ MNCAD: NATIVNÍ")).toBeNull();
    expect(parseOriginMachine(originMachine(o))).toMatchObject({ kind: "native", lines: 5 });
  });
});
