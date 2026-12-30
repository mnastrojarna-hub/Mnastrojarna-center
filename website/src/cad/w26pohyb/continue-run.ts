/**
 * Vlna 26 N20-06: pokračování běhu od chyby. Dávka spadla na řádku 15 → člověk / agent řádek opraví a pokračuje: řádky 1–14 se
 * znovu neprovedou (kolize, výkresy ani exporty z nich), stav před řádkem 15 se vezme z minulého běhu.
 *
 * Během běhu se po dokončených operacích drží kontrolní body (stav dokumentu + řádek, od kterého jde pokračovat). Po běhu s ✗
 * (nebo STOP) se vybere poslední bod před prvním chybným řádkem, ze kterého jde zbytek skriptu přečíst stejně jako v celku
 * (řádek uprostřed bloku skici pokračování neumí → vezme se bod před blokem). Pokračovat jde jen s nezměněnými řádky před bodem.
 * Přeskočené řádky se v textu nahradí poznámkou „#“ – čísla řádků v hláškách zůstanou.
 */
import { parseAgentText, type AgentOp } from "../agent";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { Entry } from "../engine/protocol-types";
import { quiet } from "../w28hlaseni/quiet";

/** rozpracovaný dokument po operaci; `hold` = rozdělaný stav, který dokument nenese (aktivní těleso, díl upravovaný v sestavě) */
export type RunCursor = { doc: CadDoc; tab: string | null; hold?: boolean };
/** `line` = poslední dokončená operace, `next` = řádek, od kterého se pokračuje */
export type RunPoint<S> = { line: number; next: number; state: S };

const linesOf = (text: string) => text.split(/\r?\n/);
const keepLines = (ops: readonly AgentOp[]) => new Set(ops.filter((o) => o.k === "strict").map((o) => o.line));

/** text se stejnými čísly řádků, ve kterém se řádky před `next` neprovedou (řádky `přísně` platí dál) */
export function continuedText(text: string, next: number): string {
  const keep = keepLines(parseAgentText(text).ops);
  return linesOf(text)
    .map((l, i) => (i + 1 < next && !keep.has(i + 1) ? "#" : l)) // prázdné řádky na začátku by rozbor ořízl a čísla řádků posunul
    .join("\n");
}

/** zbytek od `next` se čte stejně sám i v celku (hranice není uvnitř bloku) */
function splits(text: string, next: number): boolean {
  const sig = (t: string) => {
    const p = parseAgentText(t);
    return JSON.stringify([p.ops.filter((o) => o.line >= next && o.k !== "strict").map((o) => [o.line, o.k]), p.errors.filter((e) => e.line >= next).map((e) => e.line)]);
  };
  return sig(text) === sig(continuedText(text, next));
}

/** řádek první ✗ (nebo řádek, na kterém přísný běh zastavil) */
export function firstErrorLine(entries: readonly Pick<Entry, "level" | "line">[], stopped?: { line: number | null } | null): number | null {
  const ls = entries.flatMap((e) => (e.level === "error" && e.line ? [e.line] : []));
  if (stopped?.line) ls.push(stopped.line);
  return ls.length ? Math.min(...ls) : null;
}

/** první řádek před `prefix.length + 1`, který se od minula změnil (null = beze změny) */
export function changedLine(prefix: readonly string[], text: string): number | null {
  const now = linesOf(text);
  const i = prefix.findIndex((l, k) => l.trimEnd() !== (now[k] ?? "").trimEnd());
  return i < 0 ? null : i + 1;
}
export const prefixOf = (text: string, next: number): string[] => linesOf(text).slice(0, next - 1);

/** snímky smí stát nejvýš desetinu času běhu (prvních 0,5 s bez omezení) */
const FREE_MS = 500;
const SHARE = 0.1;
const MAX_POINTS = 60;
/** kolik paměti smí body držet: snímek turbíny s 1 411 kusy má 17 MB a padesát jich drželo 283 MB po celý běh (VE28-13) */
const MAX_BYTES = 64 * 1048576;
const bytesOf = (s: unknown): number => (s instanceof Uint8Array ? s.byteLength : 0);

export class RunPoints<S> {
  private points: { line: number; next: number; state: S | Promise<S | null>; bytes?: number }[] = [];
  private readonly starts: number[];
  private readonly done: number[] = [];
  private spent = 0;
  private readonly t0: number;
  constructor(
    /** celý text skriptu (i u pokračování) */
    private readonly text: string,
    private readonly take: (cur: RunCursor, done: readonly number[]) => S | Promise<S | null>,
    start?: RunPoint<S>,
    private readonly now: () => number = () => performance.now(),
    private readonly maxBytes = MAX_BYTES,
  ) {
    const p = parseAgentText(text);
    this.starts = [...new Set([...p.ops.map((o) => o.line), ...p.errors.map((e) => e.line)])].sort((a, b) => a - b);
    this.t0 = now();
    if (start) {
      this.points.push(start);
      this.done.push(start.line);
    }
  }
  opEnd(line: number | null, cur?: RunCursor): void {
    if (line === null) return;
    this.done.push(line);
    if (!cur || cur.hold) return;
    const next = this.starts.find((l) => l > line);
    if (next === undefined) return;
    const t = this.now();
    if (this.spent > FREE_MS && this.spent > SHARE * (t - this.t0)) return;
    const state = this.take(cur, [...this.done]);
    const p: (typeof this.points)[number] = { line, next, state: state instanceof Promise ? state.catch((bug0) => quiet(bug0, "continue-run.state", null)) : state };
    this.points.push(p);
    if (p.state instanceof Promise) void p.state.then((s) => this.measure(p, s));
    else this.measure(p, p.state);
    if (this.points.length > MAX_POINTS) this.points = this.points.filter((_, i, a) => i % 2 === 0 || i > a.length - 10);
    this.spent += this.now() - t;
  }
  /** nad limit paměti prořídne starší body; poslední dva zůstanou – od nich se pokračuje nejčastěji */
  private measure(p: (typeof this.points)[number], s: S | null): void {
    p.bytes = bytesOf(s);
    const total = () => this.points.reduce((n, x) => n + (x.bytes ?? 0), 0);
    while (this.points.length > 2 && total() > this.maxBytes) this.points = this.points.filter((_, i, a) => (i % 2 === 0 && a.length > 3) || i > a.length - 3);
  }
  /** bod, od kterého jde po běhu pokračovat (null = běh prošel, nebo chyba na prvním řádku) */
  async finish(errorLine: number | null): Promise<RunPoint<S> | null> {
    if (errorLine === null) return null;
    for (const p of [...this.points].reverse()) {
      if (p.next > errorLine || !splits(this.text, p.next)) continue;
      const state = await p.state;
      if (state !== null) return { line: p.line, next: p.next, state };
    }
    return null;
  }
}

export const changedText = (line: number, next: number): string => tr("řádek {0} se od minulého běhu změnil – pokračovat jde jen beze změny řádků 1–{1}; spusťte celý skript znovu", line, next - 1);

/* ---------- aplikace: bod posledního běhu konzole / window.mcad.run ---------- */
export type BrowserState = { doc: CadDoc; tab: string | null };
type Held = RunPoint<BrowserState> & { runId: string; prefix: string[]; errorLine: number };
let held: Held | null = null;
const subs = new Set<() => void>();
export const browserPoint = {
  get: (): Held | null => held,
  set(h: Held | null): void {
    held = h;
    subs.forEach((f) => f());
  },
  subscribe(f: () => void): () => void {
    subs.add(f);
    return () => void subs.delete(f);
  },
};
export const browserPoints = (text: string, start?: RunPoint<BrowserState>) => new RunPoints<BrowserState>(text, (c) => ({ doc: structuredClone(c.doc), tab: c.tab }), start);

/** pokračování v aplikaci: text k provedení a stav; vyhodí srozumitelnou chybu, když pokračovat nejde */
export function takeBrowserPoint(text: string): { text: string; point: RunPoint<BrowserState> } {
  const h = held;
  if (!h) throw new Error(tr("není odkud pokračovat – poslední běh neskončil chybou, nebo byla chyba na prvním řádku; spusťte celý skript"));
  const c = changedLine(h.prefix, text);
  if (c !== null) throw new Error(changedText(c, h.next));
  return { text: continuedText(text, h.next), point: { line: h.line, next: h.next, state: { doc: structuredClone(h.state.doc), tab: h.state.tab } } };
}
