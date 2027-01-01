/** Vlna 28, SI28-08 – společný tvar výsledku stroje: totéž jde do konzole, CLI i okna. */
import { kv, type KvPairs } from "../engine/kv";
import { tr } from "../i18n";
import type { Check } from "../w28potrubi/flow";
import { n3, verdictOf, watt, type Verdict } from "../w28potrubi/text";
import { states, trust } from "../w28pneu/text";
import type { Goal, GoalId } from "./parse";

export type Size = { width?: number; height?: number };
export type Mark = { id: string; state: Check["state"]; text: string };
export type Table = { title: string; head: string[]; rows: string[][] };
export type Report = {
  kv: string; lines: string[]; verdict: Verdict;
  rows: string[][]; /** po listu, po stupních, po výškách */ tables: Table[]; facts: string[]; notes: string[];
  chart?: (o?: Size) => string; picture?: (o?: Size) => string;
  /** hotové řádky pro jiné příkazy (soustava, let) */
  hand: { to: string; line: string }[];
};
export const pct = (v: number): string => `${n3(100 * v)} %`;
export const degs = (rad: number): string => `${(rad * 180 / Math.PI).toFixed(1).replace("-0.0", "0.0")}°`;
const sayGoal = (id: GoalId, v: number): string =>
  ({ thrust: () => `${n3(v)} N`, power: () => watt(v), eta: () => pct(v), ratio: () => n3(v), dp: () => `${n3(v)} Pa`, head: () => `${n3(v)} m`, sfc: () => `${n3(v * 1e6)} g/(kN·s)` })[id]();
const nameOf = (id: GoalId): string => ({ thrust: tr("tah"), power: tr("příkon"), eta: tr("účinnost"), ratio: tr("stlačení"), dp: tr("tlak"), head: tr("dopravní výška"), sfc: tr("spotřeba") })[id];
/** posouzení zadaných mezí */
export function against(goals: readonly Goal[], got: Partial<Record<GoalId, number>>): Mark[] {
  return goals.flatMap((g): Mark[] => {
    const v = got[g.id];
    if (v === undefined) return [{ id: "goal", state: "warn", text: tr("mez „{0}“ se u tohoto stroje neposuzuje", nameOf(g.id)) }];
    const low = g.min !== undefined && v < g.min;
    const high = g.max !== undefined && v > g.max;
    const lim = [g.min === undefined ? "" : tr("nejméně {0}", sayGoal(g.id, g.min)), g.max === undefined ? "" : tr("nejvýš {0}", sayGoal(g.id, g.max))].filter(Boolean).join(", ");
    return [{ id: "goal", state: low || high ? "bad" : "ok", text: tr("{0} {1}, požadavek {2}", nameOf(g.id), sayGoal(g.id, v), lim) }];
  });
}
export function report(o: { title: string; kv: KvPairs; marks: Mark[]; doubts: string[]; rows: string[][]; tables?: Table[]; facts?: string[]; notes: string[]; hand?: Report["hand"]; chart?: Report["chart"]; picture?: Report["picture"] }): Report {
  const doubt: Mark[] = o.doubts.length ? [{ id: "range", state: "warn", text: tr("mimo ověřený rozsah je výsledek jen orientační: {0}", o.doubts.join(", ")) }] : [];
  const verdict = verdictOf([...o.marks, ...doubt]);
  const tables = o.tables ?? [];
  const facts = o.facts ?? [];
  const hand = o.hand ?? [];
  return {
    verdict, tables, rows: o.rows, facts, notes: o.notes, hand, chart: o.chart, picture: o.picture,
    kv: kv([...o.kv, ["verdict", verdict.state], ["checks", states(o.marks as Check[])], ...trust(o.doubts)]),
    lines: [`${o.title}: ${verdict.text}`, ...o.rows.map((r) => `${r[0]}: ${r.slice(1).join(" ")}`), ...facts, ...tables.flatMap((t) => [`${t.title}: ${t.head.join(" | ")}`, ...t.rows.map((r) => r.join(" | "))]), ...hand.map((h) => `${h.to}: ${h.line}`), ...o.notes],
  };
}
/** zátěž hřídele pro soustavu: kvadratický moment tabulkou podle otáček (rad/s), proti smyslu otáčení */
export const loadLine = (om: number, torque: number): string => `Mz = tabulka R.v ${[0, 0.25, 0.5, 0.75, 1, 1.25].map((k) => `${Number((om * k).toPrecision(4))}:${Number((-torque * k * k).toPrecision(4)) + 0}`).join(" ")}; Z = moment R Mz`;
