/**
 * Vlna 25 kolo 15 (a21m): výsledek JEDINÉHO měření odložené sady Y (a21m-holdout.ts), připnutý takový, jaký je.
 * "ok" = případ dopadl podle očekávání; jiný text = skutečný stav při měření (známá odchylka, test ho hlídá, aby se nezhoršila
 * potichu – oprava podle ní by z ní udělala viděný případ; patří do dalšího kola s novou odloženou sadou).
 */
// měřeno 2026-12-18 po commitu a0e0acb6, sha256 sady f24c79918d5c25dd2322702db6060d3bc9eaca75ba38d7e3fdf4bbb04330b83e
// (sada zapsaná v c56f8829 před laděním): 60 z 65 podle očekávání –
// 26/26 odchylek ne HOTOVO, 7/7 nesrozumitelných vět K POTVRZENÍ s citací, správné modely 27/32 HOTOVO (84 %, cíl ≥ 90 % NESPLNĚN),
// 4 správné modely BLOKOVÁNO (cíl „nikdy BLOKOVÁNO“ NESPLNĚN), 1 K POTVRZENÍ; T05 formulace 7/9 HOTOVO.
export const HOLDY_MEASURED: Record<string, string> = {
  // „Lengthen the plate by 10 mm and the hole diameter by 2 mm.“ – druhá změna sdílí sloveso, ale „hole diameter“ jako
  // předmět se nečte: +2 jde jako změna bez rozměru, díra Ø12 → NESHODA „v modelu není“
  "y07-en-and-hole": "BLOKOVÁNO",
  // „Desku prodloužit o třetinu.“ (90 → 120) – zlomek se uplatní na špatný rozměr (zadání 40 × 70) → NESHODA
  "y27-cs-o-tretinu": "BLOKOVÁNO",
  // „central hole at 38 H7 rather than 36“ – „rather than“ není čteno jako z → na; Ø36 → NESHODA
  "y42-t05-en-rather": "BLOKOVÁNO",
  // „mittlere Bohrung auf 38 mm mit H7 aufbohren“ – „auf N mm … aufbohren“ se čte jako průměr 38 bez vazby na Ø36 → NESHODA
  "y44-t05-de-aufbohren": "BLOKOVÁNO",
  // „Move the hole 10 mm up and 5 mm to the right.“ – druhý směr („to the right“) ve sdílené větě nepřečten → K POTVRZENÍ
  // (poctivě, ne tiché HOTOVO)
  "y63-en-move-up-right": "K POTVRZENÍ",
};
