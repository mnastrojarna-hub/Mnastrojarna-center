/**
 * Vlna 25 kolo 16 (CLI16-11): protokol 1 : 1 téže předlohy se lišil podle `--lang`. Pevné texty rámu a razítka
 * („Váš partner ve strojírenství“, „Rozměry v mm“, popisky buněk) kontrolní výkres píše v jazyce výstupu – česká
 * předloha s „Rozměry v mm“ proti anglickému „Dimensions in mm“ dala CHYBÍ jen v en/de. Pevný text rámu se proto
 * porovná podle KLÍČE (cs zdroje překladu) – stejný text v kterémkoli jazyce je týž text.
 */
import { dictCount, dictOf } from "../i18n";
import { TITLE_BLOCK_LABEL_KEYS } from "../draft/layout/sheets";

/** pevné texty rámu / razítka, které výkres píše přes tr() (cs klíče) */
const FRAME_KEYS = [...TITLE_BLOCK_LABEL_KEYS, "Rozměry v mm", "Poznámka nad razítkem"];

let canon: Map<string, string> | null = null;
let canonOf = -1;

/** normalizovaný text (v kterémkoli jazyce) → normalizovaný cs klíč */
function canonMap(norm: (s: string) => string): Map<string, string> {
  if (canon && canonOf === dictCount()) return canon;
  canonOf = dictCount();
  const en = dictOf("en") as Record<string, string>;
  const de = dictOf("de") as Record<string, string>;
  canon = new Map();
  for (const k of FRAME_KEYS) for (const v of [k, en[k], de[k]]) if (v) canon.set(norm(v), norm(k));
  return canon;
}

/** text výkresu nebo předlohy; pevný text rámu v jiném jazyce → jeho cs klíč (jinak beze změny) */
export const frameCanon = (n: string, norm: (s: string) => string): string => canonMap(norm).get(n) ?? n;
