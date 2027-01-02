/** Vlna 28, RE28-04 – výsledek řemenového pohonu jako čísla (`kv`), věty a tabulka pro konzoli, CLI a okno. */
import { fmtNum } from "../engine/protocol";
import { kv, num } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import { n3, verdictOf } from "../w28potrubi/text";
import type { BeltIn, BeltOut } from "./belt";

const f = (v: number, d = 0): string => v.toLocaleString(cadLocale(), { maximumFractionDigits: d });
const force = (v: number): string => (v >= 10_000 ? `${n3(v / 1000)} kN` : `${f(v)} N`);

export function beltKv(r: BeltOut, c: BeltIn): string {
  return kv([
    ["profile", c.profile],
    [r.timing ? "width" : "belts", r.timing ? num(r.width, 1, "mm") : r.n],
    ["belts.b", r.nHi],
    ["pulley", r.timing ? `${r.z1}/${r.z2}` : `${fmtNum(r.d1, 2)}/${fmtNum(r.d2, 2)}`],
    ["power", num(c.p, 4, "kW")],
    ["need", num(r.need, 3, "kW")],
    ["cap", num(r.cap, 3, "kW")],
    ["one", num(r.one?.lo, 4, "kW")],
    ["one.b", num(r.one?.hi, 4, "kW")],
    // o kolik se liší oba katalogy
    ["spread", r.one?.hi ? num((100 * (r.one.hi - r.one.lo)) / r.one.hi, 0, "%") : undefined],
    ["v", num(r.v, 2, "m/s")],
    ["n2", num(r.n2, 1, "rpm")],
    ["ratio", num(r.i, 4)],
    ["length", num(r.L, 1, "mm")],
    ["axis", num(r.a, 1, "mm")],
    ["arc", num(r.beta, 1, "deg")],
    ["mesh", r.mesh],
    ["c1", num(r.c1, 3)],
    ["c2", num(r.c2, 2)],
    ["c3", num(r.c3, 3)],
    ["service", num(r.service, 2)],
    ["fu", num(r.fu, 0, "N")],
    ["tension", num(r.span, 0, "N")],
    ["shaft", num(r.shaft, 0, "N")],
    ["shaft.run", num(r.shaftRun, 0, "N")],
    ["freq", num(r.freq, 1, "Hz")],
    ["flex", num(r.flex, 1, "1/s")],
    ["unverified", r.single.length ? r.single.join(",") : undefined],
    ["verdict", verdictOf(r.checks).state],
    ["checks", r.checks.map((x) => `${x.id}:${x.state}`).join(",")],
  ]);
}

/** tabulka výsledku: veličina a hodnota (stejná v okně i ve výpisu) */
export function beltRows(r: BeltOut, c: BeltIn): [string, string][] {
  const t = r.timing;
  return [
    [t ? tr("Řemen") : tr("Řemeny"), t ? `${c.profile}, ${tr("šířka {0} mm", f(r.width!, 1))}` : `${r.n} × ${c.profile}`],
    [tr("Řemenice hnací / hnaná"), t ? `${r.z1} / ${r.z2} ${tr("zubů")} (⌀ ${f(r.d1, 1)} / ${f(r.d2, 1)} mm)` : `⌀ ${f(r.d1, 1)} / ${f(r.d2, 1)} mm`],
    [tr("Délka řemene a osa"), `${f(r.L, 1)} mm, ${tr("osa {0} mm", f(r.a, 1))}`],
    [tr("Hnané otáčky"), `${f(r.n2)} ${tr("ot/min")} (${tr("převod {0}", n3(r.i))})`],
    [tr("Rychlost řemene"), `${f(r.v, 1)} m/s`],
    [tr("Opásání malé řemenice"), `${f(r.beta)}°${r.mesh === undefined ? "" : `, ${tr("{0} zubů v záběru", r.mesh)}`}`],
    ...(r.one ? [[t ? tr("Výkon řemene základní šířky") : tr("Výkon jednoho řemene"), `${f(r.one.lo, 2)} kW${r.one.hi ? ` (${tr("druhý katalog {0} kW", f(r.one.hi, 2))})` : ""}`] as [string, string]] : []),
    [tr("Přenese / potřeba"), `${f(r.cap, 2)} / ${f(r.need, 2)} kW`],
    [tr("Obvodová síla"), force(r.fu)],
    [t ? tr("Předpětí řemene (jeden úsek)") : tr("Předpětí jednoho řemene (jeden úsek)"), force(r.span)],
    [tr("Kontrola předpětí frekvencí"), `${f(r.freq)} Hz (${tr("volný úsek {0} mm", f(r.lf))})`],
    [tr("Síla na hřídel v klidu"), force(r.shaft)],
    [tr("Síla na hřídel za chodu"), force(r.shaftRun)],
  ];
}
export const beltLimits = (r: BeltOut): string =>
  r.timing
    ? tr("Meze výpočtu: dvě řemenice bez napínací kladky, ustálený chod. Výkony jsou z katalogů běžného pryžového HTD; zesílené řemeny přenesou víc. Přeskočení zubu při rozběhu, ohyb hřídele a životnost ložisek se nepočítají.")
    : tr("Meze výpočtu: dvě řemenice bez napínací kladky, ustálený chod, prokluz 1 až 2 % se neodečítá. Výkony běžných řemenů z katalogů se mezi výrobci liší; konečný počet potvrďte u dodavatele. Ohyb hřídele a životnost ložisek se nepočítají.");

export function beltLines(r: BeltOut, c: BeltIn): string[] {
  const out = [verdictOf(r.checks).text, tr("Řemenový pohon – {0} kW při {1} ot/min", f(c.p, 2), f(c.n1))];
  for (const [a, b] of beltRows(r, c)) out.push(`  ${a}: ${b}`);
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(beltLimits(r));
  return out;
}
