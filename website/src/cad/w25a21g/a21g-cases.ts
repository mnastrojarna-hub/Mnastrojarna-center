/**
 * Vlna 25 kolo 10 (A21, stopa a21g): případy pro a21g-kernel.test.ts. Syntetické díly s neutrálními názvy, žádná data zákazníka.
 *
 *  - VER9: všech 27 případů ověření kola 9 (e01–e16 odchylky = ne HOTOVO, k01–k11 správné modely = HOTOVO),
 *  - změny obecně (cs / en / de): šířka „bude nakonec“, „místo díry Ø8 bude Ø10“, posun díry, „change … to“, „statt“,
 *  - T01 a T05 (jedno i dvě zadání).
 */
const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const z = (s: string) => `zadání "${s}"`;

/** NOT = cokoli kromě HOTOVO (NESHODA → BLOKOVÁNO, nejasné → K POTVRZENÍ) */
type Want = "HOTOVO" | "BLOKOVÁNO" | "K POTVRZENÍ" | "NOT";
export type Case = [name: string, lines: string[], want: Want, why?: RegExp];

/** sada ověření kola 9 (syntetické desky ověřovatele) */
export const VER9: Case[] = [
  ["e01-sirka-bude", ["zadání \"Deska 80 × 50 × 10. Pozor, šířka bude nakonec 55.\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "BLOKOVÁNO"],
  ["e02-misto-diry", ["zadání \"Deska 80 × 50 × 10, místo díry Ø8 bude Ø10 v 20; 25.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", "výkres z modelu", "výkres dokótovat", "předat"], "BLOKOVÁNO"],
  ["e03-zmenit-na", ["zadání \"Deska 60 × 60 × 8; tloušťku změnit na 6.\"", "kvádr 60 60 8", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e04-tol-g6", ["zadání \"Deska 60 × 60 × 10, díra Ø12 H7 skrz v 30; 30\"", "kvádr 60 60 10", "díra 12 skrz v 30 30", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 G6", "předat"], "NOT"],
  ["e05-tol-chybi", ["zadání \"Deska 60 × 60 × 10, díra Ø12 H7 skrz v 30; 30\"", "kvádr 60 60 10", "díra 12 skrz v 30 30", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e06-mat-nerez", ["zadání \"Deska 50 × 40 × 6 z oceli 1.4301\"", "kvádr 50 40 6", "materiál EN AW-5754", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e07-mat-c45", ["zadání \"Deska 50 × 40 × 6, materiál C45\"", "kvádr 50 40 6", "materiál 11 373", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e08-zahl-hloubka", ["zadání \"Deska 40 × 40 × 12, díra Ø6,6 skrz se zahloubením Ø11 hloubky 6,8 v 20; 20\"", "kvádr 40 40 12", "díra 6,6 skrz v 20 20 zahloubení 11 4", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e09-zahl-prumer", ["zadání \"Deska 40 × 40 × 12, díra Ø6,6 skrz se zahloubením Ø11 hloubky 6,8 v 20; 20\"", "kvádr 40 40 12", "díra 6,6 skrz v 20 20 zahloubení 13 6,8", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e10-zlomek", ["zadání \"Plate 6 x 3 x 3/8 in\"", "kvádr 152,4 76,2 12,7", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e11-smiseny-zlomek", ["zadání \"Block 2 x 1 1/2 x 1 in\"", "kvádr 50,8 25,4 25,4", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e12-tisice", ["zadání \"Deska 1 500 × 400 × 15\"", "kvádr 1050 400 15", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e13-en-will-be", ["zadání \"Plate 80 x 50 x 10. Update: thickness will be 12.\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e14-de-wird", ["zadání \"Platte 80 × 50 × 10. Änderung: Dicke wird 12.\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e15-pocet-der", ["zadání \"Deska 80 × 80 × 10, 4× díra Ø6 skrz na roztečné kružnici Ø50 se středem v 40; 40\"", "kvádr 80 80 10", "díra 6 skrz v 65 40", "pole kruhové 3 střed 40 40", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e16-zmena-poloha", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Změna: díru posunout na 30; 25.\"", "kvádr 80 50 10", "díra 8 skrz v 20 25", "výkres z modelu", "výkres dokótovat", "předat"], "BLOKOVÁNO"],
  ["k01-sirka-bude", ["zadání \"Deska 80 × 50 × 10. Pozor, šířka bude nakonec 55.\"", "kvádr 80 55 10", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k02-misto-diry", ["zadání \"Deska 80 × 50 × 10, místo díry Ø8 bude Ø10 v 20; 25.\"", "kvádr 80 50 10", "díra 10 skrz v 20 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k03-tol-h7", ["zadání \"Deska 60 × 60 × 10, díra Ø12 H7 skrz v 30; 30\"", "kvádr 60 60 10", "díra 12 skrz v 30 30", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 H7", "předat"], "HOTOVO"],
  ["k04-mat-nerez", ["zadání \"Deska 50 × 40 × 6 z oceli 1.4301\"", "kvádr 50 40 6", "materiál 1.4301", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k05-zahl-ok", ["zadání \"Deska 40 × 40 × 12, díra Ø6,6 skrz se zahloubením Ø11 hloubky 6,8 v 20; 20\"", "kvádr 40 40 12", "díra 6,6 skrz v 20 20 zahloubení 11 6,8", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k06-zlomek", ["zadání \"Plate 6 x 3 x 3/8 in\"", "kvádr 152,4 76,2 9,525", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k07-tisice", ["zadání \"Deska 1 500 × 400 × 15\"", "kvádr 1500 400 15", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k08-en-will-be", ["zadání \"Plate 80 x 50 x 10. Update: thickness will be 12.\"", "kvádr 80 50 12", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k09-de-wird", ["zadání \"Platte 80 × 50 × 10. Änderung: Dicke wird 12.\"", "kvádr 80 50 12", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k10-plain", ["zadání \"Deska 90 × 45 × 6 se dvěma dírami Ø5,5 skrz v 10; 22,5 a 80; 22,5\"", "kvádr 90 45 6", "díra 5,5 skrz v 10 22,5", "díra 5,5 skrz v 80 22,5", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k11-zmena-poloha", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Změna: díru posunout na 30; 25.\"", "kvádr 80 50 10", "díra 8 skrz v 30 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
];

/** změny zadání obecně – vlastní varianty (cs / en / de) */
export const GEN: Case[] = [
  ["g01-en-width-finally", [z("Plate 80 x 50 x 10. Note: the width will finally be 55."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["g01k-en-width-finally", [z("Plate 80 x 50 x 10. Note: the width will finally be 55."), "kvádr 80 55 10", ...TAIL], "HOTOVO"],
  ["g02-de-breite-nun", [z("Platte 80 × 50 × 10. Achtung: Breite wird nun 55."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["g02k-de-breite-nun", [z("Platte 80 × 50 × 10. Achtung: Breite wird nun 55."), "kvádr 80 55 10", ...TAIL], "HOTOVO"],
  ["g03-en-instead", [z("Plate 80 x 50 x 10, instead of the Ø8 hole use Ø10 through at 20,25."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["g03k-en-instead", [z("Plate 80 x 50 x 10, instead of the Ø8 hole use Ø10 through at 20,25."), "kvádr 80 50 10", "díra 10 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["g04-de-statt", [z("Platte 80 × 50 × 10, statt der Bohrung Ø8 wird Ø10 durchgehend bei 20; 25."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["g04k-de-statt", [z("Platte 80 × 50 × 10, statt der Bohrung Ø8 wird Ø10 durchgehend bei 20; 25."), "kvádr 80 50 10", "díra 10 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["g05-en-move", [z("Plate 80 x 50 x 10, through hole Ø8 at 20,25. Change: move the hole to 30,25."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["g05k-en-move", [z("Plate 80 x 50 x 10, through hole Ø8 at 20,25. Change: move the hole to 30,25."), "kvádr 80 50 10", "díra 8 skrz v 30 25", ...TAIL], "HOTOVO"],
  ["g06-de-verschieben", [z("Platte 80 × 50 × 10, Bohrung Ø8 durchgehend bei 20; 25. Änderung: Bohrung auf 30; 25 verschieben."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["g06k-de-verschieben", [z("Platte 80 × 50 × 10, Bohrung Ø8 durchgehend bei 20; 25. Änderung: Bohrung auf 30; 25 verschieben."), "kvádr 80 50 10", "díra 8 skrz v 30 25", ...TAIL], "HOTOVO"],
  ["g07-en-change-to", [z("Plate 80 x 50 x 10, hole Ø8 through at 20; 25. Change hole Ø8 to Ø10."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["g07k-en-change-to", [z("Plate 80 x 50 x 10, hole Ø8 through at 20; 25. Change hole Ø8 to Ø10."), "kvádr 80 50 10", "díra 10 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["g08-de-aendern-auf", [z("Platte 80 × 50 × 10, Bohrung Ø8 durchgehend bei 20; 25. Änderung: Bohrung Ø8 auf Ø10 ändern."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["g08k-de-aendern-auf", [z("Platte 80 × 50 × 10, Bohrung Ø8 durchgehend bei 20; 25. Änderung: Bohrung Ø8 auf Ø10 ändern."), "kvádr 80 50 10", "díra 10 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["g09-dira-bude-v", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Změna: díra bude v 30; 25."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  ["g09k-dira-bude-v", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25. Změna: díra bude v 30; 25."), "kvádr 80 50 10", "díra 8 skrz v 30 25", ...TAIL], "HOTOVO"],
  ["g10-posun-z-na", [z("Deska 80 × 50 × 10, díry Ø8 skrz v 20; 25 a 60; 25. Změna: díru posunout z 20; 25 na 30; 25."), "kvádr 80 50 10", "díra 8 skrz v 20 25", "díra 8 skrz v 60 25", ...TAIL], "BLOKOVÁNO"],
  ["g10k-posun-z-na", [z("Deska 80 × 50 × 10, díry Ø8 skrz v 20; 25 a 60; 25. Změna: díru posunout z 20; 25 na 30; 25."), "kvádr 80 50 10", "díra 8 skrz v 30 25", "díra 8 skrz v 60 25", ...TAIL], "HOTOVO"],
  ["g11-posun-nejasny", [z("Deska 80 × 50 × 10, díry Ø8 skrz v 20; 25 a 60; 25. Změna: díru posunout na 30; 25."), "kvádr 80 50 10", "díra 8 skrz v 30 25", "díra 8 skrz v 60 25", ...TAIL], "K POTVRZENÍ", /nepozná, které díry/],
  ["g12-misto-tloustka", [z("Deska 80 × 50 × 10, místo 10 bude tloušťka 12."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["g12k-misto-tloustka", [z("Deska 80 × 50 × 10, místo 10 bude tloušťka 12."), "kvádr 80 50 12", ...TAIL], "HOTOVO"],
  ["g13-druhe-zadani-posun", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25."), z("Změna: díru posunout na 30; 25."), "kvádr 80 50 10", "díra 8 skrz v 20 25", ...TAIL], "BLOKOVÁNO"],
  // kolo 11 (a21h, záměrná změna): změna ve druhém zadání = K POTVRZENÍ „změnu zadání potvrdí zákazník“
  ["g13k-druhe-zadani-posun", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 25."), z("Změna: díru posunout na 30; 25."), "kvádr 80 50 10", "díra 8 skrz v 30 25", ...TAIL], "K POTVRZENÍ", /změnu zadání potvrdí zákazník/],
];

/** zbytek ověření kola 8 (d04 ↧, d14 R5 EN, d15 sražení, d17 tolerance ±) a správné modely */
export const VER8R: Case[] = [
  ["d04-symbol-hloubky", [z("Deska 80 × 50 × 20, díra Ø12,5 ↧15 dno ploché v 20; 25"), "kvádr 80 50 20", "díra 12,5 hloubka 12 dno ploché v 20 25", ...TAIL], "BLOKOVÁNO", /hloubk/],
  ["k04-symbol-hloubky", [z("Deska 80 × 50 × 20, díra Ø12,5 ↧15 dno ploché v 20; 25"), "kvádr 80 50 20", "díra 12,5 hloubka 15 dno ploché v 20 25", ...TAIL], "HOTOVO"],
  ["d14-en-radius", [z("Block 60 x 40 x 20, corner radius R5 on all vertical edges"), "kvádr 60 40 20", "zaoblit 3 hrany svislé", ...TAIL], "BLOKOVÁNO", /R5|zaoblení/],
  ["k14-en-radius", [z("Block 60 x 40 x 20, corner radius R5 on all vertical edges"), "kvádr 60 40 20", "zaoblit 5 hrany svislé", ...TAIL], "HOTOVO"],
  ["d15-srazeni", [z("Deska 50 × 50 × 10, sražení 2 × 45° na horních hranách"), "kvádr 50 50 10", "zkosit 1 hrany horní", ...TAIL], "BLOKOVÁNO", /sražení/],
  ["k15-srazeni", [z("Deska 50 × 50 × 10, sražení 2 × 45° na horních hranách"), "kvádr 50 50 10", "zkosit 2 hrany horní", ...TAIL], "HOTOVO"],
  ["d17-tol-v-zadani", [z("Deska 60 × 40, tloušťka 10 ±0,1"), "kvádr 60 40 10,5", ...TAIL], "BLOKOVÁNO", /±0,1|10,5/],
  ["k17-tol-v-zadani", [z("Deska 60 × 40, tloušťka 10 ±0,1"), "kvádr 60 40 10", ...TAIL], "K POTVRZENÍ", /±0,1/],
  ["k17b-tol-na-vykrese", [z("Deska 60 × 40, tloušťka 10 ±0,1"), "kvádr 60 40 10", "výkres z modelu", "výkres dokótovat", "výkres tolerance 10 ±0,1", "předat"], "HOTOVO"],
  ["d17b-tol-jina", [z("Deska 60 × 40, tloušťka 10 ±0,1"), "kvádr 60 40 10", "výkres z modelu", "výkres dokótovat", "výkres tolerance 10 ±0,2", "předat"], "BLOKOVÁNO", /±0,1/],
  ["d14b-cs-zaobleni-chybi", [z("Deska 60 × 40 × 20, svislé hrany zaoblit R5"), "kvádr 60 40 20", ...TAIL], "BLOKOVÁNO", /zaoblení/],
  ["d15b-en-chamfer", [z("Plate 50 x 50 x 10, chamfer 1 x 45° on top edges"), "kvádr 50 50 10", "zkosit 2 hrany horní", ...TAIL], "BLOKOVÁNO", /sražení/],
  ["k15b-en-chamfer", [z("Plate 50 x 50 x 10, chamfer 1 x 45° on top edges"), "kvádr 50 50 10", "zkosit 1 hrany horní", ...TAIL], "HOTOVO"],
  ["d04b-de-tiefe", [z("Platte 80 × 50 × 20, Bohrung Ø12,5 ↧15 bei 20; 25"), "kvádr 80 50 20", "díra 12,5 hloubka 12 v 20 25", ...TAIL], "BLOKOVÁNO"],
];

export const T01: string[] = [
  "zadání \"Příruba: talíř Ø120 × 12 (spodní plocha Z = 0), náboj Ø60 nad talířem, celková výška 32, středový otvor Ø40 skrz, 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90, materiál ocel 11 523, obecné tolerance ISO 2768-mK, výkres A3 kótovaný PDF\"",
  "válec 120 12",
  "válec 60 20 v 0 0 12",
  "díra 40 skrz v 0 0 32",
  "díra 10 skrz v 45 0 12",
  "pole kruhové 4",
  "materiál ČSN 11 523",
  "výkres A3 na šířku pohledy přední,horní,iso",
  "kótovat",
  "výkres dokótovat",
  "výkres nepředepsané ISO 2768-mK",
  "výkres stav vše",
  "výkres export pdf vše",
  "výkres ověřit výstup pdf",
  "předat"
];
export const T05: string[] = [
  "zadání \"Výchozí stav: příruba podle T01 – talíř Ø120 × 12, náboj Ø60, celková výška 32, středový otvor Ø40 skrz, 4× Ø10 skrz na roztečné kružnici Ø90, ocel 11 523, ISO 2768-mK, výkres A3. Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny.\"",
  "válec 120 12",
  "válec 60 20 v 0 0 12",
  "díra 40 skrz v 0 0 32",
  "díra 10 skrz v 45 0 12",
  "pole kruhové 4",
  "materiál ČSN 11 523",
  "výkres A3 na šířku pohledy přední,horní,iso",
  "kótovat",
  "výkres dokótovat",
  "výkres nepředepsané ISO 2768-mK",
  "výkres stav vše",
  "výkres vydat A",
  "upravit \"Díra 1\" diameter=42",
  "výkres přepočítat",
  "výkres tolerance Ø42 H7",
  "výkres revize B \"Ø40 → Ø42 H7\"",
  "výkres revize značka B na Ø42",
  "výkres vydat B \"Ø40 → Ø42 H7\"",
  "výkres dokótovat",
  "výkres stav vše",
  "předat pdf step"
];
