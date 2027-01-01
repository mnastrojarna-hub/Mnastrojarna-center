/** Vlna 28, LT28-11 – příkaz `kabina` od povelů po údaje přístrojů: strojový řádek za každý čas odečtu, závěr, obrázek a záznam. */
import { kv, num } from "../engine/kv";
import { tr } from "../i18n";
import { n3, verdictOf, type Verdict } from "../w28potrubi/text";
import { trust } from "../w28pneu/text";
import type { FlightLog } from "../w28let/log";
import { RAD } from "../w28let/plane";
import { shown, signalName } from "../w28let/result";
import { replay, type Cockpit } from "./fly";
import { fix, GAUGES, panelSvg, type Ctx } from "./panel";
import type { CockpitCmd } from "./parse";
import { readingsAt, Tape, type Readings } from "./read";

export type CockpitDone = {
  /** strojové řádky: souhrn a pak jeden za každý čas odečtu */
  says: { kv: string; lines: string[] }[];
  verdict: Verdict; log: FlightLog; error: number; at: Readings[]; picture: () => string; run: Cockpit;
};
/** největší rozdíl dvou běhů se stejnými povely poměrně k rozsahu veličiny */
export function missOf(a: FlightLog, b: FlightLog): number {
  let worst = 0;
  const n = Math.min(a.rows.length, b.rows.length);
  for (const [k, least] of [["h", 1], ["V", 0.5], ["alpha", 0.2 * RAD], ["theta", 0.2 * RAD], ["phi", 0.2 * RAD], ["psi", 0.2 * RAD]] as const) {
    const i = a.cols.findIndex((c) => c.key === k);
    let [lo, hi, d] = [Infinity, -Infinity, 0];
    for (let r = 0; r < n; r++) {
      const v = a.rows[r][i];
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
      const e = v - b.rows[r][i];
      d = Math.max(d, Math.abs(k === "phi" || k === "psi" ? e - 2 * Math.PI * Math.round(e / (2 * Math.PI)) : e));
    }
    worst = Math.max(worst, d / Math.max(hi - lo, least));
  }
  return worst;
}
const sig = (v: number | undefined): number | undefined => (v === undefined ? undefined : Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(7)));
/** údaj s jednotkou; co přístroj neukazuje, je `?` */
const say = (v: number | undefined, d: number, u = ""): string => num(sig(v), d, u) ?? "?";
/** kurz těsně pod 360° se po zaokrouhlení píše 0°, jako na růžici */
const north = (v: number | undefined) => (v !== undefined && v / RAD > 359.9995 ? 0 : v);
const deg = (v: number | undefined, u = "deg") => say(v === undefined ? undefined : v / RAD, 3, u);

export function readingKv(r: Readings): string {
  return kv([
    ["case", "instruments"], ["t", say(r.t, 2, "s")],
    ["ias", say(r.ias, 3, "m/s")], ["mach", say(r.mach, 4)], ["alt", say(r.alt, 1, "m")], ["qnh", say(r.qnh / 100, 2, "hPa")], ["alt.std", say(r.std, 1, "m")], ["agl", say(r.agl, 1, "m")], ["vs", say(r.vs, 2, "m/s")],
    ["hdg", deg(north(r.hdg))], ["pitch", deg(r.pitch)], ["roll", deg(r.roll)], ["turn", deg(r.turn, "deg/s")], ["slip", deg(r.ball)],
    ["alpha", deg(r.alpha)], ["alpha.max", deg(r.amax)], ["nz", say(r.nz, 3, "g")],
    ...r.engines.flatMap((e, i): [string, string][] => [[`eng${i + 1}.power`, say(e.n === undefined ? undefined : 100 * e.n, 2, "%")], [`eng${i + 1}.thrust`, say(e.thrust === undefined ? undefined : e.thrust / 1000, 3, "kN")], ...(e.fan === undefined ? [[`eng${i + 1}.rpm`, "?"] as [string, string]] : ([[`eng${i + 1}.n1`, say(100 * e.fan, 2, "%")], [`eng${i + 1}.n2`, say(e.core === undefined ? undefined : 100 * e.core, 2, "%")]] as [string, string][]))]),
    ["fuel", say(r.fuel?.kg, 1, "kg")], ["fuel.flow", say(r.fuel?.flow, 5, "kg/s")], ["fuel.last", say(r.fuel?.last, 0, "s")],
    ...(r.circuits.length ? r.circuits.map((c, i): [string, string] => [`press.${"ABC"[i]}`, say(c.p === undefined ? undefined : c.p / 1e5, 2, "bar")]) : [["press", "?"] as [string, string]]),
    ["elevator", deg(r.surf.e.v)], ["aileron", deg(r.surf.a.v)], ["rudder", deg(r.surf.rud.v)], ["flaps", deg(r.surf.f.v)], ["spoilers", deg(r.surf.s.v)],
    ["gear", say(r.gear === undefined ? undefined : 100 * r.gear, 1, "%")], ["throttle", say(r.thr === undefined ? undefined : 100 * r.thr, 2, "%")], ["brake", say(r.brk === undefined ? undefined : 100 * r.brk, 1, "%")], ["trim", say(r.levers.trim === undefined ? undefined : 100 * r.levers.trim, 1, "%")],
    ["autopilot", !r.ap ? "?" : r.ap.on ? (r.ap.speed ? "on" : "on,throttle-hand") : "off"],
    ...(r.ap?.on ? ([["ap.alt", say(r.ap.h, 1, "m")], ["ap.hdg", deg(r.ap.psi)], ["ap.speed", r.ap.speed ? say(r.ap.V, 2, "m/s") : undefined]] as [string, string | undefined][]) : []),
    ["warn", r.warn.length ? r.warn.map((w) => w.id).join(",") : "none"], ["reliable", r.doubts.length ? "no" : "yes"],
  ]);
}
const eventText = (w: string): string => ({ liftoff: tr("odlepení"), touch: tr("dosednutí"), crash: tr("náraz do země"), dry: tr("palivo došlo") })[w] ?? w;

export function runCockpit(c: CockpitCmd, o: { ms?: number } = {}): CockpitDone {
  const run = replay(c.job, c.acts, c.time, o);
  // tytéž povely s desetkrát přísnějším krokem: rozdíl je odhad chyby výpočtu
  const tight = replay(c.job, c.acts, run.t, { ...o, tol: 1e-6 });
  const { log } = run;
  const error = missOf(tight.log, log);
  const tape = new Tape(log);
  const opts = { qnh: c.qnh, bounds: c.bounds };
  const at = c.at.filter((t) => t <= run.t + 1e-9).map((t) => readingsAt(tape, t, opts));
  const checks: { id: string; state: "ok" | "bad" | "warn"; text: string }[] = [];
  if (run.end && run.end.why !== "longest") checks.push({ id: run.end.why, state: "bad", text: run.end.text });
  const doubts = new Set<string>();
  let stall: number | undefined;
  const lost = new Map<string, { t: number; text: string }>();
  for (const row of log.rows) {
    const r = readingsAt(tape, row[0], opts);
    r.doubts.forEach((d) => doubts.add(d));
    for (const w of r.warn) {
      if (w.id === "stall") stall ??= r.t;
      else if (w.level === "warn" && !w.id.startsWith("bound.") && !lost.has(w.id)) lost.set(w.id, { t: r.t, text: w.text });
    }
  }
  if (stall !== undefined) checks.push({ id: "stall", state: "bad", text: tr("letadlo se přetáhlo v čase {0} s", n3(stall)) });
  for (const [id, w] of lost) checks.push({ id, state: "warn", text: `${w.text} (${n3(w.t)} s)` });
  for (const r of run.refused) checks.push({ id: "autopilot", state: "warn", text: `${r.text} (${n3(r.t)} s)` });
  for (const b of c.bounds) {
    const i = log.cols.findIndex((q) => q.key === b.key);
    const v = i < 0 ? [] : log.rows.map((r) => r[i]);
    const [lo, hi] = [Math.min(...v), Math.max(...v)];
    const name = signalName(b.key);
    if (!v.length) checks.push({ id: `bound.${b.key}`, state: "warn", text: `${name}: ${tr("bez údaje")}` });
    else if (b.max !== undefined && hi > b.max) checks.push({ id: `bound.${b.key}`, state: "bad", text: tr("{0}: {1}, nejvýš smí být {2}", name, shown(b.key, hi), shown(b.key, b.max)) });
    else if (b.min !== undefined && lo < b.min) checks.push({ id: `bound.${b.key}`, state: "bad", text: tr("{0}: {1}, nejméně smí být {2}", name, shown(b.key, lo), shown(b.key, b.min)) });
    else checks.push({ id: `bound.${b.key}`, state: "ok", text: tr("{0}: v mezích", name) });
  }
  if (error > 0.01) doubts.add(tr("hrubý a přesný výpočet se liší o {0} %", n3(100 * error)));
  const list = [...doubts];
  const verdict = verdictOf(list.length ? [...checks, { state: "warn", text: tr("mimo ověřený rozsah je výsledek jen orientační: {0}", list.join(", ")) }] : checks);
  const x: Ctx = { units: c.units, look: "light", ...(log.info ? { info: log.info } : {}), ...ctxBound(c) };
  const head = kv([
    ["case", "cockpit"], ["plane", c.job.plane.name], ["start", c.job.phase ? (c.job.phase.k === "land" ? "approach" : "runway") : "air"], ["time", num(run.t, 2, "s")], ["tick", "0.05s"], ["commands", c.acts.length],
    ...log.events.flatMap((e): [string, string | undefined][] => [[`${e.what}.t`, num(e.t, 2, "s")], [`${e.what}.ias`, num(sig(e.V), 3, "m/s")], [`${e.what}.s`, num(sig(e.s), 1, "m")]]),
    ["ended", run.end?.why ?? "time"], ["readouts", at.length], ["num.error", num(error, 7)], ...trust(list), ["verdict", verdict.state], ["checks", checks.map((q) => `${q.id}:${q.state}`).join(",") || undefined], ["use", "study-only"],
  ]);
  const lines = [
    verdict.text, `${tr("Let")}: ${c.job.plane.name}, ${n3(run.t)} s`,
    ...log.events.map((e) => `  ${eventText(e.what)}: ${n3(e.t)} s, ${n3(e.V)} m/s, ${n3(e.s)} m`),
    `  ${tr("Přesnost výpočtu: běh s desetkrát přísnějším krokem se liší o {0} %", n3(100 * Math.max(error, 1e-9)))}`,
    ...c.notes.map((n) => `  ${n}`), `  ${limits()}`,
  ];
  const said = (r: Readings): string[] => [
    `${tr("Přístroje v čase {0} s", fix(r.t, 2))}: ${r.warn.length ? r.warn.map((w) => w.text).join("; ") : tr("bez výstrah")}`,
    ...GAUGES.map((g) => `  ${g.name()}: ${g.say(r, x)}`),
  ];
  return { says: [{ kv: head, lines }, ...at.map((r) => ({ kv: readingKv(r), lines: said(r) }))], verdict, log, error, at, run, picture: () => panelSvg(at.at(-1) ?? readingsAt(tape, run.t, opts), x, { title: log.plane }) };
}
/** řádek pro protokol ověření: celý let a první přístroje, když jsou */
export const cockpitProof = (says: CockpitDone["says"]): string => says.slice(0, 2).map((q) => q.kv).join(" ");
const ctxBound = (c: CockpitCmd): { vmax?: number } => ((v) => (v === undefined ? {} : { vmax: v }))(c.bounds.find((b) => b.key === "cas")?.max);
export const limits = (): string => tr("Vývojová a výuková simulace, není podkladem k provozu, výcviku ani schválení letadla. Přístroje jsou bez vlastních chyb a zpoždění, kurz je zeměpisný, otáčky motoru zná výpočet jen u motoru zadaného strojem.");
