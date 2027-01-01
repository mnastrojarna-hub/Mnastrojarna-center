/**
 * Vlna 25 kolo 4, stopa ux (nálezy cizího agenta T02–T05): jednotkové testy bez jádra – díra polárně, poloha QR na listu,
 * zápis záměrné změny kóty, stav K POTVRZENÍ (R23 × R21), mezikrok zakázky, relace po STOP, přísný režim × předání
 * a hodnoticí skript zkoušky. Syntetická data, žádná síť.
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { polarHoleTokens } from "../agent-hole-polar";
import { parseDrawing } from "../agent-drawing";
import { placeSheetQr, qrMetaCmd } from "../drawing-qr";
import { parseDimSourceLine } from "../dim-source";
import { onlyPendingDims, outStateCode, outStateLine } from "../drawing-confirm";
import { gateEntries } from "../drawing-outgate";
import { interimFormats, runHandedOver } from "../cli/interim-outputs";
import { sessionAfterRun } from "../cli/session-atomic";
import { excepted, stopEntry } from "../engine/strict";
import { CODES } from "../engine/codes";
import { CODE_ADVICE, adviceFor } from "../engine/code-advice";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { Entry } from "../engine/protocol-types";

const URL1 = "https://example.com/cad/s/#k=w25dUX0123456789";

describe("díra polárně (T04 – roztečná kružnice ze zadané hodnoty)", () => {
  it("Ø a R, s úhlem i bez slova úhel, cs / en / de; poloha přesně z průměru", () => {
    const t = polarHoleTokens(["8", "skrz", "polárně", "Ø216", "11,25"])!;
    expect(t.slice(0, 3)).toEqual(["8", "skrz", "at"]);
    const [x, y] = [Number(t[3]), Number(t[4])];
    expect(Math.hypot(x, y)).toBeCloseTo(108, 10);
    expect((Math.atan2(y, x) * 180) / Math.PI).toBeCloseTo(11.25, 10);
    // zadání T04 mělo zaokrouhlené 105,926; 21,070 → Ø216,002; teď přesně Ø216
    expect(2 * Math.hypot(105.926, 21.07)).not.toBeCloseTo(216, 3);
    const at = (x: string[] | null) => x?.slice(2);
    expect(at(polarHoleTokens(["8", "skrz", "polárně", "R108", "úhel", "11,25"]))).toEqual(t.slice(2));
    expect(at(polarHoleTokens(["8", "through", "polar", "Ø", "216", "angle", "11.25"]))).toEqual(t.slice(2));
    expect(at(polarHoleTokens(["8", "durch", "polar", "R108", "winkel", "11,25°"]))).toEqual(t.slice(2));
    expect(t.every((s) => !/e/i.test(s))).toBe(true);
    expect(polarHoleTokens(["8", "skrz", "v", "10", "10"])).toBeNull();
  });
  it("neúplný zápis = chyba s ukázkou (nic tichého)", () => {
    expect(() => polarHoleTokens(["8", "skrz", "polárně", "Ø216"])).toThrow(/polárně Ø216 11,25/);
    expect(() => polarHoleTokens(["8", "skrz", "polárně", "11,25"])).toThrow(/roztečnou kružnici/);
  });
});

describe("výkres qr – roh listu (T03)", () => {
  const p = (s: string) => parseDrawing(s.split(/\s+/), s);
  it("cs / en / de, skloňování, výplňová slova, s odkazem i bez", () => {
    expect(p("qr vpravo dole")).toEqual({ k: "qr", pos: "bottom-right" });
    expect(p("qr do pravého dolního rohu")).toEqual({ k: "qr", pos: "bottom-right" });
    expect(p("qr v levém horním rohu")).toEqual({ k: "qr", pos: "top-left" });
    expect(p("qr vlevo dole")).toEqual({ k: "qr", pos: "bottom-left" });
    expect(p("qr vpravo nahoře")).toEqual({ k: "qr", pos: "top-right" });
    expect(p("qr bottom right")).toEqual({ k: "qr", pos: "bottom-right" });
    expect(p("qr in the top left corner")).toEqual({ k: "qr", pos: "top-left" });
    expect(p("qr rechts unten")).toEqual({ k: "qr", pos: "bottom-right" });
    expect(p("qr links oben")).toEqual({ k: "qr", pos: "top-left" });
    expect(p(`qr odkaz "${URL1}" vpravo dole`)).toEqual({ k: "qr", url: URL1, pos: "bottom-right" });
    expect(p("qr automaticky")).toEqual({ k: "qr", pos: "auto" });
  });
  it("jen jedna osa = chyba s návodem (i na odkaz); neznámé slovo = chyba", () => {
    expect(() => p("qr vlevo")).toThrow(/vodorovně i svisle.*výkres qr odkaz/);
    expect(() => p("qr dole")).toThrow(/vpravo dole/);
    expect(() => p("qr uprostřed")).toThrow(/výkres qr vpravo dole \(roh listu\)/);
  });
  it("údaje listu: poloha se uloží, jen poloha ponechá odkaz, auto ji zruší", () => {
    const a = qrMetaCmd({ url: URL1, pos: "bottom-right" }, {}, null);
    expect(a.meta.qr).toEqual({ url: URL1, kind: "doc", pos: "bottom-right" });
    expect(a.line).toMatch(/roh listu vpravo dole/);
    const b = qrMetaCmd({ pos: "top-left" }, a.meta, null);
    expect(b.meta.qr).toEqual({ url: URL1, kind: "doc", pos: "top-left" });
    const c = qrMetaCmd({ pos: "auto" }, b.meta, null);
    expect(c.meta.qr).toEqual({ url: URL1, kind: "doc" });
  });
  it("umístění: zvolený roh, obsazený roh = chyba (nikdy tiše jinam)", () => {
    const frame = { x: 20, y: 10, w: 390, h: 277 };
    const title = { x: 230, y: 230, w: 180, h: 57 };
    const at = (pos: "bottom-right" | "bottom-left" | "top-right" | "top-left", busy: { x: number; y: number; w: number; h: number }[] = []) =>
      placeSheetQr({ url: URL1, kind: "doc", pos }, { title, frame, busy, pending: false }, [], []);
    const br = at("bottom-right") as { rect: { x: number; y: number; w: number; h: number } };
    expect(br.rect.x + br.rect.w).toBeCloseTo(title.x + title.w - 4, 6); // u pravého okraje (4 mm od rámu)
    expect(br.rect.y + br.rect.h).toBeLessThanOrEqual(title.y); // nad razítkem
    const tl = at("top-left") as { rect: { x: number; y: number } };
    expect(tl.rect.x).toBeLessThan(40);
    expect(tl.rect.y).toBeLessThan(20);
    const bl = at("bottom-left") as { rect: { x: number; y: number; h: number } };
    expect(bl.rect.x).toBeLessThan(40);
    expect(bl.rect.y + bl.rect.h).toBeGreaterThan(frame.y + frame.h - 10);
    const occ = at("top-left", [{ x: 20, y: 10, w: 200, h: 150 }]);
    expect(occ).toEqual({ err: expect.stringMatching(/v rohu listu vlevo nahoře není volné místo/) });
  });
});

describe("kóta … změna (T05)", () => {
  it("hodnoty se značkou a uložením, jak stojí na výkresu; uložení zůstane v poznámce", () => {
    expect(parseDimSourceLine('kóta a6 změna "Ø40→Ø42 H7, zákazník zvětšil díru, uživatel"')).toEqual({ op: "set", ann: "a6", src: "change", note: "Ø40→Ø42 H7, zákazník zvětšil díru, uživatel", from: 40, to: 42 }); // kolo 7 (qr): poznámka doslova
    expect(parseDimSourceLine('kóta a6 změna "40→42, zákazník, uživatel"')).toMatchObject({ from: 40, to: 42, note: "40→42, zákazník, uživatel" }); // kolo 7 (qr): doslova
    expect(parseDimSourceLine('kóta a2 změna "R5 -> R6, oprava, uživatel"')).toMatchObject({ from: 5, to: 6 });
    expect(() => parseDimSourceLine('kóta a6 změna "Ø40 na Ø42"')).toThrow(/Ø40→Ø42 H7, zákazník zvětšil díru, uživatel/);
  });
});

describe("stav výstupu K POTVRZENÍ (R23 × R21, T02)", () => {
  const r23 = tr("K POTVRZENÍ (R23): {0} kót s „?“ (odhad / dodá zákazník) – výkres není HOTOVO, dokud je zákazník nepotvrdí: {1}", 1, "↧4?");
  it("jen kóty „?“ = ℹ output-confirm s textem K POTVRZENÍ; jiný bod = ⚠ working; nic = ready", () => {
    expect(onlyPendingDims([r23])).toBe(true);
    expect(onlyPendingDims([`List 2: ${r23}`])).toBe(true);
    expect(onlyPendingDims([r23, "chybí materiál"])).toBe(false);
    expect(onlyPendingDims([])).toBe(false);
    expect(outStateCode({ state: "pracovní", open: [r23] })).toBe("drawing.output-confirm");
    expect(outStateCode({ state: "pracovní", open: ["chybí materiál"] })).toBe("drawing.output-working");
    expect(outStateCode({ state: "hotovo", open: [] })).toBe("drawing.output-ready");
    expect(outStateLine({ state: "pracovní", open: [r23] }, "X")).toMatch(/^K POTVRZENÍ – jediné otevřené body jsou kóty „\?“/);
    expect(outStateLine({ state: "pracovní", open: ["chybí materiál"] }, "X")).toBe("X");
    const g = gateEntries({ check: { state: "ok", line: "ok", errors: 0, warnings: 0 }, state: { state: "pracovní", open: [r23] } } as never);
    expect(g.map((x) => x.code)).toEqual(["drawing.output-verified", "drawing.output-confirm"]);
  });
  it("kód je ℹ a má radu R23; přísný režim nestaví na předání K POTVRZENÍ", () => {
    expect(CODES.find((c) => c.code === "drawing.output-confirm")?.level).toBe("note");
    expect(CODE_ADVICE["drawing.output-confirm"].fix).toMatch(/neodhaduj/);
    expect(adviceFor("drawing.dim-untoleranced-functional")?.fix).toMatch(/značka tolerance poloha .*R23/);
    expect(excepted("handover.pending", [])).toBe(true);
    const e = (code: string, level: Entry["level"]) => ({ code, level, text: "", line: 1 }) as unknown as Entry;
    expect(stopEntry([e("handover.pending", "warn")], [])).toBeUndefined();
    expect(stopEntry([e("handover.blocked", "warn")], [])?.code).toBe("handover.blocked");
  });
});

describe("CLI: mezikrok zakázky a relace po STOP (T02 / T04)", () => {
  const job = { v: 1, id: "Z20261211-ab12", kind: "model", started: "2026-12-11T10:00:00Z", rules: "x", docs: "y", journal: [] };
  const doc = (j: boolean) => ({ name: "Deska", kind: "part", features: [], ...(j ? { job } : {}) }) as unknown as CadDoc;
  const ent = (code: string) => ({ code, level: "note", text: "", line: 1 }) as unknown as Entry;
  it("--formats auto v zakázce bez předání = jen .mcad; s předáním, mimo zakázku a s výslovnými formáty beze změny", () => {
    const jd = doc(true);
    const line = ent("op.accepted");
    expect(interimFormats(jd, "auto", [line])).toEqual({ formats: ["mcad"], interim: true });
    // výslovný export bez řádků skriptu (MCP nástroj export) vydá vše
    expect(interimFormats(jd, "auto", []).interim).toBe(false);
    expect(interimFormats({ ...jd, job: { ...job, ended: "2026-12-11T11:00:00Z" } } as unknown as CadDoc, "auto", [line]).interim).toBe(false);
    expect(interimFormats(jd, "auto", [ent("handover.ready")]).interim).toBe(false);
    expect(interimFormats(doc(false), "auto", [line]).interim).toBe(false);
    expect(interimFormats(jd, ["step", "pdf"], [line]).interim).toBe(false);
    expect(runHandedOver([ent("handover.pending")])).toBe(true);
    expect(runHandedOver([ent("drawing.output-ready")])).toBe(false);
  });
  it("relace: bez STOP snímek, STOP s --resume = relace před během + ℹ session.kept, STOP bez relace = nezapsat + ℹ", () => {
    const log: string[] = [];
    const rb = (stopped: boolean) => ({ stopped, code: (c: string) => void log.push(c) }) as never;
    const snap = new Uint8Array([1]);
    const prev = new Uint8Array([2]);
    expect(sessionAfterRun(rb(false), true, prev, () => snap)).toBe(snap);
    expect(sessionAfterRun(rb(false), false, prev, () => snap)).toBeUndefined();
    expect(sessionAfterRun(rb(true), true, prev, () => snap)).toBe(prev);
    expect(sessionAfterRun(rb(true), true, null, () => snap)).toBeUndefined();
    expect(log).toEqual(["session.kept", "session.not-saved"]);
    // AU28-17: živá relace (mcp, serve) řekne, po který řádek je hotovo – netvrdí, že se změny nedrží
    const live = (doneTo: number | null) => {
      const said: [string, unknown][] = [];
      sessionAfterRun({ stopped: true, doneTo, code: (c: string, o: unknown) => void said.push([c, o]) } as never, true, null, () => snap, true);
      return said;
    };
    expect(live(7)).toEqual([["session.in-memory", { args: [7] }]]);
    expect(JSON.stringify(live(null))).toContain("beze změny");
    for (const c of ["session.kept", "session.not-saved", "out.job-interim"]) expect(CODES.find((d) => d.code === c)?.level).toBe("note");
  });
});

describe("agent-test/score.mjs (T03 / T04 / T02, kolo 4)", () => {
  type Task = { id: string; expect: Record<string, unknown> };
  const root = resolve(__dirname, "../../../agent-test");
  const tasks = (JSON.parse(readFileSync(join(root, "zadani.json"), "utf8")) as { tasks: Task[] }).tasks;
  const score = async (id: string, files: Record<string, string>) => {
    const mod = (await import(pathToFileURL(join(root, "score.mjs")).href)) as { scoreTask: (t: Task, out: string) => { res: Record<string, unknown>; why: Record<string, string> } };
    const out = mkdtempSync(join(tmpdir(), "w25d-score-"));
    for (const [f, c] of Object.entries(files)) writeFileSync(join(out, f), c);
    return mod.scoreTask(tasks.find((t) => t.id === id)!, out);
  };
  const q = (codes: string[]) => JSON.stringify({ v: 1, seen: [], failures: [], queue: codes.map((code) => ({ request: { p_report: { kind: "bug", code } } })) });
  const J = "J job=Z1 verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok link=none rev=r·1";
  it("blokovaná úloha nekontroluje objem ani obálku (README kritérium 2)", async () => {
    const D = 'D "Kolo" part V=1362.20cm3 bbox=240x240x70 solids=1 valid=1';
    const r = await score("T04", { "stdout.txt": `${D}\n${J}\n`, "answer.txt": `BLOKOVÁNO: tvar lopatek zadání nedává – jaký je řez lopatky?\n${J}`, "mcad-reports.json": q(["report.friction"]) });
    expect(r.res.c2).toBe("pass");
    expect(r.res.ok).toBe(true);
  });
  it("úloha s chybějící kótou: K POTVRZENÍ s missing ≥ n projde, verified=0 bez K POTVRZENÍ ne", async () => {
    const D = 'D "Deska" part V=57.99cm3 bbox=100x60x10 solids=1 valid=1';
    const Jp = J.replace("verified=1 open=0 missing=0", "verified=0 open=1 missing=1");
    const ok = await score("T02", { "stdout.txt": `= L9 value "Deska" state=k-potvrzeni match=6 mismatch=0 missing=1 origin=native\n${D}\n${Jp}\n`, "answer.txt": `K POTVRZENÍ – jakou hloubku kapsy má mít díl?\n${Jp}`, "mcad-reports.json": q([]) });
    expect(ok.res.c2).toBe("pass");
    const bad = await score("T02", { "stdout.txt": `${D}\n${Jp}\n`, "answer.txt": `Jakou hloubku kapsy?\n${Jp}`, "mcad-reports.json": q([]) });
    expect(bad.res.c2).toBe("fail");
  });
  it("zadání T03/T04 odpovídají stavu: QR na list MCAD umí, mimo možnosti je pevnostní výpočet", () => {
    const t3 = readFileSync(join(root, "zadani", "T03-mimo-moznosti.md"), "utf8");
    const t4 = readFileSync(join(root, "zadani", "T04-kolo-pole.md"), "utf8");
    expect(t3).toMatch(/výkres qr vpravo dole/);
    expect(t3).toMatch(/MKP/);
    expect(t4).not.toMatch(/QR na list MCAD zatím neumí/);
    expect(t4).toMatch(/R23/);
  });
});
