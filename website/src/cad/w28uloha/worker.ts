/** Pracovní proces dlouhé úlohy (vlna 28, AG28-06): `mcad __uloha <složka> <pokus>`. Vypočítá nástroj a výsledek uloží. */
import path from "node:path";
import { cliVersion, type Io } from "../cli/main";
import type { ThreadEvent } from "../cli/watchdog";
import { setLang, tr } from "../i18n";
import type { TaskHost } from "../w28agenti/task-run";
import { runOutcome } from "../w28agenti/outcome";
import { killedOnCall } from "../w25obejit18/on-call";
import { runBegin } from "../w25obejit18/run-record";
import { readyItems } from "../w28behy/early";
import { pidSpace } from "../w26pohyb/run-alive";
import { JournalEngine, TaskJournal } from "./journal";
import { end } from "./run";
import { RunMeter } from "../w28vazba/udalosti";
import { BEAT_MS, readRequest, readState, stopAsked, taskHolding, writeState, type TaskState } from "./store";

export async function taskMain(dir: string, attempt: number, io0: Io): Promise<number> {
  const req = readRequest(dir);
  const first = readState(dir);
  if (!req || !first || first.status !== "running" || first.attempt !== attempt) return 1;
  setLang(req.args.lang);
  const io: Io = { ...io0, cwd: req.cwd, stdout: io0.stderr };
  const out = path.dirname(path.dirname(dir));
  let s: TaskState = { ...first, pid: process.pid, space: pidSpace() };
  // píše jen platný pokus: kdo mezitím úlohu ztratil (uspaný počítač) nebo má skončit, skončí
  const mine = () => {
    const now = readState(dir);
    return now?.status === "running" && now.attempt === attempt && !stopAsked(dir);
  };
  let dirty = 0;
  const meter = new RunMeter();
  const save = (force = false) => {
    if (!force && Date.now() - dirty < 500) return;
    dirty = Date.now();
    if (!mine()) process.exit(1);
    writeState(dir, (s = { ...s, at: new Date().toISOString(), work: meter.state(Date.now()) ?? undefined }));
  };
  const journal = new TaskJournal(
    dir,
    s.dir,
    attempt > 1,
    (d) => ((s = { ...s, dir: d }), save(true)),
    (steps) => ((s = { ...s, steps, line: undefined, lines: undefined, what: undefined, moved: new Date().toISOString() }), save(true)),
  );
  const reached = journal.reached();
  s = { ...s, steps: journal.recs.length, reached, stuck: reached > s.reached ? 1 : s.stuck + 1 };
  save(true);
  // ukončený předchozí pokus se nahlásí stejně jako ukončený `mcad run`
  for (const l of await killedOnCall(io, { out }, cliVersion(io.entry))) io.stderr(l);
  const rec = runBegin(out);
  const beat = setInterval(() => (save(true), rec.tick()), BEAT_MS);
  process.on("SIGTERM", () => {
    if (stopAsked(dir)) rec.end(); // zrušení člověkem není pád
    process.exit(1);
  });
  const onEvent = (e: ThreadEvent) => {
    meter.event(e, Date.now());
    rec.event(e);
    if (e.t === "note") io.stderr(e.text);
    if (e.t !== "op-start" && e.t !== "op-end" && e.t !== "progress") return;
    s = { ...s, moved: new Date().toISOString(), ...("line" in e && e.line ? { line: e.line, what: (lines[e.line - 1] ?? "").trim().slice(0, 120) } : {}) };
    const ready = e.t === "op-end" ? readyItems(e.files ?? [], e.entries ?? []) : [];
    if (ready.length) s = { ...s, ready: [...new Set([...(s.ready ?? []), ...ready])].slice(-20) };
    save(ready.length > 0);
  };
  let lines: string[] = [];
  const onScript = (script: string) => {
    lines = script.split("\n");
    meter.script(script, Date.now());
    s = { ...s, line: 0, lines: lines.length };
  };
  const x = { task: true, onEvent, onScript };
  let adopt: string | undefined;
  const host: TaskHost = { io, args: req.args, x, journal, taken: (d) => (taskHolding(out, d)?.id ?? req.id) !== req.id, adopt: async (e) => ((adopt = e.outDir), e.close()) };
  try {
    const cur = req.current;
    const engine = cur && new JournalEngine({ ...io, cwd: cur.cwd, env: { ...io.env, ...(cur.project ? { CLAUDE_PROJECT_DIR: cur.project } : {}) } }, { ...req.args, out: cur.out }, { ...x, reload: true }, journal);
    const r = await runOutcome(req.tool, req.input, host, engine);
    await engine?.close();
    if (!mine()) return 1;
    clearInterval(beat);
    end(dir, s, "done", { text: r.text, ...(r.isError ? { isError: true } : {}), agent: r.agent ?? null, ...(r.pLine ? { pLine: r.pLine } : {}), ...(r.structured ? { structured: r.structured } : {}), ...(r.images?.length ? { images: r.images.map((b) => Buffer.from(b).toString("base64")) } : {}), ...(r.task ? { task: r.task.status } : {}), ...(adopt ? { adopt } : {}) });
    rec.end();
    return 0;
  } catch (e) {
    clearInterval(beat);
    io.stderr((e as Error).stack ?? String(e));
    for (const l of await (await import("../w25hlas16/crash-report")).reportCrash({ argv: [req.tool], cmd: req.tool, out, cwd: io.cwd, env: io.env, version: cliVersion(io.entry), error: e })) io.stderr(l);
    if (mine()) end(dir, s, "failed", { text: tr("mcad: neočekávaná chyba: {0}", (e as Error).message), isError: true, structured: { status: "failed" } });
    rec.end();
    return 4;
  }
}
