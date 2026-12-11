/**
 * Hlídání stavby velkého dílu v GUI (vlna 25, kolo 2 – A06): průběh jádra (prvek k z n, fáze) se zapisuje do záznamu výpočtu
 * stavby (`computeRuns` – `window.mncad.computes()` ukáže aktivní prvek, fázi, revizi vstupu, čas a čas od posledního průběhu);
 * ukazatel výpočtu (compute-chip.tsx) z `buildWatch.state()` ukáže revizi a „bez průběhu N s“, když prvek dlouho nehlásí krok.
 * Pád jádra během stavby zanechá ZÁZNAM: u kterého prvku, v jaké fázi, nad jakou revizí a po jaké době – do poznámky výpočtu
 * a do automatického hlášení pádu (gui-auto-report-browser.ts `guiBuildFailed` si ho vezme `takeCrash`).
 * Zrušení vrací dokument na poslední postavenou revizi – řeší cad-app.tsx (`runBuild`), tady se jen zapíše fáze „zrušeno“.
 */
import { tr } from "@/cad/i18n";
import type { RunTracker } from "@/cad/engine/run-queue";
import { cad } from "@/cad/client";
import { computeRuns } from "./compute-runs";

/** průběh jádra (podmnožina `CadProgress` – kernel-client.ts) */
export type WatchProgress = { op: string; phase: string; index: number; total: number; name?: string; id?: string; type?: string };

export type BuildCrash = {
  runId: string;
  at: number;
  rev?: string;
  doc?: string;
  /** prvek, který se počítal (index od 1) */
  feature?: string;
  index?: number;
  total?: number;
  phase?: string;
  /** doba stavby do pádu */
  ms: number;
  /** od posledního průběhu do pádu */
  sinceProgressMs?: number;
  reason: string;
};

export type BuildWatchState = { runId: string; rev?: string; phase?: string; feature?: string; index?: number; total?: number; ms: number; sinceProgressMs: number };

export type BuildWatchDeps = {
  onProgress: (fn: (p: WatchProgress | null) => void) => () => void;
  onRestart: (fn: (reason: string, raw: string) => void) => () => void;
  tracker: RunTracker;
  now?: () => number;
};

/** text záznamu pádu (poznámka výpočtu i hlášení) */
export function crashText(c: BuildCrash): string {
  const at = c.feature !== undefined ? tr("u prvku {0}/{1} „{2}“", c.index ?? "?", c.total ?? "?", c.feature) : c.phase === "mesh" ? tr("při výpočtu sítě") : tr("před prvním prvkem");
  return tr("Pád jádra při stavbě {0} ({1}, revize {2}, po {3} s, poslední průběh před {4} s): {5}", at, c.phase ?? "start", c.rev ?? "?", (c.ms / 1000).toFixed(1), ((c.sinceProgressMs ?? c.ms) / 1000).toFixed(1), c.reason);
}

export function createBuildWatch(deps: BuildWatchDeps) {
  const now = deps.now ?? Date.now;
  type Cur = { runId: string; startedAt: number; lastAt: number; last: WatchProgress | null; phase?: string };
  let cur: Cur | null = null;
  let crash: BuildCrash | null = null;
  let subs: (() => void)[] | null = null;

  const progress = (p: WatchProgress | null) => {
    if (!cur || !p || p.op !== "build" || p.index < 0) return;
    cur.last = p;
    cur.lastAt = now();
    if (p.phase !== cur.phase) {
      cur.phase = p.phase;
      deps.tracker.phase(cur.runId, p.phase);
    }
    deps.tracker.progress(cur.runId, p.index, p.total, p.name);
  };
  const restart = (reason: string) => {
    if (!cur) return;
    const e = deps.tracker.get(cur.runId);
    const t = now();
    const l = cur.last;
    crash = {
      runId: cur.runId,
      at: t,
      ...(e?.inputRev ? { rev: e.inputRev.split("@").pop() } : {}),
      ...(e?.doc ? { doc: e.doc } : {}),
      ...(l && l.phase === "feature" ? { feature: l.name ?? l.id ?? "?", index: l.index + 1, total: l.total } : {}),
      ...(l ? { phase: l.phase } : {}),
      ms: t - cur.startedAt,
      ...(l ? { sinceProgressMs: t - cur.lastAt } : {}),
      reason,
    };
    deps.tracker.update(cur.runId, { result: { ok: false, note: crashText(crash) } });
  };

  return {
    /** stavba `runId` (záznam výpočtu) začala počítat */
    begin(runId: string): void {
      subs ??= [deps.onProgress(progress), deps.onRestart(restart)];
      const t = now();
      cur = { runId, startedAt: t, lastAt: t, last: null };
    },
    /** stavba skončila (jakkoli) */
    end(runId: string): void {
      if (cur?.runId === runId) cur = null;
    },
    /** běžící stavba pro ukazatel výpočtu (null = nic) */
    state(t = now()): BuildWatchState | null {
      if (!cur) return null;
      const e = deps.tracker.get(cur.runId);
      const l = cur.last;
      return {
        runId: cur.runId,
        ...(e?.inputRev ? { rev: e.inputRev.split("@").pop() } : {}),
        ...(cur.phase ? { phase: cur.phase } : {}),
        ...(l && l.phase === "feature" ? { feature: l.name ?? l.id ?? "?", index: l.index + 1, total: l.total } : {}),
        ms: t - cur.startedAt,
        sinceProgressMs: t - cur.lastAt,
      };
    },
    /** poslední záznam pádu (a smaže ho – hlásí se jednou) */
    takeCrash(): BuildCrash | null {
      const c = crash;
      crash = null;
      return c;
    },
    /** poslední záznam pádu bez smazání */
    lastCrash: (): BuildCrash | null => crash,
  };
}

export type BuildWatch = ReturnType<typeof createBuildWatch>;

let inst: BuildWatch | null = null;
/** hlídač staveb aplikace (napojený na jádro v prohlížeči; odběr průběhu až při první stavbě) */
export function buildWatch(): BuildWatch {
  return (inst ??= createBuildWatch({ onProgress: (fn) => cad.onProgress(fn), onRestart: (fn) => cad.onRestart(fn), tracker: computeRuns }));
}
/** hlídač, pokud už vznikl (hlášení pádu bez zakládání odběru) */
export const buildWatchNow = (): BuildWatch | null => inst;
