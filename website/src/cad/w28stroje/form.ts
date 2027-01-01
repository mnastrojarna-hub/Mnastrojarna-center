/**
 * Vlna 28, SI28-08 – formulář okna Točivé stroje: pole stroje, lopatky po poloměru a stupně se skládají rovnou do řádku `stroj …`.
 * Okno i text proto počítají vždy totéž.
 */
import { tr } from "../i18n";
import type { GoalId } from "./parse";

export type Kind = "prop" | "fan" | "axial" | "radial" | "turbine" | "pump" | "engine";
export type FieldDef = { id: string; label: string; unit: string; v: number; step?: number; min?: number; max?: number; /** do rozkladu dalších údajů */ more?: boolean; hint?: string };
/** řez lopatkou: poloměr v % poloměru kola, tětiva mm, úhel ° */
export type Cut = { r: number; c: number; a: number };
export type Row = { n: number; c: number; in: number; out: number };
export type Stage = { times: number; rotor: Row; stator: Row };
export type Limit = { id: GoalId | ""; v: number };
/** údaje okna; druh stroje má své vlastní, přepnutí nic nesmaže */
export type Form = { num: Record<string, number>; foil: string; from: boolean; cuts: Cut[]; stages: Stage[]; net: boolean; guide: boolean; vaned: boolean; fly: boolean; gas: string; limit: Limit };

const f = (id: string, label: string, unit: string, v: number, o: Omit<FieldDef, "id" | "label" | "unit" | "v"> = {}): FieldDef => ({ id, label, unit, v, min: 0, ...o });
export const kinds = (): { id: Kind; label: string }[] => [
  { id: "prop", label: tr("Vrtule") }, { id: "fan", label: tr("Ventilátor") }, { id: "axial", label: tr("Osový kompresor") }, { id: "radial", label: tr("Odstředivý kompresor") },
  { id: "turbine", label: tr("Osová turbína") }, { id: "pump", label: tr("Odstředivé čerpadlo") }, { id: "engine", label: tr("Dvouproudový motor") },
];
export function fields(k: Kind): FieldDef[] {
  const turn = (v: number, step: number) => f("om", tr("Otáčky"), "ot/min", v, { step });
  switch (k) {
    case "prop":
      return [f("D", tr("Průměr"), "mm", 1800, { step: 10 }), f("hub", tr("Průměr náboje"), "mm", 260, { step: 10 }), f("n", tr("Počet listů"), "", 2, { min: 1, max: 60 }), turn(2400, 50), f("V", tr("Postupná rychlost"), "m/s", 50, { step: 5 }), f("h", tr("Výška nad mořem"), "m", 1000, { step: 500 }), f("set", tr("Natočení celého listu"), "°", 0, { min: -60, max: 60, more: true })];
    case "fan":
      return [f("D", tr("Průměr kola"), "mm", 500, { step: 10 }), f("hub", tr("Průměr náboje"), "mm", 250, { step: 10 }), f("n", tr("Počet lopatek"), "", 8, { min: 1, max: 60 }), turn(1450, 50), f("q", tr("Průtok"), "m3/s", 1.5, { step: 0.1 }), f("dp", tr("Odpor sítě"), "Pa", 120, { step: 10 }), f("set", tr("Natočení celé lopatky"), "°", 0, { min: -60, max: 60, more: true }), f("h", tr("Výška nad mořem"), "m", 0, { step: 500, more: true })];
    case "axial":
      return [f("d1", tr("Patka na vstupu"), "mm", 300, { step: 5 }), f("t1", tr("Špička na vstupu"), "mm", 450, { step: 5 }), f("d2", tr("Patka na výstupu"), "mm", 320, { step: 5 }), f("t2", tr("Špička na výstupu"), "mm", 450, { step: 5 }), turn(10500, 250), f("m", tr("Průtok"), "kg/s", 15, { step: 0.5 }), f("gap", tr("Spára nad lopatkami"), "mm", 0.5, { step: 0.1, more: true }), f("T0", tr("Teplota na vstupu"), "°C", 15, { min: -120, max: 1900, more: true }), f("p0", tr("Tlak na vstupu (absolutní)"), "bar", 1.01325, { step: 0.1, more: true }), f("pre", tr("Předrotace"), "°", 0, { min: -60, max: 60, more: true })];
    case "radial":
      return [f("D2", tr("Průměr kola"), "mm", 160, { step: 5 }), f("b2", tr("Šířka kola na výstupu"), "mm", 7, { step: 0.5 }), f("hub", tr("Náboj v sání"), "mm", 50, { step: 5 }), f("tip", tr("Špička v sání"), "mm", 95, { step: 5 }), f("n", tr("Počet lopatek"), "", 15, { min: 5, max: 60 }), f("b1", tr("Úhel lopatky v sání od osy"), "°", 62, { max: 80 }), f("back", tr("Sklon dozadu na výstupu"), "°", 30, { max: 70 }), turn(38000, 500), f("m", tr("Průtok"), "kg/s", 0.5, { step: 0.05 }), f("D3", tr("Konec difuzoru"), "mm", 180, { step: 5 }), f("gap", tr("Spára nad lopatkami"), "mm", 0.3, { step: 0.1, more: true }), f("split", tr("Mezilopatek"), "", 0, { max: 60, more: true }), f("T0", tr("Teplota na vstupu"), "°C", 15, { min: -120, max: 1900, more: true }), f("p0", tr("Tlak na vstupu (absolutní)"), "bar", 1.01325, { step: 0.1, more: true })];
    case "turbine":
      return [f("d1", tr("Patka na vstupu"), "mm", 180, { step: 5 }), f("t1", tr("Špička na vstupu"), "mm", 250, { step: 5 }), f("d2", tr("Patka na výstupu"), "mm", 176, { step: 5 }), f("t2", tr("Špička na výstupu"), "mm", 254, { step: 5 }), turn(14000, 250), f("m", tr("Průtok"), "kg/s", 3.5, { step: 0.1 }), f("T0", tr("Teplota na vstupu"), "°C", 825, { min: -120, max: 1900, step: 25 }), f("p0", tr("Tlak na vstupu (absolutní)"), "bar", 4, { step: 0.5 }), f("gap", tr("Spára nad lopatkami"), "mm", 0.3, { step: 0.1, more: true })];
    case "pump":
      return [f("D2", tr("Průměr kola"), "mm", 250, { step: 5 }), f("b2", tr("Šířka kola na výstupu"), "mm", 20, { step: 1 }), f("eye", tr("Průměr sání kola"), "mm", 130, { step: 5 }), f("n", tr("Počet lopatek"), "", 7, { min: 3, max: 40 }), f("b1", tr("Úhel lopatky na vstupu"), "°", 18), f("b2a", tr("Úhel lopatky na výstupu"), "°", 25), turn(1450, 50), f("q", tr("Průtok"), "l/min", 1800, { step: 50 }), f("level", tr("Hladina nad čerpadlem"), "m", -2, { min: -20, step: 0.5, hint: tr("záporná = saje") }), f("loss", tr("Ztráta v sání"), "bar", 0.1, { step: 0.05 }), f("t", tr("Teplota vody"), "°C", 20, { max: 100, step: 5, more: true }), f("hub", tr("Náboj v sání"), "mm", 0, { step: 5, more: true }), f("s", tr("Tloušťka lopatky"), "mm", 4, { step: 0.5, more: true }), f("z", tr("Stupňů za sebou"), "", 1, { min: 1, max: 50, more: true })];
    case "engine":
      return [f("m", tr("Průtok vzduchu"), "kg/s", 120, { step: 5 }), f("bpr", tr("Obtokový poměr"), "", 5, { step: 0.5, max: 15 }), f("fpr", tr("Stlačení dmychadla"), "", 1.6, { step: 0.05, max: 4 }), f("opr", tr("Celkové stlačení"), "", 25, { step: 1, max: 60 }), f("T4", tr("Teplota před turbínou"), "K", 1500, { step: 25 }), f("h", tr("Výška letu"), "m", 11000, { step: 500, max: 20000 }), f("M", tr("Mach letu"), "", 0.8, { step: 0.05, max: 0.99 }), f("x", tr("Páka"), "%", 90, { step: 5, max: 100 }), f("eC", tr("Účinnost kompresoru"), "%", 90, { min: 50, max: 100, more: true }), f("eT", tr("Účinnost turbíny"), "%", 90, { min: 50, max: 100, more: true }), f("eF", tr("Účinnost dmychadla"), "%", 90, { min: 50, max: 100, more: true }), f("pb", tr("Ztráta tlaku v komoře"), "%", 5, { max: 30, more: true })];
  }
}
/** jaké meze mají u stroje smysl; `least` = hodnota má být nejméně */
export const limits = (k: Kind): { id: GoalId; label: string; unit: string; least: boolean }[] => {
  const all = {
    thrust: { id: "thrust", label: tr("tah nejméně"), unit: "N", least: true }, power: { id: "power", label: tr("příkon nejvýš"), unit: "kW", least: false }, out: { id: "power", label: tr("výkon nejméně"), unit: "kW", least: true }, eta: { id: "eta", label: tr("účinnost nejméně"), unit: "%", least: true },
    ratio: { id: "ratio", label: tr("stlačení nejméně"), unit: "", least: true }, dp: { id: "dp", label: tr("tlak nejméně"), unit: "Pa", least: true }, head: { id: "head", label: tr("dopravní výška nejméně"), unit: "m", least: true }, sfc: { id: "sfc", label: tr("spotřeba nejvýš"), unit: "g/(kN·s)", least: false },
  } as const;
  const use: Record<Kind, (keyof typeof all)[]> = { prop: ["thrust", "power", "eta"], fan: ["dp", "power", "eta"], axial: ["ratio", "power", "eta"], radial: ["ratio", "power", "eta"], turbine: ["out", "eta"], pump: ["head", "power", "eta"], engine: ["thrust", "sfc"] };
  return use[k].map((x) => all[x]);
};
export function start(k: Kind): Form {
  const row = (n: number, c: number, a: number, b: number): Row => ({ n, c, in: a, out: b });
  return {
    num: Object.fromEntries(fields(k).map((x) => [x.id, x.v])), foil: k === "prop" ? "4412" : "clark-y", from: false, net: k === "fan", guide: false, vaned: true, fly: true, gas: k === "turbine" ? "spaliny" : "vzduch", limit: { id: "", v: 0 },
    cuts: k === "prop" ? [{ r: 20, c: 130, a: 48 }, { r: 50, c: 145, a: 27 }, { r: 75, c: 120, a: 19 }, { r: 100, c: 70, a: 14 }] : [{ r: 50, c: 80, a: 38 }, { r: 100, c: 80, a: 20 }],
    stages: [k === "turbine" ? { times: 1, stator: row(44, 30, 0, 65), rotor: row(50, 25, 30, 62) } : { times: 1, rotor: row(31, 40, 52, 40), stator: row(37, 40, 30, 5) }],
  };
}
const n = (v: number | undefined): string => String(Number((v ?? 0).toPrecision(8)));
const rowText = (w: string, r: Row): string => `${w} ${n(r.n)} tětiva ${n(r.c)} úhly ${n(r.in)}/${n(r.out)}`;
/** řádek příkazu z okna */
export function formLine(k: Kind, o: Form): string {
  const g = o.num;
  const w: string[] = [];
  /** údaj jen když není nulový */
  const some = (v: number | undefined, t: string) => (v ? w.push(t) : 0);
  const blades = () => {
    if (o.from) w.push("díl");
    else {
      const c = [...o.cuts].sort((a, b) => a.r - b.r);
      w.push(`průměr ${n(g.D)} náboj ${n(g.hub)} lopatek ${n(g.n)}`);
      w.push(c.length > 1 ? `tětiva ${c.map((x) => `${n(x.r / 100)}:${n(x.c)}`).join(" ")} úhel ${c.map((x) => `${n(x.r / 100)}:${n(x.a)}`).join(" ")}` : `tětiva ${n(c[0]?.c)} úhel ${n(c[0]?.a)}`);
    }
    some(g.set, `natočení ${n(g.set)}`);
    w.push(`profil ${o.foil} otáčky ${n(g.om)}`);
  };
  const inlet = () => w.push(`plyn ${o.gas} vstup ${n(g.T0)} °C ${n(g.p0)} bar`);
  const ring = () => w.push(`průřez ${n(g.d1)}/${n(g.t1)} na ${n(g.d2)}/${n(g.t2)} otáčky ${n(g.om)} průtok ${n(g.m)} kg/s`);
  const stages = () => o.stages.forEach((s) => w.push(`; stupeň ${n(s.times)}x ${k === "turbine" ? `${rowText("stator", s.stator)} ${rowText("rotor", s.rotor)}` : `${rowText("rotor", s.rotor)} ${rowText("stator", s.stator)}`}`));
  if (k === "prop") w.push("vrtule"), blades(), w.push(`rychlost ${n(g.V)} m/s výška ${n(g.h)} m`);
  else if (k === "fan") {
    w.push("ventilátor"), blades(), w.push(o.net ? `síť ${n(g.dp)} Pa při ${n(g.q)} m3/s` : `průtok ${n(g.q)} m3/s`);
    if (o.guide) w.push("rozváděč");
    some(g.h, `výška ${n(g.h)} m`);
  } else if (k === "axial") w.push("kompresor osový"), ring(), inlet(), some(g.gap, `spára ${n(g.gap)}`), some(g.pre, `předrotace ${n(g.pre)}`), stages();
  else if (k === "turbine") w.push("turbína"), ring(), inlet(), some(g.gap, `spára ${n(g.gap)}`), stages();
  else if (k === "radial") {
    w.push(`kompresor odstředivý kolo ${n(g.D2)} šířka ${n(g.b2)} sání ${n(g.hub)}/${n(g.tip)} lopatek ${n(g.n)} úhel ${n(g.b1)} sklon ${n(g.back)} otáčky ${n(g.om)} průtok ${n(g.m)} kg/s`), inlet();
    some(g.split, `mezilopatek ${n(g.split)}`), some(g.gap, `spára ${n(g.gap)}`), some(g.D3, `difuzor ${n(g.D3)}${o.vaned ? " lopatkový" : ""}`);
  } else if (k === "pump") w.push(`čerpadlo kolo ${n(g.D2)} šířka ${n(g.b2)} sání ${g.hub ? `${n(g.hub)}/` : ""}${n(g.eye)} lopatek ${n(g.n)} úhly ${n(g.b1)}/${n(g.b2a)} tloušťka ${n(g.s)} stupňů ${n(g.z)} otáčky ${n(g.om)} průtok ${n(g.q)} l/min voda ${n(g.t)}; hladina ${n(g.level)} m ztráta ${n(g.loss)} bar`);
  else {
    w.push(`motor průtok ${n(g.m)} kg/s obtok ${n(g.bpr)} dmychadlo ${n(g.fpr)} stlačení ${n(g.opr)} teplota ${n(g.T4)} K účinnost kompresor ${n(g.eC)} % účinnost turbína ${n(g.eT)} % účinnost dmychadlo ${n(g.eF)} % ztráta komora ${n(g.pb)} %`);
    if (o.fly) w.push(`; let výška ${n(g.h)} m Mach ${n(g.M)} páka ${n(g.x)} %`);
  }
  const l = limits(k).find((x) => x.id === o.limit.id);
  if (l && o.limit.v > 0) w.push(`; mez ${({ thrust: "tah", power: "příkon", eta: "účinnost", ratio: "stlačení", dp: "tlak", head: "dopravní výška", sfc: "spotřeba" } as const)[l.id]} ${l.least ? "nejméně" : "nejvýš"} ${n(o.limit.v)}${l.unit && l.id !== "sfc" ? ` ${l.unit}` : ""}`);
  return `stroj ${w.join(" ").replace(/ ;/g, ";")}`;
}
