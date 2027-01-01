/**
 * AU28-01: plný protokol staršího běhu zůstával ve složce pod stejným názvem (`protocol-full.txt`) i po dalším krátkém běhu –
 * vypadal jako poslední výstup. Teď má každý běh svůj záznam s neměnným číslem ve složce `.mcad-behy`:
 *
 *  - `<číslo>.json` = stav běhu, soubory s otiskem a revizí, soubory, které nevznikly, odkazy a název plného protokolu
 *    (`full_protocol: null`, když nevznikl), `<číslo>.txt` = plný protokol;
 *  - `posledni.json` = poslední dokončený běh (zapisuje se najednou, poslední);
 *  - `protocol-full.txt` ve výstupní složce je vždy protokol posledního běhu; když ho běh nemá, starší se odloží do záznamů.
 *
 * Drží se posledních 30 běhů.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { CliFileSink } from "../cli/file-sink";
import { formatFull, OVERFLOW_FILE } from "../engine/protocol";
import type { RunReport } from "../engine/protocol-types";
import { noteBug } from "../w28hlaseni/quiet";

export const RUNS_DIR = ".mcad-behy";
export const LATEST_RUN = "posledni.json";
const KEEP = 30;
const ID = /^B\d{8}-\d{9}-[0-9a-f]{6}(?=\.)/;

export type RunRecord = {
  v: 1;
  id: string;
  at: string;
  ms: number;
  state: "ok" | "fail" | "stop";
  counts: RunReport["counts"];
  input_rev?: string;
  files: { name: string; format: string; doc: string; sha256: string; rev?: string; check?: "ok" | "fail" | "unchecked"; own?: string }[];
  unwritten: NonNullable<RunReport["unwritten"]>;
  links: string[];
  full_protocol: string | null;
};

const put = (file: string, text: string): void => {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, { mode: 0o644 });
  fs.renameSync(tmp, file);
};

/** zapíše záznam běhu; `full` = absolutní cesta plného protokolu (null = běh ho nemá) */
export function recordRun(sink: Pick<CliFileSink, "root" | "writeFixed">, r: RunReport, wantFull: boolean, now = Date.now()): { id: string; full: string | null } {
  const dir = path.join(sink.root, RUNS_DIR);
  const st = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (st && !st.isDirectory()) fs.rmSync(dir, { force: true }); // odkaz ani soubor na místě složky se nenásleduje
  fs.mkdirSync(dir, { recursive: true });
  const t = new Date(now).toISOString();
  const id = `B${t.replace(/\D/g, "").replace(/^(\d{8})/, "$1-")}-${crypto.randomBytes(3).toString("hex")}`;
  const main = path.join(sink.root, OVERFLOW_FILE);
  const text = wantFull ? (r.full ?? formatFull(r)) + "\n" : null;
  let full: string | null = null;
  if (text !== null) {
    put(path.join(dir, `${id}.txt`), text);
    full = sink.writeFixed(OVERFLOW_FILE, text);
  } else if (fs.lstatSync(main, { throwIfNoEntry: false })) {
    // protokol běhu před touto verzí záznam nemá – odloží se, jinak stačí jeho kopie v záznamech
    const old = fs.lstatSync(main).isFile() ? fs.readFileSync(main, "utf8") : null;
    const known = old !== null && fs.readdirSync(dir).some((f) => f.endsWith(".txt") && fs.readFileSync(path.join(dir, f), "utf8") === old);
    if (old !== null && !known) put(path.join(dir, "starsi-protokol.txt"), old);
    fs.rmSync(main, { force: true });
  }
  const rec: RunRecord = {
    v: 1,
    id,
    at: t,
    ms: r.ms,
    state: r.stopped ? "stop" : r.ok ? "ok" : "fail",
    counts: r.counts,
    ...(r.run?.inputRev ? { input_rev: r.run.inputRev } : {}),
    files: r.files.map((f) => ({ name: f.name, format: f.format, doc: f.doc, sha256: f.sha256, ...(f.modelRev ? { rev: f.modelRev } : {}), ...(f.check ? { check: f.check.unchecked ? ("unchecked" as const) : f.check.ok ? ("ok" as const) : ("fail" as const) } : {}), ...(f.own ? { own: f.own } : {}) })),
    unwritten: r.unwritten ?? [],
    links: (r.shares ?? (r.share ? [r.share] : [])).map((s) => s.url),
    full_protocol: text !== null ? `${id}.txt` : null,
  };
  const json = JSON.stringify(rec, null, 1) + "\n";
  put(path.join(dir, `${id}.json`), json);
  put(path.join(dir, LATEST_RUN), json);
  prune(dir);
  return { id, full };
}

function prune(dir: string): void {
  try {
    const ids = [...new Set(fs.readdirSync(dir).flatMap((f) => ID.exec(f)?.[0] ?? []))].sort();
    for (const id of ids.slice(0, Math.max(0, ids.length - KEEP))) for (const x of ["json", "txt"]) fs.rmSync(path.join(dir, `${id}.${x}`), { force: true });
  } catch (bug0) {
    noteBug(bug0, "run-archive.prune");
  }
}
