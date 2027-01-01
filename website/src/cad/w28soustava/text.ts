/** Vlna 28, LT28-06 – výsledek soustavy: závěr, řádek pro stroj s jednotkami, tabulka, předpoklady a meze. Stejné v konzoli, CLI i okně. */
import { kv, num } from "../engine/kv";
import { tr } from "../i18n";
import { judge, states, trust } from "../w28pneu/text";
import { n3 } from "../w28potrubi/text";
import { describe, type SysResult, type Trace } from "./result";
import { say, shown } from "./units";

const sig = (v: number, size = 0): number => (Math.abs(v) < 1e-7 * size ? 0 : Number(v.toPrecision(6)));
const sec = (t: number): string => (t < 1 ? `${n3(1000 * t)} ms` : `${n3(t)} s`);
const joule = (v: number): string => (Math.abs(v) >= 1000 ? `${n3(v / 1000)} kJ` : `${n3(v)} J`);

const pct = (v: number): string => (v < 1e-5 ? tr("pod {0}", n3(0.001)) : n3(100 * v));

export function sysKv(r: SysResult): string {
  const val = (v: number | undefined, t: { dim: Trace["dim"] }, size = 0) => num(v === undefined ? undefined : sig(v, size) * shown(t.dim).k, 6, shown(t.dim).kv);
  return kv([
    ["time", num(r.sys.time, 6, "s")],
    ["elements", r.sys.els.length],
    ["states", r.states],
    ...r.traces.flatMap((t, i): [string, string | undefined][] => {
      const size = Math.max(Math.abs(t.max), Math.abs(t.min));
      const k = `y${i + 1}`;
      return [[k, t.name], [`${k}.end`, val(t.end, t, size)], [`${k}.min`, val(t.min, t, size)], [`${k}.max`, val(t.max, t, size)], [`${k}.tmax`, num(t.tmax, 6, "s")]];
    }),
    ...r.aims.flatMap((a, i): [string, string | undefined][] => {
      const k = `goal${i + 1}`;
      const size = Math.max(Math.abs(a.goal.to), a.band);
      return [[k, a.goal.s], [`${k}.to`, val(a.goal.to, a)], [`${k}.band`, val(a.band, a)], [`${k}.settle`, num(a.time, 6, "s")], [`${k}.over`, val(a.over, a, size)], [`${k}.error`, val(a.error, a, size)], [`${k}.ok`, a.ok ? "yes" : "no"]];
    }),
    ["energy.in", num(sig(r.balance.in, r.balance.loss + Math.abs(r.balance.stored)), 6, "J")],
    ["energy.loss", num(sig(r.balance.loss), 6, "J")],
    ["energy.stored", num(sig(r.balance.stored, Math.abs(r.balance.in) + r.balance.loss), 6, "J")],
    ["energy.miss", num(r.balance.err, 7)],
    ["num.error", num(r.error, 7)],
    ["loops", r.loops.length],
    ...trust(r.doubts),
    ["verdict", judge(r.checks, r.doubts).state],
    ["checks", states(r.checks)],
  ]);
}
export const sysHead = (): string[] => [tr("Veličina"), tr("Na konci"), tr("Nejmenší"), tr("Největší")];
export const sysRows = (r: SysResult): string[][] =>
  r.traces.map((t) => {
    const size = Math.max(Math.abs(t.max), Math.abs(t.min));
    return [t.name, say(t.end, t.dim, size), say(t.min, t.dim, size), `${say(t.max, t.dim, size)} (${sec(t.tmax)})`];
  });
export function sysFacts(r: SysResult): string[] {
  const b = r.balance;
  const list = (k: "in" | "loss") => b.rows.filter((q) => q.kind === k && Math.abs(q.J) > 0.005 * Math.max(b.in, b.loss)).sort((p, q) => q.J - p.J).slice(0, 4).map((q) => `${q.name} ${joule(q.J)}`).join(", ");
  return [
    tr("Energie: dodáno {0}{1}, ztráty {2}{3}, uloženo {4}; nesoulad {5} %", joule(b.in), list("in") && ` (${list("in")})`, joule(b.loss), list("loss") && ` (${list("loss")})`, joule(b.stored), pct(b.err)),
    tr("Přesnost výpočtu: hrubý a přesný běh se liší o {0} % rozsahu", pct(r.error)),
  ];
}
export const sysLimits = (): string =>
  tr("Meze výpočtu: každé těleso má jeden směr pohybu, suché tření je proti rámu, převody jsou tuhé. Ověřeno proti přesným řešením (hmota s pružinou, pohon s motorem, servo, PID, vzorkovaný regulátor), ne měřením vašeho stroje.");
export function sysLines(r: SysResult): string[] {
  const head = tr("Soustava: {0}; čas {1}, stavů {2}", describe(r.sys.els), sec(r.sys.time), r.states);
  return [
    judge(r.checks, r.doubts).text,
    head,
    ...sysRows(r).map((q) => `  ${q[0]}: ${tr("na konci {0}, nejméně {1}, nejvíc {2}", q[1], q[2], q[3])}`),
    ...sysFacts(r),
    ...r.notes.map((n) => `  ℹ ${n}`),
    sysLimits(),
  ];
}
