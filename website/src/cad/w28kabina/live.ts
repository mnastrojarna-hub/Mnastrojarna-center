/**
 * Vlna 28, LT28-11 – živý let: takty se odpočítávají podle hodin. Když počítač nestíhá, let se zpomalí a dluh se zahodí; program to
 * řekne číslem `rate` (1 = skutečný čas), místo aby přeskakoval nebo počítal nepřesně.
 */
import type { CadLang } from "../i18n";
import type { Drawn } from "../w28let/craft";
import type { FlightCmd } from "../w28let/parse";
import type { Event, Job } from "../w28let/job";
import type { LogInfo } from "../w28let/log";
import { arrange, Cockpit, DT, type Act, type Levers } from "./fly";

/** povel bez času: platí od nejbližšího taktu */
type Free<T> = T extends unknown ? Omit<T, "n"> : never;
export type Push = Free<Act>;
export type ToLive = { k: "start"; job: Job; lang: CadLang; /** povely zapsané předem v příkazu */ plan?: Act[]; /** nakreslený drak: letadlo se z něj složí až ve vlákně */ craft?: { need: NonNullable<FlightCmd["craft"]>; drawn: Drawn } } | { k: "act"; acts: Push[] } | { k: "pause"; on: boolean };
export type State = { t: number; rate: number; levers: Levers; ap: boolean; speed: boolean; goal: { h: number; psi: number; V: number }; end: { why: string; text: string } | null; refused: string | null };
export type FromLive =
  | { k: "ready"; plane: string; info?: LogInfo; cols: { key: string; unit: string }[] }
  | { k: "go"; rows: number[][]; acts: Act[]; events: Event[]; state: State; n: number }
  | { k: "error"; text: string; fix?: string };

const MS = DT * 1000;
/** nejdelší dluh ms, který se ještě dohání, a nejdelší výpočet v jednom kole */
const DEBT = 200;
const ROUND = 120;
const WINDOW = 2000;
export class Live {
  private last: number;
  private debt = 0;
  private sent = 0;
  private told = 0;
  private marks: [number, number][] = [];
  private waiting: Push[] = [];
  paused = false;
  private plan: Act[];
  constructor(readonly c: Cockpit, private clock: () => number, plan: readonly Act[] = []) {
    this.plan = arrange(plan);
    this.last = clock();
  }
  push(acts: readonly Push[]): void {
    for (const a of acts) {
      // v jednom taktu platí poslední povel téhož řídidla
      const same = (b: Push) => (a.k === "ap" || a.k === "off" ? b.k === "ap" || b.k === "off" : b.k === a.k);
      const was = this.waiting.find(same);
      this.waiting = this.waiting.filter((b) => !same(b));
      this.waiting.push(a.k === "ap" && was?.k === "ap" ? { ...was, ...a } : a);
    }
  }
  pause(on: boolean): void {
    this.paused = on;
    this.last = this.clock();
    this.debt = 0;
    this.marks = [];
  }
  /** jedno kolo: dožene hodiny, nejvýš ale po krátkou dobu */
  pump(): Extract<FromLive, { k: "go" }> | null {
    const { c } = this;
    const now = this.clock();
    if (this.paused || c.end) return null;
    this.debt = Math.min(DEBT, this.debt + now - this.last);
    this.last = now;
    let did = 0;
    while (this.debt >= MS && !c.end && (!did || this.clock() - now < ROUND)) {
      const due = this.plan.filter((a) => a.n <= c.n);
      if (due.length) this.plan = this.plan.slice(due.length);
      if (due.length || this.waiting.length) for (const a of arrange([...due, ...this.waiting].map((q) => ({ ...q, n: c.n }) as Act))) c.act(a);
      this.waiting = [];
      c.step();
      this.debt -= MS;
      did++;
    }
    if (!did) return null;
    this.marks.push([now, c.t]);
    while (this.marks.length > 2 && now - this.marks[0][0] > WINDOW) this.marks.shift();
    return this.news();
  }
  /** kolikrát skutečný čas let běží */
  get rate(): number {
    const [a, b] = [this.marks[0], this.marks[this.marks.length - 1]];
    return b && b[0] - a[0] > 400 ? Math.min(1, ((b[1] - a[1]) * 1000) / (b[0] - a[0])) : 1;
  }
  news(): Extract<FromLive, { k: "go" }> {
    const { c } = this;
    const rows = c.log.rows.slice(this.sent);
    const acts = c.acts.slice(this.told);
    this.sent = c.log.rows.length;
    this.told = c.acts.length;
    return { k: "go", rows, acts, events: c.log.events, n: c.n, state: { t: c.t, rate: this.rate, levers: { ...c.levers }, ap: !!c.hold, speed: c.speed, goal: { ...c.goal }, end: c.end && { why: c.end.why, text: c.end.text }, refused: c.refused.at(-1)?.text ?? null } };
  }
}
