/**
 * Co pole umí opakovat (vlna 25, A07) – čistá pravidla bez jádra, společná pro text (`pole …` se odmítne PŘED přidáním do
 * historie) a formulář Pole (seznam prvků, které opakovat nejdou, s důvodem).
 *
 * Pole opakuje NÁSTROJOVÉ TĚLESO prvku (`ctx.tools` při stavbě – vysunutí, rotace, díra, primitiva, tažení, šablonování, text,
 * závit, pružina; prvek rozšíření rozhodne až stavba). Načtené těleso (import) nástroj nemá – je to celé hotové těleso; dřív se
 * to uživatel dozvěděl až chybou stavby pole. Celé těleso opakuje zdroj `$body` (`pole celé …`, TV27-05); v sestavě
 * je pole komponent (`sestava pole "Díl" kruhové N`).
 */
import { tr } from "./i18n";
import type { CadDoc, Feature } from "./types";

/** zdroj pole „celé těleso“ (TV27-05): opakuje se právě aktivní těleso tak, jak je před polem */
export const WHOLE_BODY = "$body";
export const isBodyPattern = (f: { featureId?: string; featureIds?: string[] }): boolean => (f.featureIds?.length ? f.featureIds : [f.featureId]).includes(WHOLE_BODY);

/** typy prvků s nástrojovým tělesem (stavba je ukládá do `ctx.tools` – build.ts `toolOf`, feat/refs-more.ts, sweep-loft.ts) */
export const PATTERN_TOOL_TYPES: ReadonlySet<string> = new Set(["extrude", "revolve", "box", "cylinder", "sphere", "cone", "tube", "hole", "sweep", "loft", "text", "thread", "spring", "pattern"]);
/** prvky bez tělesa (skici, pomocná geometrie) */
const NO_BODY: ReadonlySet<string> = new Set(["sketch", "datum", "datumAxis", "datumPoint", "csys"]);

/** důvod, proč prvek pole opakovat nejde; null = jde (prvek rozšíření rozhodne stavba) */
export function patternSourceWhy(f: Feature, doc: Pick<CadDoc, "name">): string | null {
  if (f.suppressed) return tr("„{0}“ je potlačený – nestaví se, nástroj nemá", f.name);
  if (PATTERN_TOOL_TYPES.has(f.type) || f.type === "ext") return null;
  if (f.type === "import")
    return tr("„{0}“ je načtené těleso (import) – nemá nástrojové těleso, pole opakuje nástroje prvků, ne celá tělesa. Náhrada: opakujte celé těleso (pole celé N rozteč P), nebo vložte díl „{1}“ do sestavy a použijte pole komponent (sestava pole \"{1}\" kruhové N), nebo tvar vymodelujte nativně (vysunutí, šablonování…) a opakujte ten prvek", f.name, doc.name);
  if (NO_BODY.has(f.type)) return tr("„{0}“ je skica nebo pomocný prvek bez tělesa – opakujte prvek, který z něj vznikl (vysunutí, rotace…)", f.name);
  return tr("„{0}“ upravuje celé těleso – nemá vlastní nástroj, pole ho opakovat neumí; opakujte prvek, který tvar přidal nebo odebral", f.name);
}

/** výčet opakovatelných prvků do hlášek */
export const patternToolsText = (): string => tr("vysunutí, rotace, díra, primitiva (kvádr, válec, koule, kužel, trubka), tažení, šablonování, text, závit, pružina, pole");

/**
 * Kontrola zdrojů pole před přidáním do historie (text): chyba s důvodem pro každý zdroj, který opakovat nejde; null = vše
 * v pořádku. Zdroj, který v dokumentu není, nechá na stavbě (hláška „Vyberte prvek…“).
 */
export function patternSourcesError(doc: CadDoc, f: Feature): string | null {
  if (f.type !== "pattern") return null;
  const ids = [...new Set((f.featureIds?.length ? f.featureIds : [f.featureId]).filter(Boolean))];
  const why = ids.map((id) => doc.features.find((x) => x.id === id)).flatMap((src) => (src ? [patternSourceWhy(src, doc)] : [])).filter((x): x is string => !!x);
  if (!why.length) return null;
  return tr("Pole nelze přidat: {0}. Opakovat lze prvky s nástrojovým tělesem: {1}.", why.join("; "), patternToolsText());
}

/** prvky historie před polem, které pole opakovat neumí (formulář Pole) – s důvodem; bez skic a pomocných prvků */
export function patternBlockedSources(doc: CadDoc, before: readonly Feature[]): { f: Feature; why: string }[] {
  return before.filter((x) => x.type !== "pattern" && !NO_BODY.has(x.type) && (x.type === "import" || x.suppressed)).map((x) => ({ f: x, why: patternSourceWhy(x, doc)! }));
}
