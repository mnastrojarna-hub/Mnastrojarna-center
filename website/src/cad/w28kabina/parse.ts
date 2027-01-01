/**
 * Vlna 28, LT28-11 – příkaz `kabina …` (EN, DE `cockpit`): letadlo a podmínky se píšou stejně jako v `let`, navíc povely pilota v čase.
 *
 *   kabina ukázka; výška 3 km; rychlost 150 m/s; knipl 10 % v 1 s po 2 s; autopilot výška 3200 m kurz 90° v 10 s; odečet 10 30 60 s
 *   kabina ukázka; vzlet; klapky 15°; plyn 100 % v 0 s; brzda 0 % v 1 s; knipl průběh 35=30 40=10; podvozek zasunutý v 50 s
 *
 * Přitažení, vychýlení vpravo, pravý pedál a vyvážení na ocas jsou kladné. Povel platí od taktu 50 ms, do kterého padne.
 */
import { getLang, tr } from "../i18n";
import { fold } from "../w28potrubi/units";
import type { Job } from "../w28let/job";
import { parseFlightLine, type Bound, type FlightCmd } from "../w28let/parse";
import { FlightError, RAD } from "../w28let/plane";
import { headOf, optOf, readNum, type Head, type Kind } from "../w28let/words";
import { arrange, DT, LONGEST, ORDER, type Act, type Lever } from "./fly";
import type { Units } from "./panel";
import { STD } from "./read";

export type CockpitCmd = { k: "run"; job: Job; acts: Act[]; time: number; /** časy odečtu přístrojů s */ at: number[]; qnh: number; units: Units; bounds: Bound[]; chart: boolean; record: boolean; notes: string[]; /** zadání letu bez povelů, odečtu a zobrazení */ setup: string; /** letadlo z otevřeného draku: doplní ho craftCockpit, než se letí */ craft?: FlightCmd["craft"] };
const HEAD = new Set(["kabina", "cockpit"]);
export const COCKPIT_COMMANDS = [
  {
    cmd: "kabina [letadlo a podmínky jako u let; vzlet | přistání]; knipl|volant|pedály|plyn|brzda|vyvážení 20 % [v 1 s] [po 2 s]; klapky|rušiče 15° v 1 s; podvozek dole|zasunutý v 1 s; knipl průběh 1=20 1.5=35 2=0; autopilot [výška 3200 m] [kurz 90°] [rychlost 150 m/s] v 5 s; autopilot vypnout v 60 s; qnh 1013.25 hPa; jednotky metrické|letecké; odečet 10 20 30 s; mez nz nejvýš 2.5; čas 60 s; [obraz]; [záznam]",
    en: "cockpit [aircraft and conditions as in flight; takeoff | landing]; stick|wheel|pedals|throttle|brake|trim 20 % [at 1 s] [for 2 s]; flaps|spoilers 15° at 1 s; gear down|retracted at 1 s; stick course 1=20 1.5=35 2=0; autopilot [altitude 3200 m] [heading 90°] [speed 150 m/s] at 5 s; autopilot off at 60 s; qnh 1013.25 hPa; units metric|aviation; readout 10 20 30 s; bound nz max 2.5; time 60 s; [picture]; [record]",
    de: "cockpit [flugzeug und bedingungen wie bei flug; start | landung]; steuerknüppel|steuerhorn|pedale|schub|bremse|trimmung 20 % [bei 1 s] [für 2 s]; klappen|störklappen 15° bei 1 s; fahrwerk ausgefahren|eingefahren bei 1 s; steuerknüppel verlauf 1=20 1.5=35 2=0; autopilot [höhe 3200 m] [kurs 90°] [geschwindigkeit 150 m/s] bei 5 s; autopilot aus bei 60 s; qnh 1013.25 hPa; einheiten metrisch|luftfahrt; ablesung 10 20 30 s; grenze nz höchstens 2.5; zeit 60 s; [bild]; [aufzeichnung]",
    get desc() {
      return tr("let řízený povely pilota a údaje přístrojů ve zvolených časech: rychloměr, horizont, výškoměr, variometr, kurz, zatáčka a skluz, motory, palivo, tlaky okruhů, kormidla a výstrahy; stejné povely jako v okně dají stejný let");
    },
  },
];
export const cockpitUsage = (): string => tr("kabina ukázka; výška 3 km; rychlost 150 m/s; knipl 10 % v 1 s po 2 s; odečet 5 10 20 s");

type Own = "trim" | "qnh" | "readout" | "units" | "picture" | "course" | "off" | "metric" | "aviation";
const OWN: Record<Own, readonly string[]> = {
  trim: ["vyvážení", "trim", "trimmung"], qnh: ["qnh"], readout: ["odečet", "readout", "ablesung"], units: ["jednotky", "units", "einheiten"], picture: ["obraz", "picture", "bild"],
  course: ["průběh", "course", "verlauf"], off: ["vypnout", "off", "aus", "vypnutý"], metric: ["metrické", "metric", "metrisch"], aviation: ["letecké", "aviation", "luftfahrt"],
};
const BY = new Map((Object.entries(OWN) as [Own, readonly string[]][]).flatMap(([k, w]) => w.map((x) => [fold(x), k] as const)));
const own = (s: string | undefined): Own | undefined => (s === undefined ? undefined : BY.get(fold(s)));
const LEVERS: Partial<Record<Head, Lever>> = { stick: "stick", wheel: "wheel", pedals: "pedals", throttle: "throttle", brake: "brake", flaps: "flaps", spoilers: "spoilers", gear: "gear" };
const KIND: Record<Lever, Kind> = { stick: "pc", wheel: "pc", pedals: "pc", trim: "pc", throttle: "pc", brake: "pc", flaps: "angle", spoilers: "angle", gear: "" };
const SIDE = new Set<Lever>(["stick", "wheel", "pedals", "trim"]);

export function parseCockpitLine(line: string): CockpitCmd | null {
  const m = /^(\S+)(?:\s+([\s\S]*))?$/.exec(line.trim());
  if (!m || !HEAD.has(fold(m[1]).replace(/;$/, ""))) return null;
  const parts = (m[2] ?? "").split(";").map((t) => t.trim()).filter(Boolean);
  const rest: string[] = [];
  const acts: Act[] = [];
  const at: number[] = [];
  const notes: string[] = [];
  let [qnh, units, chart, time]: [number, Units, boolean, number | undefined] = [STD, "metric", false, undefined];
  const ground = parts.some((t) => headOf(t.split(/\s+/)[0]) === "takeoff");
  for (const t of parts) {
    const w = t.match(/\S+/g)!;
    const bad = (what: string, fix = ""): never => {
      throw new FlightError(tr("část „{0}“: {1}", t, what), fix || cockpitUsage());
    };
    let i = 1;
    const num = (kind: Kind, lo: number, hi: number): number => {
      const r = readNum(w, i);
      if (!r) return bad(tr("čekám číslo, je tu „{0}“", w[i] ?? "–"));
      if (r.bad) return bad(tr("jednotku „{0}“ neznám", r.bad));
      if (r.kind && r.kind !== kind) return bad(tr("jednotka „{0}“ sem nepatří", r.unit ?? ""));
      const v = r.kind ? r.v : kind === "angle" ? r.v * RAD : kind === "pc" ? r.v / 100 : r.v;
      if (!(v >= lo - 1e-9 && v <= hi + 1e-9)) return bad(tr("hodnota {0} je mimo rozumný rozsah", w[i]));
      i = r.next;
      return v;
    };
    const tick = (s: number): number => {
      const n = Math.round(s / DT);
      if (Math.abs(n * DT - s) > 1e-6 && !notes.length) notes.push(tr("časy povelů se zaokrouhlily na takt 0,05 s"));
      return n;
    };
    const clock = () => num("time", 0, LONGEST);
    const end = () => i < w.length && bad(tr("slovu „{0}“ tady nerozumím", w[i]));
    const mine = own(w[0]);
    const head = headOf(w[0]);
    if (mine === "qnh") {
      const v = Number((w[1] ?? "").replace(",", ".").replace(/hpa$/i, ""));
      if (!(v >= 850 && v <= 1100)) bad(tr("tlak pro výškoměr je v hPa, 850 až 1100"));
      qnh = Math.round(v * 100);
      i = w[2] && /^hpa$/i.test(w[2]) ? 3 : 2;
      end();
      continue;
    }
    if (mine === "readout") {
      while (i < w.length) at.push(tick(clock()) * DT);
      if (!at.length) bad(tr("chybí čas odečtu"));
      continue;
    }
    if (mine === "units") {
      const u = own(w[1]);
      if (u !== "metric" && u !== "aviation") return bad(tr("napiš metrické nebo letecké"));
      units = u;
      i = 2;
      end();
      continue;
    }
    if (mine === "picture") {
      chart = true;
      end();
      continue;
    }
    if (head === "time") {
      time = num("time", DT, LONGEST);
      end();
      continue;
    }
    if (head === "pilot") {
      let off = false;
      let t0 = 0;
      const a: { h?: number; psi?: number; V?: number } = {};
      while (i < w.length) {
        const q = headOf(w[i]);
        if (own(w[i]) === "off") (off = true), i++;
        else if (q === "height") i++, (a.h = num("len", -500, 20_000));
        else if (q === "heading") i++, (a.psi = num("angle", -2 * Math.PI, 2 * Math.PI));
        else if (q === "speed") i++, (a.V = num("speed", 1, 300));
        else if (optOf(w[i]) === "at") i++, (t0 = clock());
        else bad(tr("autopilot drží výšku, kurz a rychlost; slovu „{0}“ nerozumí", w[i]));
      }
      acts.push(off ? { n: tick(t0), k: "off" } : { n: tick(t0), k: "ap", ...a });
      continue;
    }
    const lever: Lever | undefined = mine === "trim" ? "trim" : head && LEVERS[head];
    if (!lever) {
      rest.push(t);
      continue;
    }
    if (optOf(w[1]) === "limits") {
      rest.push(t);
      continue;
    }
    const [lo, hi] = [SIDE.has(lever) ? -1 : 0, lever === "flaps" || lever === "spoilers" ? 1.6 : 1];
    const put = (n: number, v: number) => acts.push({ n, k: lever, v });
    if (own(w[1]) === "course") {
      for (const q of w.slice(2)) {
        const c = /^([\d.,]+)s?=([+-−]?[\d.,]+)[%°]?$/.exec(q);
        const [s, v] = c ? [c[1], c[2].replace("−", "-")].map((x) => Number(x.replace(",", "."))) : [NaN, NaN];
        const r = lever === "gear" ? v : KIND[lever] === "angle" ? v * RAD : v / 100;
        if (!(s >= 0 && s <= LONGEST && r >= lo - 1e-9 && r <= hi + 1e-9)) bad(tr("průběh jsou dvojice čas=hodnota, je tu „{0}“", q), tr("napiš třeba: {0} průběh 1=20 1.5=35 2=0", w[0]));
        put(tick(s), r);
      }
      if (w.length < 3) bad(tr("průběh jsou dvojice čas=hodnota, je tu „{0}“", "–"), tr("napiš třeba: {0} průběh 1=20 1.5=35 2=0", w[0]));
      continue;
    }
    let v: number;
    if (lever === "gear") {
      const o = optOf(w[i++]);
      if (o !== "down" && o !== "up") return bad(tr("napiš dole nebo zasunutý"));
      v = o === "down" ? 1 : 0;
    } else v = num(KIND[lever], lo, hi);
    let [t0, len]: [number?, number?] = [];
    while (i < w.length) {
      const o = optOf(w[i++]);
      if (o === "at") t0 = clock();
      else if (o === "for" && SIDE.has(lever) && lever !== "trim") len = num("time", DT, LONGEST);
      else i--, bad(tr("slovu „{0}“ tady nerozumím", w[i]));
    }
    // klapky, rušiče, podvozek a plyn bez času jsou nastavení na začátku letu
    if (t0 === undefined && !SIDE.has(lever) && lever !== "brake" && !(lever === "throttle" && ground)) {
      rest.push(t);
      continue;
    }
    put(tick(t0 ?? 0), v);
    if (len !== undefined) put(tick((t0 ?? 0) + len), 0);
  }
  const f = parseFlightLine(`let ${rest.join("; ")}`)!;
  if (f.job.moves.length) throw new FlightError(tr("v kabině se řídí kniplem, volantem a pedály, ne výchylkou kormidla"), cockpitUsage());
  if (f.show.length || f.runway !== undefined) throw new FlightError(tr("sleduj a délka dráhy patří k příkazu let; kabina ukazuje všechny přístroje"), cockpitUsage());
  const list = arrange(acts);
  const last = list.length ? list[list.length - 1].n * DT : 0;
  const end = Math.min(LONGEST, Math.max(time ?? Math.max(30, last + 10), ...at));
  return { k: "run", ...(f.craft ? { craft: f.craft } : {}), job: { ...f.job, time: 0 }, acts: list, time: end, at: [...new Set(at.length ? at : [end])].sort((a, b) => a - b), qnh, units, bounds: f.bounds, chart: chart || f.chart, record: f.record, notes: [...f.notes, ...notes], setup: rest.join("; ") };
}

// ── zápis povelů zpět do příkazu
const SAID: Record<Lever | "at" | "course" | "pilot" | "off" | "height" | "heading" | "speed" | "down" | "up" | "time" | "cockpit", readonly [string, string, string]> = {
  stick: ["knipl", "stick", "steuerknüppel"], wheel: ["volant", "wheel", "steuerhorn"], pedals: ["pedály", "pedals", "pedale"], trim: ["vyvážení", "trim", "trimmung"], throttle: ["plyn", "throttle", "schub"], flaps: ["klapky", "flaps", "klappen"], spoilers: ["rušiče", "spoilers", "störklappen"], brake: ["brzda", "brake", "bremse"], gear: ["podvozek", "gear", "fahrwerk"],
  at: ["v", "at", "bei"], course: ["průběh", "course", "verlauf"], pilot: ["autopilot", "autopilot", "autopilot"], off: ["vypnout", "off", "aus"], height: ["výška", "altitude", "höhe"], heading: ["kurz", "heading", "kurs"], speed: ["rychlost", "speed", "geschwindigkeit"],
  down: ["dole", "down", "ausgefahren"], up: ["zasunutý", "retracted", "eingefahren"], time: ["čas", "time", "zeit"], cockpit: ["kabina", "cockpit", "cockpit"],
};
export const word = (k: keyof typeof SAID): string => SAID[k][{ cs: 0, en: 1, de: 2 }[getLang()]];
const sec = (n: number): string => String(Math.round(n * DT * 100) / 100);
/** části příkazu, které zopakují tytéž povely */
export function actsText(acts: readonly Act[]): string[] {
  const out: string[] = [];
  const value = (k: Lever, v: number) => String(k === "gear" ? v : KIND[k] === "angle" ? Math.round((v / RAD) * 10) / 10 : Math.round(v * 1000) / 10);
  for (const k of ORDER) {
    const mine = acts.filter((a) => a.k === k);
    if (!mine.length) continue;
    if (k === "off") mine.forEach((a) => out.push(`${word("pilot")} ${word("off")} ${word("at")} ${sec(a.n)} s`));
    else if (k === "ap") {
      for (const a of mine) {
        if (a.k !== "ap") continue;
        const q = [a.h === undefined ? "" : `${word("height")} ${a.h} m`, a.psi === undefined ? "" : `${word("heading")} ${Math.round(a.psi / RAD)}°`, a.V === undefined ? "" : `${word("speed")} ${a.V} m/s`].filter(Boolean);
        out.push(`${word("pilot")} ${[...q, word("at")].join(" ")} ${sec(a.n)} s`);
      }
    } else if (mine.length === 1) {
      const a = mine[0] as Extract<Act, { k: Lever }>;
      out.push(`${word(k)} ${k === "gear" ? word(a.v ? "down" : "up") : `${value(k, a.v)}${KIND[k] === "angle" ? "°" : " %"}`} ${word("at")} ${sec(a.n)} s`);
    } else out.push(`${word(k)} ${word("course")} ${mine.map((a) => `${sec(a.n)}=${value(k, (a as Extract<Act, { k: Lever }>).v)}`).join(" ")}`);
  }
  return out;
}
/** celý příkaz: zadání letu (bez slova `kabina`), povely a doba */
export const cockpitLine = (setup: string, acts: readonly Act[], n: number): string => `${word("cockpit")} ${[setup, ...actsText(acts), ...(n ? [`${word("time")} ${sec(n)} s`] : [])].filter(Boolean).join("; ")}`;
