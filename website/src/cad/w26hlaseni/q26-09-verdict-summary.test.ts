/**
 * Vlna 26 (Q26-09): stavy verdiktu (handover.unsourced, handover.blocked, job.active, drawing.asm-incomplete) nejsou
 * závady MNCADu – ve frontě dělaly přes 350 hlášení z 825 (jedno za každou zakázku). Teď nejdou jako samostatné
 * friction / blocker, ale jako jeden souhrn `report.verdict-summary` (friction) za relaci a den, jen s počty.
 * Obejití, skutečné ✗, STOP, pády a zádrhel agenta se hlásí dál beze změny. Bez sítě (podvržený transport).
 */
import { describe, expect, it } from "vitest";
import { AutoReporter, memoryStore, type AutoTransport } from "../auto-report";
import type { Entry, RunReport } from "../engine/protocol-types";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";
import { VERDICT_CODES, VERDICT_SUMMARY_CODE } from "./verdict-summary";

function run(entries: Partial<Entry>[], o: Partial<RunReport> = {}): RunReport {
  const full = entries.map((e) => ({ line: null, level: "error", text: "x", ...e })) as Entry[];
  return {
    v: 1,
    ok: !full.some((e) => e.level === "error"),
    strict: false,
    ms: 50,
    lang: "cs",
    counts: { lines: 9, ops: 9, ok: 1, notes: 0, warnings: full.filter((e) => e.level === "warn").length, errors: full.filter((e) => e.level === "error").length },
    entries: full,
    docs: [{ ref: "D1", name: "Zkušební deska", kind: "part", main: true, solids: 1, free: 0, valid: true, features: { ok: 2, warn: 0, error: 0 } }],
    files: [],
    timing: [],
    peakMB: 1,
    protocol: "",
    ...o,
  };
}
function transport(): AutoTransport & { calls: CadIssueRequest[] } {
  const calls: CadIssueRequest[] = [];
  const t = (async (req: CadIssueRequest) => {
    calls.push(req);
    return { id: req.p_request_id };
  }) as AutoTransport & { calls: CadIssueRequest[] };
  t.calls = calls;
  return t;
}
function reporter(day: { d: string } = { d: "2026-12-24" }, job: string | null = null) {
  const t = transport();
  let n = 0;
  const rep = new AutoReporter({ source: "cli", version: "9.9.9", store: memoryStore(), transport: t, perRun: 50, uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`, today: () => day.d, ...(job ? { locked: { job } } : {}) });
  return { rep, t };
}
const VERDICTS: Partial<Entry>[] = [
  { line: 2, level: "error", code: "job.active", text: "zakázka Z1-aaaa už běží – zakázka stav, nebo nejdřív zakázka konec" },
  { line: 4, level: "error", code: "drawing.asm-incomplete", text: "list List 1: list sestavy neúplný – chybí: výkres dílu: Zkušební čep" },
  { line: 6, level: "warn", code: "handover.unsourced", text: "předání K POTVRZENÍ (A21): Ø40 bez zdroje – rozměr bez zdroje / doplněný agentem potvrdí uživatel" },
  { line: 6, level: "warn", code: "handover.blocked", text: "předání BLOKOVÁNO – otevřené body (2): zkušební bod jedna; zkušební bod dvě" },
];
/** skript bez importu hotového tělesa (jinak by po ✗ oprávněně vzniklo i podezření na obejití – zvláštní test níže) */
const PLAIN = ["kvádr 10 10 10", 'zakázka začít model "Zkušební deska"', "díra 5 skrz v 5 5 10", "výkres stav vše", "stav", "předat pdf step"].join("\n");
const SCRIPT = ["kvádr 10 10 10", 'zakázka začít model "Zkušební deska"', "díra 5 skrz v 5 5 10", "výkres stav vše", "rotovat 360 osa Y", "předat pdf step", "výkres kontrola", 'otevřít "hotovy.step"', "stav"].join("\n");

describe("Q26-09 – stavy verdiktu jako jeden souhrn", () => {
  it("čtyři kódy verdiktu (⚠, ✗ i STOP) → jedno hlášení report.verdict-summary (friction) jen s počty, bez textu verdiktu", async () => {
    const { rep, t } = reporter();
    const out = await rep.observe(run(VERDICTS, { stopped: { line: 2, code: "job.active" }, strict: true }), { script: PLAIN, path: "cli" });
    expect(t.calls.map((c) => [c.p_report.code, c.p_report.kind])).toEqual([[VERDICT_SUMMARY_CODE, "friction"]]);
    const r = t.calls[0].p_report;
    for (const c of VERDICT_CODES) expect(r.actual).toContain(`${c}×1`);
    expect(r.actual).toContain("day=2026-12-24");
    expect(JSON.stringify(r)).not.toMatch(/Ø40|Zkušební|bod jedna|Z1-aaaa/);
    // stejný řádek operace u každé zakázky: příjem slučuje podle (kind, version, source, code, operation)
    expect(r.operation).toBe("verdict summary · path=cli");
    expect(() => parseCadIssue(t.calls[0])).not.toThrow();
    // přísný běh: verdikt má potvrzené ID (souhrn), NEHLÁŠENO 0
    expect(out.unreported).toBe(0);
    expect(out.lines.join("\n")).toMatch(/NEHLÁŠENO: 0/);
  });

  it("týž den další běhy a další zakázky v téže relaci nic neposílají; nový den = nový souhrn", async () => {
    const day = { d: "2026-12-24" };
    const { rep, t } = reporter(day);
    await rep.observe(run([VERDICTS[2]]), { script: SCRIPT, path: "cli" });
    const again = await rep.observe(run([VERDICTS[2], VERDICTS[3], { ...VERDICTS[2], text: "předání K POTVRZENÍ (A21): R5 bez zdroje – jiná zakázka" }]), { script: SCRIPT, path: "cli" });
    expect(t.calls.length).toBe(1);
    expect(again.repeated).toBe(1);
    day.d = "2026-12-25";
    await rep.observe(run([VERDICTS[3]]), { script: SCRIPT, path: "cli" });
    expect(t.calls.map((c) => c.p_report.code)).toEqual([VERDICT_SUMMARY_CODE, VERDICT_SUMMARY_CODE]);
    expect(t.calls[1].p_report.actual).toContain("handover.blocked×1");
  });

  it("nic se neztratilo: skutečné ✗, STOP, pád, zádrhel agenta a obejití se hlásí stejně s verdikty i bez nich", async () => {
    const REAL: Partial<Entry>[] = [
      { line: 5, level: "error", code: "feature.failed", text: "prvek „Rotace 1“ se nepostavil: profil protíná osu" },
      { line: 7, level: "warn", code: "drawing.overlap", text: "překryv na listu List 1: 1 překryv – text × geometrie" },
      { line: 9, level: "note", code: "report.friction", text: "x", data: { text: "zkušební zádrhel agenta" } },
      { line: null, level: "error", code: "run.crash", text: "výpočet spadl: zkušební pád" },
    ];
    const stopped = { stopped: { line: 7, code: "drawing.overlap" }, strict: true };
    const a = reporter();
    await a.rep.observe(run(REAL, stopped), { script: SCRIPT, path: "cli" });
    const b = reporter();
    // verdikty rozházené mezi skutečnými záznamy (pořadí podle řádku)
    await b.rep.observe(run([VERDICTS[0], VERDICTS[1], REAL[0], VERDICTS[2], VERDICTS[3], REAL[1], REAL[2], REAL[3]], stopped), { script: SCRIPT, path: "cli" });
    // zádrhel agenta nese v actual počty ✗ / ⚠ celého běhu (ty se s verdikty liší) – porovnává se bez nich
    const key = (c: CadIssueRequest) => JSON.stringify(c.p_report.code === "report.friction" ? { ...c.p_report, actual: c.p_report.actual.replace(/run errors=\d+ warnings=\d+/, "run") } : c.p_report);
    const plain = a.t.calls.map(key).sort();
    const mixed = b.t.calls.filter((c) => c.p_report.code !== VERDICT_SUMMARY_CODE).map(key).sort();
    expect(mixed).toEqual(plain);
    expect(b.t.calls.filter((c) => c.p_report.code === VERDICT_SUMMARY_CODE).length).toBe(1);
    // obsah: ✗ bug, STOP blocker, pád blocker, zádrhel friction a podezření na obejití (✗ na ř. 5, pak import hotového tělesa na ř. 8)
    const kinds = Object.fromEntries(b.t.calls.map((c) => [c.p_report.code, c.p_report.kind]));
    expect(kinds).toMatchObject({ "feature.failed": "bug", "drawing.overlap": "blocker", "run.crash": "blocker", "report.friction": "friction", "bypass.suspected": "blocker" });
    expect(b.t.calls.find((c) => c.p_report.code === "drawing.overlap")!.p_report.actual).toContain("STOP");
  });

  it("obejití po verdiktu ✗ (job.active, pak import hotového tělesa) se hlásí dál jako bypass.suspected", async () => {
    const { rep, t } = reporter();
    await rep.observe(run([VERDICTS[0]]), { script: ["kvádr 10 10 10", 'zakázka začít model "Zkušební deska"', 'otevřít "hotovy.step"'].join("\n"), path: "cli" });
    expect(t.calls.map((c) => c.p_report.code).sort()).toEqual(["bypass.suspected", VERDICT_SUMMARY_CODE].sort());
    expect(t.calls.find((c) => c.p_report.code === "bypass.suspected")!.p_report.actual).toContain("failed=job.active");
  });

  it("vypnuté hlášení: verdikt se dál počítá mezi nehlášené (nic se tiše neskryje)", async () => {
    const { rep, t } = reporter();
    rep.setEnabled(false);
    const out = await rep.observe(run([VERDICTS[2]], { strict: true }), { script: SCRIPT, path: "cli" });
    expect(t.calls.length).toBe(0);
    expect(out.unreported).toBe(1);
  });
});
