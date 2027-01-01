/** Vlna 28, LT28-06 – okno Soustava: řádky prvků, ukázky a složení příkazu. Okno počítá ze stejného příkazu jako text. */
import { getLang, tr } from "../i18n";
import { id } from "./model";
import { sampleOf } from "./parse";
import { optOf, type Word } from "./words";

export type Row = { id: number; name: string; /** druh a údaje, jak se píšou za rovnítko */ text: string };
export type Setup = { time: string; goal: { s: string; to: string; tol: string; by: string; over: string }; bound: { s: string; max: string; min: string }; show: string };
export type Group = { title: string; kinds: Word[] };
export const GROUPS = (): Group[] => [
  { title: tr("Zdroje signálu"), kinds: ["step", "ramp", "sine", "series", "const", "input"] },
  { title: tr("Regulátory"), kinds: ["pid", "relay", "sum", "gain", "limit", "slew"] },
  { title: tr("Mechanika"), kinds: ["mass", "rotor", "spring", "damper", "force", "torque", "gear", "screw", "pinion", "lever", "stopper"] },
  { title: tr("Pohony"), kinds: ["motor", "circuit", "hydro", "pneu"] },
  { title: tr("Bloky"), kinds: ["lag", "pt2", "tf", "int", "der", "delay", "dead", "play", "table", "map", "mul", "div", "abs", "sqrt", "square", "sin", "cos", "hold", "ztf"] },
  { title: tr("Logika"), kinds: ["more", "less", "and", "or", "not", "switch", "latch", "timer", "states"] },
];
export const kindLabel = (w: Word): string =>
  ({
    step: tr("skok hodnoty"), ramp: tr("rampa"), sine: tr("sinus"), series: tr("průběh z bodů"), const: tr("stálá hodnota"), input: tr("vstup zvenčí"),
    pid: tr("regulátor PID"), relay: tr("relé s hysterezí"), sum: tr("součet a rozdíl"), gain: tr("zesílení"), limit: tr("omezení"), slew: tr("omezení strmosti"),
    mass: tr("posuvná hmota"), rotor: tr("rotační hmota"), spring: tr("pružina"), damper: tr("tlumič"), force: tr("síla"), torque: tr("moment"), gear: tr("převod"), screw: tr("pohybový šroub"), pinion: tr("pastorek a hřeben"), lever: tr("páka"), stopper: tr("pružný doraz"),
    motor: tr("stejnosměrný motor"), circuit: tr("elektrický obvod"), hydro: tr("hydraulický válec"), pneu: tr("pneumatický válec"),
    lag: tr("filtr 1. řádu"), pt2: tr("kmitavý článek 2. řádu"), tf: tr("obecný přenos"), int: tr("integrál"), der: tr("derivace s filtrem"), delay: tr("dopravní zpoždění"), dead: tr("necitlivost"), play: tr("vůle"), table: tr("tabulka"), map: tr("tabulka ze dvou veličin"),
    mul: tr("součin"), div: tr("podíl"), abs: tr("absolutní hodnota"), sqrt: tr("odmocnina"), square: tr("druhá mocnina"), sin: tr("sinus úhlu"), cos: tr("kosinus úhlu"), hold: tr("vzorkování"), ztf: tr("číslicový přenos"),
    more: tr("větší než"), less: tr("menší než"), and: tr("zároveň"), or: tr("nebo"), not: tr("opak"), switch: tr("přepínač"), latch: tr("paměť"), timer: tr("časovač"), states: tr("stavy"),
  })[w];
/** nový řádek se vzorem; jméno se nesmí opakovat */
export function newRow(kind: Word, rows: readonly Row[]): Row {
  const [name, ...rest] = sampleOf(kind).replace(/\[[^\]]*\]/g, "").split("=");
  return addRow(rows, name.trim(), rest.join("=").trim());
}
function addRow(rows: readonly Row[], name: string, text: string): Row {
  const used = new Set(rows.map((r) => id(r.name)));
  let free = name;
  for (let k = 2; used.has(id(free)); k++) free = `${name}${k}`;
  return { id: 1 + Math.max(0, ...rows.map((r) => r.id)), name: free, text };
}
const EMPTY: Setup = { time: "2 s", goal: { s: "", to: "", tol: "", by: "", over: "" }, bound: { s: "", max: "", min: "" }, show: "" };
/** slova příkazu v jazyce programu (ne popisky – ty mají v překladu jiný tvar) */
const SAY = {
  system: ["soustava", "system", "system"], goal: ["cíl", "goal", "ziel"], within: ["do", "within", "innerhalb"], over: ["přejezd", "overshoot", "überschwingen"], bound: ["mez", "bound", "grenze"], max: ["nejvýš", "max", "höchstens"],
  min: ["nejméně", "least", "mindestens"], show: ["sleduj", "show", "zeige"], time: ["čas", "time", "zeit"], chart: ["graf", "chart", "diagramm"], scheme: ["schéma", "scheme", "schema"],
} as const;
export const say = (w: keyof typeof SAY): string => SAY[w][{ cs: 0, en: 1, de: 2 }[getLang()]];
const clean = (t: string): string => t.replace(/;/g, " ").trim();
export function formLine(rows: readonly Row[], c: Setup): string {
  const seg = rows.map((r) => `${r.name.trim().replace(/[\s;=]+/g, "") || "?"} = ${clean(r.text)}`);
  const add = (head: string, parts: [string, string][]) => {
    const got = parts.filter(([, v]) => clean(v));
    if (got.length) seg.push([head, ...got.map(([w, v]) => `${w}${w && " "}${clean(v)}`)].join(" "));
  };
  const { goal: g, bound: b } = c;
  if (clean(g.s)) add(say("goal"), [["", g.s], ["", g.to], ["±", g.tol], [say("within"), g.by], [say("over"), g.over]]);
  if (clean(b.s)) add(say("bound"), [["", b.s], [say("max"), b.max], [say("min"), b.min]]);
  add(say("show"), [["", c.show]]);
  seg.push(`${say("time")} ${clean(c.time) || "1 s"}`);
  return `${say("system")} ${seg.join("; ")}`;
}
export type ExampleId = "mass" | "drive" | "table" | "servo" | "relay";
export const EXAMPLES: ExampleId[] = ["mass", "drive", "table", "servo", "relay"];
export const exampleName = (k: ExampleId): string =>
  ({ mass: tr("Hmota s pružinou a tlumičem"), drive: tr("Motor s regulátorem otáček a skokem zátěže"), table: tr("Stůl na pohybovém šroubu s regulací polohy"), servo: tr("Hydraulické servo se zátěží"), relay: tr("Ohřev s dvoupolohovým regulátorem") })[k];
export const exampleLine = (k: ExampleId): string =>
  ({
    mass: tr("soustava M = hmota 2 kg; K = pružina M 200 N/m; B = tlumič M 8 Ns/m; F = síla M 20 N; čas 3 s; cíl M.x 100 mm ±5 % do 2 s"),
    drive: tr("soustava w = skok 1500 ot/min; e = w - M.v; u = pid e P 0.2 I 10 meze -24 24; M = motor R 0.5 L 1 mH k 0.05 J 1e-4 napětí u; z = skok -0.1 Nm v 0.2 s; Zt = moment M z; čas 0.5 s; cíl M.v 1500 ot/min ±1 % do 0.3 s"),
    table: tr("soustava w = skok 50 mm; e = w - S.x; u = pid e P 800 D 20 meze -24 24; M = motor R 0.5 L 1 mH k 0.05 J 1e-4 napětí u; S = šroub M stoupání 10 mm hmota 20 kg tření 30 N; čas 1 s; cíl S.x 50 mm ±1 mm do 0.6 s přejezd 5 %; mez M.i nejvýš 60 A"),
    servo: tr("soustava w = skok 300 mm; e = w - V.x; u = zesílení e 20; V = hydraulika servo 63/36 zdvih 400 tlak 160 bar čerpadlo 40 l/min ventil 40 l/min 70 bar hmotnost 500 řízení u počátek 100; f = skok -10 kN v 1.5 s; Z = síla V f; čas 2 s; cíl V.x 300 mm ±1 mm do 1.8 s; mez V.pa nejvýš 250 bar"),
    relay: tr("soustava r = relé T 80 76 výstup 0 1000; q = zesílení r 0.12; T = přenos q 1 / 200 1; čas 600 s; mez T nejvýš 90; sleduj T r"),
  })[k];
/** příkaz → okno; co okno nemá, zůstane vynechané */
export function openLine(line: string): { rows: Row[]; setup: Setup } {
  const rows: Row[] = [];
  const setup: Setup = { ...EMPTY, goal: { ...EMPTY.goal }, bound: { ...EMPTY.bound } };
  const body = line.trim().replace(/^\S+\s+/, "");
  for (const seg of body.split(";").map((t) => t.trim()).filter(Boolean)) {
    const eq = /^([^\s=]+)\s*=\s*([\s\S]*)$/.exec(seg);
    if (eq) {
      rows.push({ id: rows.length + 1, name: eq[1], text: eq[2] });
      continue;
    }
    const [head, ...w] = seg.split(/\s+/);
    const o = optOf(head);
    if (o === "time") setup.time = w.join(" ");
    else if (o === "show") setup.show = w.join(" ");
    else if (o === "goal" || o === "bound") {
      const t: Record<string, string> = o === "goal" ? setup.goal : setup.bound;
      t.s = w[0] ?? "";
      let at = o === "goal" ? "to" : "max";
      for (const x of w.slice(1)) {
        const k = { tol: "tol", within: "by", over: "over", max: "max", min: "min" }[optOf(x) as string];
        if (k) (at = k), (t[at] = "");
        else if (x.startsWith("±")) (at = "tol"), (t[at] = x.slice(1));
        else t[at] = `${t[at]} ${x}`.trim();
      }
    }
  }
  return { rows, setup };
}
/** signály k výběru: jméno prvku, u těles a pohonů s tečkou */
export function signalsOf(rows: readonly Row[], kindOf: (t: string) => Word | undefined): string[] {
  return rows.flatMap((r) => {
    const k = kindOf(r.text.split(/\s+/)[0]);
    if (k === "mass" || k === "rotor" || k === "gear" || k === "screw" || k === "pinion" || k === "lever") return [`${r.name}.x`, `${r.name}.v`];
    if (k === "motor") return [`${r.name}.v`, `${r.name}.x`, `${r.name}.i`];
    if (k === "hydro" || k === "pneu") return [`${r.name}.x`, `${r.name}.v`, `${r.name}.pa`, `${r.name}.pb`];
    if (k === "spring" || k === "damper" || k === "force" || k === "torque" || k === "stopper") return [`${r.name}.F`];
    return k === "circuit" ? [] : [r.name];
  });
}
