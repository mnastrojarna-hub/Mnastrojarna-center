/**
 * Vlna 25 kolo 13 (A21, stopa a21j – cizí agent kola 12, nález 4): STAV PŘED ZMĚNOU u věty změny v zadání.
 *
 * Oddíl „Změny zadání“ porovnává zadání BEZ vět změny se zadáním celým. Věta „Středový otvor zvětšit z Ø40 na Ø42 H7,
 * ostatní beze změny (příruba Ø120 × 12, …, 4× Ø10 skrz na roztečné kružnici Ø90)“ se dřív vypustila celá – zopakované
 * nezměněné údaje tak vyšly jako „nová díra Ø10“ a „nová díra Ø42“. Teď se věta změny nahradí stavem PŘED změnou:
 *  - „z A na B“ / „from A to B“ / „von A auf B“ → A (věta pak popisuje původní stav),
 *  - jinak jen obsah závorky za „ostatní beze změny“ / „otherwise unchanged“ / „sonst unverändert“ (zopakované údaje),
 *  - jinak nic (věta posunu „o 10 mm doprava“ se vypustí jako dosud).
 * Čistá funkce; napojení jedním řádkem v w25a21g/brief-diff.ts.
 */

const fold1 = (c: string) => c.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").slice(0, 1) || c;
const V = String.raw`[Ø⌀]?\s*\d+(?:[.,]\d+)?`;
const FROM_TO = new RegExp(String.raw`(?<![\p{L}])(?:z|ze|from|von)\s+(${V})\s*(?:mm\s+)?(?:na|to|auf)\s+(${V})(?![\d])`, "gu");
const SAME = /(?:ostatn\w*|vse\s+ostatni|zbytek|otherwise|everything\s+else|the\s+rest|rest|sonst|alles\s+andere|ubrig\w*)[^()]{0,24}?(?:beze?\s+zmen\w*|unchanged|unverandert|gleich)\s*\(([^()]*)\)/u;

/** texty, které v zadání „před změnou“ nahradí větu změny `s` (prázdné = věta se vypustí) */
export function beforeOf(s: string): string[] {
  if (new RegExp(FROM_TO.source, "u").test(s)) return [s.replace(FROM_TO, (_m, a: string) => a)];
  const f = [...s].map(fold1).join("");
  if (f.length !== s.length) return [];
  const m = SAME.exec(f);
  if (!m) return [];
  const at = m.index + m[0].lastIndexOf("(") + 1;
  return [s.slice(at, at + m[1].length)];
}
