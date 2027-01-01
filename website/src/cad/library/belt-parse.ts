/** Řemen v textovém dotazu: je to řemen, a ne řemenice? Plus společné parametry (řemenice, otevřený řemen). */
import { tr } from "../i18n";
import type { ParamSchema, Values } from "./types";

/** dotaz mluví o řemeni (česky, anglicky, německy) – řemenice a remenice ne */
export const isBelt = (q: string): boolean =>
  !/remenic|pulley|scheibe/.test(q) &&
  (/(?:^|[^a-z])remen(?:$|[^i])/.test(q) || /(?:^|[^a-z])v?-?belts?(?![a-z])/.test(q) || /riemen/.test(q) || isBeltCode(q));
/** celé označení řemene bez slova „řemen“ (6PK1195, XPB 2000 Lw, T5-500-15, HTD 5M-450-15, 3V 500, S8M-800-20) */
const isBeltCode = (q: string): boolean =>
  /(?:^|\s)\d{1,2}\s?p[hjklm]\s?\d{3,}/.test(q) || /(?:^|\s)(?:xp[zabc]|sp[zabc]|[zabc]x|[358]vx?|1?[59][njx]+|25[nj])[\s-]?\d{3,5}(?:\s?(?:lw|ld|la|li)\b)/.test(q) || /(?:^|\s)xp[zabc]\s?\d{3,5}/.test(q) ||
  /(?:^|[\sd])(?:t2\.5|t5|t10|t20|at3|at5|at10|at20|s\d(?:\.5)?m|s14m|r5m|r8m|r14m|2m|3m|5m|8m|14m|20m)-\d{2,5}(?:-\d+)?/.test(q);

/** druh řemene slovem: rodina se pozná dřív než rozměr */
export const KIND = {
  timing: /ozuben|zubat|timing|synchron|zahnriemen|toothed|htd|gt2/,
  flat: /ploch|flat|flachriemen/,
  poly: /drazkov|zebrov|poly[\s-]?v|ribbed|rippenriemen|multirib|(?:^|[^a-z])\d{0,2}\s?p[hjklm](?![a-z])/,
  round: /kruhov|kulat|round|rundriemen|ctvercov|square|vierkant/,
  hex: /oboustrann|sestihran|hexagon|double|doppel/,
  banded: /nasobn|spolecn|kraftband|banded|joined|verbund/,
  vario: /variator|sirok|variable|breitkeil/,
  link: /clankov|(?:^|[^a-z])link|gliederkeil/,
  cogged: /vroubk|otevreny bok|cogged|flankenoffen|raw edge|formgezahnt/,
  v: /klinov|keilriemen|(?:^|[^a-z])v-?\s?belt|wedge/,
};
/** slova jiných druhů než `own` – rodina pak dotaz nechá jiné */
export const otherKind = (q: string, ...own: (keyof typeof KIND)[]): boolean => (Object.keys(KIND) as (keyof typeof KIND)[]).some((k) => !own.includes(k) && KIND[k].test(q));

/** otevřený řemen (metráž) */
export const isOpen = (q: string): boolean => /metraz|otevren[ye](?! bok)|rovn[ya]|open|meterware|endlich/.test(q);
/** „d1=125 d2=250“, „z1=20 z2=40“ */
export function wheels(q: string, key: "d" | "z"): Partial<Values> {
  const out: Partial<Values> = {};
  for (const i of [1, 2]) {
    const m = q.match(new RegExp(`(?:^|\\s)${key}${i}\\s?=?\\s?(\\d+(?:\\.\\d+)?)`));
    if (m) out[`${key}${i}`] = Number(m[1]);
  }
  return out;
}
/** text bez zápisu řemenic, aby jejich čísla nepletla délku */
export const noWheels = (q: string): string => q.replace(/(?:^|\s)[dz][12]\s?=?\s?\d+(?:\.\d+)?/g, " ").replace(/\s+/g, " ").trim();

export const wheelParams = (key: "d" | "z"): ParamSchema[] =>
  [1, 2].map((i) =>
    key === "d"
      ? { key: `d${i}`, label: i === 1 ? tr("Průměr řemenice 1") : tr("Průměr řemenice 2"), kind: "number" as const, min: 0, max: 5000, step: 1, unit: "mm", default: 0, hint: tr("0 = nejmenší vhodná; osová vzdálenost se dopočítá z délky") }
      : { key: `z${i}`, label: i === 1 ? tr("Počet zubů řemenice 1") : tr("Počet zubů řemenice 2"), kind: "number" as const, min: 0, max: 300, step: 1, unit: "", default: 0, hint: tr("0 = nejmenší vhodná; osová vzdálenost se dopočítá z délky") },
  );
export const openParam: ParamSchema = { key: "open", label: tr("Otevřený (rovná metráž)"), kind: "bool", default: false, hint: tr("rovný kus řemene zadané délky místo uzavřeného") };
