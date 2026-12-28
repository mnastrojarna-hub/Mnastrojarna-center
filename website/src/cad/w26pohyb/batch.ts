/**
 * Vlna 26 N22-14 (a N20-06): `mncad davka` – jedna dávka přes mnoho dílů. Každý skript běží jako vlastní proces `mncad run` se svou
 * složkou, takže chyba, pád ani kód 137 jedné položky nezastaví ostatní. Po každé položce se zapíše soupis (`davka.json`,
 * `davka.txt`): vyrobené dokumenty, nesplněné podmínky a ID hlášení. `--continue` přeskočí hotové beze změny a u nedokončených
 * pokračuje od chybného řádku. Soupis o výrobě nerozhoduje – předání a schválení zůstávají zvlášť u každého dokumentu.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { tr } from "../i18n";
import type { RunReport } from "../engine/protocol-types";
import { CONTINUE_FILE } from "./continue-store";
import { noteBug } from "../w28hlaseni/quiet";

export type BatchArgs = { cmd: "davka"; items: string[]; out: string; cont: boolean; json: boolean; pass: string[]; lang: "cs" | "en" | "de"; reportStore?: string };
export type BatchStatus = "ok" | "warn" | "error" | "dead";
export type BatchItem = {
  script: string;
  sha: string;
  dir: string;
  status: BatchStatus;
  code: number;
  ms: number;
  /** přeskočeno – hotové z minulé dávky beze změny */
  kept?: true;
  /** vyrobené dokumenty a soubory */
  files: string[];
  /** nesplněné podmínky: ✗ a ⚠ „kód: text (řádek)“ */
  open: string[];
  reports: string[];
  note?: string;
};
export type BatchIo = { stdout: (s: string) => void; stderr: (s: string) => void; cwd: string; env: Record<string, string | undefined>; entry: string };

export const BATCH_JSON = "davka.json";
export const BATCH_TXT = "davka.txt";

/** skripty: soubory v pořadí zadání, složka = její `*.txt` podle názvu */
export function batchScripts(items: readonly string[], cwd: string): string[] {
  const out: string[] = [];
  for (const it of items) {
    const p = path.resolve(cwd, it);
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) {
      const inDir = fs.readdirSync(p).filter((f) => /\.txt$/i.test(f)).sort((a, b) => a.localeCompare(b, "cs", { numeric: true }));
      if (!inDir.length) throw new Error(tr("ve složce {0} není žádný skript *.txt", it));
      out.push(...inDir.map((f) => path.join(p, f)));
    } else if (!fs.existsSync(p)) throw new Error(tr("skript „{0}“ neexistuje", it));
    else out.push(p);
  }
  return [...new Set(out)];
}

/** složka výstupů položky: název skriptu, při shodě s pořadím */
export function itemDirs(scripts: readonly string[]): string[] {
  const used = new Set<string>();
  return scripts.map((s) => {
    const base = path.basename(s).replace(/\.[^.]+$/, "") || "skript";
    let n = base;
    for (let k = 2; used.has(n.toLowerCase()); k++) n = `${base}-${k}`;
    used.add(n.toLowerCase());
    return n;
  });
}

const EXIT: Record<number, () => string> = {
  3: () => tr("chyba použití nebo souboru"),
  4: () => tr("pád výpočtu"),
  5: () => tr("časový limit – zvyšte --timeout"),
  6: () => tr("limit paměti – zvyšte --max-mem"),
  130: () => tr("přerušeno"),
  137: () => tr("proces ukončil systém (kód 137) – nejspíš nedostatek paměti; ostatní položky pokračují, tuto pusťte samostatně nebo s nižším --max-mem"),
};
export function statusOf(code: number, r: Pick<RunReport, "counts"> | null): BatchStatus {
  if (!r || code > 2) return "dead";
  if (code !== 0 || r.counts.errors) return "error";
  return r.counts.warnings ? "warn" : "ok";
}
const WORD: Record<BatchStatus, () => string> = { ok: () => tr("hotovo"), warn: () => tr("hotovo s ⚠"), error: () => tr("NEHOTOVO"), dead: () => tr("SPADLO") };

/** čitelný soupis dávky */
export function batchText(items: readonly BatchItem[], total: number): string {
  const n = (s: BatchStatus) => items.filter((x) => x.status === s).length;
  const out = [tr("Dávka: {0}/{1} položek · hotovo {2} · s varováním {3} · nehotovo {4} · spadlo {5}", items.length, total, n("ok"), n("warn"), n("error"), n("dead")), ""];
  items.forEach((x, i) => {
    out.push(`${i + 1}. ${x.script} – ${WORD[x.status]()}${x.kept ? ` ${tr("(z minulé dávky, beze změny)")}` : ""} · ${tr("kód")} ${x.code} · ${(x.ms / 1000).toFixed(1)} s · ${x.dir}`);
    if (x.note) out.push(`   ${x.note}`);
    if (x.files.length) out.push(`   ${tr("soubory")}: ${x.files.join(", ")}`);
    for (const o of x.open.slice(0, 8)) out.push(`   ${o}`);
    if (x.open.length > 8) out.push(`   ${tr("… a dalších {0}", x.open.length - 8)}`);
    if (x.reports.length) out.push(`   ${tr("hlášení")}: ${x.reports.join(", ")}`);
  });
  out.push("", tr("Soupis není schválení výroby: každý dokument se předává a schvaluje zvlášť."));
  return out.join("\n");
}

const sha = (f: string) => createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** ID hlášení položky: z výpisu běhu a z fronty složky */
function reportIds(dir: string, text: string): string[] {
  let q = "";
  try {
    q = (JSON.stringify(JSON.parse(fs.readFileSync(path.join(dir, "mncad-reports.json"), "utf8"))).match(/"p_request_id":"[^"]+"/g) ?? []).join(" ");
  } catch (bug0) {
    noteBug(bug0, "batch.reportIds");
    /* bez fronty */
  }
  return [...new Set(`${text} ${q}`.match(UUID) ?? [])];
}

/** jeden běh `mncad run` v samostatném procesu */
function runChild(io: BatchIo, argv: string[]): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    const entry = io.entry.startsWith("file:") ? fileURLToPath(io.entry) : io.entry;
    const c = spawn(process.execPath, [entry, "run", ...argv], { cwd: io.cwd, env: io.env as NodeJS.ProcessEnv, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    c.stdout.setEncoding("utf8").on("data", (d: string) => (out += d));
    c.stderr.setEncoding("utf8").on("data", (d: string) => (err = (err + d).slice(-20_000)));
    c.on("error", (e) => resolve({ code: 4, out, err: `${err}\n${e.message}` }));
    c.on("close", (code, sig) => resolve({ code: code ?? (sig === "SIGKILL" ? 137 : sig === "SIGINT" ? 130 : 143), out, err }));
  });
}
const parse = (s: string): RunReport | null => {
  try {
    return JSON.parse(s.trim().split("\n").at(-1) ?? "") as RunReport;
  } catch (bug0) {
    noteBug(bug0, "batch.parse");
    return null;
  }
};

export async function cmdBatch(a: BatchArgs, io: BatchIo, run: typeof runChild = runChild): Promise<number> {
  let scripts: string[];
  try {
    scripts = batchScripts(a.items, io.cwd);
  } catch (e) {
    io.stderr(`mncad: ${(e as Error).message}`);
    return 3;
  }
  const outDir = path.resolve(io.cwd, a.out);
  fs.mkdirSync(outDir, { recursive: true });
  let before: BatchItem[] = [];
  try {
    if (a.cont) before = (JSON.parse(fs.readFileSync(path.join(outDir, BATCH_JSON), "utf8")) as { items: BatchItem[] }).items;
  } catch (bug0) {
    noteBug(bug0, "batch.cmdBatch");
    /* první dávka – počítá se vše */
  }
  const dirs = itemDirs(scripts);
  const done: BatchItem[] = [];
  const save = () => {
    fs.writeFileSync(path.join(outDir, `${BATCH_JSON}.tmp`), JSON.stringify({ v: 1, total: scripts.length, items: done }, null, 1));
    fs.renameSync(path.join(outDir, `${BATCH_JSON}.tmp`), path.join(outDir, BATCH_JSON));
    fs.writeFileSync(path.join(outDir, BATCH_TXT), `${batchText(done, scripts.length)}\n`);
  };
  for (const [i, script] of scripts.entries()) {
    const rel = path.relative(io.cwd, script) || script;
    const dir = dirs[i];
    const h = sha(script);
    const old = before.find((x) => x.dir === dir && x.script === rel);
    if (old && old.sha === h && (old.status === "ok" || old.status === "warn")) {
      done.push({ ...old, kept: true });
      save();
      io.stderr(tr("{0}/{1} {2}: hotové z minulé dávky", i + 1, scripts.length, rel));
      continue;
    }
    io.stderr(`${i + 1}/${scripts.length} ${rel} …`);
    const itemOut = path.join(outDir, dir);
    const base = [script, "--out", itemOut, "--json", "--lang", a.lang, ...a.pass];
    const t0 = Date.now();
    const canContinue = a.cont && fs.existsSync(path.join(itemOut, CONTINUE_FILE));
    let r = await run(io, canContinue ? [...base, "--continue"] : base);
    // změněný řádek před chybou: pokračovat nejde, položka se spočítá celá
    if (canContinue && r.code === 3) r = await run(io, base);
    const rep = parse(r.out);
    const problems = rep?.entries.filter((e) => e.level === "error" || e.level === "warn") ?? [];
    const cont = /^→ .*--continue.*$/m.exec(r.err)?.[0];
    const item: BatchItem = {
      script: rel,
      sha: h,
      dir,
      status: statusOf(r.code, rep),
      code: r.code,
      ms: Date.now() - t0,
      files: rep?.files.map((f) => f.name) ?? [],
      open: [...problems].sort((x, y) => Number(y.level === "error") - Number(x.level === "error")).map((e) => `${e.level === "error" ? "✗" : "⚠"} ${e.line ? `${tr("řádek")} ${e.line}: ` : ""}${e.text.split("\n")[0].slice(0, 220)}${e.code ? ` [${e.code}]` : ""}`),
      reports: reportIds(itemOut, `${rep?.autoReport?.lines.join(" ") ?? ""} ${r.err}`),
    };
    const why = EXIT[r.code]?.() ?? (rep ? undefined : tr("běh skončil bez protokolu: {0}", r.err.trim().split("\n").at(-1) ?? ""));
    if (why || cont) item.note = [why, cont ? tr("po opravě řádku: mncad davka … --continue (hotové položky se přeskočí)") : ""].filter(Boolean).join(" · ");
    done.push(item);
    save();
    io.stderr(`  ${WORD[item.status]()} · ${(item.ms / 1000).toFixed(1)} s`);
  }
  io.stdout(a.json ? JSON.stringify({ v: 1, total: scripts.length, items: done }) : batchText(done, scripts.length));
  return done.some((x) => x.status === "dead") ? 4 : done.some((x) => x.status === "error") ? 1 : 0;
}
