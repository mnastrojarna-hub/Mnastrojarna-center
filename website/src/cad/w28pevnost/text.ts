/** Vlna 28, MO28-08 – výsledek výpočtu pevnosti jako čísla (`kv`) a věty pro konzoli, CLI a panel. */
import { fmtNum } from "../engine/protocol";
import { kv, num, vec } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import { fatigueOf, type Fatigue } from "./fatigue";
import type { Spot, StrengthOut, StrengthWhy } from "./job";
import type { Mech } from "./material";
import type { StrengthCmd } from "./parse";

const n = (v: number, d = 1): string => (Math.round(v * 10 ** d) / 10 ** d + 0).toLocaleString(cadLocale(), { maximumFractionDigits: d });
/** tři platné číslice */
const n3 = (v: number): string => (v ? n(v, Math.max(0, Math.min(8, 2 - Math.floor(Math.log10(Math.abs(v)))))) : "0");
const at = (s: Spot): string => (s.face >= 0 ? tr("plocha F{0}, bod {1}", s.face + 1, s.p.map((c) => n(c)).join("; ")) : tr("uvnitř, bod {0}", s.p.map((c) => n(c)).join("; ")));

/** `bad` = síť, na které to skončilo: velikost prvku a rozdíl objemu – zpráva řekne o kolik a co zadat */
export const whyText = (w: StrengthWhy, bad?: StrengthOut["bad"]): string =>
  ({
    loose: tr("pevnost: díl se může volně posunout nebo otočit – přidejte podporu (např. podpora F1), nebo další posuvnou podporu"),
    face: tr("pevnost: vybraná plocha je na zvolenou síť příliš malá – zmenšete prvky (síť h)"),
    size: tr("pevnost: díl je na výpočet příliš velký a tenký zároveň – počítejte výsek se souměrností (posuvná podpora na řezech) nebo zadejte větší prvky (síť h)"),
    coarse: tr("pevnost: síť je na tvar dílu příliš hrubá – zmenšete prvky (síť h)"),
    volume: bad
      ? tr("pevnost: síť nevystihla tvar dílu – při prvcích {0} mm se její objem liší o {1} % (dovoleno 3 %), nejspíš chybí tenká stěna nebo díra – zadejte menší prvky, např. síť {2}", n(bad.h), n(100 * Math.abs(bad.gap)), n(bad.h / 1.5))
      : tr("pevnost: síť nevystihla tvar dílu (chybí tenké stěny nebo díry) – zmenšete prvky (síť h)"),
    slow: tr("pevnost: soustava se nedopočítala ani po 4000 krocích – díl je asi podepřený příliš slabě nebo jen na malé plošce; přidejte podporu, nebo zadejte větší prvky (síť h)"),
    mesh: tr("pevnost: v síti zůstal obrácený prvek – zadejte o něco jinou velikost prvků (síť h)"),
    unbalanced: tr("pevnost: rotující díl bez podpory není na zadané ose vyvážený – opravte osu (bod osy) nebo přidejte podporu"),
    blades: tr("pevnost: počet lopatek nesedí s počtem stejných drážek kolem osy – opravte počet nebo plochy drážky"),
    empty: tr("pevnost: díl nemá žádné těleso"),
    modes: tr("pevnost: vlastní kmity se nepodařilo spočítat – zjednodušte díl nebo změňte síť (síť h)"),
  })[w] ?? tr("pevnost: výpočet nevyšel ({0})", w);

export const noMechText = (name: string): string => tr("pevnost: pro materiál „{0}“ program nemá modul pružnosti – zadejte E= (GPa), nu=, Re=, Rm= a hustotu dílu (výpočet neplatí pro dřevo, vlákna a pryž)", name);

export type Verdict = {
  /** bezpečnost k mezi kluzu (křehký materiál: hlavní napětí k pevnosti) */
  safety?: number;
  limit?: number;
  /** o kolik se největší napětí změnilo při zjemnění sítě (0,1 = 10 %) */
  trend?: number;
  /** špička je u vetknuté plochy */
  atSupport: boolean;
  fatigue: Fatigue | null;
};

export function verdictOf(r: StrengthOut, m: Mech, c: StrengthCmd): Verdict | null {
  const s = r.stat;
  if (!s) return null;
  const limit = m.brittle ? m.rm : m.re;
  const stress = m.brittle ? Math.max(s.s1.v, 0) : s.vm.v;
  const [a, b] = r.runs;
  const atSupport = !!s.clear && s.clear.v < 0.999 * s.vm.v;
  // špička přímo u vetknutí roste se zjemněním vždycky – ustálení se posuzuje dál od ní
  const [p, q] = atSupport && a.clear && b?.clear ? [a.clear, b.clear] : [a.max, b?.max ?? 0];
  return {
    limit,
    safety: limit && stress > 0 ? limit / stress : undefined,
    trend: q > 0 && p > 0 ? q / p - 1 : undefined,
    atSupport,
    fatigue: c.cycles || c.load === "reversed" ? fatigueOf(m, { stress: s.vm.v, load: c.load, tension: s.tension, surface: c.surface, size: 2 * r.thick }) : null,
  };
}

/** velký rozdíl sítí nebo velký odhad chyby = číslo napětí ještě neplatí */
export const unsettled = (r: StrengthOut, v: Verdict): boolean => Math.abs(v.trend ?? 0) > 0.1 || (r.runs.at(-1)?.error ?? 0) > 0.15;

export function strengthKv(r: StrengthOut, m: Mech, c: StrengthCmd, v: Verdict | null): string {
  const s = r.stat;
  const last = r.runs.at(-1);
  return kv([
    ["material", m.name],
    ["E", num(m.E / 1000, 1, "GPa")],
    ["Re", num(m.re, 0, "MPa")],
    ["Rm", num(m.rm, 0, "MPa")],
    ["mass", num(r.mass, 4, "kg")],
    ["vm.max", num(s?.vm.v, 2, "MPa")],
    ["vm.at", vec(s?.vm.p, 2)],
    ["vm.face", s && s.vm.face >= 0 ? `F${s.vm.face + 1}` : undefined],
    ["vm.clear", num(s?.clear?.v, 2, "MPa")],
    ["vm.chip", s?.chip ? "yes" : undefined],
    ["s1.max", num(s?.s1.v, 2, "MPa")],
    ["u.max", num(s?.u.v, 5, "mm")],
    ["u.at", vec(s?.u.p, 2)],
    ["u.radial", num(s?.grow?.v, 5, "mm")],
    ["u.radial.at", vec(s?.grow?.p, 2)],
    ["reaction", vec(s?.reaction, 2)],
    ...(s?.probes ?? []).flatMap((q, i): [string, string | undefined][] => [
      [`probe${i + 1}.at`, vec(q.p, 2)],
      [`probe${i + 1}.vm`, q.out ? undefined : num(q.vm, 2, "MPa")],
      [`probe${i + 1}.s`, q.out ? undefined : q.s.map((v) => num(v, 2)).join(",")],
      [`probe${i + 1}.out`, q.out ? num(q.out, 2, "mm") : undefined],
    ]),
    ["safety", num(v?.safety, 2)],
    ["trend", v?.trend === undefined ? undefined : `${fmtNum(100 * v.trend, 1)}%`],
    ["sector", r.parts ? `1/${r.parts}` : undefined],
    ["mesh.h", num(last?.h, 2, "mm")],
    ["mesh.nodes", last?.nodes],
    ["mesh.error", s && last ? `${fmtNum(100 * last.error, 1)}%` : undefined],
    ["fatigue.limit", num(v?.fatigue?.limit, 1, "MPa")],
    ["fatigue.safety", num(v?.fatigue?.safety, 2)],
    ["fatigue.cycles", v?.fatigue ? (v.fatigue.cycles === Infinity ? (v.fatigue.endless ? "inf" : `>${v.fatigue.at.toExponential(0)}`) : v.fatigue.cycles.toPrecision(3)) : undefined],
    ["modes", r.modes?.f.map((f) => fmtNum(f, f < 100 ? 2 : 1)).join(",")],
    ["modes.free", r.modes?.free || undefined],
  ]);
}

export function strengthLines(r: StrengthOut, m: Mech, c: StrengthCmd, v: Verdict | null, doc: string): string[] {
  const out: string[] = [];
  const s = r.stat;
  const last = r.runs.at(-1)!;
  const mat = [tr("E {0} GPa", n(m.E / 1000, 1)), ...(m.re ? [tr("mez kluzu {0} MPa", n(m.re, 0))] : []), ...(m.rm ? [tr("pevnost {0} MPa", n(m.rm, 0))] : [])].join(", ");
  out.push(tr("Pevnost dílu „{0}“ – {1}: {2}; hmotnost {3} kg", doc, m.name, mat, n3(r.mass)));
  if (s && v) {
    out.push(tr("Největší redukované napětí (Mises): {0} MPa – {1}", n3(s.vm.v), at(s.vm)));
    if (v.atSupport && s.clear) out.push(tr("  je u vetknuté plochy, kde výpočet špičku přehání; dál od ní {0} MPa – {1}", n3(s.clear.v), at(s.clear)));
    if (s.chip) out.push(tr("  tento bod je u hrany, kterou síť srazila; skutečné napětí tu může být i o třetinu nižší, zkuste menší prvek (síť)"));
    if (m.brittle) out.push(tr("Největší tahové napětí (rozhoduje u křehkého materiálu): {0} MPa – {1}", n3(s.s1.v), at(s.s1)));
    out.push(tr("Největší posunutí: {0} mm – {1}", n3(s.u.v), at(s.u)));
    if (s.grow) out.push(tr("Zvětšení poloměru za otáčení: {0} mm – {1}", n3(s.grow.v), at(s.grow)));
    out.push(tr("Síla v podporách: {0} N", s.reaction.map((q) => n(q, 1)).join("; ")));
    if (v.safety !== undefined) out.push(m.brittle ? tr("Bezpečnost k mezi pevnosti: {0}", n(v.safety, 2)) : tr("Bezpečnost k mezi kluzu: {0}", n(v.safety, 2)));
    for (const q of s.probes ?? [])
      out.push(
        q.out
          ? tr("Sonda {0}: místo je mimo díl, nejbližší materiál je {1} mm daleko – opravte souřadnice", q.p.map((c) => n(c)).join("; "), n(q.out, 1))
          : tr("Sonda {0}: redukované napětí {1} MPa, ve směru X {2}, Y {3}, Z {4} MPa", q.p.map((c) => n(c)).join("; "), n3(q.vm), ...q.s.slice(0, 3).map(n3)),
      );
    const f = v.fatigue;
    if (f) {
      const life = f.cycles === Infinity ? (f.endless ? tr("trvalá únosnost (nad {0} cyklů)", f.at.toLocaleString(cadLocale())) : tr("nad {0} cyklů", f.at.toLocaleString(cadLocale()))) : tr("asi {0} cyklů", Number(f.cycles.toPrecision(2)).toLocaleString(cadLocale()));
      out.push(tr("Únava ({0}, odhad se spolehlivostí 99 %): {1}; mez únavy dílu {2} MPa, bezpečnost {3}", c.load === "reversed" ? tr("střídavé napětí") : tr("míjivé napětí 0 → největší"), life, n3(f.limit), n(f.safety, 2)));
    } else if (c.cycles) out.push(tr("Únava: neznámá pevnost materiálu – doplňte Rm="));
    out.push(tr("Síť: {0} uzlů, prvky {1} mm, odhad chyby {2} %", last.nodes.toLocaleString(cadLocale()), n3(last.h), n(100 * last.error, 1)) + (v.trend === undefined ? "" : tr("; po zjemnění se napětí změnilo o {0} %", n(100 * v.trend, 1))));
  }
  for (const b of c.blades ?? []) if (c.spin) out.push(tr("Tah lopatek: {0} kusů po {1} N", b.count, n((b.kg * b.r * ((c.spin.rpm * 2 * Math.PI) / 60) ** 2) / 1000, 0)));
  if (r.parts) out.push(tr("Díl je kolem osy souměrný – počítal se výsek 1/{0}, výsledek platí pro celý díl.", r.parts));
  if (r.modes) out.push((r.modes.free ? tr("Vlastní kmity volného dílu") : tr("Vlastní kmity")) + `: ${r.modes.f.map((f, i) => `${i + 1}. ${n(f, f < 100 ? 2 : 1)} Hz`).join(" · ")}`);
  out.push(tr("Lineární výpočet při 20 °C: malé deformace, stejnorodý materiál, bez vůlí a předpětí. Pro návrh; nenahrazuje posudek podle normy ani zkoušku."));
  return out;
}
