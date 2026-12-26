/**
 * Vlna 25 kolo 14 (A21, stopa a21k – ověření kola 13, bod 2 (5)): PŘEPIS ZADÁNÍ druhým `zadání` s celým novým textem.
 *
 * Dřív se údaje všech zadání slučovaly: díra Ø40 z prvního zadání zůstala požadavkem i po přepisu na „Středový otvor Ø42 H7“
 * (skupiny děr se slučují podle Ø) – správný model podle nového zadání byl BLOKOVÁNO s NESHODOU na Ø40, ačkoli vlastní rada
 * protokolu říká „přepis je K POTVRZENÍ“. Teď: pozdější zadání, které popisuje celý díl (rozměry tělesa „A × B × C“ /
 * „Ø D × H“), NAHRAZUJE dřívější zadání – údaje se čtou od posledního takového zadání (s doplňky za ním). Přepis dál hlásí
 * w25a21h/brief-guard.ts jako K POTVRZENÍ („změnu zadání potvrdí zákazník“) – agent si zadání sám nepotvrdí.
 * Pozdější zadání bez rozměrů tělesa (jen další díra, změna) zůstává doplňující jako dosud. Čistá funkce; napojení jedním
 * řádkem v w25gui/brief-op.ts.
 */

/** rozměry tělesa („80 × 50 × 10“, „Ø120 × 12“) – ne počet kusů („4× Ø10“) ani sražení („2×45°“) */
const BODY = /[Ø⌀]?(?<![\d.,])\d+(?:[.,]\d+)?\s*(?:mm\s*)?[×x*]\s*\d+(?:[.,]\d+)?(?!\s*°)(?!\d|[.,]\d)/u;

/** texty zadání, ze kterých se čtou údaje: od posledního zadání, které popisuje celý díl (`origs` = zadání bez doplňků) */
export function effectiveBriefs(texts: readonly string[], origs: readonly string[]): string[] {
  if (origs.length < 2) return [...texts];
  const key = (t: string) => t.replace(/\s+/g, " ").trim();
  const os = new Set(origs.map(key));
  let from = 0;
  let seenOrig = false;
  texts.forEach((t, i) => {
    if (!os.has(key(t))) return;
    if (seenOrig && BODY.test(t)) from = i;
    seenOrig = true;
  });
  return texts.slice(from);
}
