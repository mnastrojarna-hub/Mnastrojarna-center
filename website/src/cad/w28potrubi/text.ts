/** Vlna 28, SI28-02 – výsledek potrubí a válce jako čísla (`kv`), věty a závěr pro konzoli, CLI a okno. */
import { fmtNum } from "../engine/protocol";
import { kv, num } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import type { CylIn, CylOut, Way } from "./cylinder";
import type { Check, PipeIn, PipeOut, SecOut } from "./flow";

/** číslo na tři platné číslice podle jazyka */
export const n3 = (v: number): string => (v ? (Number(v.toPrecision(3)) + 0).toLocaleString(cadLocale(), { maximumFractionDigits: Math.max(0, Math.min(8, 2 - Math.floor(Math.log10(Math.abs(v))))) }) : "0");
export const bar = (v: number): string => `${n3(v / 1e5)} bar`;
export const lpm = (v: number): string => `${n3(v * 60_000)} l/min`;
export const watt = (v: number): string => (v >= 1000 ? `${n3(v / 1000)} kW` : `${n3(v)} W`);
export const regimeText = (r: SecOut["regime"]): string => ({ laminar: tr("laminární"), transition: tr("přechodové"), turbulent: tr("turbulentní") })[r];

export type Verdict = { state: "ok" | "bad" | "warn" | "open"; text: string };
/** celkový závěr: co nevyhovuje, jinak s čím počítat; bez zadané meze se „vyhovuje“ neříká */
export function verdictOf(checks: readonly Pick<Check, "state" | "text">[]): Verdict {
  const bad = checks.filter((c) => c.state === "bad");
  const warn = checks.filter((c) => c.state === "warn");
  const list = (c: readonly Pick<Check, "text">[]) => c.map((x) => x.text).join("; ");
  if (bad.length) return { state: "bad", text: tr("NEVYHOVUJE: {0}", list(bad)) };
  const ok = checks.filter((c) => c.state === "ok");
  if (ok.length) return warn.length ? { state: "warn", text: tr("VYHOVUJE S VÝHRADOU: {0}", list([...ok, ...warn])) } : { state: "ok", text: tr("VYHOVUJE: {0}", list(ok)) };
  if (warn.length) return { state: "warn", text: tr("POZOR: {0}", list(warn)) };
  return { state: "open", text: tr("NEPOSOUZENO: není zadaná mez, proti které výsledek porovnat") };
}

export function pipeKv(r: PipeOut): string {
  const v = verdictOf(r.checks);
  const j = (f: (s: SecOut) => string) => r.sections.map(f).join(",");
  return kv([
    ["fluid", r.fluid.name],
    ["T", num(Number.isFinite(r.fluid.t) ? r.fluid.t : undefined, 1, "C")],
    ["rho", num(r.fluid.rho, 2, "kg/m3")],
    ["mu", num(r.fluid.mu * 1000, 5, "mPa.s")],
    ["q", num(r.q * 60_000, 4, "l/min")],
    ["qn", num(r.qn === undefined ? undefined : r.qn * 60_000, 3, "Nl/min")],
    ["v", j((s) => fmtNum(s.v, 3)) + "m/s"],
    ["re", j((s) => fmtNum(s.re, 0))],
    ["f", j((s) => fmtNum(s.f, 5))],
    ["regime", j((s) => s.regime)],
    ["dp.friction", num(r.friction / 1e5, 5, "bar")],
    ["dp.local", num(r.local / 1e5, 5, "bar")],
    ["dp.rise", num(r.rise / 1e5, 5, "bar")],
    ["dp.loss", num(r.loss / 1e5, 5, "bar")],
    ["dp.total", num(r.total / 1e5, 5, "bar")],
    ["p.end", num(r.sections.at(-1)!.p === undefined ? undefined : r.sections.at(-1)!.p! / 1e5, 4, "bar")],
    ["mach", num(r.fluid.R ? Math.max(...r.sections.map((s) => s.mach ?? 0)) : undefined, 3)],
    ["pump.dp", num(r.pump && r.pump.dp / 1e5, 4, "bar")],
    ["pump.head", num(r.pump?.head, 3, "m")],
    ["pump.hydraulic", num(r.pump?.hydraulic, 2, "W")],
    ["pump.shaft", num(r.pump?.shaft, 2, "W")],
    ["npsh.a", num(r.pump?.npsha, 3, "m")],
    ["npsh.r", num(r.pump?.npshr, 3, "m")],
    ["verdict", v.state],
    ["checks", r.checks.map((c) => `${c.id}:${c.state}`).join(",")],
  ]);
}

/** řádky tabulky úseků (stejné v okně i ve výpisu) */
export const sectionRows = (r: PipeOut, c: PipeIn): string[][] =>
  r.sections.map((s, i) => [
    `${i + 1}${s.suction ? ` ${tr("sání")}` : ""}`,
    `${n3(c.sections[i].d * 1000)} mm × ${n3(c.sections[i].l)} m`,
    `${n3(s.v)} m/s`,
    `${Math.round(s.re).toLocaleString(cadLocale())} ${regimeText(s.regime)}`,
    n3(s.f),
    bar(s.friction),
    `${bar(s.local)} (K ${n3(s.K)})`,
    s.p === undefined ? "–" : bar(s.p),
  ]);
export const SECTION_HEAD = () => [tr("Úsek"), tr("Průměr × délka"), tr("Rychlost"), tr("Reynolds"), tr("Tření λ"), tr("Ztráta třením"), tr("Místní ztráty"), tr("Přetlak na konci")];

export const pipeLimits = (): string => tr("Meze výpočtu: ustálený průtok plným kruhovým průřezem. Tření podle Colebrooka má nejistotu asi ±10 %, tabulkové místní ztráty i ±25 %. Tlakové rázy, dvoufázový tok a pevnost trubky se nepočítají.");

export function pipeLines(r: PipeOut, c: PipeIn): string[] {
  const f = r.fluid;
  const out = [verdictOf(r.checks).text];
  out.push(tr("Potrubí – {0}{1}: hustota {2} kg/m³, viskozita {3} mPa·s", f.name, Number.isFinite(f.t) ? ` ${n3(f.t)} °C` : "", n3(f.R && c.pin !== undefined ? r.m / r.q : f.rho), n3(f.mu * 1000)));
  out.push(tr("Průtok {0}", lpm(r.q)) + (r.qn === undefined ? "" : ` (${tr("{0} Nl/min", n3(r.qn * 60_000))})`) + (c.drop !== undefined ? ` – ${tr("dopočítán z rozdílu tlaku {0}", bar(c.drop))}` : ""));
  const head = SECTION_HEAD();
  for (const row of sectionRows(r, c)) out.push(`  ${head[0]} ${row[0]}: ${row[1]}; ${row[2]}; Re ${row[3]}; λ ${row[4]}; ${tr("tření {0}, místní {1}", row[5], row[6])}${row[7] === "–" ? "" : `; ${tr("na konci {0}", row[7])}`}`);
  out.push(tr("Ztráta celkem {0} (tření {1}, místní {2})", bar(r.loss), bar(r.friction), bar(r.local)) + (r.rise ? `; ${tr("převýšení {0}", bar(r.rise))}` : ""));
  if (r.pump) {
    const p = r.pump;
    out.push(tr("Čerpadlo: tlak {0} (výška {1} m), hydraulický výkon {2}", bar(p.dp), n3(p.head), watt(p.hydraulic)) + (p.shaft === undefined ? "" : `, ${tr("příkon na hřídeli {0}", watt(p.shaft))}`));
    if (p.npsha !== undefined) out.push(tr("Sání: NPSH k dispozici {0} m", n3(p.npsha)) + (p.npshr === undefined ? "" : `, ${tr("čerpadlo potřebuje {0} m", n3(p.npshr))}`));
  }
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(pipeLimits());
  return out;
}

export function cylKv(r: CylOut, c: CylIn): string {
  const way = (k: string, w: Way) => [[`${k}.force`, num(w.force, 1, "N")], [`${k}.v`, num(w.v, 5, "m/s")], [`${k}.time`, num(w.time, 3, "s")], [`${k}.back`, num(w.back === undefined ? undefined : w.back * 60_000, 3, "l/min")], [`${k}.power`, num(w.power, 1, "W")]] as [string, string | undefined][];
  return kv([
    ["piston", num(c.D * 1000, 3, "mm")],
    ["rod", num(c.d * 1000, 3, "mm")],
    ["p", num(c.p / 1e5, 3, "bar")],
    ["area", num(r.out.area * 1e4, 4, "cm2")],
    ["area.ring", num(r.in.area * 1e4, 4, "cm2")],
    ["q", num(r.q === undefined ? undefined : r.q * 60_000, 4, "l/min")],
    ...way("out", r.out),
    ...way("in", r.in),
    ["hydraulic", num(r.hydraulic, 1, "W")],
    ["p.need", num(r.needP === undefined ? undefined : r.needP / 1e5, 2, "bar")],
    ["verdict", verdictOf(r.checks).state],
  ]);
}
export const cylLimits = (): string => tr("Meze výpočtu: ustálený pohyb stálou rychlostí. Vzpěr pístnice, tloušťka stěny, rozjezd, brzdění a stlačitelnost oleje se nepočítají – ověřte je v katalogu válce.");
/** řádky tabulky válce: veličina, vysouvání, zasouvání */
export function cylRows(r: CylOut): string[][] {
  const row = (l: string, f: (w: Way) => string | undefined): string[] => [l, f(r.out) ?? "–", f(r.in) ?? "–"];
  return [
    row(tr("Činná plocha"), (w) => `${n3(w.area * 1e4)} cm²`),
    row(tr("Síla"), (w) => `${n3(w.force / 1000)} kN`),
    row(tr("Rychlost"), (w) => (w.v === undefined ? undefined : `${n3(w.v)} m/s`)),
    row(tr("Čas zdvihu"), (w) => (w.time === undefined ? undefined : `${n3(w.time)} s`)),
    row(tr("Průtok z druhé strany"), (w) => (w.back === undefined ? undefined : lpm(w.back))),
    row(tr("Výkon na pístnici"), (w) => (w.power === undefined ? undefined : watt(w.power))),
  ];
}
export function cylLines(r: CylOut, c: CylIn): string[] {
  const out = [verdictOf(r.checks).text];
  out.push(tr("Hydraulický válec {0}/{1} mm, tlak {2}", n3(c.D * 1000), n3(c.d * 1000), bar(c.p)) + (r.q === undefined ? "" : `, ${tr("průtok {0}, hydraulický příkon {1}", lpm(r.q), watt(r.hydraulic!))}`));
  for (const [l, a, b] of cylRows(r)) if (a !== "–" || b !== "–") out.push(`  ${l}: ${tr("vysouvání {0}, zasouvání {1}", a, b)}`);
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(cylLimits());
  return out;
}
