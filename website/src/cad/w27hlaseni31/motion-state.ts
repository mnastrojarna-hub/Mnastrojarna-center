/**
 * Vlna 27: kde stojí dlouhý pohyb – hotové polohy, prokázané a neprokázané úseky. Průběžně se zapisuje do výstupní složky, takže po
 * pádu nebo ukončení běhu zůstane, co už se zjistilo; další běh to vypíše a pokračuje.
 */
import { tr } from "../i18n";
import type { RefineProgress } from "../motion-clearance";
import type { Journal } from "./journal";

type OpenPair = { a: string; b: string; n: number; t0: number; t1: number };
export type MotionState = { k: number; n: number; refine?: { k: number; n: number; refined: number; proven: number; unproven: number; contacts: number; pairs: OpenPair[] } };

const EVERY_MS = 5000;
const PAIRS = 40;
const KEY = "last";
const t3 = (t: number) => (Math.round(t * 1000) / 1000).toString().replace(".", ",");

/** neprokázané úseky po dvojicích, nejvíc úseků první */
export function openPairs(open: RefineProgress["open"], name: (id: string) => string): OpenPair[] {
  const by = new Map<string, OpenPair>();
  for (const x of open) {
    const k = `${x.a}|${x.b}`;
    const p = by.get(k);
    if (!p) by.set(k, { a: name(x.a), b: name(x.b), n: 1, t0: x.t0, t1: x.t1 });
    else [p.n, p.t0, p.t1] = [p.n + 1, Math.min(p.t0, x.t0), Math.max(p.t1, x.t1)];
  }
  return [...by.values()].sort((x, y) => y.n - x.n).slice(0, PAIRS);
}

export const refineName = (p: Pick<RefineProgress, "refined" | "unproven">): string => tr("kontrola mezi polohami: {0} mezipoloh, neprokázaných úseků {1}", p.refined, p.unproven);

export function motionStateText(s: MotionState): string {
  const r = s.refine;
  const head = tr("polohy {0} z {1}", s.k + 1, s.n + 1);
  if (!r) return head;
  const pairs = r.pairs.slice(0, 5).map((p) => `${p.a} × ${p.b}: ${p.n} (t ${t3(p.t0)}–${t3(p.t1)} s)`);
  return `${head}; ${tr("kontrola mezi polohami po polohu {0} z {1}: prokázáno {2} úseků, neprokázáno {3}, kolizí mezi polohami {4}", r.k, r.n, r.proven, r.unproven, r.contacts)}${pairs.length ? ` – ${pairs.join("; ")}${r.pairs.length > 5 ? " …" : ""}` : ""}`;
}

export class MotionLog {
  private at = 0;
  private now: MotionState | null = null;
  private last: RefineProgress | null = null;
  constructor(
    private readonly journal: Journal | null,
    private readonly name: (id: string) => string,
  ) {}
  /** stav přerušeného výpočtu z minulého běhu */
  before(): MotionState | null {
    return this.journal?.load<MotionState | null>("m:")[KEY] ?? null;
  }
  step(k: number, n: number, now: number): void {
    // další studie začíná znovu
    this.last = null;
    this.now = { k, n };
    this.write(now);
  }
  refine(p: RefineProgress, now: number): void {
    this.now ??= { k: p.n, n: p.n };
    this.last = p;
    this.write(now);
  }
  /** poslední známý stav (i pro hlášku po pádu) */
  state(): MotionState | null {
    if (!this.now) return null;
    const { open, ms: _m, maxMs: _x, ...r } = this.last ?? { open: [], ms: 0, maxMs: 0 };
    return { ...this.now, ...(this.last ? { refine: { ...(r as Omit<RefineProgress, "open" | "ms" | "maxMs">), pairs: openPairs(open, this.name) } } : {}) };
  }
  private write(now: number): void {
    if (now - this.at < EVERY_MS) return;
    this.at = now;
    this.journal?.add("m:", { [KEY]: this.state() });
  }
  /** výpočet doběhl – není co připomínat; po pádu (`crashed`) stav zůstane */
  end(crashed = false): void {
    if (this.now) this.journal?.add("m:", { [KEY]: crashed ? this.state() : null });
    this.journal?.flush();
    if (!crashed) [this.now, this.last] = [null, null];
  }
}
