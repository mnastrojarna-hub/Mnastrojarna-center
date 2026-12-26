/**
 * Vlna 25 kolo 16b (a21n): výsledek JEDINÉHO měření odložené sady W (a21n-holdout.ts), připnutý takový, jaký je.
 * "ok" = případ dopadl podle očekávání; jiný text = skutečný stav při měření (známá odchylka, test ho hlídá, aby se nezhoršila
 * potichu – oprava podle ní by z ní udělala viděný případ; patří do dalšího kola s novou odloženou sadou).
 */
//
// Měřeno 2026-12-18 jednou na commitu f308b1c0, sada W sha256 3c9dfe68f8c8ab60876405ad6ecca4c177aed819e2cebbc38015f7c65d4db23b
// (commit d3eebd42, před laděním). 95 případů, 94 podle očekávání:
//  · odchylky 40/40 ne HOTOVO (39 BLOKOVÁNO, 1 K POTVRZENÍ),
//  · správné modely 48/48 HOTOVO (100 %, z toho T05 12/12), 0 BLOKOVÁNO,
//  · nesrozumitelné 6/7 K POTVRZENÍ; wu1 (odkaz na náčrt z porady bez slova změny rozměru) dopadl HOTOVO – nalezená mezera, neladěno.
// Kolo 17 (stopa verd): wu1 opraveno (w25verd17/vague-ref.ts – odkaz na náčrt / přílohu / poradu bez podkladu = K POTVRZENÍ);
// tím se z wu1 stal viděný případ – pin odebrán, případ hlídá w25verd17/verd17-kernel.test.ts a vague-ref.test.ts.
export const HOLDW_MEASURED: Record<string, string> = {};
