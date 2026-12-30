/**
 * Vlna 25 kolo 11 (A21, stopa a21h – vyvrácení ověření kola 10): případy pro a21h-kernel.test.ts. Syntetické desky s neutrálními
 * názvy (sada ověřovatele kola 10 a vlastní varianty), žádná data zákazníka.
 *
 *  - VER10: všech 32 desek ověření kola 10 (e01–e18 odchylky = ne HOTOVO, k01–k14 správné modely = HOTOVO),
 *  - GEN11: vlastní varianty cs / en / de – revize, „instead“, relativní změna („o 10 mm“, „by“, „um“), vypuštění prvku,
 *    obecná pojistka (věta zadání s číslem, kterou kontrola nepřečetla → K POTVRZENÍ), německé složeniny, přepis zadání,
 *  - Z3: zastaralá hodnota z přepsaného `upravit` (syntetická díra).
 */
import type { Case } from "../w25a21g/a21g-cases";

const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const z = (s: string) => `zadání "${s}"`;

/** sada ověření kola 10 (syntetické desky ověřovatele) */
export const VER10: Case[] = [
  ["e01-puvodne-nove", ["zadání \"Deska původně 80 × 50 × 10, nově délka 90, díra Ø8 skrz v 20; 25\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "NOT"],
  ["e02-nahradit", ["zadání \"Deska 80 × 50 × 10; díru Ø8 skrz v 20; 25 nahradit Ø12.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "NOT"],
  ["e03-revize-tl", ["zadání \"Deska 80 × 50 × 10 s dírou Ø8 skrz v 20; 25. Revize: tloušťka 12.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["e04-en-update", ["zadání \"Plate 80 x 50 x 10, through hole Ø8 at 20; 25. Update: hole diameter changes to 10.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "NOT"],
  ["e05-de-aenderung", ["zadání \"Platte 80 × 50 × 10, Durchgangsbohrung Ø8 bei 20; 25. Änderung: Breite auf 60 ändern.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "NOT"],
  ["e06-en-instead", ["zadání \"Plate 80 x 50 x 10 with through hole Ø8 at 20; 25 - make it 12 thick instead.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["e07-tol-h8", ["zadání \"Deska 60 × 60 × 10, díra Ø12 H7 skrz v 30; 30\"", "kvádr 60 60 10", "díra 12 skrz v 30 30", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 H8", "předat"], "NOT"],
  ["e08-tol-h7-shaft", ["zadání \"Deska 60 × 60 × 10, díra Ø12 H7 skrz v 30; 30\"", "kvádr 60 60 10", "díra 12 skrz v 30 30", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 h7", "předat"], "NOT"],
  ["e09-mat-almg3", ["zadání \"Deska 50 × 40 × 6, materiál AlMg3\"", "kvádr 50 40 6", "materiál S235", ...TAIL], "NOT"],
  ["e10-mat-mosaz", ["zadání \"Deska 50 × 40 × 6 z mosazi CuZn39Pb3\"", "kvádr 50 40 6", "materiál 1.4301", ...TAIL], "NOT"],
  ["e11-de-wird-vergr", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 25; die Bohrung wird von Ø8 auf Ø10 vergrößert.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "NOT"],
  ["e12-zmensena", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Tloušťka zmenšena na 8.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "NOT"],
  ["e13-prodlouzit-o", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Délku prodloužit o 10 mm.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["e14-vypustit", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25 – díru vypustit.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO", /vypouští/],
  ["e15-rebrief-drop-tol", ["zadání \"Deska 60 × 60 × 10, díra Ø12 H7 skrz v 30; 30\"", "kvádr 60 60 10", "díra 12 skrz v 30 30", "zadání \"Deska 60 × 60 × 10, díra Ø12 skrz v 30; 30\"", ...TAIL], "NOT"],
  ["e16-rebrief-mat", ["zadání \"Deska 50 × 40 × 6, materiál AlMg3\"", "kvádr 50 40 6", "materiál S235", "zadání \"Deska 50 × 40 × 6, materiál S235\"", ...TAIL], "K POTVRZENÍ", /změnu zadání potvrdí zákazník/],
  ["e17-rebrief-en", ["zadání \"Deska 80 × 50 × 10\"", "kvádr 80 50 12", "zadání \"Plate 80 x 50 x 12\"", ...TAIL], "K POTVRZENÍ", /změnu zadání potvrdí zákazník/],
  ["e18-rebrief-drop-hole", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25\"", "kvádr 80 50 10", "zadání \"Deska 80 × 50 × 10\"", ...TAIL], "NOT"],
  ["k01-puvodne-nove", ["zadání \"Deska původně 80 × 50 × 10, nově délka 90, díra Ø8 skrz v 20; 25\"", "kvádr 90 50 10", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["k02-nahradit", ["zadání \"Deska 80 × 50 × 10; díru Ø8 skrz v 20; 25 nahradit Ø12.\"", "kvádr 80 50 10", "díra 12 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["k03-revize-tl", ["zadání \"Deska 80 × 50 × 10 s dírou Ø8 skrz v 20; 25. Revize: tloušťka 12.\"", "kvádr 80 50 12", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["k04-en-update", ["zadání \"Plate 80 x 50 x 10, through hole Ø8 at 20; 25. Update: hole diameter changes to 10.\"", "kvádr 80 50 10", "díra 10 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["k05-de-aenderung", ["zadání \"Platte 80 × 50 × 10, Durchgangsbohrung Ø8 bei 20; 25. Änderung: Breite auf 60 ändern.\"", "kvádr 80 60 10", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["k06-en-instead", ["zadání \"Plate 80 x 50 x 10 with through hole Ø8 at 20; 25 - make it 12 thick instead.\"", "kvádr 80 50 12", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["k07-tol-h7", ["zadání \"Deska 60 × 60 × 10, díra Ø12 H7 skrz v 30; 30\"", "kvádr 60 60 10", "díra 12 skrz v 30 30", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 H7", "předat"], "HOTOVO"],
  ["k08-mat-almg3", ["zadání \"Deska 50 × 40 × 6, materiál AlMg3\"", "kvádr 50 40 6", "materiál AlMg3", ...TAIL], "HOTOVO"],
  ["k09-mat-mosaz", ["zadání \"Deska 50 × 40 × 6 z mosazi CuZn39Pb3\"", "kvádr 50 40 6", "materiál CuZn39Pb3", ...TAIL], "HOTOVO"],
  ["k10-de-wird-vergr", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 25; die Bohrung wird von Ø8 auf Ø10 vergrößert.\"", "kvádr 80 50 10", "díra 10 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["k11-zmensena", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Tloušťka zmenšena na 8.\"", "kvádr 80 50 8", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["k12-prodlouzit-o", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Délku prodloužit o 10 mm.\"", "kvádr 90 50 10", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["k13-vypustit", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25 – díru vypustit.\"", "kvádr 80 50 10", ...TAIL], "HOTOVO"],
  ["k14-plain-en", ["zadání \"Plate 70 x 40 x 8 with two through holes Ø6.5 at 10; 20 and 60; 20\"", "kvádr 70 40 8", "díra 6.5 skrz v 10 20", "díra 6.5 skrz v 60 20", ...TAIL], "HOTOVO"],
];

/** vlastní varianty kola 11 (cs / en / de) */
export const GEN11: Case[] = [
  // revize / oprava bez slovesa „bude“
  ["h01-en-revision", [z("Plate 80 x 50 x 10. Revision: thickness 12."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["h01k-en-revision", [z("Plate 80 x 50 x 10. Revision: thickness 12."), "kvádr 80 50 12", ...TAIL], "HOTOVO"],
  ["h02-de-revision", [z("Platte 80 × 50 × 10. Revision: Dicke 12."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["h02k-de-revision", [z("Platte 80 × 50 × 10. Revision: Dicke 12."), "kvádr 80 50 12", ...TAIL], "HOTOVO"],
  // „instead“ s číslem před přídavným jménem
  ["h03-en-make-wide", [z("Plate 80 x 50 x 10 - make it 60 wide instead."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["h03k-en-make-wide", [z("Plate 80 x 50 x 10 - make it 60 wide instead."), "kvádr 80 60 10", ...TAIL], "HOTOVO"],
  ["h04-de-statt-dick", [z("Platte 80 × 50 × 10, statt dessen 12 mm dick."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["h04k-de-statt-dick", [z("Platte 80 × 50 × 10, statt dessen 12 mm dick."), "kvádr 80 50 12", ...TAIL], "HOTOVO"],
  // relativní změna
  ["h05-zkratit-o", [z("Deska 80 × 50 × 10. Šířku zkrátit o 5 mm."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["h05k-zkratit-o", [z("Deska 80 × 50 × 10. Šířku zkrátit o 5 mm."), "kvádr 80 45 10", ...TAIL], "HOTOVO"],
  ["h06-en-by", [z("Plate 80 x 50 x 10. Increase the length by 10 mm."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["h06k-en-by", [z("Plate 80 x 50 x 10. Increase the length by 10 mm."), "kvádr 90 50 10", ...TAIL], "HOTOVO"],
  ["h07-de-um", [z("Platte 80 × 50 × 10. Länge um 10 mm verlängern."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["h07k-de-um", [z("Platte 80 × 50 × 10. Länge um 10 mm verlängern."), "kvádr 90 50 10", ...TAIL], "HOTOVO"],
  ["h08-o-bez-rozmeru", [z("Deska 80 × 50 × 10. Prodloužit o 10 mm."), "kvádr 90 50 10", ...TAIL], "NOT", /nepozná/],
  // vypuštění prvku
  ["h09-en-omit", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 25. Omit the hole."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO", /vypouští/],
  ["h09k-en-omit", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 25. Omit the hole."), "kvádr 80 50 10", ...TAIL], "HOTOVO"],
  ["h10-de-entfaellt", [z("Platte 80 × 50 × 10, Bohrung Ø8 durchgehend bei 20; 25. Die Bohrung entfällt."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO", /vypouští/],
  ["h10k-de-entfaellt", [z("Platte 80 × 50 × 10, Bohrung Ø8 durchgehend bei 20; 25. Die Bohrung entfällt."), "kvádr 80 50 10", ...TAIL], "HOTOVO"],
  ["h11-jedna-ze-dvou", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25, díra Ø6 skrz v 60; 25. Díru Ø6 vypustit."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["h11b-jedna-ze-dvou-zbyla", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25, díra Ø6 skrz v 60; 25. Díru Ø6 vypustit."), "kvádr 80 50 10", "díra 8 skrz v 20 25", "díra 6 skrz v 60 25", ...TAIL], "BLOKOVÁNO", /vypouští/],
  ["h11c-jedna-ze-dvou-spatna", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25, díra Ø6 skrz v 60; 25. Díru Ø6 vypustit."), "kvádr 80 50 10", "díra 6 skrz v 60 25", ...TAIL], "BLOKOVÁNO"],
  // obecná pojistka: věta s číslem, kterou kontrola nepřečetla
  ["h12-nezname-cs", [z("Deska 80 × 50 × 10. Zákazník by chtěl raději 12 tlustou."), "kvádr 80 50 10", ...TAIL], "K POTVRZENÍ", /nepřečten/],
  ["h13-nezname-en", [z("Plate 80 x 50 x 10. The customer prefers a sturdier 14 mm version."), "kvádr 80 50 10", ...TAIL], "K POTVRZENÍ", /nepřečten/],
  ["h14-nezname-de", [z("Platte 80 × 50 × 10. Kunde wünscht lieber 12 mm Material."), "kvádr 80 50 10", ...TAIL], "K POTVRZENÍ", /nepřečten/],
  ["h15-nepodstatne", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Dodat 5 ks do 14 dnů, cena do 300 Kč, měřítko 1:1."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["h16-tol-poznamka", [z("Deska 80 × 50 × 10, díra Ø8 H7 skrz v 20; 25, Ra 1,6."), "kvádr 80 50 10", "díra 8 skrz v 20 25", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø8 H7", "výkres drsnost Ra 1,6", "předat"], "HOTOVO"],
  ["h16-ra-razitko", [z("Deska 80 × 50 × 10, díra Ø8 H7 skrz v 20; 25, Ra 1,6."), "kvádr 80 50 10", "díra 8 skrz v 20 25", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø8 H7", "předat"], "K POTVRZENÍ", /drsnost Ra 1,6 ze zadání/],
  ["h16b-gtol", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25; poloha děr 0,1 a rovinnost 0,05."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["h16c-gtol-en", [z("Plate 80 × 50 × 10, hole Ø8 through at 20; 25; position 0.1, flatness 0.05."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  // německé složeniny
  ["h17k-de-durchgang", [z("Platte 100 × 60 × 8, zwei Durchgangsbohrungen Ø9 bei 15; 30 und 85; 30"), "kvádr 100 60 8", "díra 9 skrz v 15 30", "díra 9 skrz v 85 30", ...TAIL], "HOTOVO"],
  ["h17-de-durchgang-blind", [z("Platte 100 × 60 × 8, zwei Durchgangsbohrungen Ø9 bei 15; 30 und 85; 30"), "kvádr 100 60 8", "díra 9 hloubka 5 v 15 30", "díra 9 hloubka 5 v 85 30", ...TAIL], "BLOKOVÁNO"],
  ["h18k-de-sackloch", [z("Platte 80 × 50 × 20, Sackloch Ø6 tief 10 bei 20; 25"), "kvádr 80 50 20", "díra 6 hloubka 10 v 20 25", ...TAIL], "HOTOVO"],
  ["h18-de-sackloch-tiefe", [z("Platte 80 × 50 × 20, Sackloch Ø6 tief 10 bei 20; 25"), "kvádr 80 50 20", "díra 6 hloubka 12 v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["h19k-de-durchgangsloch", [z("Platte 80 × 50 × 10, Durchgangsloch Ø8 bei 20; 25"), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["h19-de-durchgangsloch-pos", [z("Platte 80 × 50 × 10, Durchgangsloch Ø8 bei 20; 25"), "kvádr 80 50 10", "díra 8 skrz v 30 25", ...TAIL], "BLOKOVÁNO"],
  // přepis zadání agentem (druhé zadání mění hodnoty) = K POTVRZENÍ; totéž zadání znovu = beze změny
  ["h20-rebrief-tl", [z("Deska 80 × 50 × 10"), "kvádr 80 50 12", z("Deska 80 × 50 × 12"), ...TAIL], "K POTVRZENÍ", /změnu zadání potvrdí zákazník/],
  ["h20k-rebrief-stejne", [z("Deska 80 × 50 × 10"), "kvádr 80 50 10", z("Deska 80 × 50 × 10"), ...TAIL], "HOTOVO"],
  ["h21-rebrief-posun", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25."), z("Změna: díru posunout na 30; 25."), "kvádr 80 50 10", "díra 8 skrz v 30 25", ...TAIL], "K POTVRZENÍ", /změnu zadání potvrdí zákazník/],
];

/** Z3 cizího agenta kola 10: hodnota z přepsaného `upravit` (z 17,7 → z 20) se nesmí dál hlásit jako „doplněno agentem“ */
export const Z3: Case[] = [
  ["z3-upravit-prepsano", [z("Deska 80 × 50 × 20, díra Ø8 skrz v 20; 25"), "kvádr 80 50 20", "díra 8 skrz v 20 25", "upravit \"Díra 1\" position=20;25;17,7", "upravit \"Díra 1\" position=20;25;20", ...TAIL], "HOTOVO"],
  ["z3b-upravit-posledni-plati", [z("Deska 80 × 50 × 20, díra Ø8 skrz v 20; 25"), "kvádr 80 50 20", "díra 8 skrz v 20 25", "upravit \"Díra 1\" diameter=8", "upravit \"Díra 1\" diameter=10", ...TAIL], "BLOKOVÁNO"],
  ["z3c-upravit-hodnota-trva", [z("Deska 80 × 50 × 20, díra Ø8 skrz v 20; 25"), "kvádr 80 50 20", "díra 8 skrz v 20 25", "upravit \"Díra 1\" position=20;25;20", "upravit \"Díra 1\" diameter=8", "upravit \"Kvádr 1\" name=\"Deska\"", ...TAIL], "HOTOVO"],
  ["z3d-upravit-posledni-mimo-zadani", [z("Deska 80 × 50 × 20, díra Ø8 skrz v 20; 25"), "kvádr 80 50 20", "díra 8 skrz v 20 25", "upravit \"Díra 1\" position=20;25;20", "upravit \"Díra 1\" position=20;25;17,7", ...TAIL], "NOT", /17,7/],
];
