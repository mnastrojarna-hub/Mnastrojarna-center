/** Vlna 28, LT28-09 – slova a jednotky příkazu `let` v cs, en a de. */
import { fold } from "../w28potrubi/units";

const table = <K extends string>(rows: [K, ...string[]][]) => {
  const t: Record<string, K> = Object.create(null);
  for (const [k, ...w] of rows) for (const x of w) t[fold(x)] = k;
  return (s: string | undefined): K | undefined => (s === undefined ? undefined : t[fold(s)]);
};
export type Head =
  | "sample" | "craft" | "name" | "mass" | "inertia" | "fuel" | "wing" | "coef" | "engine" | "leg"
  | "height" | "speed" | "slope" | "bank" | "heading" | "elevator" | "aileron" | "rudder" | "flaps" | "spoilers" | "throttle" | "brake" | "gear"
  | "wind" | "gust" | "temp" | "earth" | "ground" | "runway" | "fail" | "takeoff" | "landing" | "time" | "bound" | "show" | "chart" | "record"
  | "control" | "circuit" | "servo" | "surface" | "pilot" | "damper" | "stick" | "wheel" | "pedals";
export const headOf = table<Head>([
  ["sample", "ukázka", "ukázkové", "sample", "example", "beispiel"],
  ["craft", "drak", "airframe", "flugwerk", "zelle"],
  ["name", "název", "letadlo", "name", "aircraft", "flugzeug"],
  ["mass", "hmotnost", "mass", "weight", "masse"],
  ["inertia", "setrvačnost", "inertia", "trägheit"],
  ["fuel", "palivo", "nádrž", "fuel", "tank", "kraftstoff"],
  ["wing", "křídlo", "wing", "flügel", "tragflügel"],
  ["coef", "součinitele", "derivace", "coefficients", "derivatives", "beiwerte"],
  ["engine", "motor", "engine", "triebwerk"],
  ["leg", "noha", "leg", "strut", "bein"],
  ["height", "výška", "altitude", "height", "höhe"],
  ["speed", "rychlost", "speed", "geschwindigkeit"],
  ["slope", "sklon", "stoupání", "slope", "climb", "bahnneigung", "steigen"],
  ["bank", "náklon", "bank", "querneigung"],
  ["heading", "kurz", "heading", "kurs"],
  ["elevator", "výškovka", "elevator", "höhenruder"],
  ["aileron", "křidélka", "křidélko", "aileron", "ailerons", "querruder"],
  ["rudder", "směrovka", "rudder", "seitenruder"],
  ["flaps", "klapky", "klapka", "flaps", "flap", "klappen", "klappe"],
  ["spoilers", "rušiče", "spoilers", "spoiler", "störklappen"],
  ["throttle", "plyn", "throttle", "schub"],
  ["brake", "brzdy", "brzda", "brakes", "brake", "bremse", "bremsen"],
  ["gear", "podvozek", "gear", "fahrwerk"],
  ["wind", "vítr", "wind"],
  ["gust", "poryv", "gust", "böe"],
  ["temp", "teplota", "temperature", "temperatur"],
  ["earth", "země", "earth", "erde"],
  ["ground", "terén", "terrain", "ground", "gelände"],
  ["runway", "dráha", "runway", "piste", "startbahn", "landebahn"],
  ["fail", "výpadek", "porucha", "failure", "ausfall"],
  ["takeoff", "vzlet", "takeoff", "take-off", "start"],
  ["landing", "přistání", "landing", "landung"],
  ["time", "čas", "time", "zeit"],
  ["bound", "mez", "bound", "grenze"],
  ["show", "sleduj", "show", "zeige"],
  ["chart", "graf", "chart", "diagramm"],
  ["record", "záznam", "record", "aufzeichnung"],
  ["control", "řízení", "controls", "control", "steuerung"],
  ["circuit", "okruh", "circuit", "kreis"],
  ["servo", "servo", "actuator", "stellantrieb"],
  ["surface", "kormidlo", "surface", "ruderfläche"],
  ["pilot", "autopilot"],
  ["damper", "tlumič", "damper", "dämpfer"],
  ["stick", "knipl", "stick", "steuerknüppel"],
  ["wheel", "volant", "wheel", "yoke", "steuerhorn"],
  ["pedals", "pedály", "pedals", "pedale"],
]);
export type Opt =
  | "at" | "from" | "to" | "for" | "step" | "pulse" | "doublet" | "points" | "limits" | "rate" | "cog" | "pair" | "span" | "chord" | "ref" | "mach" | "alpha" | "prop" | "const" | "eta" | "burn" | "idle"
  | "stroke" | "brake" | "steer" | "up" | "down" | "side" | "head" | "length" | "lat" | "lon" | "round" | "rotate" | "pitch" | "max" | "min" | "cas" | "axes" | "plus" | "engine" | "left" | "right" | "lag" | "cycle"
  | "cable" | "signal" | "hand" | "ram" | "delay" | "play" | "stiff" | "acc" | "area" | "arm" | "gain" | "freq" | "circuit" | "yaw";
export const optOf = table<Opt>([
  ["at", "v", "ve", "at", "bei"], ["from", "od", "z", "from", "von", "aus"], ["to", "na", "to", "auf"], ["for", "po", "dobu", "for", "für"],
  ["step", "skok", "step", "sprung"], ["pulse", "pulz", "impuls", "pulse"], ["doublet", "dublet", "doublet", "doppelimpuls"], ["points", "body", "points", "punkte"],
  ["limits", "meze", "limits", "grenzen"], ["rate", "přestavení", "rate", "stellrate"], ["cog", "těžiště", "cog", "cg", "schwerpunkt"], ["pair", "souměrně", "pair", "symmetrisch"],
  ["span", "rozpětí", "span", "spannweite"], ["chord", "tětiva", "hloubka", "chord", "tiefe"], ["ref", "bod", "point", "bezugspunkt"], ["mach", "m", "mach"], ["alpha", "náběh", "alpha", "alfa", "anstellwinkel"],
  ["prop", "vrtule", "propeller", "prop"], ["const", "stálý", "constant", "konstant"], ["eta", "účinnost", "efficiency", "wirkungsgrad"], ["burn", "spotřeba", "consumption", "sfc", "verbrauch"], ["idle", "volnoběh", "idle", "leerlauf"],
  ["stroke", "zdvih", "stroke", "hub"], ["brake", "brzda", "brake", "bremse"], ["steer", "řízená", "řízené", "steered", "gelenkt"],
  ["up", "svislý", "nahoru", "up", "vertical", "vertikal", "zasunutý", "retracted", "eingefahren"], ["down", "dole", "vysunutý", "down", "ausgefahren"], ["side", "boční", "side", "seitlich"], ["head", "čelní", "head", "gegen"], ["length", "délka", "length", "länge"],
  ["lat", "šířka", "latitude", "breite"], ["lon", "východní", "longitude", "länge-ost"], ["round", "kulatá", "round", "rund"], ["rotate", "zvednutí", "rotace", "rotate", "rotation", "abheben"], ["pitch", "příď", "pitch", "nase"],
  ["max", "nejvýš", "max", "höchstens"], ["min", "nejméně", "least", "mindestens"], ["cas", "cas", "údaj", "indicated", "angezeigt"], ["axes", "osy", "axes", "achsen"], ["plus", "odchylka", "offset", "abweichung"],
  ["engine", "motor", "engine", "triebwerk"], ["cycle", "stroj", "turbomachine", "turbomaschine"], ["left", "vlevo", "left", "links"], ["right", "vpravo", "right", "rechts"], ["lag", "náběh-tahu", "lag", "verzögerung"],
  ["cable", "táhla", "cable", "cables", "gestänge"], ["signal", "signál", "signal"], ["hand", "ruční", "rukou", "manual", "hand", "manuell"], ["ram", "hydraulika", "hydraulické", "hydraulic", "hydraulics", "hydraulik", "hydraulisch"],
  ["delay", "zpoždění", "delay", "totzeit"], ["play", "vůle", "play", "backlash", "spiel"], ["stiff", "tuhost", "stiffness", "steifigkeit"], ["acc", "akumulátor", "accumulator", "speicher"], ["area", "plocha", "area", "fläche"],
  ["arm", "rameno", "arm", "hebelarm"], ["gain", "zesílení", "gain", "verstärkung"], ["freq", "frekvence", "frequency", "frequenz"], ["circuit", "okruh", "okruhy", "circuit", "circuits", "kreis", "kreise"], ["yaw", "vybočení", "yaw", "gierdämpfung", "gieren"],
]);

export type Kind = "len" | "speed" | "mach" | "kg" | "angle" | "pc" | "time" | "force" | "power" | "area" | "J" | "temp" | "arate" | "sfc" | "press" | "flow" | "vol" | "freq" | "turn" | "";
const R = Math.PI / 180;
const U: Record<string, [number, Kind]> = {
  m: [1, "len"], mm: [1e-3, "len"], cm: [0.01, "len"], km: [1000, "len"], ft: [0.3048, "len"],
  "m/s": [1, "speed"], "km/h": [1 / 3.6, "speed"], kt: [1852 / 3600, "speed"], "ft/min": [0.3048 / 60, "speed"],
  kg: [1, "kg"], t: [1000, "kg"], "°": [R, "angle"], deg: [R, "angle"], "%": [0.01, "pc"], s: [1, "time"], min: [60, "time"], h: [3600, "time"],
  n: [1, "force"], kn: [1000, "force"], w: [1, "power"], kw: [1000, "power"], mw: [1e6, "power"], m2: [1, "area"], "m²": [1, "area"], kgm2: [1, "J"], "kg·m²": [1, "J"], "kg·m2": [1, "J"],
  k: [1, "temp"], "°c": [1, "temp"], "°/s": [R, "arate"], "deg/s": [R, "arate"], "kg/ns": [1, "sfc"], "g/kns": [1e-6, "sfc"],
  bar: [1e5, "press"], mpa: [1e6, "press"], "l/min": [1 / 60_000, "flow"], l: [1e-3, "vol"], cm2: [1e-4, "area"], "cm²": [1e-4, "area"], ms: [1e-3, "time"], hz: [1, "freq"], "nm/°": [1 / R, "turn"], "knm/°": [1000 / R, "turn"],
};
const NUM = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?)(\D.*)?$/i;
export type Read = { v: number; kind: Kind; next: number; unit?: string; bad?: string };
/** číslo na místě i s jednotkou přilepenou nebo za mezerou; jednotka „m“ proti Machovu číslu rozhoduje volající */
export function readNum(w: readonly string[], i: number): Read | null {
  const m = NUM.exec((w[i] ?? "").replace(/^−/, "-"));
  if (!m) return null;
  const v = Number(m[1].replace(",", "."));
  const unit = (s: string | undefined) => (s === undefined ? undefined : Object.hasOwn(U, s.toLowerCase()) ? U[s.toLowerCase()] : undefined);
  if (m[2]) {
    const u = unit(m[2]);
    return u ? { v: v * u[0], kind: u[1], next: i + 1, unit: m[2] } : { v: NaN, kind: "", next: i + 1, bad: m[2] };
  }
  const u = unit(w[i + 1]);
  // „M 0.8“ za číslem není jednotka, když po něm následuje další číslo
  if (u && !(w[i + 1] === "M" && NUM.test(w[i + 2] ?? ""))) return { v: v * u[0], kind: u[1], next: i + 2, unit: w[i + 1] };
  return { v, kind: "", next: i + 1 };
}
export const isNum = (s: string | undefined): boolean => !!s && NUM.test(s.replace(/^−/, "-"));

/** veličiny k zobrazení: jméno v příkazu, co se za ním rozumí jinak, popisek a jednotka */
export type Shown = { key: string; alias: string[]; /** násobek ze SI a jednotka */ k: number; u: string; kv: string };
const a = (key: string, k: number, u: string, kv: string, ...alias: string[]): Shown => ({ key, k, u, kv, alias });
export const SIGNALS: readonly Shown[] = [
  a("h", 1, "m", "m", "výška", "altitude", "höhe"), a("agl", 1, "m", "m"), a("V", 1, "m/s", "m/s", "rychlost", "speed", "geschwindigkeit"), a("cas", 1, "m/s", "m/s"), a("mach", 1, "", ""), a("gs", 1, "m/s", "m/s"), a("vz", 1, "m/s", "m/s", "stoupání", "climb", "steigen"),
  a("alpha", 1 / R, "°", "deg", "alfa", "náběh"), a("beta", 1 / R, "°", "deg", "vybočení", "sideslip"), a("phi", 1 / R, "°", "deg", "náklon", "bank", "querneigung"), a("theta", 1 / R, "°", "deg", "příď", "pitch", "nase"), a("psi", 1 / R, "°", "deg", "kurz", "heading", "kurs"), a("gamma", 1 / R, "°", "deg", "sklon", "slope"), a("track", 1 / R, "°", "deg"),
  a("p", 1 / R, "°/s", "deg/s"), a("q", 1 / R, "°/s", "deg/s"), a("r", 1 / R, "°/s", "deg/s"), a("nz", 1, "g", "g", "přetížení", "násobek", "load", "last"), a("nx", 1, "g", "g"), a("ny", 1, "g", "g"), a("CL", 1, "", ""), a("CD", 1, "", ""),
  a("thrust", 1e-3, "kN", "kN", "tah", "schub"), a("fuel", 1, "kg", "kg", "palivo", "kraftstoff"), a("flow", 1, "kg/s", "kg/s", "spotřeba"), a("mass", 1e-3, "t", "t", "hmotnost"), a("leg", 1000, "mm", "mm", "podvozek"), a("north", 1e-3, "km", "km"), a("east", 1e-3, "km", "km"),
  a("lat", 1 / R, "°", "deg"), a("lon", 1 / R, "°", "deg"), ...[1, 2, 3, 4].flatMap((i) => [a(`N${i}`, 100, "%", "%"), a(`fan${i}`, 100, "%", "%"), a(`core${i}`, 100, "%", "%")]),
  a("e", 1 / R, "°", "deg", "výškovka", "elevator", "höhenruder"), a("a", 1 / R, "°", "deg", "křidélka", "aileron", "querruder"), a("rud", 1 / R, "°", "deg", "směrovka", "rudder", "seitenruder"), a("f", 1 / R, "°", "deg", "klapky", "flaps", "klappen"), a("s", 1 / R, "°", "deg", "rušiče", "spoilers"), a("thr", 100, "%", "%", "plyn", "throttle"), a("brk", 100, "%", "%", "brzdy", "brakes", "bremsen"),
  ...["A", "B", "C"].map((x) => a(`p${x}`, 1e-5, "bar", "bar")), a("Me", 1e-3, "kN·m", "kNm"), a("Ma", 1e-3, "kN·m", "kNm"), a("Mr", 1e-3, "kN·m", "kNm"), a("Fe", 1, "N", "N"), a("Fa", 1, "N", "N"), a("Fr", 1, "N", "N"),
  a("ec", 1 / R, "°", "deg"), a("ac", 1 / R, "°", "deg"), a("rc", 1 / R, "°", "deg"),
];
/** veličiny, které existují jen s řízením (LT28-10) */
export const RIG_KEYS = new Set(["pA", "pB", "pC", "Me", "Ma", "Mr", "Fe", "Fa", "Fr", "ec", "ac", "rc"]);
export const signal = (name: string): Shown | undefined => SIGNALS.find((s) => s.key === name) ?? SIGNALS.find((s) => fold(s.key) === fold(name) || s.alias.some((x) => fold(x) === fold(name)));
/** části příkazu oddělené středníkem; středník v hranatých závorkách patří dovnitř */
export function splitParts(text: string): string[] {
  const out = [""];
  let deep = 0;
  for (const c of text) {
    if (c === "[") deep++;
    else if (c === "]") deep--;
    if (c === ";" && deep <= 0) out.push("");
    else out[out.length - 1] += c;
  }
  return out.map((t) => t.trim()).filter(Boolean);
}
