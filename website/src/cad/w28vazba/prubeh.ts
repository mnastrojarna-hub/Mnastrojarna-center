/**
 * ZV28-03: jeden průběh pro okno, text, CLI i oba pluginy – co se počítá, kolik je hotovo, kolik zbývá a jestli čekat.
 *
 * Odhad je jen z naměřeného postupu: kolik dílů práce přibylo za jak dlouho. Dokud měření nestačí, nebo krok trvá výrazně déle
 * než ty předchozí, je zbývající čas `null` = „neznámo“. Procenta patří právě běžící operaci, ne celému skriptu – kolik času
 * vezmou další řádky, nikdo předem neví.
 */
import { tr } from "../i18n";

/** hlášení průběhu: krok `index` (od nuly) z `total`; `name: "%"` = index jsou procenta */
export type WorkStep = { op: string; index?: number; total?: number; name?: string; phase?: string };
export type WorkState = {
  op: string;
  /** co se právě dělá – věta pro člověka */
  what: string;
  /** hotový podíl operace [%]; null = operace ho nehlásí */
  pct: number | null;
  /** běží [s], zbývá [s] (null = neznámo), od posledního posunu [s] */
  elapsed: number;
  left: number | null;
  since: number;
  /** yes = stačí počkat · later = zeptat se za `ask` s a mezitím dělat něco jiného · unsure = dlouho bez posunu */
  wait: "yes" | "later" | "unsure";
  ask: number;
  /** řádek skriptu a kolik jich je */
  line?: number;
  lines?: number;
};

/** nejméně naměřených posunů a času, než se odhad vysloví */
const MIN_STEPS = 3;
const MIN_MS = 2000;
/** odhad je z posledních posunů – začátek práce bývá jinak rychlý než zbytek */
const KEEP = 24;
/** bez posunu déle než tolik: výpočet možná stojí */
const QUIET_MS = 60_000;
/** do kolika sekund se vyplatí počkat na místě */
const WAIT_S = 60;

export class WorkMeter {
  private op = "";
  private sub = "";
  private at = 0;
  private total = 0;
  private movedAt = 0;
  private what = "";
  private marks: { t: number; done: number }[] = [];
  private active = false;

  /** začátek operace; `at` = kdy opravdu začala */
  start(op: string, now: number, what = op): void {
    Object.assign(this, { op, at: now, movedAt: now, what, sub: "", total: 0, marks: [], active: true });
  }
  end(): void {
    this.active = false;
  }
  get running(): boolean {
    return this.active;
  }

  step(e: WorkStep, now: number, what?: string): void {
    if (!this.active) this.start(e.op, now);
    // dvojice jedné polohy pohybu nepřepíšou, kolikátá poloha se počítá (jako watchdog.ts trackProgress)
    if (this.sub === "asm:motion" && /^(?:interference|clearance|clashDetail|process|build)$/.test(e.op)) return void (this.movedAt = now);
    if (what) this.what = what;
    const total = e.phase ? 0 : (e.total ?? 0);
    const done = Math.max(0, Math.min(e.index ?? 0, total));
    const last = this.marks.at(-1);
    // nový úsek práce (jiný celek, jiná fáze) se měří od začátku; opakované hlášení stejného místa není posun
    if (e.op !== this.sub || total !== this.total || (last && done < last.done)) Object.assign(this, { marks: [], total, sub: e.op });
    else if (last && done === last.done) return;
    this.movedAt = now;
    if (total > 0) this.marks = [...this.marks, { t: now, done }].slice(-KEEP);
  }

  state(now: number): WorkState | null {
    if (!this.active) return null;
    const last = this.marks.at(-1);
    const pct = last && this.total ? Math.min(99, Math.floor((last.done / this.total) * 100)) : null;
    const left = this.left(now);
    const since = now - Math.max(this.movedAt, this.at);
    const wait = since > QUIET_MS && left === null ? "unsure" : left !== null && left <= WAIT_S ? "yes" : left === null && now - this.at < WAIT_S * 1000 ? "yes" : "later";
    const s = (ms: number) => Math.max(0, Math.round(ms / 1000));
    return { op: this.op, what: this.what, pct, elapsed: s(now - this.at), left, since: s(since), wait, ask: Math.max(5, Math.min(left ?? 30, 300)) };
  }

  /** zbývající čas [s] z posledních posunů; null = neznámo */
  private left(now: number): number | null {
    const [first, last] = [this.marks[0], this.marks.at(-1)];
    if (!first || !last || this.marks.length <= MIN_STEPS || last.t - first.t < MIN_MS) return null;
    const per = (last.t - first.t) / (last.done - first.done);
    const quiet = now - last.t;
    // rozdělaný krok trvá mnohem déle než naměřené – na čem by se odhad zakládal, už neplatí
    const slowest = Math.max(...this.marks.slice(1).map((m, i) => m.t - this.marks[i].t));
    if (quiet > Math.max(5000, 3 * slowest)) return null;
    return Math.max(1, Math.round((per * (this.total - last.done) - quiet) / 1000));
  }
}

/** čas pro člověka: „45 s“, „6 min“, „1 h 20 min“ */
export function timeText(s: number): string {
  if (s < 90) return tr("{0} s", Math.round(s));
  const m = Math.round(s / 60);
  return m < 60 ? tr("{0} min", m) : tr("{0} h {1} min", Math.floor(m / 60), m % 60);
}

/** věta: „Kontrola kolizí: 62 % · běží 34 s · zbývá asi 40 s – počkej.“ */
export function workText(w: WorkState): string {
  const where = w.lines ? `${tr("řádek {0} z {1}", w.line ?? 0, w.lines)} · ` : "";
  const parts = [w.pct === null ? "" : `${w.pct} %`, tr("běží {0}", timeText(w.elapsed)), w.left === null ? tr("kolik zbývá: neznámo") : tr("zbývá asi {0}", timeText(w.left))].filter(Boolean).join(" · ");
  return `${where}${w.what}: ${parts} – ${adviceText(w)}`;
}
/** čekat, nebo ne */
export function adviceText(w: WorkState): string {
  if (w.wait === "unsure") return tr("už {0} se neohlásil žádný posun; jeden krok může být dlouhý, zeptej se za {1}, a když se nic nezmění, výpočet zruš a zadání zmenši", timeText(w.since), timeText(w.ask));
  if (w.wait === "yes") return tr("počkej");
  return tr("čekat nemusíš, zeptej se za {0}", timeText(w.ask));
}

/** průběh z cizích rukou (slot odkazu může přepsat kdokoli s odkazem) – neplatný = null */
export function checkWork(v: unknown): WorkState | null {
  const o = v as Partial<WorkState> | null;
  if (!o || typeof o !== "object") return null;
  const n = (x: unknown, max: number) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(max, Math.round(x)) : null);
  const s = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").slice(0, max) : "");
  const [line, lines] = [n(o.line, 1e6), n(o.lines, 1e6)];
  return { op: s(o.op, 40), what: s(o.what, 120), pct: n(o.pct, 99), elapsed: n(o.elapsed, 1e6) ?? 0, left: n(o.left, 1e6), since: n(o.since, 1e6) ?? 0, wait: o.wait === "yes" || o.wait === "later" ? o.wait : "unsure", ask: Math.max(5, n(o.ask, 300) ?? 30), ...(line && lines ? { line, lines } : {}) };
}

/** strojový řádek; `?` = neznámo */
export function workLine(w: WorkState): string {
  const q = (v: number | null) => (v === null ? "?" : String(v));
  return `= progress state=running op=${w.op.replace(/\s+/g, "-")} pct=${q(w.pct)} elapsed=${w.elapsed} left=${q(w.left)} since=${w.since} wait=${w.wait} ask=${w.ask}${w.lines ? ` line=${w.line ?? 0}/${w.lines}` : ""}`;
}
/** strojová část odpovědi (JSON) – týž obsah jako řádek */
export const workJson = (w: WorkState): Record<string, unknown> => ({ op: w.op, doing: w.what, percent: w.pct, elapsed_s: w.elapsed, remaining_s: w.left, since_progress_s: w.since, wait: w.wait, ask_again_s: w.ask, ...(w.lines ? { line: w.line ?? 0, lines: w.lines } : {}) });
