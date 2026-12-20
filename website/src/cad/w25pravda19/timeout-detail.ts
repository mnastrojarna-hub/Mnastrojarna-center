/**
 * Kolo 19 (pravda), N19-05 a N19-22: co přesně běželo, když hlídač zasáhl, a jak pokračovat.
 *
 * - `stallDetail` doplní ✗ run.timeout / run.memory / run.cancelled o poslední operaci (řádek + op), čas strávený v ní,
 *   čas od posledního posunu průběhu a poslední použitelný soubor (relace po dokončeném řádku, jinak poslední zapsaný
 *   výstup). Dřív hláška říkala jen „časový limit 300 s vypršel“ – agent nevěděl, co zdržuje a z čeho pokračovat.
 * - `ProgressTicker` je stav `mncad run --progress`: každých 5 s řádek s fází, číslem prvku a časem od posledního posunu
 *   (dřív jen „L5 export:step … 42 s“ – stejné pro zaseknutý i postupující výpočet).
 * - `verifyRecovery` je postup obnovy po vypršení `mncad overit` (dřív overit --timeout vůbec neznal).
 */
import { tr } from "../i18n";
import type { OutFile } from "../engine/protocol-types";
import { phaseInfo, trackProgress } from "../cli/watchdog";

type Phase = { op: string; phase: string };
type Progress = { op: string; index?: number; total?: number; name?: string; mesh?: boolean };

/** výřez stavu hlídače, ze kterého se detail skládá (testovatelný bez vlákna) */
export type StallState = {
  inFlight: { line: number | null; op: string; at: number } | null;
  files: readonly Pick<OutFile, "name" | "check">[];
  /** čas posledního posunu průběhu (zpráva `progress` vlákna); bez ní čas začátku operace */
  progressAt?: number;
  phase?: Phase;
  progress?: Progress;
  snap?: { line: number };
};

export type StallData = { line: number | null; op: string | null; inOpSec: number | null; sinceProgressSec: number | null; lastFile: string | null };

const sec = (ms: number) => Math.max(0, Math.round(ms / 1000));
const loc = (l: number | null) => (l === null ? "L-" : `L${l}`);

/** poslední použitelný soubor: relace po posledním dokončeném řádku (z ní jde pokračovat `--resume`), jinak poslední zapsaný výstup */
export function lastUsableFile(s: Pick<StallState, "files" | "snap">, session: string): string | null {
  if (s.snap) return tr("{0} (relace po řádku {1})", session, s.snap.line);
  const f = [...s.files].reverse().find((x) => !x.check || x.check.ok);
  return f ? f.name : null;
}

/** detail zásahu hlídače: text za hlášku a data do `data` záznamu */
export function stallDetail(s: StallState, now: number, session: string): { text: string; data: StallData } {
  const f = s.inFlight;
  const inOp = f ? sec(now - f.at) : null;
  const since = f ? sec(now - Math.max(s.progressAt ?? f.at, f.at)) : null;
  const last = lastUsableFile(s, session);
  const parts: string[] = [];
  if (f) parts.push(tr("poslední operace {0} {1} běžela {2} s, od posledního posunu průběhu {3} s", loc(f.line), f.op, inOp ?? 0, since ?? 0));
  parts.push(last ? tr("poslední použitelný soubor: {0}", last) : tr("použitelný soubor zatím žádný"));
  return { text: ` – ${parts.join("; ")}`, data: { line: f?.line ?? null, op: f?.op ?? null, inOpSec: inOp, sinceProgressSec: since, lastFile: last } };
}

/** stav `mncad run --progress` pro řádek každých 5 s: operace, fáze, číslo prvku, čas v operaci a od posledního posunu */
export class ProgressTicker {
  inFlight: { line: number | null; op: string; at: number } | null = null;
  phase?: Phase;
  progress?: Progress;
  progressAt?: number;
  event(e: { t: string; line?: number | null; op?: string; at?: number; index?: number; total?: number; name?: string; phase?: string }, now: number): void {
    if (e.t === "op-start") {
      this.inFlight = { line: e.line ?? null, op: e.op ?? "", at: e.at ?? now };
      this.phase = undefined;
      this.progress = undefined;
      this.progressAt = undefined;
    } else if (e.t === "op-end") this.inFlight = null;
    else if (e.t === "progress" && e.op) {
      trackProgress(this, { op: e.op, index: e.index, total: e.total, name: e.name, phase: e.phase });
      this.progressAt = now;
    }
  }
  /** řádek po 5 s v operaci; null = žádná dlouhá operace */
  line(now: number, minMs = 5000): string | null {
    const f = this.inFlight;
    if (!f || now - f.at < minMs) return null;
    const where = phaseInfo(this);
    const since = sec(now - Math.max(this.progressAt ?? f.at, f.at));
    return tr("{0} {1} … {2} s{3}, od posledního posunu {4} s", loc(f.line), f.op, sec(now - f.at), where?.text ?? "", since);
  }
}

/** N19-22: postup obnovy po vypršení limitu `mncad overit` (kód 5 čas, 6 paměť) */
export function verifyRecovery(code: number, timeoutSec: number, maxMemMB: number, output: string, journal: string): string | null {
  if (code === 5)
    return tr("mncad overit: ověření nedoběhlo v limitu {0} s – výstup zůstává NEOVĚŘENO, nic nepředávej; zopakuj: mncad overit \"{1}\" \"{2}\" --timeout {3} (0 = bez limitu)", timeoutSec, output, journal, Math.max(600, timeoutSec * 2));
  if (code === 6)
    return tr("mncad overit: ověření překročilo limit paměti {0} MB – výstup zůstává NEOVĚŘENO, nic nepředávej; zopakuj: mncad overit \"{1}\" \"{2}\" --max-mem {3}", maxMemMB, output, journal, Math.max(4096, maxMemMB * 2));
  return null;
}
