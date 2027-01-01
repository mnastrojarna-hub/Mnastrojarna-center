/** Vlna 28, SI28-03 a SI28-14 – výsledek výpočtu tepla jako čísla (`kv`), závěr a věty pro konzoli, CLI a okno. */
import { fmtNum } from "../engine/protocol";
import { kv, num, vec } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import type { Spot, StrengthOut } from "../w28pevnost/job";
import type { Mech } from "../w28pevnost/material";
import type { StrengthCmd } from "../w28pevnost/parse";
import { unsettled, verdictOf as strengthVerdict, type Verdict as Strength } from "../w28pevnost/text";
import { chartSvg } from "../w28potrubi/chart";
import { n3, verdictOf, watt, type Verdict } from "../w28potrubi/text";
import type { HeatOut, HeatWhy } from "./job";
import type { Therm } from "./material";
import type { HeatCmd } from "./parse";
import { START, type Prepared } from "./request";

const n = (v: number, d = 1): string => (Math.round(v * 10 ** d) / 10 ** d + 0).toLocaleString(cadLocale(), { maximumFractionDigits: d });
/** teplota: desetiny do 100 °C */
export const deg = (v: number): string => `${n(v, Math.abs(v) < 100 ? 1 : 0)} °C`;
export const lasts = (s: number): string => (s < 120 ? tr("{0} s", n3(s)) : s < 7200 ? tr("{0} min", n3(s / 60)) : tr("{0} h", n3(s / 3600)));
const at = (s: Spot): string => (s.face >= 0 ? tr("plocha F{0}, bod {1}", s.face + 1, s.p.map((c) => n(c)).join("; ")) : tr("uvnitř, bod {0}", s.p.map((c) => n(c)).join("; ")));

export const heatWhy = (w: HeatWhy): string =>
  ({
    sink: tr("teplo: teplo nemá kudy odejít, teplota by rostla bez konce – přidejte proudění nebo danou teplotu, nebo zadejte čas"),
    face: tr("teplo: vybraná plocha je na zvolenou síť příliš malá – zmenšete prvky (síť h)"),
    size: tr("teplo: díl je na výpočet příliš velký a tenký zároveň – zadejte větší prvky (síť h) nebo počítejte výsek dílu"),
    coarse: tr("teplo: síť je na tvar dílu příliš hrubá – zmenšete prvky (síť h)"),
    volume: tr("teplo: síť nevystihla tvar dílu (chybí tenké stěny nebo díry) – zmenšete prvky (síť h)"),
    empty: tr("teplo: díl nemá žádné těleso"),
    heat: tr("teplo: výpočet se neustálil – změňte síť (síť h) nebo zkraťte čas"),
    loose: tr("teplo: díl se může volně posunout nebo otočit – přidejte podporu, nebo napište pevnost volný"),
  })[w] ?? tr("teplo: výpočet nevyšel ({0})", w);
export const noThermText = (name: string): string => tr("teplo: pro materiál „{0}“ program nezná vodivost nebo měrné teplo – zadejte lambda= (W/mK) a c= (J/kgK), u neznámého materiálu i hustotu dílu", name);
export const noMechText = (name: string): string => tr("teplo: pro materiál „{0}“ program nemá modul pružnosti – roztažení a napětí nejde spočítat", name);

export type Judged = Verdict & { strength: Strength | null; /** proč číslo neplatí najisto: `mesh` síť, `stress` napětí na síti, `warm` vlastnosti nad mezí */ doubts: string[] };
/** kdy křivka projde mezí: směr nahoru (překročí), nebo dolů (vychladne pod ni) */
function crossing(c: { t: number[]; max: number[] }, limit: number, up: boolean): number | null {
  for (let i = 1; i < c.t.length; i++) {
    const [a, b] = [c.max[i - 1], c.max[i]];
    if (up ? a <= limit && b > limit : a > limit && b <= limit) return c.t[i - 1] + ((c.t[i] - c.t[i - 1]) * (limit - a)) / (b - a);
  }
  return null;
}
const EMPTY: StrengthCmd = { fixed: [], slide: [], force: [], pressure: [], moment: [], load: "pulsating", surface: "machined", given: {}, picture: false };

export function judge(r: HeatOut, cmd: HeatCmd, th: Therm, mech: Mech | null): Judged {
  const q: { state: "ok" | "bad" | "warn"; text: string }[] = [];
  const doubts: string[] = [];
  const top = Math.max(r.max.v, ...(r.curve?.max ?? []));
  if (cmd.limit !== undefined) {
    const L = cmd.limit;
    const started = r.curve ? r.curve.max[0] : -Infinity;
    if (r.curve && started > L && (cmd.start ?? START) > L) {
      const t = crossing(r.curve, L, false);
      q.push(r.max.v <= L ? { state: "ok", text: tr("díl vychladne pod dovolených {0} za {1}", deg(L), lasts(t ?? cmd.time!)) } : { state: "bad", text: tr("za {0} má díl ještě {1}, dovoleno je {2} – {3}", lasts(cmd.time!), deg(r.max.v), deg(L), at(r.max)) });
    } else if (top <= L) q.push({ state: "ok", text: tr("nejvyšší teplota {0} je do dovolených {1}", deg(top), deg(L)) });
    else {
      const t = r.curve ? (started > L ? 0 : crossing(r.curve, L, true)) : null;
      q.push({ state: "bad", text: tr("nejvyšší teplota {0} je nad dovolenými {1} – {2}", deg(top), deg(L), at(r.max)) + (t === null ? "" : t ? tr("; překročí se po {0}", lasts(t)) : tr("; překročí se hned na začátku")) });
    }
    if (r.later && r.later.max > L && r.max.v <= L) q.push({ state: "warn", text: tr("po delší době by se teplota ustálila na {0}, to už je nad dovolenými {1}", deg(r.later.max), deg(L)) });
  }
  let strength: Strength | null = null;
  if (r.stat && mech) {
    const like: StrengthOut = { runs: r.runs.map((x) => ({ h: x.h, nodes: x.nodes, cells: x.cells, max: x.vm ?? 0, error: x.error ?? 0, ...(x.clear !== undefined ? { clear: x.clear } : {}) })), mass: 0, volume: r.volume, thick: r.thick, stat: r.stat, ms: 0 };
    strength = strengthVerdict(like, mech, cmd.stress && !cmd.stress.free ? { ...cmd.stress.cmd, cycles: undefined, load: "pulsating" } : EMPTY);
    const s = strength?.safety;
    const vm = n3(mech.brittle ? Math.max(0, r.stat.s1.v) : r.stat.vm.v);
    if (r.stat.vm.v < 0.5) q.push({ state: "ok", text: tr("tepelné napětí nevzniká, díl se volně roztáhne") });
    else if (s === undefined) q.push({ state: "warn", text: tr("napětí {0} MPa nejde posoudit – pro {1} není známá mez kluzu ani pevnost", vm, mech.name) });
    else if (s < 1) q.push({ state: "bad", text: tr("napětí {0} MPa díl nevydrží, bezpečnost je {1} – {2}", vm, n(s, 2), at(mech.brittle ? r.stat.s1 : r.stat.vm)) });
    else q.push({ state: "ok", text: tr("napětí {0} MPa díl vydrží, bezpečnost je {1}", vm, n(s, 2)) });
    if (strength && r.stat.vm.v >= 0.5 && unsettled(like, strength)) {
      doubts.push("stress");
      q.push({ state: "warn", text: tr("špička napětí není ustálená (ostrý roh nebo hrubá síť), číslo je jen orientační") });
    }
  }
  const spread = (k: number) => r.runs[k].max - r.runs[k].min;
  if (r.runs.length > 1 && Math.abs(r.runs[1].max - r.runs[0].max) > 0.03 * Math.max(1, spread(1))) {
    doubts.push("mesh");
    q.push({ state: "warn", text: tr("nejvyšší teplota se se zjemněním sítě ještě mění o {0} °C", n3(Math.abs(r.runs[1].max - r.runs[0].max))) });
  }
  if (top > th.warm) doubts.push("warm");
  if (top > th.warm) q.push({ state: "warn", text: th.soft ? tr("při {0} plast měkne a teče – hodnoty pro 20 °C neplatí, ověřte nejvyšší teplotu použití v listu materiálu", deg(top)) : tr("při {0} už se vodivost a pevnost materiálu liší od hodnot pro 20 °C, se kterými se počítá", deg(top)) });
  return { ...verdictOf(q), strength, doubts };
}

export const kindText = (c: HeatCmd["bounds"][number]): string =>
  c.kind === "temp" ? tr("daná teplota {0}", deg(c.t)) : c.kind === "flux" ? tr("tepelný tok {0} W/m²", n3(c.q)) : c.kind === "power" ? tr("výkon {0}", watt(c.p)) : tr("proudění {0} W/(m²·K), okolí {1}", n3(c.h), deg(c.t));
const signed = (w: number): string => (w >= 0 ? tr("přivádí {0}", watt(w)) : tr("odvádí {0}", watt(-w)));
const names = (f: readonly number[]): string => (f.length > 6 ? tr("{0} ploch", f.length) : f.map((i) => `F${i + 1}`).join(", "));

export function heatKv(r: HeatOut, cmd: HeatCmd, th: Therm, v: Judged): string {
  const last = r.runs.at(-1);
  const io = [...r.flows.map((f) => f.w), cmd.source ?? 0];
  return kv([
    ["material", th.name],
    ["lambda", num(th.lambda, 3, "W/mK")],
    ["c", num(th.c, 0, "J/kgK")],
    ["time", num(cmd.time, 2, "s")],
    ["T.max", num(r.max.v, 3, "C")],
    ["T.max.at", vec(r.max.p, 2)],
    ["T.max.face", r.max.face >= 0 ? `F${r.max.face + 1}` : undefined],
    ["T.min", num(r.min.v, 3, "C")],
    ["T.min.at", vec(r.min.p, 2)],
    ["T.mean", num(r.mean, 3, "C")],
    ["T.later", num(r.later?.max, 3, "C")],
    ["heat", r.flows.map((f) => fmtNum(f.w, 4)).join(",") || undefined],
    ["heat.in", num(io.reduce((a, x) => a + Math.max(0, x), 0), 4, "W")],
    ["heat.out", num(io.reduce((a, x) => a + Math.max(0, -x), 0), 4, "W")],
    ["heat.stored", num(r.stored, 2, "J")],
    ["grow", vec(r.grow, 5)],
    ["vm.max", num(r.stat?.vm.v, 2, "MPa")],
    ["vm.at", vec(r.stat?.vm.p, 2)],
    ["safety", r.stat && r.stat.vm.v >= 0.5 ? num(v.strength?.safety, 2) : undefined],
    ["mesh.h", num(last?.h, 2, "mm")],
    ["mesh.nodes", last?.nodes],
    ["trend", r.runs.length > 1 ? num(r.runs[1].max - r.runs[0].max, 3, "C") : undefined],
    ["doubts", v.doubts.join(",")],
    ["verdict", v.state],
  ]);
}

/** co program doplnil nebo nepočítá */
export function heatNotes(r: HeatOut, cmd: HeatCmd, th: Therm, p: Prepared): string[] {
  const out: string[] = [];
  if (!th.given) out.push(tr("vodivost {0} W/(m·K) a měrné teplo {1} J/(kg·K) jsou typické hodnoty pro {2}; přesné zadejte lambda= a c=", n3(th.lambda), n3(th.c), th.name));
  if (cmd.start === undefined && (cmd.time || cmd.stress)) out.push(tr("výchozí teplota nezadána, počítá se {0} °C", START));
  if (p.bare) out.push(tr("plochy bez podmínky ({0}) se berou jako dokonale izolované", p.bare));
  const conv = cmd.bounds.filter((b) => b.kind === "conv");
  const air = conv.length ? conv[0].t : null;
  const K = (r.mean + (air ?? r.mean)) / 2 + 273.15;
  const h = 4 * 0.9 * 5.67e-8 * K ** 3;
  if (air !== null) out.push(tr("sálání se nepočítá: matný nebo natřený povrch by odevzdával navíc asi {0} W/(m²·K), lesklý kov skoro nic", n3(h)));
  if (cmd.time && cmd.stress) out.push(r.stat?.t !== undefined && r.stat.t < cmd.time * 0.999 ? tr("napětí platí pro čas {0}, kdy jsou v dílu největší rozdíly teplot; na konci je menší", lasts(r.stat.t)) : tr("napětí platí pro konec zadaného času"));
  return out;
}
export const heatLimits = (): string => tr("Meze výpočtu: stálé vlastnosti materiálu pro 20 °C, proudění zadaným součinitelem, bez sálání, tání a dotykových odporů mezi díly. Pro návrh; nenahrazuje měření.");

export function heatLines(r: HeatOut, cmd: HeatCmd, th: Therm, v: Judged, p: Prepared, doc: string): string[] {
  const out = [v.text];
  out.push(cmd.time ? tr("Teplo v dílu „{0}“ po {1}, {2}", doc, lasts(cmd.time), th.name) : tr("Teplo v dílu „{0}“, ustálený stav, {1}", doc, th.name));
  out.push(tr("Nejvyšší teplota: {0} – {1}", deg(r.max.v), at(r.max)));
  out.push(tr("Nejnižší teplota: {0} – {1}; průměr {2}", deg(r.min.v), at(r.min), deg(r.mean)));
  if (r.later) out.push(tr("Po ustálení by nejvyšší teplota byla {0}, nejnižší {1}", deg(r.later.max), deg(r.later.min)));
  cmd.bounds.forEach((b, i) => out.push(`  ${names(p.faces[i])}: ${kindText(b)} – ${signed(r.flows[i].w)}`));
  if (cmd.source) out.push(`  ${tr("zdroj v celém dílu")}: ${signed(cmd.source)}`);
  if (r.stored !== undefined) out.push(r.stored >= 0 ? tr("Díl od začátku přijal {0} kJ tepla", n3(r.stored / 1000)) : tr("Díl od začátku odevzdal {0} kJ tepla", n3(-r.stored / 1000)));
  if (r.grow) out.push(tr("Změna rozměrů: X {0} mm, Y {1} mm, Z {2} mm", ...r.grow.map((g) => (g >= 0 ? "+" : "−") + n3(Math.abs(g)))));
  if (r.stat && r.stat.vm.v >= 0.01) {
    out.push(tr("Největší redukované napětí (Mises): {0} MPa – {1}", n3(r.stat.vm.v), at(r.stat.vm)));
    if (v.strength?.atSupport && r.stat.clear) out.push(tr("  je u vetknuté plochy, kde výpočet špičku přehání; dál od ní {0} MPa – {1}", n3(r.stat.clear.v), at(r.stat.clear)));
  }
  const last = r.runs.at(-1)!;
  out.push(tr("Síť: {0} uzlů, prvky {1} mm", last.nodes.toLocaleString(cadLocale()), n3(last.h)) + (r.runs.length > 1 ? tr("; po zjemnění se nejvyšší teplota změnila o {0} °C", n3(Math.abs(r.runs[1].max - r.runs[0].max))) : ""));
  out.push(...heatNotes(r, cmd, th, p).map((t) => `ℹ ${t}`), heatLimits());
  return out;
}

/** průběh teploty v čase */
export function heatChart(r: HeatOut, cmd: HeatCmd, o: { width?: number; height?: number } = {}): string | null {
  const c = r.curve;
  if (!c || c.t.length < 2) return null;
  const end = c.t[c.t.length - 1];
  const [k, unit] = end < 120 ? [1, "s"] : end < 7200 ? [60, "min"] : [3600, "h"];
  const line = (y: number[]) => c.t.map((t, i): [number, number] => [t / k, y[i]]);
  return chartSvg({
    x: `${tr("čas")} [${unit}]`,
    y: `${tr("teplota")} [°C]`,
    series: [{ name: tr("nejvyšší"), color: "#E03930", pts: line(c.max) }, { name: tr("průměr"), color: "#6C6D6F", pts: line(c.mean) }, { name: tr("nejnižší"), color: "#1e78d6", pts: line(c.min) }],
    ...(cmd.limit !== undefined ? { line: { y: cmd.limit, text: tr("dovoleno {0}", deg(cmd.limit)) } } : {}),
    ...o,
  });
}
