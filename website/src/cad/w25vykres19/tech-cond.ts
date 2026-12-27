/**
 * Vlna 25 kolo 19, N19-19 (a): „Zákaz rysek a vrubů“, „Povrch bez rysek a vrubů“ je technická podmínka (stav povrchu
 * bez vad, vazba na plochu / operaci), ne povrchová úprava – klasifikace poznámky ji poslala do buňky povrch razítka
 * (✗ s radou `výkres razítko povrch=…`, kterou buňka vzápětí odmítla). Zákaz vad je poznámka: k ploše v modelu
 * (`poznámka F3 "Bez rysek a vrubů"`), nebo řádek poznámky nad razítkem.
 */
import { tr } from "../i18n";

const NEG = String.raw`(?:zákaz\w*|bez|nepřípustn\w*|nesmí|no|without|free\s+of|keine?|ohne|frei\s+von|verboten)`;
const DEFECT = String.raw`(?:rys(?:ek|ky|ka|ek)?|rýh\w*|vrub\w*|škráb\w*|poškráb\w*|důlk\w*|otlak\w*|scratch\w*|notch\w*|nick\w*|score\s+marks?|dents?|vad\p{L}*|trhlin\p{L}*|prasklin\p{L}*|vryp\p{L}*|p[óo]r(?:ů|y|ovit\p{L}*)|staženin\p{L}*|defects?|cracks?|pores?|\p{L}*fehler\p{L}*|\p{L}*riss\p{L}*|poren|lunker\p{L}*|kerb\w*|rief\w*|kratzer\w*|druckstell\w*)`;
const DEFECT_RE = new RegExp(String.raw`(?:^|[\s,;:(])${NEG}(?:\s+\p{L}+){0,2}?\s+${DEFECT}(?=$|[\s,;.)])`, "iu");

/** text zakazuje povrchové vady (rysky, vruby, rýhy, škrábance…) → technická podmínka, ne povrchová úprava */
export const defectProhibition = (text: string): boolean => DEFECT_RE.test(` ${text}`);

/** rada pro buňku povrch razítka / úpravu plochy se zákazem vad */
export const defectCellHint = (v: string): string =>
  tr("„{0}“ je technická podmínka (povrch bez vad), ne povrchová úprava – zapište ji k ploše: poznámka F3 \"{0}\" (výkres ji převezme), nebo jako řádek výkres poznámka \"{0}\"; buňka povrch nese úpravu (např. „černit“, „Zn 8 µm“, „bez úpravy“)", v);

/** rada pro `úprava F… povrchová "Bez rysek a vrubů"` – úprava kreslí čerchovanou čáru a vysvětlivku úpravy, zákaz vad je popis plochy */
export const defectTreatmentHint = (v: string): string =>
  tr("„{0}“ je technická podmínka plochy (povrch bez vad), ne povrchová úprava – zapište ji jako popis plochy: poznámka F3 \"{0}\" (odkaz se šipkou na plochu); úprava povrchová nese úpravu (např. „černit“, „Zn 8 µm“)", v);
