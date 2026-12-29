/**
 * Vlna 25 (VS-2, VS-3, VS-4): zakázka začít / stav / konec, deník v dokumentu (přežije uložení a znovuotevření), hlavička
 * stavu J / P / ? za každou odpovědí a pět verdiktů (cad/job.ts, engine/ops/job.ts, engine/job-run.ts, engine/agent-state.ts).
 * Syntetická geometrie s neutrálními názvy, falešné jádro (bez WASM).
 */
import { describe, expect, it } from "vitest";
import { emptyDoc, type BuildResult, type CadDoc, type ComponentSource } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./host";
import type { KernelApi } from "./kernel";
import { MemoryWorkspace } from "./memory-workspace";
import { GRAMMAR } from "./protocol";
import type { RunReport } from "./protocol-types";
import { formatRun, runReport } from "./run-protocol";
import { projectJson } from "./project-json";
import { jobOf, newJobId, parseJobLine, appendJournal, JOURNAL_MAX, JOB_KINDS } from "../job";
import { newJob, jobChapters, docsFingerprint } from "../job-start";
import { rulesStamp } from "../agent-strict-policy";
import { headerLines } from "./agent-header";

const result = (d: CadDoc): BuildResult =>
  ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: d.features.length ? { volume: 1000, area: 600, bbox: [[0, 0, 0], [10, 10, 10]], faces: 6, edges: 12, valid: true, solids: 1 } : null, ms: 1 }) as unknown as BuildResult;
const fake = {
  generation: () => 1,
  build: async (d: CadDoc) => result(d),
  check: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), paramErrors: [], solid: true }),
  asmParts: async (parts: { key: string; source: ComponentSource }[]) => parts.map((p) => ({ key: p.key, result: result(p.source.kind === "part" ? p.source.doc : emptyDoc()) })),
  interference: async () => [],
  asmEnvelope: async () => null,
} as unknown as KernelApi;
const hostOf = (files: Record<string, string> = {}): EngineHost => ({ kernel: fake, files: memoryFileSink(), inputs: memoryFileSource(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, new TextEncoder().encode(v)]))), now: () => Date.now() });
const grammarOk = (text: string) => {
  for (const l of text.split("\n")) expect(Object.values(GRAMMAR).some((re) => re.test(l)), l).toBe(true);
};

describe("zakázka – rozbor řádku (cs/en/de)", () => {
  it("začít / stav / konec, druhy, název, neznámé slovo = chyba s použitím", () => {
    expect(parseJobLine('zakázka začít model "Zkušební díl"')).toEqual({ op: "start", kind: "model", title: "Zkušební díl" });
    expect(parseJobLine("zakázka začít výkres")).toEqual({ op: "start", kind: "drawing" });
    expect(parseJobLine("job start assembly")).toEqual({ op: "start", kind: "assembly" });
    expect(parseJobLine('auftrag beginnen neuzeichnung "X"')?.op).toBe("start");
    expect(parseJobLine("zakázka začít překreslení")).toEqual({ op: "start", kind: "redraw" });
    expect(parseJobLine("zakázka stav")).toEqual({ op: "status" });
    expect(parseJobLine("job status")).toEqual({ op: "status" });
    expect(parseJobLine("zakázka konec")).toEqual({ op: "end" });
    expect(parseJobLine("auftrag ende")).toEqual({ op: "end" });
    expect(parseJobLine("kvádr 10 10 10")).toBeNull();
    expect(() => parseJobLine("zakázka začít model Deska")).toThrow(/neznámé slovo „Deska“/);
    expect(() => parseJobLine('zakázka začít "A" "B"')).toThrow(/neznámé slovo „B“/);
    expect(() => parseJobLine("zakázka začít trubka")).toThrow(/zakázka začít \[model\|výkres\|sestava\|překreslení\]/);
  });
  it("id Z<datum>-<4 hex>, deník omezený na JOURNAL_MAX (nejstarší se počítají do dropped)", () => {
    expect(newJobId(Date.UTC(2026, 0, 2), 0.5)).toMatch(/^Z20260102-[0-9a-f]{4}$/);
    const j = newJob("model", undefined, 0, 0.1);
    appendJournal(j, Array.from({ length: JOURNAL_MAX + 7 }, (_, i) => ({ line: i + 1, at: "t", cmd: "kvádr 1 1 1", result: "ok" as const })));
    expect(j.journal).toHaveLength(JOURNAL_MAX);
    expect(j.dropped).toBe(7);
    expect(j.journal[0].line).toBe(8);
  });
  it("každý druh úlohy má povinné kapitoly s textem z návodu", () => {
    for (const k of JOB_KINDS) {
      const ch = jobChapters(k);
      expect(ch.length, k).toBeGreaterThanOrEqual(4);
      for (const c of ch) expect(c.text.length, `${k}: ${c.title}`).toBeGreaterThan(100);
    }
    expect(docsFingerprint()).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe("zakázka v běhu – pravidla, deník, uložení a znovuotevření", () => {
  it("začít vrátí pravidla, otisk a text kapitol; deník přežije .mcad; stav a konec", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReport(ws, 'nový díl "Deska"\nzakázka začít model "Zkouška"\nkvádr 40 20 5', hostOf());
    expect(r.ok).toBe(true);
    const con = formatRun(r);
    expect(con).toContain(rulesStamp());
    expect(con).toMatch(/R23|chybějící kót|„\?“/);
    expect(con).toContain(docsFingerprint());
    expect(con).toContain("Kontrola před předáním modelu nebo výkresu");
    const job = jobOf(ws.present())!;
    expect(job.id).toMatch(/^Z\d{8}-[0-9a-f]{4}$/);
    expect(job.kind).toBe("model");
    expect(job.title).toBe("Zkouška");
    // deník: od řádku zakázka začít (řádek 1 `nový díl` před zakázkou k ní nepatří); první řádek = nativní založení prázdného
    // dokumentu, na kterém zakázka začala (kolo 3, cad/job-genesis.ts – přehrání pak dokument „Deska“ postaví)
    expect(job.journal.map((e) => `${e.line} ${e.result === "error" || e.result === "stop" ? "fail" : "ok"} ${e.cmd}`)).toEqual(['null ok nový díl "Deska" znovu', "2 ok zakázka začít model \"Zkouška\"", "3 ok kvádr 40 20 5"]);
    // hlavička: J se zakázkou, P pravidlo; stručný protokol gramaticky čistý
    const short = formatRun(r, { protocol: "short" });
    grammarOk(short);
    expect(short).toMatch(new RegExp(`\\nJ job=${job.id} verified=\\d open=\\d+ missing=\\d+ cmd=ok solid=valid origin=undetermined export=none link=none rev=r·[0-9a-f]{6}\\nP \\S`));
    const j = JSON.parse(formatRun(r, { protocol: "json" })) as RunReport;
    expect(j.agent?.job?.id).toBe(job.id);
    expect(j.agent?.verdicts).toMatchObject({ command: "ok", solid: "valid", origin: "undetermined", export: "none", link: "none" });
    expect(j.protocol).not.toMatch(/\nJ job=/); // stávající pole protokolu se nemění – hlavička je v `agent`
    // uložení a znovuotevření
    const { json } = projectJson(ws.present());
    const ws2 = new MemoryWorkspace();
    const r2 = await runReport(ws2, 'otevřít "zkouska.mcad"\nzakázka stav', hostOf({ "zkouska.mcad": json }));
    expect(r2.counts.errors).toBe(0);
    const j2 = jobOf(ws2.present())!;
    expect(j2.id).toBe(job.id);
    expect(j2.journal.slice(1, 3).map((e) => e.cmd)).toEqual(['zakázka začít model "Zkouška"', "kvádr 40 20 5"]);
    expect(j2.journal.slice(3).map((e) => e.cmd)).toEqual(['otevřít "zkouska.mcad"', "zakázka stav"]);
    const st = formatRun(r2);
    expect(st).toContain(`zakázka ${job.id}`);
    expect(st).toMatch(/verdikty: příkaz ok · těleso \w+ · původ undetermined/);
    // druhé začít = chyba s radou; konec zapíše poslední řádek a ukončí
    const r3 = await runReport(ws2, "zakázka začít výkres", hostOf());
    expect(r3.entries.some((e) => e.code === "job.active")).toBe(true);
    expect(formatRun(r3)).toMatch(/\n\? job\.active .+ → /);
    const r4 = await runReport(ws2, "zakázka konec", hostOf());
    expect(r4.counts.errors).toBe(0);
    const j4 = jobOf(ws2.present())!;
    expect(j4.ended).toBeTruthy();
    expect(j4.journal.at(-1)).toMatchObject({ cmd: "zakázka konec", result: "ok" });
    expect(formatRun(r4, { protocol: "short" })).toMatch(/\nP .*zakázka .*ukončen|\nP .*ended/i);
    // po ukončení se deník už nepíše
    const n = j4.journal.length;
    await runReport(ws2, "kvádr 5 5 5", hostOf());
    expect(jobOf(ws2.present())!.journal).toHaveLength(n);
  });

  it("zakázka začatá před `nový díl` přejde na dokumenty, které běh založí za ní (deník na posledním dokumentu)", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReport(ws, 'zakázka začít sestava "Celek"\nnový díl "Kus"\nkvádr 10 10 10\nnová sestava "Celek"\nvložit "Kus" v 0 0 0', hostOf());
    expect(r.counts.errors).toBe(0);
    const ids = ws.tabs().map((t) => jobOf(ws.docOf(t.id))?.id ?? null);
    expect(new Set(ids.filter(Boolean)).size).toBe(1);
    expect(ws.tabs().filter((t) => t.kind !== "drawing").every((t) => jobOf(ws.docOf(t.id)))).toBe(true);
    expect(jobOf(ws.present())!.journal.map((e) => e.line)).toEqual([null, 1, 2, 3, 4, 5]);
    expect(formatRun(r, { protocol: "short" })).toMatch(/\nJ job=Z\d{8}-[0-9a-f]{4} /);
  });

  it("bez zakázky: hlavička řekne, že výstup nedostane doklad původu, a jak začít", async () => {
    const r = await runReport(new MemoryWorkspace(), 'nový díl "P"\nkvádr 10 10 10', hostOf());
    const short = formatRun(r, { protocol: "short" });
    grammarOk(short);
    expect(short).toMatch(/\nJ job=none verified=\d open=\d+ missing=\d+ cmd=ok solid=valid /);
    expect(short).toMatch(/\nP .*bez zakázky: výstup nedostane doklad původu – začni: zakázka začít model "název"/);
    expect(formatRun(r)).toMatch(/\nJ job=none[^\n]*\nP [^\n]*$/);
  });

  it("po chybě: pravidlo neobcházet a nahlásit + rada „?“ s opravou a kapitolou ke každému kódu", async () => {
    const r = await runReport(new MemoryWorkspace(), 'nový díl "P"\nzaoblit hrana 99 r 2\nfoo bar', hostOf());
    expect(r.counts.errors).toBeGreaterThan(0);
    const short = formatRun(r, { protocol: "short" });
    grammarOk(short);
    expect(short).toMatch(/\nJ job=none [^\n]*cmd=fail/);
    expect(short).toMatch(/\nP [^\n]*neobcházej[^\n]*mcad report/);
    const adv = short.split("\n").filter((l) => l.startsWith("? "));
    expect(adv.length).toBeGreaterThan(0);
    for (const l of adv) expect(l).toMatch(/^\? [a-z0-9.-]+ \S.* → \S/);
    expect(headerLines(r.agent!).length).toBe(2 + Math.min(adv.length, 6));
  });
});
