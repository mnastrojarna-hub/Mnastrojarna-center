/**
 * Vlna 25 kolo 17 (stopa verd – zbytek kola 16b, odložená sada W `wu1`): VĚTA S ODKAZEM NA PODKLAD, KTERÝ MNCAD NEMÁ.
 *
 * „Prosím upravit podle náčrtu z porady.“ prošla jako HOTOVO: pojistka kola 15 (w25a21m/brief-vague.ts) znala „minule“,
 * „telefonát“, „jak jsme se domluvili“, ale ne odkaz na náčrt / přílohu / poradu / dřívější zakázku. Taková věta bez čísla
 * říká, že rozhodující údaj je MIMO zadání – MNCAD ho nezná, model ho nemůže splnit jinak než odhadem. Je to otevřený bod
 * K POTVRZENÍ s doslovnou citací (R23), nikdy tiché HOTOVO ani NESHODA.
 *
 * Odkaz na podklad (náčrt, příloha, foto, výkres, e-mail) platí jen tehdy, když dokument žádnou předlohu nemá
 * (`attached` = soupis / předloha v dokumentu) – u překreslení „podle přiloženého výkresu“ podklad je. Odkaz na poradu,
 * dohodu nebo dřívější zakázku platí vždy (podklad nemůže být v dokumentu). Čisté funkce, text bez diakritiky.
 */

/** odkaz na podklad, který by musel být přiložen (cs / en / de) */
const ATTACHMENT = /(?<![\p{L}])(?:(?:podle|dle|viz|pres|na\s+zaklade)\s+(?:\p{L}+\s+){0,2}(?:nacrt\w*|nakres\w*|skic\w*|fot\w*|obrazk\w*|obrazu|vykres\w*|prilo\w*|podklad\w*|mail\w*|e-mail\w*|emailu)|v\s+priloze|prilozen\w*|v\s+(?:mailu|e-mailu|emailu)|(?:per|according\s+to|as\s+per|see|based\s+on|following)\s+(?:the\s+|our\s+|my\s+|your\s+)?(?:attach\w*|enclos\w*|sketch\w*|photo\w*|picture|drawing|markup|mark-up|e-?mail)|attached|enclosed|(?:laut|gemass|nach|siehe|entsprechend)\s+(?:der\s+|dem\s+|den\s+|beigefugte\w*\s+|unsere\w*\s+)?(?:skizze|anhang|anlage|foto\w*|bild\w*|zeichnung|e-?mail|mail)|beiliegend\w*|anbei|im\s+anhang)(?![\p{L}])/u;
/** odkaz na poradu, dohodu nebo dřívější zakázku (podklad v dokumentu být nemůže) */
const OUTSIDE = /(?<![\p{L}])(?:z\s+(?:porady|jednani|navstevy|prohlidky)|na\s+porade|po\s+domluve|podle\s+domluvy|dle\s+domluvy|jak\s+(?:bylo\s+)?(?:receno|domluveno|dohodnuto)|jako\s+(?:posledne|naposledy|predtim|u\s+(?:minule|posledni|predchozi)\s+\p{L}+)|stejne\s+jako\s+(?:posledne|naposledy|minule|driv|predtim)|from\s+(?:the|our)\s+(?:meeting|visit|review|workshop)|per\s+our\s+(?:conversation|meeting|discussion|agreement)|same\s+as\s+(?:the\s+)?(?:last|previous|prior)\s+\w+|like\s+(?:the\s+)?(?:last|previous|prior)\s+(?:one|order|batch|part|job)|as\s+(?:we\s+)?(?:talked|spoke|said|arranged)|aus\s+der\s+(?:besprechung|sitzung|abstimmung)|nach\s+absprache|wie\s+(?:zuletzt|beim\s+(?:letzten|vorigen|vorherigen)\s+\p{L}+|im\s+(?:letzten|vorigen)\s+\p{L}+|gesagt|abgestimmt))(?![\p{L}])/u;

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** věta (bez čísla) odkazuje na podklad mimo zadání, který MNCAD nemá */
export function refersOutside(sentence: string, attached = false): boolean {
  const f = fold(sentence).replace(/[„“”"]/g, "");
  if (OUTSIDE.test(f)) return true;
  return !attached && ATTACHMENT.test(f);
}
