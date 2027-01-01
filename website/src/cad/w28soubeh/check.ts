/** Vlna 28, SI28-14 – kontrola zadání před výpočtem: co chybí, co je mimo meze a s čím program počítá. Nic nespouští. */
import { cadLocale, tr } from "../i18n";
import type { CadDoc } from "../types";
import type { Mech } from "../w28pevnost/material";
import type { Therm } from "../w28teplo/material";
import { START } from "../w28teplo/request";
import { CELLS, reMax, type V3 } from "../w28tunel/job";
import { MACH, TunnelInput } from "../w28tunel/request";
import { mediumOfFlow, warmOf, type Faces } from "./couple";
import type { CoupleCmd } from "./parse";
import { carryOf } from "./transfer";

/** krok průvodce, ke kterému věta patří */
export type Step = "flow" | "hold" | "heat" | "limits";
export type Issue = { step: Step; state: "ok" | "warn" | "bad"; text: string };
export type Known = { doc: CadDoc; mech: Mech | null; therm: Therm | null; faces: Faces; count: number; box: { min: V3; max: V3 } | null };
const n = (v: number, d = 3) => v.toLocaleString(cadLocale(), { maximumSignificantDigits: d });

export function checkInput(c: CoupleCmd, k: Known): Issue[] {
  const out: Issue[] = [];
  const say = (step: Step, state: Issue["state"], text: string) => void out.push({ step, state, text });
  if (k.doc.kind === "assembly") say("hold", "bad", tr("počítá se jeden díl, otevřená je sestava – otevřete díl, který chcete posoudit"));
  if (k.doc.kind === "draft") say("hold", "bad", tr("otevřený dokument je 2D výkres, počítá se model dílu"));
  if (out.length) return out;
  const name = k.doc.materialName ?? k.doc.material ?? "?";
  // tekutina a rychlost
  try {
    const m = mediumOfFlow(c.flow);
    say("flow", "ok", tr("{0}: hustota {1} kg/m³, viskozita {2} mPa·s", m.t === undefined ? m.name : `${m.name} ${n(m.t)} °C`, n(m.rho, 4), n(m.mu * 1000)));
    if (c.flow.way === "out") {
      const q = c.flow.cmd;
      if (q.speed / m.sound > MACH) say("flow", "bad", tr("{0} m/s je {1} rychlosti zvuku; výpočet platí jen do {2} m/s", n(q.speed), n(q.speed / m.sound, 2), n(MACH * m.sound)));
      if (k.box) {
        const s = k.box.max.map((v, i) => v - k.box!.min[i]);
        const e = q.dir.map((v) => Math.abs(v) / Math.hypot(...q.dir));
        // menší ze dvou rozměrů napříč proudem
        const len = Math.min(...[0, 1, 2].filter((i) => e[i] < 0.9).map((i) => s[i]));
        const re = (m.rho * q.speed * len) / 1000 / m.mu;
        if (re < 0.5) say("flow", "bad", tr("proud je na tento díl příliš pomalý nebo hustý (Reynoldsovo číslo {0}), výpočet by se neustálil", n(re, 2)));
        else if (re > reMax(CELLS[q.quality])) say("flow", "warn", tr("Reynoldsovo číslo asi {0} je nad mezí sítě ({1}): tlak i síla vyjdou jen orientačně a závěr bude s výhradou", n(re, 2), n(reMax(CELLS[q.quality]), 2)));
        else say("flow", "ok", tr("Reynoldsovo číslo asi {0} je v ověřeném rozsahu", n(re, 2)));
      }
    } else if (!c.flow.cmd.outlets.some((q) => q.p)) say("flow", "warn", tr("na výstupu není zadaný tlak – počítá se, že tekutina vytéká volně; u tlakového okruhu zadejte tlak na výstupu"));
  } catch (e) {
    if (!(e instanceof Error)) throw e;
    say("flow", "bad", e.message.replace(/^[^:]+: /, ""));
  }
  // držení
  const on = (r: string[]): number[] => {
    try {
      return k.faces(r);
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      say("hold", "bad", e.message.replace(/^[^:]+: /, ""));
      return [];
    }
  };
  const fixed = c.strength.fixed.flatMap(on);
  const slide = c.strength.slide.flatMap(on);
  if (!c.strength.fixed.length && !c.strength.slide.length) say("hold", "bad", tr("chybí podpora – vyberte plochu, za kterou je díl držený"));
  else if (fixed.length + slide.length) {
    if (!fixed.length && c.strength.slide.length < 3) say("hold", "warn", tr("díl drží jen posuvné podpory – zkontrolujte, že se nemůže posunout ani otočit"));
    else say("hold", "ok", tr("díl drží plochy {0}", [...new Set([...fixed, ...slide])].map((f) => `F${f + 1}`).join(", ")));
  }
  // materiál a teplo
  if (!k.mech) say("limits", "bad", tr("materiál „{0}“ nemá v programu modul pružnosti – změňte materiál dílu, nebo zadejte E=, nu=, Re=, Rm=", name));
  else if (!(k.mech.brittle ? k.mech.rm : k.mech.re)) say("limits", "warn", tr("u materiálu „{0}“ program nezná mez kluzu – napětí spočítá, ale neposoudí; zadejte Re=", name));
  else say("limits", "ok", tr("{0}: mez {1} MPa, žádaná bezpečnost {2}", k.mech.name, n((k.mech.brittle ? k.mech.rm : k.mech.re)!), n(c.safety)));
  if (!c.move) say("limits", "warn", tr("dovolený průhyb není zadaný – posoudí se jen pevnost"));
  const extra = !!c.heat && (!!c.heat.bounds.length || !!c.heat.source);
  const start = c.heat?.start ?? START;
  if (extra && !k.therm) say("heat", "bad", tr("materiál „{0}“ nemá v programu vodivost – zadejte lambda= a c=", name));
  if (warmOf(c.flow) || c.heat) {
    try {
      const m = mediumOfFlow(c.flow);
      const kind = c.flow.cmd.fluid.kind === "own" ? "liquid" : c.flow.cmd.fluid.kind;
      if (m.t === undefined || !carryOf({ kind }, m.t)) say("heat", "bad", tr("u vlastní tekutiny program nezná vodivost a měrné teplo – teplo nechte stranou, nebo zvolte vodu, olej či vzduch"));
      else if (!extra) say("heat", "ok", Math.abs(m.t - start) < 0.5 ? tr("tekutina má stejnou teplotu jako díl, teplo ho nezatíží") : tr("celý díl se z {0} °C ustálí na teplotě tekutiny {1} °C; jiné zdroje tepla nejsou zadané", n(start), n(m.t)));
      else say("heat", "ok", tr("přestup tepla na smáčených plochách se dopočítá z proudění (nejistota asi {0} %)", c.flow.way === "out" ? 40 : 25));
      if (m.t !== undefined && k.therm && m.t > k.therm.warm) say("heat", "warn", tr("při {0} °C už pevnost a tuhost materiálu klesá; výpočet bere hodnoty pro 20 °C", n(m.t)));
    } catch (e) {
      if (!(e instanceof TunnelInput)) throw e; // tekutinu mimo rozsah už hlásí první krok
    }
  } else say("heat", "ok", tr("teplota tekutiny není zadaná, díl se zatíží jen tlakem"));
  return out;
}
export const stops = (l: readonly Issue[]): boolean => l.some((q) => q.state === "bad");
