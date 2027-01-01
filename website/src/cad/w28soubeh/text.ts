/** Vlna 28, SI28-10 a SI28-14 – závěr souběhu: vyhovuje / nevyhovuje, kde a proč, co s tím; čísla pro stroj a věty pro člověka. */
import { fmtNum } from "../engine/protocol";
import { kv, num, vec } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import { judge as channelJudge } from "../w28kanaly/text";
import { mediumFor } from "../w28kanaly/request";
import type { Spot } from "../w28pevnost/job";
import type { Mech } from "../w28pevnost/material";
import { unsettled, verdictOf as strengthVerdict } from "../w28pevnost/text";
import type { Therm } from "../w28teplo/material";
import { deg } from "../w28teplo/text";
import type { Verdict } from "../w28potrubi/text";
import { doubtText as channelDoubt } from "../w28kanaly/text";
import { doubtText, judge as tunnelJudge, n3, newton, pascal } from "../w28tunel/text";
import type { Issue } from "./check";
import type { CoupleOut } from "./couple";
import type { CoupleCmd } from "./parse";

export type CheckId = "stress" | "move" | "heat" | "flow" | "model";
/** jedno posouzení: hodnota proti mezi, kde, a co s tím */
export type Check = { id: CheckId; state: "ok" | "warn" | "bad"; text: string; tip?: string; at?: Spot };
export type Judged = Verdict & { checks: Check[]; /** bezpečnost v nejhorším místě a mimo okolí vetknutí */ safety?: number; clear?: number; /** celková nejistota napětí */ err: number };

const r1 = (v: number) => (Math.round(v * 10) / 10 + 0).toLocaleString(cadLocale(), { maximumFractionDigits: 1 });
const r2 = (v: number) => (Math.round(v * 100) / 100 + 0).toLocaleString(cadLocale(), { maximumFractionDigits: 2 });
export const spotText = (s: Spot): string => (s.face >= 0 ? tr("plocha F{0}, bod {1}", s.face + 1, s.p.map(r1).join("; ")) : tr("uvnitř, bod {0}", s.p.map(r1).join("; ")));
/** délka v mm: stopové hodnoty se nevypisují na patnáct míst */
const mm = (v: number) => (v < 0.001 ? tr("pod 0,001 mm") : `${n3(v)} mm`);
const mpaOf = (v: number) => (v < 0.01 ? tr("pod 0,01 MPa") : `${n3(v)} MPa`);
const times = (v: number) => (v > 1000 ? tr("přes 1000") : r2(v));
/** nejisté proudění: kolikrát větší zatížení musí díl unést, aby se řeklo, že má velkou rezervu */
const SPARE = 3;
const bare = (t: string) => t.replace(/^[^:]+: /, "");
/** ohyb, při kterém už by se proud kolem dílu znatelně změnil (podíl rozměru) */
const BEND = 0.02;

export function judge(r: CoupleOut, c: CoupleCmd, mech: Mech, therm: Therm | null): Judged {
  const q: Check[] = [];
  const v = strengthVerdict(r.strength, mech, c.strength);
  const s = r.strength.stat;
  const mesh = Math.max(Math.abs(v?.trend ?? 0), r.strength.runs.at(-1)?.error ?? 0);
  const err = Math.hypot(r.du, mesh, r.heat ? (r.h?.e ?? 0) : 0);
  let [safety, clear]: (number | undefined)[] = [undefined, undefined];
  const pm = `± ${Math.round(100 * err)} %`;
  if (s && v) {
    safety = v.safety;
    clear = v.limit && !mech.brittle && s.clear && s.clear.v > 0 ? v.limit / s.clear.v : safety;
    const need = c.safety;
    const at = mech.brittle ? s.s1 : s.vm;
    const mpa = mpaOf(at.v);
    const warm = r.dT !== undefined || r.heat ? tr(", díl se při ohřátí nemá kam roztáhnout – dejte mu na jedné straně posuvnou podporu") : "";
    const tip = tr("zesilte díl v tomto místě, zaoblete kout, podepřete ho blíž, nebo zvolte pevnější materiál{0}", warm);
    if (safety === undefined) q.push({ id: "stress", state: "warn", text: tr("napětí {0} nejde posoudit, mez kluzu materiálu program nezná – {1}", mpa, spotText(at)), tip: tr("zadejte mez kluzu (Re=)"), at });
    else if (clear! * (1 + err) < need && (r.sure || clear! * SPARE < need)) q.push({ id: "stress", state: "bad", text: tr("napětí {0} ({1}) dává bezpečnost {2}, žádaná je {3} – {4}", mpa, pm, times(safety), r2(need), spotText(at)), tip, at });
    else if (safety * (1 - Math.min(0.9, err)) >= need) q.push({ id: "stress", state: "ok", text: tr("bezpečnost {0} je nad žádanou {1}; největší napětí {2} ({3}) – {4}", times(safety), r2(need), mpa, pm, spotText(at)), at });
    else {
      const edge = v.atSupport && clear! * (1 - Math.min(0.9, err)) >= need;
      q.push({ id: "stress", state: "warn", text: edge ? tr("u podpory {0} ({1}) dává bezpečnost {2}, tam ale výpočet špičku přehání; dál od ní je {3} a žádaná je {4} – {5}", mpa, pm, times(safety), times(clear!), r2(need), spotText(at)) : tr("bezpečnost {0} ({1}) je žádané {2} tak blízko, že to výpočet nerozhodne – {3}", times(safety), pm, r2(need), spotText(at)), tip: edge ? tr("zkontrolujte napojení na podporu: zaoblení a skutečné upnutí") : tip, at });
    }
    if (c.move) {
      const u = s.u;
      const t = [mm(u.v), pm, `${n3(c.move)} mm`, spotText(u)] as const;
      const how = tr("zvětšete tloušťku, přidejte žebro nebo další podporu");
      if (u.v * (1 - Math.min(0.9, err)) > c.move && (r.sure || u.v > SPARE * c.move)) q.push({ id: "move", state: "bad", text: tr("průhyb {0} ({1}) je nad dovolenými {2} – {3}", ...t), tip: how, at: u });
      else if (u.v * (1 + err) <= c.move) q.push({ id: "move", state: "ok", text: tr("průhyb {0} ({1}) je do dovolených {2} – {3}", ...t), at: u });
      else q.push({ id: "move", state: "warn", text: tr("průhyb {0} ({1}) je dovoleným {2} tak blízko, že to výpočet nerozhodne – {3}", ...t), tip: how, at: u });
    }
    if (unsettled(r.strength, v)) q.push({ id: "model", state: "warn", text: tr("napětí se se zjemněním sítě ještě mění"), tip: tr("zadejte menší prvek (síť)") });
    if (s.u.v > BEND * r.size) q.push({ id: "model", state: "warn", text: tr("díl se prohne o {0} mm a proud by se tím změnil; výpočet počítá s tvarem bez průhybu", n3(s.u.v)), tip: tr("vyztužte díl, nebo výsledek ověřte zkouškou") });
  }
  const top = r.heat?.max.v ?? r.tf;
  if (top !== undefined) {
    if (c.heat?.limit !== undefined) {
      const e = r.heat ? (r.h?.e ?? 0) * Math.abs(top - r.tf!) : 0;
      const where = r.heat ? ` – ${spotText(r.heat.max)}` : "";
      const t = [`${deg(top)}`, deg(c.heat.limit)] as const;
      const tip = tr("zvyšte rychlost nebo průtok, zvětšete chlazenou plochu, nebo snižte výkon");
      if (top - e > c.heat.limit) q.push({ id: "heat", state: "bad", text: tr("nejvyšší teplota {0} je nad dovolenými {1}", ...t) + where, tip });
      else if (top + e <= c.heat.limit) q.push({ id: "heat", state: "ok", text: tr("nejvyšší teplota {0} je do dovolených {1}", ...t) + where });
      else q.push({ id: "heat", state: "warn", text: tr("nejvyšší teplota {0} je dovoleným {1} tak blízko, že to výpočet nerozhodne", ...t) + where, tip });
    }
    if (therm && top > therm.warm) q.push({ id: "heat", state: "warn", text: tr("při {0} už pevnost a tuhost materiálu klesá, výpočet bere hodnoty pro 20 °C", deg(top)), tip: tr("zadejte mez kluzu pro tuto teplotu (Re=)") });
  }
  if (r.h && !r.h.ok) q.push({ id: "heat", state: "warn", text: tr("přestup tepla je mimo ověřený rozsah vzorců, teploty jsou jen orientační") });
  // výsledek proudění: meze (odpor, tlaková ztráta), var, a proč číslu nevěřit
  const f = r.tunnel && c.flow.way === "out" ? tunnelJudge(r.tunnel, c.flow.cmd, r.m) : r.channel && c.flow.way === "in" ? channelJudge(r.channel, c.flow.cmd, mediumFor(c.flow.cmd)) : null;
  if (f?.state === "bad") q.push({ id: "flow", state: "bad", text: bare(f.text) });
  else if (f?.state === "ok") q.push({ id: "flow", state: "ok", text: bare(f.text) });
  else if (f?.state === "warn") q.push({ id: "flow", state: "warn", text: bare(f.text) });
  if (r.carry !== undefined && r.carry > 0.05) q.push({ id: "model", state: "warn", text: tr("síla přenesená do pevnosti se od výsledku proudění liší o {0} %", Math.round(100 * r.carry)), tip: tr("zadejte menší prvek (síť)") });
  const bad = q.filter((x) => x.state === "bad");
  const warn = q.filter((x) => x.state === "warn");
  const ok = q.filter((x) => x.state === "ok");
  const list = (l: Check[]) => l.map((x) => x.text).join("; ");
  const state = bad.length ? "bad" : warn.length ? "warn" : "ok";
  const text = bad.length ? tr("NEVYHOVUJE: {0}", list(bad)) : !r.sure ? (safety !== undefined && r.dT === undefined && !r.heat && safety >= SPARE * c.safety && !warn.some((x) => x.id === "stress" || x.id === "move") ? tr("NEOVĚŘENO, ALE S VELKOU REZERVOU: i třikrát větší zatížení od proudu by díl unesl; {0}", list([...ok, ...warn])) : tr("NEOVĚŘENO: {0}", list([...ok, ...warn]))) : warn.length ? (ok.some((x) => x.id === "stress") ? tr("VYHOVUJE S VÝHRADOU: {0}", list([...ok, ...warn])) : tr("NEROZHODNUTO: {0}", list([...warn, ...ok]))) : tr("VYHOVUJE: {0}", list(ok));
  return { state, text, checks: q, safety, clear, err };
}

export const inputVerdict = (l: readonly Issue[]): Verdict => {
  const [bad, warn] = [l.filter((q) => q.state === "bad"), l.filter((q) => q.state === "warn")];
  if (bad.length) return { state: "bad", text: tr("ZADÁNÍ NEJDE SPOČÍTAT: {0}", bad.map((q) => q.text).join("; ")) };
  return warn.length ? { state: "warn", text: tr("ZADÁNÍ JDE SPOČÍTAT, ALE POZOR: {0}", warn.map((q) => q.text).join("; ")) } : { state: "ok", text: tr("ZADÁNÍ JE ÚPLNÉ") };
};
export const inputKv = (l: readonly Issue[]): string => kv([["check", "input"], ["bad", l.filter((q) => q.state === "bad").length], ["warn", l.filter((q) => q.state === "warn").length], ["verdict", inputVerdict(l).state]]);

export function coupleKv(r: CoupleOut, c: CoupleCmd, mech: Mech, v: Judged): string {
  const s = r.strength.stat;
  const of = (id: CheckId) => {
    const l = v.checks.filter((q) => q.id === id).map((q) => q.state);
    return l.includes("bad") ? "bad" : l.includes("warn") ? "warn" : l.length ? "ok" : undefined;
  };
  return kv([
    ["flow", r.tunnel ? "outside" : "inside"],
    ["fluid", r.m.name],
    ["rho", num(r.m.rho, 4, "kg/m3")],
    ["re", num(r.tunnel?.re ?? r.channel?.re, 1)],
    ["p.max", num(r.hi, 3, "Pa")],
    ["p.min", num(r.lo, 3, "Pa")],
    ["force", vec(r.force, 5)],
    ["force.err", r.carry === undefined ? undefined : num(100 * r.carry, 2, "%")],
    ["flow.err", num(100 * r.du, 1, "%")],
    ["reliable", r.sure ? "yes" : "no"],
    ["T.fluid", num(r.tf, 2, "C")],
    ["htc", num(r.h?.h, 2, "W/m2K")],
    ["T.max", num(r.heat?.max.v, 2, "C")],
    ["T.min", num(r.heat?.min.v, 2, "C")],
    ["T.rise", num(r.rise, 3, "K")],
    ["dT", num(r.dT, 2, "K")],
    ["material", mech.name],
    ["vm.max", num(s?.vm.v, 4, "MPa")],
    ["vm.at", vec(s?.vm.p, 2)],
    ["vm.face", s && s.vm.face >= 0 ? `F${s.vm.face + 1}` : undefined],
    ["vm.clear", num(s?.clear?.v, 4, "MPa")],
    ["u.max", num(s?.u.v, 6, "mm")],
    ["u.at", vec(s?.u.p, 2)],
    ["err", num(100 * v.err, 1, "%")],
    ["safety", num(v.safety, 3)],
    ["safety.need", num(c.safety, 2)],
    ...(["stress", "move", "heat", "flow", "model"] as const).map((id) => [`check.${id}`, of(id)] as [string, string | undefined]),
    ["mesh.nodes", r.strength.runs.at(-1)?.nodes],
    ["time", num(r.ms / 1000, 1, "s")],
    ["verdict", v.state],
  ]);
}
export function coupleRows(r: CoupleOut, v: Judged): [string, string][] {
  const s = r.strength.stat;
  const F = Math.hypot(...r.force);
  return [
    [tr("Největší tlak na povrchu"), pascal(r.hi)],
    [tr("Nejmenší tlak na povrchu"), pascal(r.lo)],
    ...(r.tunnel ? ([[tr("Síla proudu na díl"), `${newton(F)} ± ${Math.round(100 * r.du)} %`]] as [string, string][]) : []),
    ...(r.h ? ([[tr("Přestup tepla"), `${n3(r.h.h)} W/m²K ± ${Math.round(100 * r.h.e)} %`]] as [string, string][]) : []),
    ...(r.heat ? ([[tr("Teplota dílu"), tr("{0} až {1}", deg(r.heat.min.v), deg(r.heat.max.v))]] as [string, string][]) : r.dT !== undefined ? ([[tr("Díl se ohřeje o"), deg(r.dT)]] as [string, string][]) : []),
    ...(s ? ([[tr("Největší napětí"), `${mpaOf(s.vm.v)} ± ${Math.round(100 * v.err)} %`], [tr("Největší posunutí"), mm(s.u.v)]] as [string, string][]) : []),
    ...(v.safety !== undefined ? ([[tr("Bezpečnost"), times(v.safety)]] as [string, string][]) : []),
  ];
}
export const coupleLimits = (): string => tr("Meze výpočtu: ustálený stav, proudění se počítá kolem nezdeformovaného dílu, materiál je pružný s hodnotami pro 20 °C. Kmitání od vírů, rázy v potrubí, síly od hadic a zátek a tlak hloubky vody v tom nejsou. Je to výpočet, ne schválený návrh.");
export function coupleNotes(r: CoupleOut): string[] {
  const out = [...r.m.notes];
  if (r.tunnel) {
    const rub = Math.hypot(...r.rub);
    const all = Math.hypot(...r.force);
    if (all > 0 && rub > 0.01 * all) out.push(tr("tření {0} je rozložené rovnoměrně na obtékaný povrch", newton(rub)));
  } else out.push(tr("tlak působí na stěny, kterých se tekutina dotýká; vnější povrch je bez tlaku"));
  if (r.tunnel && !r.sure) out.push(...r.tunnel.doubts.map((d) => doubtText(d, r.tunnel!)));
  if (r.channel && !r.sure) out.push(...r.channel.doubts.map((d) => channelDoubt(d, r.channel!)));
  if (r.rise !== undefined) out.push(tr("tekutina se v dílu ohřeje o {0} °C", n3(r.rise)));
  if (r.carry !== undefined) out.push(tr("součet sil v podporách sedí s prouděním do {0} %", fmtNum(Math.max(0.1, 100 * r.carry), 1)));
  return [...new Set(out)];
}
export function coupleLines(r: CoupleOut, v: Judged, name: string): string[] {
  const out = [v.text, tr("Souběh proudění a pevnosti „{0}“: {1}", name, r.m.name)];
  for (const [a, b] of coupleRows(r, v)) out.push(`  ${a}: ${b}`);
  for (const q of v.checks) if (q.tip && q.state !== "ok") out.push(`  → ${q.text.split(" – ")[0]}: ${q.tip}`);
  for (const t of coupleNotes(r)) out.push(`  ℹ ${t}`);
  out.push(coupleLimits());
  return out;
}
