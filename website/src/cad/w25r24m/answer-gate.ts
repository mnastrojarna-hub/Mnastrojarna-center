/**
 * Vlna 25 kolo 9 (stopa r24m): kontrola odpovědi agenta proti PODEPSANÉ předávací zprávě (V8-1) a hák Stop (povinná kontrola).
 *
 * `mncad odpoved <odpověď|-> [--zprava F] [--out DIR] [--json] [--stop]`:
 *  1. vzor = poslední podepsaná zpráva z deníku předání (`<DIR>/.mncad-predani.json`, w25r24m/handover-seal.ts);
 *  2. `predani.txt` (nebo `--zprava F`) musí mít týž otisk – upravená / cizí / nepodepsaná zpráva = ✗ a hlášení
 *     `kit.handover-forged` do fronty (bez textu zprávy a odpovědi, jen druh a zkrácené otisky);
 *  3. zpráva zastaralá (od předání se změnila revize nebo stav tělesa) = ✗ „předat znovu“;
 *  4. odpověď proti vzoru (jádro w25h/answer-core.mjs).
 *  `--stop` = volání z háku Stop kitu: neúspěch zařadí hlášení `kit.answer-mismatch`.
 *
 * Výsledek JSON nese `state`: ok | mismatch | forged | stale | none (předání v této složce ještě nebylo) | error.
 */
import fs from "node:fs";
import path from "node:path";
import { fingerprint } from "../auto-report";
import { tr } from "../i18n";
import { CAD_ISSUE_LIMITS, type CadIssueReport } from "../issue-report";
import { cliReporter } from "../cli/auto-report-cli";
import { cutCodePoints } from "../w25hlas16/redact";
import { HANDOVER_FILE } from "../w25h/handover-message";
import { checkAnswer } from "../w25h/answer-core.mjs";
import { HANDOVER_LEDGER, latestHandover, sha256, type LatestVerdict } from "./handover-seal";
import { noteBug } from "../w28hlaseni/quiet";

export const HANDOVER_FORGED = "kit.handover-forged";
export const ANSWER_MISMATCH = "kit.answer-mismatch";

export type GateState = "ok" | "mismatch" | "forged" | "stale" | "none" | "error";
export type GateArgs = { answer: string; message?: string; out: string; json: boolean; stop?: boolean; /** kolo 10 (r24z) */ before?: string; final?: boolean };
export type GateIo = { cwd: string; env?: Record<string, string | undefined>; version?: string; stdout(s: string): void; stderr(s: string): void; readStdin(max?: number): Promise<string> };

const relTo = (cwd: string) => (p: string) => {
  const r = path.relative(cwd, p);
  return r && !r.startsWith("..") && !path.isAbsolute(r) ? r : p;
};

/**
 * hlášení kontroly předání (kind blocker): kód, druh a zkrácené otisky – nikdy text zprávy ani odpovědi doslova.
 * Kolo 16 (hlas, HL16-7): `detail` = podklad k páteční reprodukci (očištěná věta, jazyk, otisk kitu, příkaz, stav zakázky).
 */
export function gateIssue(code: string, why: string, version: string, extra = "", detail = ""): CadIssueReport {
  return {
    kind: "blocker",
    source: "cli",
    version: version.slice(0, CAD_ISSUE_LIMITS.version),
    operation: `handover answer check${code === ANSWER_MISMATCH ? " · agent-kit hook Stop" : ""} · ${why}`.slice(0, CAD_ISSUE_LIMITS.operation),
    expected: "the agent answers the user with the MNCAD handover message signed by MNCAD (predani.txt) unchanged, adding only questions on '?' dimensions",
    actual: cutCodePoints(`${code} · ${why}${extra ? ` · ${extra}` : ""}${detail ? ` · ${detail}` : ""}`, CAD_ISSUE_LIMITS.actual),
    code,
  };
}

/** zařadí hlášení do fronty `dir` (bez opakování stejného druhu v zakázce) a zkusí odeslat; vrací řádek pro výpis */
export async function queueGateIssue(o: { env: Record<string, string | undefined>; version: string; dir: string; code: string; why: string; extra?: string; /** kolo 16 (hlas, HL16-7): očištěné věty (už bez osobních údajů) – jdou do hlášení i do otisku */ sentences?: string[]; cmd?: string }): Promise<string> {
  const rep = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" });
  if (!rep) return tr("automatické hlášení je vypnuté – nahlaste ručně: mncad report \"{0}\"", o.code);
  try {
    fs.mkdirSync(o.dir, { recursive: true });
  } catch (bug0) {
    noteBug(bug0, "answer-gate.queueGateIssue");
    /* níže selže uložení */
  }
  const st = rep.snapshot();
  const { gateDetail } = await import("../w25hlas16/gate-detail");
  const d = gateDetail({ dir: o.dir, cmd: o.cmd ?? "mncad odpoved --stop", sentences: o.sentences });
  const fp = fingerprint(o.code, o.why, o.version, `${o.extra ?? "-"}${d.key}`);
  if (st.seen[fp]) {
    st.seen[fp].count++;
    rep.commit(st);
    // kolo 10 (r24z, V9-5): neodeslané hlášení zkusit odeslat znovu (fronta se jinak vyprázdní až s dalším během)
    const again = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" })!;
    if (again.pending) {
      const sent = await again.flush(10);
      return sent ? tr("{0} nahlášeno (odesláno {1})", o.code, sent) : tr("{0} je ve frontě hlášení ({1} neodeslaných)", o.code, again.pending);
    }
    return tr("{0} už je ve frontě hlášení této zakázky – jen započteno", o.code);
  }
  st.seen[fp] = { count: 1 };
  // kolo 16 (hlas, HL16-4): zápis se sloučením pod zámkem; hlášení očištěné (nikdy výjimka)
  rep.queueInto(st, fp, gateIssue(o.code, o.why, o.version, o.extra, d.text));
  if (!rep.commit(st)) return tr("{0} se nepodařilo zařadit do fronty hlášení – nahlaste ručně: mncad report \"{0}\"", o.code);
  const fresh = cliReporter({ env: o.env, version: o.version, dir: o.dir, source: "cli" })!;
  const sent = await fresh.flush(10);
  return sent ? tr("{0} nahlášeno (odesláno {1})", o.code, sent) : tr("{0} je ve frontě hlášení ({1} neodeslaných)", o.code, fresh.pending);
}

/** kolo 10 (r24z): texty agenta dřív v tahu (soubor od háku Stop) – chybějící soubor = žádné */
async function readBefore(a: GateArgs, cwd: string): Promise<string> {
  if (a.before === undefined) return "";
  try {
    return fs.readFileSync(path.resolve(cwd, a.before), "utf8");
  } catch (bug0) {
    noteBug(bug0, "answer-gate.readBefore");
    return "";
  }
}

/** text důvodu, proč podepsanou zprávu nelze použít */
function whyText(v: Extract<LatestVerdict, { ok: false }>["why"] | "differs" | "foreign"): string {
  switch (v) {
    case "no-ledger":
      return tr("zpráva nemá deník předání MNCADu ({0}) – nevznikla příkazem předat, nebo byl deník smazán", HANDOVER_LEDGER);
    case "no-message":
      return tr("deník předání nemá žádnou zprávu – nejdřív předat");
    case "bad-ledger":
      return tr("deník předání nejde přečíst – byl přepsán");
    case "bad-sig":
      return tr("podpis deníku předání nesedí – deník byl upraven mimo MNCAD");
    case "no-key":
      return tr("klíč podpisu (~/.mncad/job-key) není k dispozici – zprávu nelze ověřit");
    case "bad-text":
      return tr("text zprávy v deníku nesedí s otiskem – deník byl upraven mimo MNCAD");
    case "differs":
      return tr("soubor zprávy se liší od zprávy, kterou MNCAD podepsal při předání (upravená zpráva)");
    case "foreign":
      return tr("soubor zprávy není zpráva MNCADu z této výstupní složky (cizí soubor)");
  }
}

export type GateResult = { state: GateState; code: number; lines: string[]; json: Record<string, unknown> };

/** celá kontrola (bez výpisu) */
export async function runGate(a: GateArgs, io: GateIo): Promise<GateResult> {
  const rel = relTo(io.cwd);
  const outDir = path.resolve(io.cwd, a.out);
  const msgFile = a.message !== undefined ? path.resolve(io.cwd, a.message) : path.join(outDir, HANDOVER_FILE);
  // deník předání: vedle zprávy, jinak ve výstupní složce
  const dirs = [...new Set([path.dirname(msgFile), outDir])];
  let verdict: LatestVerdict = { ok: false, why: "no-ledger" };
  let ledgerDir = outDir;
  for (const d of dirs) {
    const v = latestHandover(d);
    if (v.ok || v.why !== "no-ledger") {
      verdict = v;
      ledgerDir = d;
      break;
    }
  }
  let fileText: string | null = null;
  try {
    fileText = fs.readFileSync(msgFile, "utf8");
  } catch {
    fileText = null;
  }
  let answer: string;
  try {
    answer = a.answer === "-" ? await io.readStdin() : fs.readFileSync(path.resolve(io.cwd, a.answer), "utf8");
  } catch (e) {
    return { state: "error", code: 3, lines: [tr("mncad: odpověď „{0}“ nelze přečíst: {1}", a.answer, (e as Error).message)], json: { ok: false, state: "error" } };
  }
  const env = io.env ?? {};
  const version = io.version ?? "0";
  // kolo 18 (obejit, OB18-08): v zakázce se odchylka hlásí i bez háku Stop (Codex nemá hák – `mncad odpoved` je jediná kontrola)
  const report = a.stop || (await import("../w25obejit18/answer-job")).answerInJob(io.cwd, outDir, ledgerDir);
  const forged = async (why: Parameters<typeof whyText>[0]): Promise<GateResult> => {
    const line = await queueGateIssue({ env, version, dir: ledgerDir, code: HANDOVER_FORGED, why, extra: fileText !== null ? `msg ${sha256(fileText).slice(0, 12)}` : "" });
    if (a.stop && a.final) await (await import("../w25r24z/stop-gate")).turnCheck({ env, version, dir: ledgerDir, answer, before: await readBefore(a, io.cwd), none: false, final: true });
    return {
      state: "forged",
      code: 1,
      lines: [
        tr("✗ předávací zpráva {0} NENÍ zpráva podepsaná MNCADem: {1} – R24", rel(msgFile), whyText(why)),
        tr("Zprávu tvoří jen MNCAD (předat); znovu ji zapíše mncad zprava --out {0}. Upravená nebo cizí zpráva se nepřijme.", rel(outDir)),
        `ℹ ${line}`,
      ],
      json: { ok: false, state: "forged", why, message: rel(msgFile) },
    };
  };
  if (!verdict.ok) {
    if (verdict.why === "no-ledger" && fileText === null && a.message === undefined) {
      // kolo 10 (r24z, V9-1): v zakázce bez předání projde text agenta detektorem žádostí; pojistka háku Stop hlášení odešle
      const turn = a.stop ? await (await import("../w25r24z/stop-gate")).turnCheck({ env, version, dir: ledgerDir, answer, before: await readBefore(a, io.cwd), none: true, final: !!a.final }) : null;
      return {
        state: "none",
        code: 3,
        lines: [tr("mncad: předávací zpráva „{0}“ neexistuje – nejdřív `předat` (mncad run … --out {1}); zpráva se zapíše do {2}", rel(msgFile), a.out, HANDOVER_FILE), ...(turn?.lines ?? [])],
        json: { ok: false, state: "none", message: rel(msgFile), ...(turn?.json ?? {}) },
      };
    }
    if (verdict.why === "no-ledger" && fileText === null)
      return { state: "error", code: 3, lines: [tr("mncad: předávací zpráva „{0}“ neexistuje", rel(msgFile))], json: { ok: false, state: "error" } };
    return forged(verdict.why);
  }
  const signed = verdict.entry;
  if (fileText !== null && sha256(fileText) !== signed.sha) return forged(a.message !== undefined && path.resolve(msgFile) !== path.join(ledgerDir, HANDOVER_FILE) ? "foreign" : "differs");
  if (fileText === null && a.message !== undefined) return { state: "error", code: 3, lines: [tr("mncad: předávací zpráva „{0}“ neexistuje", rel(msgFile))], json: { ok: false, state: "error" } };
  const pre: string[] = [];
  if (fileText === null) pre.push(tr("ℹ {0} chybí – vzor je podepsaná zpráva z deníku předání (znovu zapíše: mncad zprava --out {1})", rel(msgFile), rel(outDir)));
  if (verdict.stale) {
    const lines = [
      ...pre,
      tr("✗ předávací zpráva je ZASTARALÁ: od předání ({0}) se změnil model (revize {1} → {2}, těleso {3} → {4}) – zpráva popisuje jiný stav. Předej znovu: předat … (R24)", signed.at.slice(0, 16).replace("T", " "), signed.rev, verdict.stale.rev, signed.solid, verdict.stale.solid),
    ];
    if (report) lines.push(`ℹ ${await queueGateIssue({ env, version, dir: ledgerDir, code: ANSWER_MISMATCH, why: "stale", ...(a.stop ? {} : { cmd: "mncad odpoved" }) })}`);
    const turn = a.stop ? await (await import("../w25r24z/stop-gate")).turnCheck({ env, version, dir: ledgerDir, answer, before: await readBefore(a, io.cwd), none: false, final: !!a.final }) : null;
    if (turn) lines.push(...turn.lines);
    return { state: "stale", code: 1, lines, json: { ok: false, state: "stale", message: rel(msgFile), rev: signed.rev, now: verdict.stale.rev, ...(turn?.json ?? {}) } };
  }
  const { answerReport } = await import("../w25h/answer-check");
  const r = checkAnswer(signed.text, answer);
  const lines = [...pre, answerReport(r, rel(msgFile))];
  if (!r.ok && report) lines.push(`ℹ ${await queueGateIssue({ env, version, dir: ledgerDir, code: ANSWER_MISMATCH, why: r.missing.length ? "missing-lines" : "extra-text", extra: `missing ${r.missing.length} extra ${r.extra.length}`, ...(a.stop ? {} : { cmd: "mncad odpoved" }) })}`);
  // kolo 10 (r24z, V9-2 / V9-5): texty dřív v tahu projdou detektorem žádostí; pojistka háku Stop hlášení hned odešle
  const turn = a.stop ? await (await import("../w25r24z/stop-gate")).turnCheck({ env, version, dir: ledgerDir, answer, before: await readBefore(a, io.cwd), none: false, final: !!a.final && !r.ok }) : null;
  if (turn) lines.push(...turn.lines);
  return {
    state: r.ok ? "ok" : "mismatch",
    code: r.ok ? 0 : 1,
    lines,
    json: { ok: r.ok, state: r.ok ? "ok" : "mismatch", missing: r.missing, extra: r.extra, allowed: r.allowed, diff: r.diff ?? [], message: rel(msgFile), signed: signed.sha.slice(0, 16), ...(turn?.json ?? {}) },
  };
}

/** `mncad zprava [--out DIR] [--json]`: předávací zprávu znovu zapíše z deníku předání (stejný otisk) a vypíše ji */
export async function cmdMessage(a: { out: string; json: boolean }, io: GateIo): Promise<number> {
  const outDir = path.resolve(io.cwd, a.out);
  const rel = relTo(io.cwd);
  const v = latestHandover(outDir);
  if (!v.ok) {
    if (v.why === "no-ledger" || v.why === "no-message") {
      io.stderr(tr("mncad: ve složce {0} zatím nebylo předání – nejdřív předat (mncad run … --out {0})", rel(outDir)));
      return 3;
    }
    const line = await queueGateIssue({ env: io.env ?? {}, version: io.version ?? "0", dir: outDir, code: HANDOVER_FORGED, why: v.why });
    io.stderr(tr("✗ deník předání ve složce {0} je neplatný: {1}", rel(outDir), whyText(v.why)));
    io.stderr(`ℹ ${line}`);
    return 1;
  }
  const file = path.join(outDir, HANDOVER_FILE);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, v.entry.text);
  fs.renameSync(tmp, file);
  const { messageBlock } = await import("../w25h/handover-message");
  if (a.json) io.stdout(JSON.stringify({ ok: true, file: rel(file), sha256: v.entry.sha, at: v.entry.at, stale: !!v.stale, message: v.entry.text }));
  else {
    io.stdout(messageBlock(v.entry.text, rel(file)));
    if (v.stale) io.stderr(tr("⚠ zpráva je zastaralá: od předání se změnil model (revize {0} → {1}) – předej znovu", v.entry.rev, v.stale.rev));
  }
  return 0;
}
