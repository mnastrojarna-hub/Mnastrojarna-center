/** Vlna 28, SI28-16 – zadání z okna jako řádek příkazu: tentýž výpočet zapíše do protokolu a jde ho zopakovat textem. */
import { DM3SBAR, type Orifice } from "./air";
import type { PneuCmd } from "./parse";
import type { CylSpec, Supply } from "./sim";

const N = (v: number) => String(Number(v.toPrecision(8)));
const way = (o: Orifice) => `C ${N(o.C / DM3SBAR)} b ${N(o.b)}`;

function cylWords(c: CylSpec, soft?: number): string[] {
  const w: string[] = [`zdvih ${N(c.stroke * 1000)}`];
  const type = c.spring ? "3/2 " : c.valve.center ? `5/3 ${{ closed: "zavřený", vented: "odvětraný", pressure: "natlakovaný" }[c.valve.center]} ` : "";
  w.push(`rozvodič ${type}${way(c.valve)}`);
  if (c.valve.shift !== undefined) w.push(`přestavení ${N(c.valve.shift * 1000)} ms`);
  if (c.spring && !c.spring.auto) w.push(`pružina ${N(c.spring.f0)} ${N(c.spring.f1)}`);
  if (c.mass !== undefined) w.push(`hmotnost ${N(c.mass)}`);
  if (c.angle) w.push(`sklon ${N(c.angle)}`);
  if (c.load) w.push(`síla ${N(c.load.f)} N${c.load.pull ? " tahem" : ""}`);
  if (c.friction) w.push(`tření ${N(c.friction.dry)}${c.friction.start === undefined ? "" : ` rozjezd ${N(c.friction.start)}`}`);
  if (c.hose) w.push(`hadice ${N(c.hose.d * 1000)} délka ${N(c.hose.l)}`);
  const t = c.throttle;
  for (const [k, word] of [["out", "vysouvání"], ["in", "zasouvání"]] as const) if (t?.[k] !== undefined) w.push(`škrcení ${t.meterIn ? "přívod " : ""}${word} ${N(t[k]! / DM3SBAR)}`);
  if (soft !== undefined) w.push(`tlumení ${N(soft * 1000)}`);
  else if (c.cushion) w.push(`tlumení ${N(c.cushion.l * 1000)} C ${N(c.cushion.out / DM3SBAR)}`);
  if (c.dead !== undefined) w.push(`mrtvý ${N(c.dead * 1e6)} cm3`);
  return w;
}
const supplyWords = (s: Supply): string[] => [`tlak ${N(s.p / 1e5)} bar`, ...(s.tank === undefined ? [] : [`vzdušník ${N(s.tank * 1000)} l`]), ...(s.feed ? [`přívod ${way(s.feed)}`] : [])];
const rod = (c: Pick<CylSpec, "D" | "d">) => `${N(c.D * 1000)}/${N(c.d * 1000)}`;

export function pneuLine(c: PneuCmd): string {
  const w = ["pneumatika"];
  if (c.k === "cylinder") {
    const j = c.job;
    w.push("válec", rod(j.c), ...supplyWords(j.s), ...cylWords(j.c, j.soft));
    if (j.way) w.push(j.way === "out" ? "vysunout" : "zasunout");
    if (j.stopAt !== undefined) w.push(`zastavit ${N(j.stopAt * 1000)}`);
    if (j.limit !== undefined) w.push(`dovoleno ${N(j.limit)} s`);
    if (j.impact !== undefined) w.push(`dopad ${N(j.impact)} m/s`);
    if (j.rate !== undefined) w.push(`cykly ${N(j.rate)}/min`);
  } else if (c.k === "tank") {
    const q = c.in;
    w.push(`nádoba ${N(q.V * 1000)} l`, q.fill ? "plnění" : "vyprázdnění", `tlak ${N(q.p / 1e5)} bar`);
    if (q.from !== undefined && q.fill) w.push(`z ${N(q.from / 1e5)} bar`);
    if (q.to !== undefined) w.push(`do ${N(q.to / 1e5)} bar`);
    w.push(way(q.o));
    if (q.heat !== undefined) w.push(q.heat ? "izotermicky" : "adiabaticky");
    if (q.limit !== undefined) w.push(`dovoleno ${N(q.limit)} s`);
  } else if (c.k === "design") {
    const q = c.in;
    w.push(`návrh síla ${N(q.f)} N`);
    if (q.pull) w.push("tahem");
    w.push(`zdvih ${N(q.stroke * 1000)}`);
    if (q.time !== undefined) w.push(`čas ${N(q.time)} s`);
    w.push(`tlak ${N(q.p / 1e5)} bar`);
    if (q.mass !== undefined) w.push(`hmotnost ${N(q.mass)}`);
    if (q.angle) w.push(`sklon ${N(q.angle)}`);
    if (q.use !== undefined) w.push(`rezerva ${N(100 * (1 - q.use))}`);
    if (q.series) w.push(`řada ${q.series.slice(3)}`);
    if (q.D) w.push(`průměr ${N(q.D * 1000)}`);
    if (q.mount) w.push(q.mount === "guided" ? "vedené" : "volné");
    if (q.safety !== undefined) w.push(`bezpečnost ${N(q.safety)}`);
    if (q.hose) w.push(`hadice ${N(q.hose.d * 1000)} délka ${N(q.hose.l)}`);
    if (q.cushion !== undefined) w.push(`tlumení ${N(q.cushion * 1000)}`);
    if (q.friction !== undefined) w.push(`tření ${N(q.friction)}`);
    if (q.rate !== undefined) w.push(`cykly ${N(q.rate)}/min`);
  } else {
    const j = c.job;
    w.push("kroky");
    for (const s of j.steps) w.push(s.moves.map((m) => `${m.id}${m.out ? "+" : "-"}`).join("&"), ...(s.wait ? [`prodleva ${N(s.wait)} s`] : []));
    w.push(...supplyWords(j.s));
    if (j.limit !== undefined) w.push(`dovoleno ${N(j.limit)} s`);
    for (const q of j.cyls) w.push(`válec ${q.id} ${rod(q.c)}`, ...cylWords(q.c));
  }
  if (c.chart) w.push("graf");
  return w.join(" ");
}
