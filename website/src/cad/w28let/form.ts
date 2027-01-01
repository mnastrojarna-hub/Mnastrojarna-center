/** Vlna 28, LT28-09 a 10 – okno Let letadla: z polí složí příkaz `let …`, ze kterého se počítá. Okno a text proto dají totéž. */
import { getLang, tr } from "../i18n";

export type PlaneForm = { mass: string; cog: string; inertia: string; fuel: string; wing: string; coef: string; controls: string; engines: string; legs: string };
export type MoveRow = { id: number; ch: "elevator" | "aileron" | "rudder" | "throttle" | "flaps" | "spoilers" | "stick" | "wheel" | "pedals"; how: "step" | "pulse" | "doublet"; v: string; at: string; for: string };
export type Setup = {
  own: boolean;
  /** letadlo z otevřeného draku; `thrust` = tah motoru místo odhadu */
  craft?: boolean;
  thrust?: string; /** motory ze stroje: zadání oběhu, prázdné = podle vzorce */ cycle?: string;
  plane: PlaneForm;
  kind: "fly" | "takeoff" | "landing";
  h: string; speed: string; bank: string; slope: string; flaps: string; fuel: string; runway: string; temp: string;
  wind: string; from: string;
  gust: "" | "up" | "side" | "head"; gustV: string; gustL: string; gustT: string;
  fail: string; failT: string;
  moves: MoveRow[];
  /** řízení: nic = prosté servo, signál a hydraulika, táhla rukou */
  rig: "" | "signal" | "cable";
  delay: string; damper: boolean;
  pilot: boolean; pilotH: string; pilotPsi: string; pilotV: string;
  lost: "" | "A" | "B" | "AB"; lostT: string;
  /** další části zápisu: okruhy, válce, kormidla */
  rigText: string;
  time: string;
  bound: { s: string; max: string; min: string };
  show: string;
};
/** slova příkazu v jazyce programu (ne popisky – ty mají v překladu jiný tvar) */
const SAY = {
  craft: ["drak", "airframe", "flugwerk"],
  let: ["let", "flight", "flug"], sample: ["ukázka", "sample", "beispiel"], mass: ["hmotnost", "mass", "masse"], cog: ["těžiště", "cog", "schwerpunkt"], inertia: ["setrvačnost", "inertia", "trägheit"], fuel: ["palivo", "fuel", "kraftstoff"], wing: ["křídlo", "wing", "flügel"],
  coef: ["součinitele", "coefficients", "beiwerte"], engine: ["motor", "engine", "triebwerk"], leg: ["noha", "leg", "bein"], height: ["výška", "altitude", "höhe"], speed: ["rychlost", "speed", "geschwindigkeit"], slope: ["sklon", "slope", "bahnneigung"], bank: ["náklon", "bank", "querneigung"],
  elevator: ["výškovka", "elevator", "höhenruder"], aileron: ["křidélka", "aileron", "querruder"], rudder: ["směrovka", "rudder", "seitenruder"], flaps: ["klapky", "flaps", "klappen"], spoilers: ["rušiče", "spoilers", "störklappen"], throttle: ["plyn", "throttle", "schub"],
  step: ["skok", "step", "sprung"], pulse: ["pulz", "pulse", "impuls"], doublet: ["dublet", "doublet", "doppelimpuls"], at: ["v", "at", "bei"], for: ["po", "for", "für"], limits: ["meze", "limits", "grenzen"],
  wind: ["vítr", "wind", "wind"], from: ["od", "from", "von"], gust: ["poryv", "gust", "böe"], up: ["svislý", "vertical", "vertikal"], side: ["boční", "side", "seitlich"], head: ["čelní", "head", "gegen"], length: ["délka", "length", "länge"],
  temp: ["teplota", "temperature", "temperatur"], runway: ["dráha", "runway", "piste"], fail: ["výpadek", "failure", "ausfall"], takeoff: ["vzlet", "takeoff", "start"], landing: ["přistání", "landing", "landung"], time: ["čas", "time", "zeit"],
  bound: ["mez", "bound", "grenze"], max: ["nejvýš", "max", "höchstens"], min: ["nejméně", "least", "mindestens"], show: ["sleduj", "show", "zeige"], chart: ["graf", "chart", "diagramm"], record: ["záznam", "record", "aufzeichnung"], pair: ["souměrně", "pair", "symmetrisch"],
  span: ["rozpětí", "span", "spannweite"], chord: ["tětiva", "chord", "tiefe"], alpha: ["náběh", "alpha", "anstellwinkel"], prop: ["vrtule", "propeller", "propeller"], eta: ["účinnost", "efficiency", "wirkungsgrad"], stroke: ["zdvih", "stroke", "hub"], brake: ["brzda", "brake", "bremse"], steer: ["řízená", "steered", "gelenkt"],
  control: ["řízení", "controls", "steuerung"], signal: ["signál", "signal", "signal"], cable: ["táhla", "cables", "gestänge"], delay: ["zpoždění", "delay", "totzeit"], damper: ["tlumič vybočení", "damper yaw", "dämpfer gieren"], pilot: ["autopilot", "autopilot", "autopilot"],
  heading: ["kurz", "heading", "kurs"], lostCircuit: ["porucha okruh", "failure circuit", "ausfall kreis"], stick: ["knipl", "stick", "steuerknüppel"], wheel: ["volant", "wheel", "steuerhorn"], pedals: ["pedály", "pedals", "pedale"],
  machine: ["stroj", "turbomachine", "turbomaschine"],
  circuit: ["okruh", "circuit", "kreis"], acc: ["akumulátor", "accumulator", "speicher"],
} as const;
export type Said = keyof typeof SAY;
export const say = (w: Said): string => SAY[w][{ cs: 0, en: 1, de: 2 }[getLang()]];

/** zadání dvouproudového motoru ve velikosti motorů ukázkového letadla */
export const CYCLE = (): string => ({ cs: "průtok 1100 kg/s obtok 5 dmychadlo 1.6 stlačení 25 teplota 1500 K", en: "flow 1100 kg/s bypass 5 fan-ratio 1.6 ratio 25 temperature 1500 K", de: "durchfluss 1100 kg/s nebenstrom 5 gebläse 1.6 verdichtung 25 temperatur 1500 K" })[getLang()];
/** zadání motoru strojem jako část příkazu let */
export const cycleText = (t: string): string => `${say("machine")} [${t.replace(/[;[\]]/g, " ").trim()}]`;

const clean = (t: string): string => t.replace(/;/g, " ").trim();
/** číslo bez jednotky dostane jednotku pole; nula a prázdné = nezadáno */
const unit = (t: string, u: string): string => (/^[+-]?[\d.,]+$/.test(clean(t)) ? `${clean(t)} ${u}` : clean(t));
const filled = (t: string): boolean => !!clean(t) && !/^0([.,]0+)?$/.test(clean(t));

/** plyn a řídidla se zadávají v procentech zdvihu, kormidla ve stupních */
export const inPercent = (c: MoveRow["ch"]): boolean => c === "throttle" || c === "stick" || c === "wheel" || c === "pedals";

/** malé letadlo jako vzor pro vlastní zadání */
export const ownPlane = (): PlaneForm => ({
  mass: "1200 kg", cog: "2.1 0 0 m", inertia: "1400 4000 4800", fuel: `100 kg ${say("at")} 2.2 1.5 0 m ${say("pair")}`, wing: `17 m² ${say("span")} 10.2 m ${say("chord")} 1.7 m`,
  coef: `${say("alpha")} -8 14 CL0 0.3 CLa 5.5 CD0 0.025 CDk 0.05 Cma -0.9 Cmq -12 Cmad -4 Cmde -1.2 CYb -0.5 CYdr 0.15 Clb -0.08 Clp -0.45 Clr 0.1 Clda -0.2 Cnb 0.07 Cnp -0.03 Cnr -0.12 Cndr -0.08`,
  controls: `${say("elevator")} ${say("limits")} -25 20; ${say("aileron")} ${say("limits")} -20 20; ${say("rudder")} ${say("limits")} -25 25`,
  engines: `3 kN ${say("at")} 0.3 0 0 m ${say("prop")} 120 kW ${say("eta")} 80 %`,
  legs: `${say("at")} 0.6 0 -1.1 m ${say("stroke")} 0.2 m ${say("steer")}; ${say("at")} 2.5 1.3 -1.1 m ${say("stroke")} 0.2 m ${say("brake")} ${say("pair")}`,
});
export const START = (): Setup => ({
  own: false, plane: ownPlane(), kind: "fly", h: "11000", speed: "M 0.8", bank: "", slope: "", flaps: "", fuel: "", runway: "", temp: "",
  wind: "", from: "270", gust: "", gustV: "10", gustL: "100", gustT: "2", fail: "", failT: "5", rig: "", delay: "40", damper: false, pilot: false, pilotH: "", pilotPsi: "", pilotV: "", lost: "", lostT: "5", rigText: "", moves: [], time: "", bound: { s: "", max: "", min: "" }, show: "",
});
export function formLine(s: Setup, o: { chart?: boolean; record?: boolean } = {}): string {
  const out: string[] = [];
  const add = (head: Said, text = "") => out.push(`${say(head)}${text && " "}${text}`);
  const several = (head: Said, text: string) => text.split(";").map((t) => t.trim()).filter(Boolean).forEach((t) => add(head, t));
  if (s.own) {
    const p = s.plane;
    add("mass", `${unit(p.mass, "kg")}${clean(p.cog) && ` ${say("cog")} ${clean(p.cog)}`}`);
    if (clean(p.inertia)) add("inertia", clean(p.inertia));
    if (filled(p.fuel)) several("fuel", p.fuel);
    if (clean(p.wing)) add("wing", clean(p.wing));
    several("coef", p.coef);
    p.controls.split(";").map((t) => t.trim()).filter(Boolean).forEach((t) => out.push(t));
    several("engine", p.engines);
    several("leg", p.legs);
  } else {
    out.push(say(s.craft ? "craft" : "sample"));
    if (s.cycle?.trim()) add("engine", cycleText(s.cycle));
    else if (s.craft && filled(s.thrust ?? "")) add("engine", unit(s.thrust!, "kN"));
    if (clean(s.fuel)) add("fuel", unit(s.fuel, "t"));
  }
  if (s.kind === "fly") {
    if (clean(s.h)) add("height", unit(s.h, "m"));
    if (clean(s.speed)) add("speed", unit(s.speed, "m/s"));
    if (filled(s.bank)) add("bank", unit(s.bank, "°"));
    if (filled(s.slope)) add("slope", unit(s.slope, "°"));
  } else {
    add(s.kind);
    if (s.kind === "landing" && clean(s.speed)) add("speed", unit(s.speed, "m/s"));
    if (clean(s.runway)) add("runway", unit(s.runway, "m"));
  }
  if (filled(s.flaps)) add("flaps", unit(s.flaps, "°"));
  if (filled(s.temp)) add("temp", clean(s.temp));
  if (filled(s.wind)) add("wind", `${unit(s.wind, "m/s")} ${say("from")} ${clean(s.from) || "0"}`);
  if (s.gust) add("gust", `${say(s.gust)} ${unit(s.gustV, "m/s")} ${say("length")} ${unit(s.gustL, "m")} ${say("at")} ${unit(s.gustT, "s")}`);
  for (const m of s.moves) add(m.ch, `${say(m.how)} ${unit(m.v, inPercent(m.ch) ? "%" : "°")} ${say("at")} ${unit(m.at, "s")}${clean(m.for) && ` ${say("for")} ${unit(m.for, "s")}`}`);
  if (clean(s.fail)) add("fail", `${say("engine")} ${clean(s.fail)} ${say("at")} ${unit(s.failT || "0", "s")}`);
  if (s.rig) {
    add("control", `${say(s.rig)}${s.rig === "signal" && filled(s.delay) ? ` ${say("delay")} ${unit(s.delay, "ms")}` : ""}`);
    s.rigText.split(";").map((t) => t.trim()).filter(Boolean).forEach((t) => out.push(t));
    if (s.kind === "fly" && s.pilot) add("pilot", [clean(s.pilotH) && `${say("height")} ${unit(s.pilotH, "m")}`, clean(s.pilotPsi) && `${say("heading")} ${unit(s.pilotPsi, "°")}`, clean(s.pilotV) && `${say("speed")} ${unit(s.pilotV, "m/s")}`].filter(Boolean).join(" "));
    if (s.kind === "fly" && s.damper) add("damper");
    if (s.rig === "signal") for (const c of s.lost) add("lostCircuit", `${c} ${say("at")} ${unit(s.lostT || "0", "s")}`);
  }
  if (filled(s.time)) add("time", unit(s.time, "s"));
  const b = s.bound;
  if (clean(b.s) && (clean(b.max) || clean(b.min))) add("bound", [clean(b.s), clean(b.max) && `${say("max")} ${clean(b.max)}`, clean(b.min) && `${say("min")} ${clean(b.min)}`].filter(Boolean).join(" "));
  if (clean(s.show)) add("show", clean(s.show));
  if (o.chart) add("chart");
  if (o.record) add("record");
  return `${say("let")} ${out.join("; ")}`;
}
export type ExampleId = "trim" | "pull" | "turn" | "gust" | "engine" | "takeoff" | "landing" | "light" | "pilot" | "oneout" | "hydraulics" | "damper" | "cables";
export const EXAMPLES: ExampleId[] = ["trim", "pull", "turn", "gust", "engine", "takeoff", "landing", "light", "pilot", "oneout", "hydraulics", "damper", "cables"];
export const exampleName = (k: ExampleId): string =>
  ({ trim: tr("Vyvážený let ve výšce 11 km"), pull: tr("Odezva na výškovku"), turn: tr("Zatáčka s náklonem 25°"), gust: tr("Svislý poryv"), engine: tr("Výpadek motoru"), takeoff: tr("Vzlet z dráhy"), landing: tr("Přistání"), light: tr("Vlastní malé letadlo"), pilot: tr("Autopilot: nová výška a kurz"), oneout: tr("Autopilot při výpadku motoru"), hydraulics: tr("Ztráta obou hydraulických okruhů"), damper: tr("Boční poryv s tlumičem vybočení"), cables: tr("Malé letadlo řízené táhly") })[k];
export function example(k: ExampleId): Setup {
  const s = START();
  const at = { h: "3000", speed: "150" };
  return {
    trim: s,
    pull: { ...s, ...at, time: "60", moves: [{ id: 1, ch: "elevator" as const, how: "pulse" as const, v: "-1", at: "1", for: "2" }] },
    turn: { ...s, ...at, bank: "25", time: "60" },
    gust: { ...s, gust: "up" as const, time: "20", bound: { s: "nz", max: "2.5", min: "" } },
    engine: { ...s, ...at, fail: "1", failT: "2", time: "60" },
    takeoff: { ...s, kind: "takeoff" as const, flaps: "15", runway: "2500" },
    landing: { ...s, kind: "landing" as const, speed: "", flaps: "30", fuel: "10", runway: "2000" },
    light: { ...s, own: true, h: "1000", speed: "55" },
    pilot: { ...s, ...at, rig: "signal" as const, damper: true, pilot: true, pilotH: "3100", pilotPsi: "90", time: "120" },
    oneout: { ...s, ...at, rig: "signal" as const, damper: true, pilot: true, fail: "1", failT: "5", time: "90" },
    hydraulics: { ...s, ...at, bank: "25", rig: "signal" as const, pilot: true, lost: "AB" as const, lostT: "10", time: "60" },
    damper: { ...s, ...at, rig: "signal" as const, damper: true, gust: "side" as const, time: "30", show: "beta phi rud Mr" },
    cables: { ...s, own: true, h: "1000", speed: "55", rig: "cable" as const, moves: [{ id: 1, ch: "stick" as const, how: "pulse" as const, v: "15", at: "1", for: "2" }], time: "30" },
  }[k];
}
export const channelText = (c: MoveRow["ch"]): string => ({ elevator: tr("výškovka"), aileron: tr("křidélka"), rudder: tr("směrovka"), throttle: tr("plyn"), flaps: tr("klapky"), spoilers: tr("rušiče"), stick: tr("knipl"), wheel: tr("volant"), pedals: tr("pedály") })[c];
export const SHOWN = ["h", "V", "cas", "mach", "vz", "alpha", "beta", "phi", "theta", "psi", "gamma", "p", "q", "r", "nz", "ny", "CL", "CD", "thrust", "fuel", "mass", "leg", "e", "a", "rud", "f", "thr"] as const;
/** veličiny navíc, když je zadané řízení */
export const shownRig = (r: Setup["rig"]): string[] => (!r ? [] : r === "cable" ? ["Fe", "Fa", "Fr", "Me", "Ma", "Mr", "ec"] : ["pA", "pB", "Me", "Ma", "Mr", "ec", "ac", "rc"]);
