/**
 * Vlna 25 kolo 18 (stopa obejit, OB18-01/02/04/06/09/10): TRVALÁ SCHRÁNKA ZAKÁZKY mimo pracovní složku agenta.
 *
 * Průzkum kola 18 ukázal, že všechno, co MNCAD o zakázce věděl, leželo ve složce agenta (fronta `mncad-reports.json`,
 * záznam výstupů `.mncad-vystupy.json`) – agent bez háku (Codex) ho smazal nebo přepsal a nic se nenahlásilo. Schránka je
 * soubor `~/.mncad/jobs/<zakázka>.json` vedle klíče podpisu (`job-seal.ts`, domovská složka uživatele – sandbox Codexu do
 * ní nezapisuje, hák kitu zápis i čtení `~/.mncad` odmítá). Zapisuje do ní jen MNCAD:
 *
 *  - `outputs` – otisky SHA-256 výstupů zapsaných MNCADem během zakázky (autorita pro `předat` a `mncad end`: dopsaný
 *    otisk v záznamu ve složce už nestačí, OB18-02);
 *  - `reports` – kopie každého hlášení zařazeného do fronty složky s adresami, kam bylo doručeno, a počítadlo `n`
 *    (smazaná / vyprázdněná fronta se pozná a hlášení se odešlou ze schránky, OB18-04; vlastní adresa hlášení ze startu
 *    nic neschová – `mncad end` doručí na adresu člověka, OB18-01/06);
 *  - `runs` – rozběhnuté `mncad run` (PID, poslední řádek, ✗ a zádrhele průběžně) – tvrdě ukončený běh dohledá další
 *    volání (OB18-09);
 *  - `bypass` – počty odmítnutí háku podle pravidla a cíle (souhrn při `mncad end`, OB18-10).
 *
 * Index `~/.mncad/jobs/index.json` mapuje výstupní složku (realpath) → zakázku, takže schránka se najde i po smazání značky
 * a její zálohy. Hlášení ve schránce jsou už očištěná (stejný tvar jako fronta) – žádné cesty, názvy ani geometrie.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { CadIssueRequest } from "../issue-report";
import { sealKeyFile } from "../w25jobfix/job-seal";
import { withFileLock } from "../w25hlas16/file-lock";
import { noteBug } from "../w28hlaseni/quiet";

export type VaultItem = {
  id: string;
  fp: string;
  code: string;
  request: CadIssueRequest;
  /** adresy příjmu, které hlášení potvrdily */
  to: string[];
  at: string;
  /** odloženo (příjem trvale odmítl) – nepočítá se jako ztracené */
  dead?: true;
  /** jen pro `mncad end` (např. vlastní adresa hlášení ze startu) – ve frontě složky není */
  endOnly?: true;
};

export type VaultRun = { pid: number; /** vlna 26 (N22-13): běh už nahlásil hlídač – další volání jen vypíše jeho výsledky */ reported?: boolean; /** vlna 26 (N20-07): prostor procesů, ve kterém PID platí */ space?: string; started: string; at: string; line: number | null; op: string; errors: { code: string; line: number | null }[]; friction: { text: string; line: number | null }[]; out: string; /** kolo 19 (N19-04): nejvyšší RSS procesu (MB) */ rssMB?: number; /** vlna 26 (N22-13): začátek rozběhnuté operace (ISO), její poslední fáze a posun průběhu, poslední dokončený řádek a konec výpisu dokončených řádků (jen místně – do hlášení nejde) */ opAt?: string; phase?: string; item?: string; doneLine?: number | null; tail?: string[] };

export type Vault = {
  v: 1;
  job: string;
  out: string;
  started: string;
  ended?: string;
  /** MNCAD_REPORT_URL při startu (null = výchozí příjem) */
  ownUrl: string | null;
  outputs: Record<string, string>;
  reports: VaultItem[];
  /** počet hlášení, která kdy prošla frontou zakázky (nikdy neklesá) */
  n: number;
  runs: Record<string, VaultRun>;
  bypass: Record<string, number>;
};

const MAX_REPORTS = 400;

/** složka schránek: vedle klíče podpisu (ve vitestu dočasná složka procesu) */
export const vaultDir = (): string => path.join(path.dirname(sealKeyFile()), "jobs");
const safeJob = (job: string) => job.replace(/[^A-Za-z0-9-]+/g, "_").slice(0, 80) || "_";
export const vaultFile = (job: string): string => path.join(vaultDir(), `${safeJob(job)}.json`);
const indexFile = (): string => path.join(vaultDir(), "index.json");

const real = (p: string): string => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (bug0) {
    noteBug(bug0, "vault.readJson");
    return null;
  }
}

function writeJson(file: string, v: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(v) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file);
}

const sane = (v: Vault | null): Vault | null => (v && v.v === 1 && typeof v.job === "string" ? { ...v, outputs: v.outputs ?? {}, reports: Array.isArray(v.reports) ? v.reports : [], n: v.n ?? 0, runs: v.runs ?? {}, bypass: v.bypass ?? {} } : null);

export function readVault(job: string): Vault | null {
  return sane(readJson<Vault>(vaultFile(job)));
}

/** změna schránky pod zámkem; vrací nový stav (null = schránka neexistuje nebo zápis selhal) */
export function updateVault(job: string, fn: (v: Vault) => void): Vault | null {
  const file = vaultFile(job);
  try {
    if (!fs.existsSync(file)) return null;
    return withFileLock(file, () => {
      const v = sane(readJson<Vault>(file));
      if (!v) return null;
      fn(v);
      if (v.reports.length > MAX_REPORTS) {
        // nejdřív pryč doručená, nikdy nedoručená
        const done = v.reports.filter((r) => r.to.length || r.dead);
        const drop = new Set(done.slice(0, v.reports.length - MAX_REPORTS).map((r) => r.id));
        v.reports = v.reports.filter((r) => !drop.has(r.id));
      }
      writeJson(file, v);
      return v;
    });
  } catch (bug0) {
    noteBug(bug0, "vault.updateVault");
    return null;
  }
}

/** založí schránku zakázky (start); existující schránku téže zakázky jen doplní o složku */
export function initVault(o: { job: string; out: string; started: string; ownUrl: string | null; outputs?: Record<string, string> }): Vault | null {
  const file = vaultFile(o.job);
  try {
    return withFileLock(file, () => {
      const cur = sane(readJson<Vault>(file));
      const v: Vault = cur && !cur.ended ? { ...cur, out: real(o.out) } : { v: 1, job: o.job, out: real(o.out), started: o.started, ownUrl: o.ownUrl, outputs: {}, reports: [], n: 0, runs: {}, bypass: {} };
      for (const [sha, name] of Object.entries(o.outputs ?? {})) v.outputs[sha] = name;
      writeJson(file, v);
      withFileLock(indexFile(), () => {
        const idx = readJson<Record<string, string>>(indexFile()) ?? {};
        idx[real(o.out)] = o.job;
        writeJson(indexFile(), idx);
      });
      return v;
    });
  } catch (bug0) {
    noteBug(bug0, "vault.initVault");
    return null;
  }
}

/** běžící zakázka výstupní složky `dir` podle indexu (null = žádná / ukončená) */
export function jobForOut(dir: string | null | undefined): string | null {
  if (!dir) return null;
  const idx = readJson<Record<string, string>>(indexFile());
  if (!idx) return null;
  const job = idx[real(dir)];
  if (!job) return null;
  const v = readVault(job);
  return v && !v.ended ? job : null;
}

/** zakázka skončila (`mncad end`): značka v indexu pryč, schránka zůstává (nedoručená hlášení odejdou později) */
export function closeVault(job: string, at: string): void {
  const v = updateVault(job, (x) => {
    x.ended = at;
    x.runs = {};
  });
  try {
    withFileLock(indexFile(), () => {
      const idx = readJson<Record<string, string>>(indexFile()) ?? {};
      for (const k of Object.keys(idx)) if (idx[k] === job || (v && k === v.out)) delete idx[k];
      writeJson(indexFile(), idx);
    });
  } catch (bug0) {
    noteBug(bug0, "vault.closeVault");
    /* index je jen zkratka */
  }
}

/** schránky s nedoručenými hlášeními (pro `mncad report --flush`) */
export function pendingVaults(): Vault[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(vaultDir()).filter((n) => n.endsWith(".json") && n !== "index.json");
  } catch (bug0) {
    noteBug(bug0, "vault.pendingVaults");
    return [];
  }
  const out: Vault[] = [];
  for (const n of names.slice(0, 200)) {
    const v = sane(readJson<Vault>(path.join(vaultDir(), n)));
    if (v && v.reports.some((r) => !r.dead && !r.to.length)) out.push(v);
  }
  return out;
}

/** klíč otisku bez číslic (`fingerprint` čísla normalizuje na #): SHA-256 → písmena a–p */
export const fpKey = (s: string): string =>
  crypto
    .createHash("sha256")
    .update(s)
    .digest("hex")
    .slice(0, 20)
    .replace(/[0-9]/g, (d) => "ghijklmnop"[Number(d)]);
