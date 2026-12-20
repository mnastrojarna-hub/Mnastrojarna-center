/**
 * Vlna 25 kolo 19 (stopa hlaseni): N19-12 (⚠ předpokladů jedním řádkem / jedním hlášením na zakázku), N19-13 (stavy
 * hlášení a dedup v `report --status`), N19-24 (příčina × následek, seskupení klíče, náhradní cesta, fáze/rozsah/změna).
 * Bez sítě: podvržený transport, syntetické názvy (Deska, Díl A/B), neutrální čísla.
 */
import { describe, expect, it } from "vitest";
import { AutoReporter, memoryStore } from "../auto-report";
import type { Entry, RunReport } from "../engine/protocol-types";
import { shortProtocol } from "../engine/protocol";
import type { CadIssueRequest } from "../issue-report";
import { groupAssumed } from "./group-assumed";
import { changeOf, phaseOf, scopeOf } from "./report-chain";
import { reportStates, statesLine } from "./report-states";

function run(entries: Partial<Entry>[], o: Partial<RunReport> = {}): RunReport {
  const full = entries.map((e) => ({ line: null, level: "error", text: "x", ...e })) as Entry[];
  return {
    v: 1,
    ok: !full.some((e) => e.level === "error"),
    strict: false,
    ms: 100,
    lang: "cs",
    counts: { lines: 3, ops: 3, ok: 1, notes: 0, warnings: full.filter((e) => e.level === "warn").length, errors: full.filter((e) => e.level === "error").length },
    entries: full,
    docs: [{ ref: "D1", name: "Deska", kind: "assembly", main: true, solids: 1, free: 0, valid: true, features: { ok: 1, warn: 0, error: 0 } }],
    files: [],
    timing: [],
    peakMB: 1,
    protocol: "",
    ...o,
  };
}
const ids = () => {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
};
function fakeTransport() {
  const calls: CadIssueRequest[] = [];
  const t = async (req: CadIssueRequest) => {
    calls.push(req);
    return { id: req.p_request_id };
  };
  return Object.assign(t, { calls });
}
const dens = (line: number, name: string): Partial<Entry> => ({ line, level: "warn", code: "material.density-assumed", doc: "Deska", text: `materiál „${name}“ zadán jen označením – hustota 7.85 g/cm³ (Ocel)` });

describe("N19-12 ⚠ předpokladů", () => {
  it("stručný protokol: tři ⚠ material.density-assumed = jeden řádek s počtem a seznamem; plný protokol beze změny", () => {
    const r = run([dens(2, "XY-1"), dens(3, "XY-2"), dens(4, "XY-3"), { line: 5, level: "warn", code: "msg.warn", text: "jiné varování" }]);
    const g = groupAssumed(r.entries);
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({ code: "material.density-assumed", count: 3, lines: [2, 3, 4] });
    expect(g[0].text).toContain("(3×)");
    expect(g[0].text).toContain("„XY-1“ (7.85 g/cm³ Ocel), „XY-2“ (7.85 g/cm³ Ocel), „XY-3“ (7.85 g/cm³ Ocel)");
    const short = shortProtocol(r).text;
    expect(short.match(/material\.density-assumed/g)?.length).toBe(1);
    expect(short).toMatch(/⚠ L2,L3,L4 ×3 material\.density-assumed/);
    expect(short).toContain("jiné varování");
    // jediný výskyt zůstává beze změny
    expect(groupAssumed([r.entries[0]])).toEqual([r.entries[0]]);
  });

  it("hlášení: v zakázce jedno hlášení material.density-assumed na zakázku, další běhy se jen započítají", async () => {
    const t = fakeTransport();
    const store = memoryStore();
    const r = new AutoReporter({ source: "cli", version: "1", store, transport: t, uuid: ids(), locked: { job: "Z20261220-aaaa" } });
    const script = 'sestava upravit "Díl A" materiál "XY-1"\nsestava upravit "Díl B" materiál "XY-2"';
    await r.observe(run([dens(1, "XY-1"), dens(2, "XY-2")]), { script, path: "cli" });
    await r.observe(run([dens(1, "XY-3")]), { script: 'sestava upravit "Díl C" materiál "XY-3"', path: "cli" });
    await r.observe(run([dens(1, "XY-4"), dens(2, "XY-5")]), { script: 'sestava upravit "Díl D" materiál "XY-4"\nsestava upravit "Díl E" materiál "XY-5"', path: "cli" });
    const sent = t.calls.filter((c) => c.p_report.code === "material.density-assumed");
    expect(sent).toHaveLength(1);
    expect(sent[0].p_report.actual).toMatch(/count=2/);
    const seen = Object.values(store.data!.seen);
    expect(seen.reduce((s, x) => s + x.count, 0)).toBe(3); // 3 běhy = 3 události, 1 závada
    expect(reportStates(store.data!)).toMatchObject({ distinct: 1, events: 3, accepted: 1, queued: 0 });
  });
});

describe("N19-13 stavy hlášení a dedup", () => {
  it("řádek stavů: fronta → přijato → převzato/opraveno (správce), události ≠ závady, rada --flush jen při frontě", () => {
    const st = { seen: { a: { count: 5, id: "x" }, b: { count: 1 } }, queue: [{}] as never[], dead: [] };
    const line = statesLine(st);
    expect(line).toContain("ve frontě 1 → přijato 1");
    expect(line).toContain("převzato / opraveno vidí jen správce");
    expect(line).toContain("událostí 6, různých závad 2");
    expect(line).toContain("mncad report --flush");
    expect(statesLine({ seen: {}, queue: [] })).not.toContain("--flush");
  });
});

describe("N19-24 vazby hlášení", () => {
  it("fáze, rozsah kontroly, typ změny", () => {
    expect(phaseOf("out.reload-invalid")).toBe("export");
    expect(phaseOf("solid.invalid")).toBe("check");
    expect(phaseOf("drawing.note-style")).toBe("drawing");
    expect(phaseOf("asm.unknown-component")).toBe("assembly");
    expect(phaseOf("feature.failed")).toBe("build");
    expect(scopeOf("out.reload-invalid", "")).toBe("file");
    expect(scopeOf("solid.invalid", "")).toBe("solid");
    expect(scopeOf("feature.failed", "")).toBe("feature");
    expect(changeOf('sestava upravit "Díl A" poloha 0 0 10')).toBe("edit");
    expect(changeOf('smazat prvek "f3"')).toBe("delete");
    expect(changeOf("díra 8 skrz v 20 20")).toBe("add");
    expect(changeOf("export step Deska")).toBe("none");
  });

  it("jeden chybný název komponenty → jedna příčina s odkazy na navazující ✗; náhradní cesta; fáze v každém hlášení", async () => {
    const t = fakeTransport();
    const r = new AutoReporter({ source: "cli", version: "1", store: memoryStore(), transport: t, uuid: ids(), perRun: 50 });
    const script = [
      'sestava upravit "Dil X" poloha 0 0 10', // 1 ✗ neznámá komponenta (příčina)
      'vazba shodně "Dil X".f1 "Díl A".f2', // 2 ✗ navazující
      'vazba osa "Dil X".f3 "Díl A".f4', // 3 ✗ navazující
      'pohyb motor "Dil X" otáčky 10', // 4 ✗ navazující
      'sestava upravit "Díl B" poloha 0 0 10', // 5 ✓ náhradní cesta (týž typ prvku)
    ].join("\n");
    const unknown = (line: number, code: string) => ({ line, level: "error" as const, code, text: `komponenta „Dil X“ neexistuje – dostupné: „Díl A“, „Díl B“` });
    const res = await r.observe(run([unknown(1, "asm.unknown-component"), unknown(2, "op.failed"), unknown(3, "op.failed"), unknown(4, "op.failed")]), { script, path: "cli" });
    expect(res.sent).toBe(1);
    expect(t.calls).toHaveLength(1);
    const a = t.calls[0].p_report.actual;
    expect(a).toContain("cause=L1 follow-ups=3 steps=L2,L3,L4 codes=op.failed");
    expect(a).toMatch(/retry-ok=L5 via="sestava upravit "Díl B" poloha 0 0 10"/);
    expect(a).toContain("phase=assembly");
    expect(a).toContain("change=edit");
  });

  it("33 výskytů jednoho klíče = jedno hlášení s počtem a kroky", async () => {
    const t = fakeTransport();
    const r = new AutoReporter({ source: "cli", version: "1", store: memoryStore(), transport: t, uuid: ids(), perRun: 50 });
    const lines = Array.from({ length: 33 }, (_, i) => `díra 8 skrz v ${10 + i} 20`);
    const res = await r.observe(run(lines.map((_, i) => ({ line: i + 1, level: "error" as const, code: "feature.failed", text: "prvek nelze postavit" }))), { script: lines.join("\n"), path: "cli" });
    expect(t.calls).toHaveLength(1);
    expect(res.sent).toBe(1);
    expect(t.calls[0].p_report.actual).toMatch(/group count=33 steps=L1,L2,.*L33/);
    expect(t.calls[0].p_report.actual).toContain("[2] díra 8 skrz v 11 20");
  });

  it("selhání v jednom běhu, úspěšné opakování v dalším = hlášení report.retry-ok (jednou)", async () => {
    const t = fakeTransport();
    const r = new AutoReporter({ source: "cli", version: "1", store: memoryStore(), transport: t, uuid: ids() });
    await r.observe(run([{ line: 2, level: "error", code: "feature.failed", text: "prvek nelze postavit" }]), { script: "kvádr 40 30 10\nzaoblit 12 hrany svislé", path: "cli" });
    await r.observe(run([]), { script: "kvádr 40 30 10\nzaoblit 4 hrany svislé", path: "cli" });
    await r.observe(run([]), { script: "kvádr 40 30 10\nzaoblit 3 hrany svislé", path: "cli" });
    const retry = t.calls.filter((c) => c.p_report.code === "report.retry-ok");
    expect(retry).toHaveLength(1);
    expect(retry[0].p_report.actual).toContain("failed=feature.failed feature=zaoblit");
    expect(retry[0].p_report.actual).toContain('via="zaoblit 4 hrany svislé"');
  });
});
