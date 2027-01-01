/** Vlna 28, LT28-10 – co se dělo s řízením: síla válců proti závěsovému momentu, zpoždění, tlak okruhů, autopilot. */
import { num } from "../engine/kv";
import { tr } from "../i18n";
import { n3 } from "../w28potrubi/text";
import { C, P, type Flight, type Job } from "./job";
import { linearize } from "./modes";
import { damperGain, dutchWith, zeta } from "./pilot";
import { RAD } from "./plane";
import { AXES, capacity, letter, type Axis, type Rig } from "./rig";
import type { Trim } from "./trim";

export type AxisReport = { x: Axis; /** největší závěsový moment N·m */ moment: number; /** největší podíl síly válců (nebo pilota), který byl potřeba */ share: number; /** o kolik kormidlo nejvíc zaostalo za povelem rad */ lag: number; /** největší síla na řídidle N */ force: number; /** kdy bylo kormidlo přetížené s */ stall?: number };
export type RigReport = {
  axes: AxisReport[];
  /** tlak okruhů Pa */
  circuits: { min: number; end: number; fail?: number }[];
  damper?: { K: number; before: number; after: number };
  hold?: { h: number; psi?: number; bank?: number; V: number; ok: boolean };
  checks: { id: string; state: "ok" | "bad" | "warn"; text: string }[];
};
export const axisName = (x: Axis): string => ({ e: tr("výškovka"), a: tr("křidélka"), r: tr("směrovka") })[x];
const sec = (t: number): string => `${n3(t)} s`;
const wrap = (v: number): number => v - 2 * Math.PI * Math.round(v / (2 * Math.PI));

export function rigReport(j: Job, r: Rig, f: Flight, t: Trim | null): RigReport {
  const { rows, ts } = f.sim;
  const at = (k: string) => f.sim.slot(k);
  const checks: RigReport["checks"] = [];
  const ram = r.drive === "ram";
  const ip = ram ? r.circuits.map((_, i) => at(`${C}.p${letter(i)}`)) : [];
  const axes = AXES.map((x): AxisReport => {
    const [id, ic, im, iF] = [at(x), at(`${x}_p`), at(`${C}.M${x}`), at(`${C}.F${x}`)];
    const q: AxisReport = { x, moment: 0, share: 0, lag: 0, force: 0 };
    rows.forEach((row, k) => {
      const m = Math.abs(row[im]);
      const have = ram ? capacity(r, x, ip.map((i) => Math.max(0, row[i]))) : 0;
      q.moment = Math.max(q.moment, m);
      q.force = Math.max(q.force, Math.abs(row[iF]));
      q.lag = Math.max(q.lag, Math.abs(row[ic] - row[id]));
      const empty = ram && have < 0.1 * capacity(r, x);
      const share = ram ? (empty ? 0 : m / have) : Math.abs(row[iF]) / r.hand[x].force;
      if (!empty) q.share = Math.max(q.share, share);
      if (share > 0.98 && Math.abs(row[ic] - row[id]) > 0.2 * RAD) q.stall ??= ts[k];
    });
    return q;
  });
  const circuits = r.circuits.map((c, i) => ({ min: ram ? f.sim.min[ip[i]] : 0, end: ram ? f.sim.b.val[ip[i]] : 0, ...(c.fail !== undefined && c.fail < f.end ? { fail: c.fail } : {}) }));
  // ── ztráta okruhů
  const lost = circuits.flatMap((c, i) => (c.fail === undefined ? [] : [i]));
  const left = (x: Axis) => capacity(r, x, r.circuits.map((c, k) => (lost.includes(k) ? 0 : c.p))) / capacity(r, x);
  const dead = AXES.filter((x) => left(x) === 0);
  const names = lost.map(letter).join(", ");
  const when = sec(Math.max(0, ...lost.map((i) => r.circuits[i].fail!)));
  if (dead.length) checks.push({ id: "circuit", state: "bad", text: tr("po ztrátě tlaku (okruh {0}, {1}) zůstává bez pohonu {2}: kormidlo se natočí po proudu a na povel nereaguje", names, when, dead.map(axisName).join(", ")) });
  else if (lost.length) checks.push({ id: "circuit", state: "warn", text: tr("okruh {0} ztratil tlak v {1}, kormidlům zbývá {2} % síly", names, when, n3(100 * Math.min(...AXES.map(left)))) });
  for (const q of axes) {
    if (q.stall === undefined) continue;
    const what = axisName(q.x);
    checks.push({ id: `servo.${q.x}`, state: "bad", text: ram ? tr("{0}: válce neudrží povel v čase {1}, závěsový moment je {2} kN·m", what, sec(q.stall), n3(q.moment / 1000)) : tr("{0}: pilot neudrží povel v čase {1}, síla by přesáhla {2} N", what, sec(q.stall), n3(r.hand[q.x].force)) });
  }
  if (ram && !lost.length && axes.every((q) => q.stall === undefined)) checks.push({ id: "servo", state: "ok", text: tr("válce kormidel stačí, využity nejvýš na {0} %", n3(100 * Math.max(...axes.map((q) => q.share)))) });
  if (!ram && axes.every((q) => q.stall === undefined)) checks.push({ id: "hand", state: "ok", text: tr("síla na řídidlech nepřesáhne {0} N", n3(Math.max(...axes.map((q) => q.force)))) });
  for (const [i, c] of circuits.entries()) if (ram && c.fail === undefined && c.min < 0.7 * r.circuits[i].p) checks.push({ id: `pressure.${letter(i)}`, state: "warn", text: tr("tlak v okruhu {0} klesl na {1} bar, čerpadlo nestačí", letter(i), n3(c.min / 1e5)) });
  // ── tlumič a autopilot
  let damper: RigReport["damper"];
  if (r.damper && t) {
    const l = linearize(t);
    const K = damperGain(l);
    const [a, b] = [dutchWith(l, 0), dutchWith(l, K)];
    if (a && b) damper = { K, before: zeta(a), after: zeta(b) };
  }
  let hold: RigReport["hold"];
  if (r.pilot && t) {
    const end = (k: string) => f.sim.b.val[at(`${P}.${k}`)];
    const goal = (v: number | undefined, from: number) => (v === undefined || Number.isNaN(v) ? from : v);
    const turning = r.pilot.psi === undefined && Math.abs(t.bank) > 1e-9;
    const q: { h: number; V: number; psi?: number; bank?: number } = { h: end("h") - goal(r.pilot.h, t.tell.h), V: end("V") - goal(r.pilot.V, t.V), ...(turning ? { bank: end("phi") - t.bank } : { psi: wrap(end("psi") - goal(r.pilot.psi, t.tell.psi)) }) };
    const side = Math.abs(q.psi ?? q.bank ?? 0);
    const ok = Math.abs(q.h) < 10 && Math.abs(q.V) < 2 && side < 2 * RAD;
    hold = { ...q, ok };
    const miss = [Math.abs(q.h) >= 10 ? tr("výška o {0} m", n3(q.h)) : "", Math.abs(q.V) >= 2 ? tr("rychlost o {0} m/s", n3(q.V)) : "", side >= 2 * RAD ? (turning ? tr("náklon o {0}°", n3(side / RAD)) : tr("kurz o {0}°", n3((q.psi ?? 0) / RAD))) : ""].filter(Boolean);
    checks.push(ok ? { id: "pilot", state: "ok", text: turning ? tr("autopilot drží výšku, náklon a rychlost") : tr("autopilot drží výšku, kurz a rychlost") } : { id: "pilot", state: "bad", text: tr("autopilot za {0} nedržel zadané: {1}", sec(f.end), miss.join(", ")) });
  }
  return { axes, circuits, ...(damper ? { damper } : {}), ...(hold ? { hold } : {}), checks };
}
const sig = (v: number): number => (Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(6)));
export function rigKv(r: Rig, q: RigReport): [string, string | undefined][] {
  const ram = r.drive === "ram";
  const key = { e: "elevator", a: "aileron", r: "rudder" } as const;
  return [
    ["control", r.path.k], ["drive", ram ? "hydraulic" : "manual"],
    ["control.delay", r.path.k === "signal" ? num(1000 * r.path.delay, 2, "ms") : undefined], ["control.play", r.path.k === "cable" ? num(sig(r.path.play / RAD), 4, "deg") : undefined],
    ...q.axes.flatMap((x): [string, string | undefined][] => [
      [`${key[x.x]}.hinge`, num(sig(x.moment / 1000), 5, "kNm")], [`${key[x.x]}.capacity`, ram ? num(sig(capacity(r, x.x) / 1000), 5, "kNm") : undefined],
      [`${key[x.x]}.share`, num(sig(100 * x.share), 3, "%")], [`${key[x.x]}.lag`, num(sig(x.lag / RAD), 4, "deg")], [`${key[x.x]}.force`, ram ? undefined : num(sig(x.force), 3, "N")],
    ]),
    ...(ram ? q.circuits.flatMap((c, i): [string, string | undefined][] => [[`circuit${letter(i)}.min`, num(sig(Math.max(0, c.min) / 1e5), 3, "bar")], [`circuit${letter(i)}.end`, num(sig(Math.max(0, c.end) / 1e5), 3, "bar")], [`circuit${letter(i)}.fail`, num(c.fail, 3, "s")]]) : []),
    ["damper.gain", num(q.damper && sig(q.damper.K), 4, "s")], ["mode.dutch.zeta.damper", num(q.damper && sig(q.damper.after), 5)],
    ["pilot.h.err", num(q.hold && sig(q.hold.h), 3, "m")], ["pilot.V.err", num(q.hold && sig(q.hold.V), 3, "m/s")],
    ["pilot.heading.err", num(q.hold?.psi === undefined ? undefined : sig(q.hold.psi / RAD), 3, "deg")], ["pilot.bank.err", num(q.hold?.bank === undefined ? undefined : sig(q.hold.bank / RAD), 3, "deg")],
  ];
}
export function rigRows(r: Rig, q: RigReport): string[][] {
  const ram = r.drive === "ram";
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  // pod jednotkami N·m a tisícinou stupně je jen zaokrouhlení výpočtu
  const z = (v: number, lim: number) => n3(Math.abs(v) < lim ? 0 : v);
  return [
    [tr("Povel ke kormidlům"), r.path.k === "signal" ? tr("signál, zpoždění {0} ms", n3(1000 * r.path.delay)) : tr("táhla, vůle {0}°", n3(r.path.play / RAD))],
    ...q.axes.map((x) => [cap(axisName(x.x)), ram ? tr("moment {0} kN·m z {1} kN·m, zpoždění za povelem {2}°", z(x.moment / 1000, 1e-3), n3(capacity(r, x.x) / 1000), z(x.lag / RAD, 1e-3)) : tr("moment {0} N·m, síla na řídidle {1} N z {2} N", z(x.moment, 0.1), z(x.force, 0.1), n3(r.hand[x.x].force))]),
    ...(ram ? q.circuits.map((c, i) => [tr("Okruh {0}", letter(i)), c.fail === undefined ? tr("{0} bar, nejméně {1} bar", n3(r.circuits[i].p / 1e5), n3(Math.max(0, c.min) / 1e5)) : tr("{0} bar, ztráta tlaku v {1}", n3(r.circuits[i].p / 1e5), sec(c.fail))]) : []),
    ...(q.damper ? [[tr("Tlumič vybočení"), tr("poměrný útlum holandského kroku {0} místo {1}", n3(q.damper.after), n3(q.damper.before))]] : []),
    ...(q.hold ? [[tr("Autopilot na konci"), [tr("výška o {0} m", n3(Math.abs(q.hold.h) < 5e-3 ? 0 : q.hold.h)), tr("rychlost o {0} m/s", n3(Math.abs(q.hold.V) < 5e-3 ? 0 : q.hold.V)), q.hold.psi === undefined ? tr("náklon o {0}°", n3(Math.abs(q.hold.bank! / RAD) < 5e-3 ? 0 : q.hold.bank! / RAD)) : tr("kurz o {0}°", n3(Math.abs(q.hold.psi / RAD) < 5e-3 ? 0 : q.hold.psi / RAD))].join(", ")]] : []),
  ];
}
