/**
 * Vlna 25 kolo 14 (a21k): výsledek JEDINÉHO měření odložené sady HOLD14 (a21k-holdout.ts), připnutý takový, jaký je.
 * "ok" = případ dopadl podle očekávání; jiný text = skutečný stav při měření (známá odchylka, test ho hlídá, aby se nezhoršila
 * potichu – oprava podle ní by z ní udělala viděný případ).
 */
// měřeno 2026-12-14, sha256 sady 20a44fb1ce54740db500886bc4730f34217e2b58d131a18d98e4999412dc528c: 41 z 42 podle očekávání
// (17/17 správných modelů HOTOVO, 21/21 vyvracejících ne HOTOVO, přepis K POTVRZENÍ, 2/3 vágní věty K POTVRZENÍ)
export const HOLD14_MEASURED: Record<string, string> = {
  // „Bohrung Ø10 … Die Bohrung etwas weiter nach außen verschieben.“ – věta bez rozměru správně K POTVRZENÍ, ale druhé
  // „Bohrung“ se čte jako druhá díra Ø10 → NESHODA „model 1×, zadání 2×“ (zbývající vada, ne tichá HOTOVO)
  // kolo 15 (a21m): vada opravena (w25a21m/hole-ref.ts, „weiter“ už není přidání díry) – případ teď dopadá podle očekávání
  // (K POTVRZENÍ); pin vyřazen záměrně, měření kola 14 výše zůstává zapsané
};
