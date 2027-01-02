/**
 * Odkaz asistenta „otevřít a přepočítat v MCADu“ (vlna 27, PL26-01) – běh skriptu v prohlížeči.
 *
 * Odkaz může vyrobit kdokoli, proto skript nevidí nic z práce člověka: počítá se ve vlastním paměťovém prostoru
 * (`MemoryWorkspace` jako v CLI), bez přiložených souborů, bez nastavení a bez schránky; soubory z `export` a `předat` se
 * nestahují samy, dialog je nabídne tlačítkem. Do záložek se otevřou až hotové dokumenty.
 */
import { blockedText } from "@/cad/w27mcp/blocked";
import { parseAgentText } from "@/cad/agent";
import { memoryFileSink, memoryFileSource, type EngineHost } from "@/cad/engine/host";
import type { KernelApi } from "@/cad/engine/kernel";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { loadTextEngine } from "@/cad/w28rychlost/text-engine";
import type { RunReport } from "@/cad/engine/protocol-types";
import { getLang, tr } from "@/cad/i18n";
import { CAD_VERSION } from "@/cad/diagnostics";
import type { CadDoc } from "@/cad/types";
import { browserHandoverTail } from "@/cad/w25h/handover-browser";
import { planLimits } from "@/cad/w28tarify/limit";
import { blockedOp } from "@/cad/w27mcp/policy";
import type { JobResult, ScriptJob } from "@/cad/w27mcp/link";
import { docHasContent } from "@/cad/draft/doc";
import { browserAutoReport } from "../auto-report-browser";
import { appRuns, textRun } from "../run-host";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { calcOnly, runVerdict, type Verdict } from "@/cad/w28vazba/zaver-vypoctu";
import type { RunMeter } from "@/cad/w28vazba/udalosti";

export type ScriptFile = { name: string; mime: string; data: Uint8Array };
export type ScriptOutcome = { ok: boolean; cancelled: boolean; text: string; report: RunReport | null; docs: CadDoc[]; active: number; files: ScriptFile[]; /** neprošel / otevřené body / prošel; otevřené jsou jen závěry výpočtů */ verdict: Verdict; calc: "bad" | "rough" | null };

/** řádky, které skript z odkazu nesmí mít – týž seznam jako vzdálený server */
export function blockedLines(script: string): string[] {
  return parseAgentText(script).ops.flatMap((op) => {
    const why = blockedOp(op);
    return why ? [tr("✗ řádek {0}: {1}", op.line, blockedText(why))] : [];
  });
}

export async function runLinkedScript(job: ScriptJob, o: { kernel: KernelApi; cancelKernel(): void; signal?: AbortSignal; phase?(name: string): void; /** ZV28-04: průběh pro dialog i asistenta */ meter?: RunMeter; /** AU28-11: hotové soubory hned, běh ještě počítá */ ready?(items: string[], files: ScriptFile[]): void }): Promise<ScriptOutcome> {
  const none = { report: null, docs: [], active: 0, files: [], verdict: "failed" as const, calc: null };
  await loadTextEngine();
  const bad = blockedLines(job.script);
  if (bad.length) return { ok: false, cancelled: false, text: bad.join("\n"), ...none };
  const ws = new MemoryWorkspace();
  const sink = memoryFileSink({ replace: true });
  const host: EngineHost = { kernel: o.kernel, files: sink, inputs: memoryFileSource({}), spotPng: true, now: () => Date.now(), phase: (op, phase) => o.phase?.(`${op} · ${phase}`) };
  const meter = o.meter;
  meter?.script(job.script, Date.now());
  let report: RunReport | null = null;
  let cancelled = false;
  // jediná fronta běhů stránky – nikdy dva běhy enginu najednou (run-host.ts)
  const text = await textRun(appRuns, job.script, { source: "api", ...(o.signal ? { signal: o.signal } : {}), lang: getLang() }, {
    docKey: () => ws.docKey(),
    present: () => ws.present(),
    cancelKernel: o.cancelKernel,
    exec: async (signal) => {
      const { formatRun, runReport } = await loadTextEngine();
      const r = await runReport(ws, job.script, host, {
        signal,
        strict: true,
        ...(meter ? { hooks: { opStart: (line: number, op: string) => meter.event({ t: "op-start", line, op }, Date.now()), opEnd: () => meter.event({ t: "op-end" }, Date.now()) } } : {}),
        onReady: (items, files) => o.ready?.(items, [...sink.files.values()].filter((x) => files.some((f) => f.name === x.file.name)).map((x) => ({ name: x.file.name, mime: x.mime, data: x.data }))),
      });
      report = r;
      cancelled = r.entries.some((e) => e.code === "run.cancelled" || e.code === "run.cancelled-partial");
      const tail = await browserAutoReport(r, job.script, "mcp").catch((bug0) => quiet(bug0, "script-run.tail", []));
      return { text: formatRun(r, { protocol: "short" }) + browserHandoverTail(r) + (tail.length ? `\n${tail.join("\n")}` : ""), cancelled };
    },
  });
  const r = report as RunReport | null;
  const tabs = ws.tabs();
  const all = tabs.map((t) => ({ doc: ws.docOf(t.id), active: t.active })).filter((x): x is { doc: CadDoc; active: boolean } => !!x.doc && docHasContent(x.doc));
  return {
    ok: !!r && r.ok && !r.stopped && r.counts.errors === 0,
    verdict: r && !cancelled ? runVerdict(r, job.script) : "failed",
    calc: r ? calcOnly(r.entries) : null,
    cancelled: cancelled || !r,
    text,
    report: r,
    docs: all.map((x) => x.doc),
    active: Math.max(0, all.findIndex((x) => x.active)),
    files: [...sink.files.values()].map((f) => ({ name: f.file.name, mime: f.mime, data: f.data })),
  };
}

/** obrázek místa chyby: jen když o něj skript požádal (`ukázat chybu`), první a do 300 kB */
export function shotOf(x: Pick<ScriptOutcome, "files">): { shot?: string } {
  const f = x.files.find((y) => y.mime === "image/png" && new RegExp(`_${tr("chyba")}-\\d+\\.png$`).test(y.name));
  if (!(f?.data instanceof Uint8Array) || f.data.length > 300_000) return {};
  let s = "";
  for (let i = 0; i < f.data.length; i += 8192) s += String.fromCharCode(...f.data.subarray(i, i + 8192));
  return { shot: btoa(s) };
}

/** co se vrátí asistentovi: protokol a počty, žádná geometrie ani soubory */
export function resultOf(x: ScriptOutcome, at: number): JobResult {
  const r = x.report;
  return {
    v: 1,
    state: r && !x.cancelled ? "done" : "failed",
    at,
    ok: x.ok,
    verdict: x.verdict,
    ...(x.calc ? { calc: x.calc } : {}),
    ...(r ? { counts: { ok: r.counts.ok, warnings: r.counts.warnings, errors: r.counts.errors }, ...(r.agent ? { j: r.agent.header[0] } : {}), documents: r.docs.map((d) => ({ name: d.name, kind: d.kind })), files: r.files.map((f) => ({ name: f.name, bytes: f.bytes })), ...planLimits(r) } : {}),
    text: x.text.slice(0, 12_000),
    version: CAD_VERSION,
    ...shotOf(x),
  };
}
