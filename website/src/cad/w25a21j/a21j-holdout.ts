/**
 * Vlna 25 kolo 13 (A21, stopa a21j): ODLOŽENÁ SADA (holdout). Zapsaná PŘED laděním (první commit stopy), při vývoji se
 * nespouštěla a podle ní se nic neladilo; měří se zvlášť (A21J_HOLD=1 v a21j-kernel.test.ts), výsledek jde do poznámek
 * stopy, ne jako cíl. Syntetické desky s neutrálními názvy, žádná data zákazníka.
 * Měření: naslepo (před opravami podle ní) 22/25 – neprošly h06k, h15k, h17; ty tři byly POTOM opraveny (už viděné, nejsou
 * slepé), po opravě 25/25. Ostatních 22 zůstává slepých.
 *
 * Třídy (stejné jako nálezy ver12, jiné věty a čísla): prvek určený normou bez rozměrů, dvě změny v jedné větě,
 * „o N hlubší / deeper / tiefer“, změna materiálu bez materiálu v modelu, doplněk zadání (pokyn zákazníka) vs. přepis zadání.
 */
import type { Case } from "../w25a21g/a21g-cases";

const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const z = (s: string) => `zadání "${s}"`;
const P = ["kvádr 70 40 12"];

export const HOLD13: Case[] = [
  // prvek určený normou / pojmenovaný bez rozměrů – model ho nemá
  ["h01-cs-pero-din", [z("Deska 70 × 40 × 12 s drážkou pro pero podle DIN 6885"), ...P, ...TAIL], "NOT"],
  ["h02-en-keyway", [z("Plate 70 x 40 x 12 with a keyway to DIN 6885"), ...P, ...TAIL], "NOT"],
  ["h03-de-passfedernut", [z("Platte 70 × 40 × 12 mit Passfedernut nach DIN 6885"), ...P, ...TAIL], "NOT"],
  ["h04-cs-tdrazka", [z("Deska 70 × 40 × 12 s T-drážkou dle DIN 650 uprostřed"), ...P, ...TAIL], "NOT"],
  ["h05-en-slot-dims", [z("Plate 70 x 40 x 12, slot 10 x 3 length 40 centred on the top face"), ...P, ...TAIL], "NOT"],
  // dvě změny v jedné větě – model splní jen jednu
  ["h06-cs-dve-zmeny", [z("Deska 70 × 40 × 12, díra Ø8 skrz v 20; 20. Desku o 3 mm zesílit a díru o 10 mm doprava."), "kvádr 70 40 15", "díra 8 skrz v 20 20", ...TAIL], "NOT"],
  ["h06k-cs-dve-zmeny", [z("Deska 70 × 40 × 12, díra Ø8 skrz v 20; 20. Desku o 3 mm zesílit a díru o 10 mm doprava."), "kvádr 70 40 15", "díra 8 skrz v 30 20", ...TAIL], "HOTOVO"],
  ["h07-en-two", [z("Plate 70 x 40 x 12, through hole Ø8 at 20; 20. Make the plate 10 mm longer and the hole 5 mm up."), "kvádr 80 40 12", "díra 8 skrz v 20 20", ...TAIL], "NOT"],
  ["h07k-en-two", [z("Plate 70 x 40 x 12, through hole Ø8 at 20; 20. Make the plate 10 mm longer and the hole 5 mm up."), "kvádr 80 40 12", "díra 8 skrz v 20 25", ...TAIL], "HOTOVO"],
  ["h08-de-zwei", [z("Platte 70 × 40 × 12, Bohrung Ø8 durch bei 20; 20. Platte 4 mm schmaler und Bohrung um 5 mm nach rechts."), ...P, "díra 8 skrz v 25 20", ...TAIL], "NOT"],
  ["h08k-de-zwei", [z("Platte 70 × 40 × 12, Bohrung Ø8 durch bei 20; 20. Platte 4 mm schmaler und Bohrung um 5 mm nach rechts."), "kvádr 70 36 12", "díra 8 skrz v 25 20", ...TAIL], "HOTOVO"],
  // hlubší / mělčí
  ["h09-cs-hlubsi", [z("Deska 70 × 40 × 12, slepá díra Ø6 hloubka 4 v 35; 20. Díra o 2 mm hlubší."), ...P, "díra 6 hloubka 4 v 35 20", ...TAIL], "NOT"],
  ["h09k-cs-hlubsi", [z("Deska 70 × 40 × 12, slepá díra Ø6 hloubka 4 v 35; 20. Díra o 2 mm hlubší."), ...P, "díra 6 hloubka 6 v 35 20", ...TAIL], "HOTOVO"],
  ["h10-en-deeper", [z("Plate 70 x 40 x 12, blind hole Ø6 depth 4 at 35; 20. Make the hole 3 mm deeper."), ...P, "díra 6 hloubka 4 v 35 20", ...TAIL], "NOT"],
  ["h10k-en-deeper", [z("Plate 70 x 40 x 12, blind hole Ø6 depth 4 at 35; 20. Make the hole 3 mm deeper."), ...P, "díra 6 hloubka 7 v 35 20", ...TAIL], "HOTOVO"],
  ["h11-de-flacher", [z("Platte 70 × 40 × 12, Sackbohrung Ø6 Tiefe 8 bei 35; 20. Bohrung 2 mm flacher."), ...P, "díra 6 hloubka 8 v 35 20", ...TAIL], "NOT"],
  ["h11k-de-flacher", [z("Platte 70 × 40 × 12, Sackbohrung Ø6 Tiefe 8 bei 35; 20. Bohrung 2 mm flacher."), ...P, "díra 6 hloubka 6 v 35 20", ...TAIL], "HOTOVO"],
  // změna materiálu, model bez materiálu
  ["h12-en-material", [z("Plate 70 x 40 x 12. Change the material to AlMg3."), ...P, ...TAIL], "NOT"],
  ["h12k-en-material", [z("Plate 70 x 40 x 12. Change the material to AlMg3."), ...P, "materiál AlMg3", ...TAIL], "HOTOVO"],
  ["h13-de-werkstoff", [z("Platte 70 × 40 × 12. Werkstoff bitte auf 1.4301 umstellen."), ...P, ...TAIL], "NOT"],
  // doplněk zadání (pokyn zákazníka) – přidá, nikdy nepřepíše; přepis druhým zadáním zůstává K POTVRZENÍ
  ["h14k-cs-doplnek", [z("Deska 70 × 40 × 12, díra Ø8 skrz v 35; 20"), 'zadání doplnit "Pokyn zákazníka: díru zvětšit z Ø8 na Ø10, ostatní beze změny."', ...P, "díra 10 skrz v 35 20", ...TAIL], "HOTOVO", /Změny zadání/],
  ["h14-cs-doplnek-nesplneno", [z("Deska 70 × 40 × 12, díra Ø8 skrz v 35; 20"), 'zadání doplnit "Pokyn zákazníka: díru zvětšit z Ø8 na Ø10, ostatní beze změny."', ...P, "díra 8 skrz v 35 20", ...TAIL], "NOT"],
  ["h15k-en-amend", [z("Plate 70 x 40 x 12, through hole Ø8 at 35; 20"), 'brief amend "Customer request: plate thickness from 12 to 15."', "kvádr 70 40 15", "díra 8 skrz v 35 20", ...TAIL], "HOTOVO"],
  ["h16k-de-ergaenzen", [z("Platte 70 × 40 × 12, Bohrung Ø8 durch bei 35; 20"), 'vorgabe ergänzen "Kundenwunsch: Bohrung von Ø8 auf Ø9 vergrößern."', ...P, "díra 9 skrz v 35 20", ...TAIL], "HOTOVO"],
  ["h17-cs-prepis", [z("Deska 70 × 40 × 12, díra Ø8 skrz v 35; 20"), z("Deska 70 × 40 × 12, díra Ø10 skrz v 35; 20"), ...P, "díra 10 skrz v 35 20", ...TAIL], "K POTVRZENÍ"],
];
