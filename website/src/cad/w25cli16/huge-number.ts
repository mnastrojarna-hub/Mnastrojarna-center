/**
 * Vlna 25 kolo 16 (cli, CLI16-09): `kvádr 99999999999999999999 60 12` prošel bez varování a rozměr se tiše zaokrouhlil
 * (double má 15–17 platných číslic), kdežto `kvádr 1e9 …` je ✗. Číslo s 10 a více číslicemi celé části (≥ 1 000 000 000 mm
 * = 1 000 km) je v řádku příkazu ✗ `parse.error` – nereálný rozměr a hodnota, kterou nejde zapsat přesně. Uvozovky (názvy,
 * texty razítka) se nečtou; čte se každá část tokenu oddělená čárkou nebo středníkem (2D body `x,y`).
 */
import { tr } from "../i18n";

const QUOTED = /"[^"]*"|„[^“]*“|'[^']*'/g;
const PURE = /^[+-]?(\d+)(?:\.\d*)?(?:mm)?$/i;
const DECIMAL_COMMA = /^([+-]?\d+),\d+(?:mm)?$/i;

/** první nereálně velké číslo řádku, nebo null */
export function hugeNumber(line: string): string | null {
  // údaje razítka a položky kusovníku nejsou rozměry (číslo výkresu „1234567890“ smí být dlouhé)
  if (/\b(razítko|razitko|titleblock|schriftfeld|kusovník|kusovnik|bom|stückliste|stuckliste|zadání|zadani|brief|vorgabe|nahlásit|nahlasit|report|melden)\b/i.test(line)) return null;
  for (const tok of line.replace(QUOTED, " ").split(/\s+/))
    for (const q of tok.split(/[;=]/)) {
      // integrace kola 16: „1,5707963267948966“ je desetinná čárka (lidské zadání radiánů, A18 matice), ne dvojice x,y –
      // čte se jen celá část; dvojice s dlouhou celou částí („12345678901,5“) se dál chytí
      const dec = DECIMAL_COMMA.exec(q);
      for (const p of dec ? [dec[1]] : q.split(",")) {
        const x = PURE.exec(p);
        if (x && x[1].replace(/^0+/, "").length >= 10) return p;
      }
    }
  return null;
}

/** text chyby rozboru */
export const hugeNumberText = (n: string): string => tr("číslo „{0}“ je nereálně velké (≥ 1 000 000 000 mm = 1 000 km) a nejde zapsat přesně – zapiš skutečný rozměr v mm; MNCAD hodnotu potichu nezaokrouhlí", n);
