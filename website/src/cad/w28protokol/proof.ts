/**
 * Vlna 28, LT28-01 – jednotný protokol ověřeného výsledku. Každý výpočet vydá svůj strojový řádek jako dřív a z něj se tady složí
 * stejně stavěný protokol: hodnota, jednotka, nejistota nebo odchylka proti referenci, ověřený rozsah, předpoklady a stav.
 * Nic se znovu nepočítá; stejný protokol jde do konzole, CLI i okna.
 */
import { kv } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import { openItems } from "./open";
import { NAMES, SPECS, type CalcId, type Kv, type Spec } from "./specs";

export type ProofState = "verified" | "outside" | "unverified";
/** prostá data – projde z pracovního vlákna */
export type Proof = { calc: CalcId; state: ProofState; /** strojový řádek */ kv: string; title: string; head: string; rows: [name: string, text: string][] };

/** `klíč=hodnota` řádku do mapy; první výskyt klíče platí */
export function readKv(line: string): Kv {
  const out: Kv = new Map();
  for (const m of line.matchAll(/(?:^|\s)([A-Za-z][\w.]*)=(?:"((?:[^"\\]|\\.)*)"|(\S+))/g)) if (!out.has(m[1])) out.set(m[1], m[2] ?? m[3]);
  return out;
}

type Calcs = { [kind: string]: (k: Kv) => (CalcId | false)[] };
const turbo = new Set<string>(Object.keys(SPECS).filter((x) => x.startsWith("turbo.")));
/** které výpočty jsou v řádku dané operace */
const CALCS = {
  flow: (k) => [k.has("piston") ? "flow.cylinder" : "flow.pipe"],
  belt: (k) => [k.has("width") ? "belt.timing" : "belt.v"],
  hydro: (k) => [k.has("steps") ? "hydro.steps" : k.has("shock") ? "hydro.surge" : k.has("gain") ? "hydro.servo" : k.has("oil") ? "hydro.acc" : "hydro.cylinder"],
  pneu: (k) => [k.has("steps") ? "pneu.steps" : k.has("volume") ? "pneu.tank" : k.has("force.out") ? "pneu.design" : "pneu.cylinder"],
  circuit: (k) => [k.has("part") || k.has("logic") || k.has("state") ? "circuit.parts" : "circuit", k.has("motor.start") && "circuit.async", (k.has("fuse.trip") || k.has("short.trip")) && "circuit.protect"],
  system: () => ["system"],
  flight: (k) => {
    const c = k.get("case");
    return c === "takeoff" ? ["flight.ground", "flight.takeoff"] : c === "landing" ? ["flight.landing"] : [c === "trim" ? "flight.trim" : "flight.time"];
  },
  cockpit: () => ["cockpit"],
  turbo: (k) => {
    const id = `turbo.${k.get("machine")}`;
    if (!turbo.has(id)) throw new Error(`protokol: neznámý stroj ${id}`);
    return [id as CalcId];
  },
  strength: (k) => [k.has("vm.max") && "strength.static", k.has("fatigue.limit") && "strength.fatigue", k.has("modes") && "strength.modes"],
  heat: (k) => ["heat", k.has("vm.max") && "heat.stress"],
  tunnel: () => ["tunnel"],
  channel: () => ["channel"],
  couple: () => ["couple"],
  airframe: () => ["airframe"],
  aero: () => ["aero"],
  wingload: (k) => ["wingload", k.get("life") === "unverified" && "wingload.life"],
  print: () => ["print.support", "print.mass"],
} satisfies Calcs;
export type CalcKind = keyof typeof CALCS;
export const CALC_KINDS = Object.keys(CALCS) as CalcKind[];

/** protokoly výsledku operace `kind` z jejího strojového řádku (kabina: řádky přístrojů za sebou) */
export function proofsOf(kind: CalcKind, line: string): Proof[] {
  const k = readKv(line);
  return CALCS[kind](k).filter((x): x is CalcId => !!x).map((id) => prove(id, SPECS[id](), k));
}

/** důvod, proč výsledek leží mimo ověřený rozsah */
function outside(s: Spec, k: Kv): string | undefined {
  const own = s.out?.(k);
  if (own || k.get("reliable") !== "no") return own;
  const d = k.get("doubts") ?? "";
  return /^[a-z]/.test(d) ? d : "range";
}
/** číslo podle jazyka, jiný zápis beze změny */
const say = (v: string): string => (v && Number.isFinite(Number(v)) ? Number(v).toLocaleString(cadLocale(), { maximumSignificantDigits: 5 }) : /^[-\d.]+(,[-\d.]+)+$/.test(v) ? v.split(",").map(say).join("; ") : v);
/** jednotka strojového řádku pro lidi */
const sayUnit = (u: string): string => ({ deg: "°", C: "°C", cm3: "cm³" })[u] ?? u;
/** `1.8..2.0s`, `10%` slovy */
const sayErr = (v: string): string => v.split("..").map((x) => x.replace(/^(<?)([\d.]+)(.*)$/, (_, a: string, n: string, u: string) => `${a && "< "}${say(n)}${u && ` ${sayUnit(u)}`}`)).join(" – ");
function prove(calc: CalcId, s: Spec, k: Kv): Proof {
  const key = s.keys.find((x) => k.has(x));
  const raw = key ? k.get(key)! : "";
  const q = /^(-?[\d.]+(?:e[+-]?\d+)?)([a-z%][^,:]*)?$/i.exec(raw);
  const [value, unit] = q ? [q[1], q[2]] : [raw, undefined];
  const err = s.err?.(k);
  const why = outside(s, k);
  // únavu spočítanou týmž příkazem nese vlastní protokol
  const open = openItems(calc).filter((a) => a[0] !== "fatigue" || !k.has("fatigue.limit"));
  // bez nezávislé reference se nic nevydává za ověřené
  const state: ProofState = !s.refs.length ? "unverified" : why ? "outside" : "verified";
  const line = kv([
    ["calc", calc],
    ["state", state],
    ["why", state === "outside" ? why : undefined],
    ["of", key],
    ["value", value || "-"],
    ["unit", unit],
    ["err", err ?? (s.dev === undefined ? "unknown" : undefined)],
    ["dev", s.dev === undefined ? undefined : `${s.dev}%`],
    ["covers", s.keys.filter((x) => k.has(x)).join(",")],
    ["range", s.range[0]],
    ["assume", s.assume.map((a) => a[0]).join(",")],
    ["open", open.map((a) => a[0]).join(",") || undefined],
    ["ref", s.refs.map((r) => r.code).join(",") || "none"],
  ]);
  const head = state === "verified" ? tr("Ověřeno") : state === "outside" ? tr("Mimo ověřený rozsah") : tr("Neověřeno");
  const rows: Proof["rows"] = [
    [tr("Hodnota"), key ? `${NAMES()[key] ?? key} ${say(value)}${unit ? ` ${sayUnit(unit)}` : ""}` : "–"],
    [tr("Nejistota výpočtu"), err !== undefined ? sayErr(err) : tr("program ji neodhaduje")],
    [tr("Odchylka proti referenci"), s.dev === undefined ? tr("není s čím srovnat") : tr("v ověřovacích úlohách do {0} %", s.dev.toLocaleString(cadLocale()))],
    ...(s.refs.length ? [[tr("Porovnáno s"), s.refs.map((r) => r.text).join(", ")] as [string, string]] : []),
    [tr("Ověřený rozsah"), s.range[1]],
    [tr("Předpoklady"), s.assume.map((a) => a[1]).join("; ")],
    ...(open.length ? [[tr("Neposuzuje"), open.map((a) => a[1]).join("; ")] as [string, string]] : []),
  ];
  return { calc, state, kv: line, title: s.title, head, rows };
}
/** řádky protokolu pro konzoli */
export const proofLines = (p: Proof): string[] => [
  `${p.title}: ${p.head.toLowerCase()}${p.state === "verified" ? "" : ` – ${p.state === "outside" ? tr("číslo ber jen orientačně") : tr("chybí nezávislé srovnání, číslo ber jen orientačně")}`}`,
  ...p.rows.map(([a, b]) => `  ${a}: ${b}`),
];
