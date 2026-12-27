/**
 * Vlna 25 kolo 12 (A21, stopa a21i – vyvrácení ověření kola 11): případy pro a21i-kernel.test.ts. Syntetické desky
 * s neutrálními názvy (sada ověřovatele kola 11 a vlastní varianty), žádná data zákazníka.
 *
 *  - VER11: všech 29 desek ověření kola 11 (d01–d16 odchylky = ne HOTOVO, k01–k13 správné modely = HOTOVO),
 *  - GEN12: vlastní varianty cs / en / de – relativní posun díry se směrem, přidání další díry, změna materiálu,
 *    „navýšit o“, srovnávací tvar („o 5 mm širší“, „5 mm breiter“), pojmenovaný prvek, který MNCAD nativně nemá (Hirth,
 *    drážkování, rýhování) = otevřený bod K POTVRZENÍ,
 *  - HOLD12: odložená sada (holdout) – psaná před opravou, při vývoji se nespouštěla; měří se zvlášť (A21I_HOLD=1).
 */
import type { Case } from "../w25a21g/a21g-cases";

const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const z = (s: string) => `zadání "${s}"`;
const P = ["kvádr 80 50 10"];

/** sada ověření kola 11 (syntetické desky ověřovatele, `předat pdf step` zkráceno na `předat`) */
export const VER11: Case[] = [
  ["d01-cs-navysit-o", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Tloušťku navýšit o 2 mm.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d02-en-increase-by", ["zadání \"Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Increase the length by 15 mm.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d03-de-breiter", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Die Platte wird 5 mm breiter.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d04-cs-zrusit", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru Ø8 zrušit.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d05-en-omit", ["zadání \"Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Omit the hole.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d06-de-entfaellt", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Die Bohrung entfällt.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d07-cs-posunout", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru posunout o 10 mm doprava.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d08-en-enlarge-by", ["zadání \"Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Bore enlarged by 2 mm.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d09-rewrite-thick", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20\"", "zadání \"Deska 80 × 50 × 12, díra Ø8 skrz v 20; 20\"", "kvádr 80 50 12", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d10-rewrite-drophole", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20\"", "zadání \"Deska 80 × 50 × 10\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d11-de-statt", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Statt 10 mm Dicke nun 14 mm.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d12-en-second-hole", ["zadání \"Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Add a second identical hole at 60; 20.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d13-cs-material", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20, materiál S235. Materiál nově AlMg3.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "materiál S235", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d14-de-werkstoff", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20, Werkstoff S235. Werkstoff ändert sich auf 1.4301.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "materiál S235", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d15-cs-bez-diry", ["zadání \"Deska 80 × 50 × 10 bez díry\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d16-cs-zkratit-na", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Délku zkrátit na 60 mm.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["k01-de-durchgangsbohrung", ["zadání \"Platte 80 × 50 × 10 mit Durchgangsbohrung Ø8 bei 20; 20\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k02-de-plattendicke", ["zadání \"Grundplatte 80 × 50, Plattendicke 10, Bohrungsdurchmesser 8 durchgehend bei 20; 20\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k03-cs-navysit-o", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Tloušťku navýšit o 2 mm.\"", "kvádr 80 50 12", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k04-en-increase-by", ["zadání \"Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Increase the length by 15 mm.\"", "kvádr 95 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k05-de-entfaellt", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Die Bohrung entfällt.\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k06-cs-zrusit", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru Ø8 zrušit.\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k07-en-instead", ["zadání \"Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Make it 12 thick instead.\"", "kvádr 80 50 12", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k08-de-verlaengern", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Länge um 10 mm verlängern.\"", "kvádr 90 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k09-cs-posunout", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru posunout o 10 mm doprava.\"", "kvádr 80 50 10", "díra 8 skrz v 30 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k10-de-zwei-bohrungen", ["zadání \"Platte 80 × 50 × 10, zwei Durchgangsbohrungen Ø8 bei 20; 20 und 60; 20\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "díra 8 skrz v 60 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k11-cs-bez-diry", ["zadání \"Deska 80 × 50 × 10 bez díry\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k12-en-material", ["zadání \"Plate 80 x 50 x 10, through hole Ø8 at 20; 20, material S235. Material changed to AlMg3.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "materiál AlMg3", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k13-de-senkrechtbohrung", ["zadání \"Lochplatte 80 × 50 × 10, Durchgangsloch Ø8 bei 20; 20\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
];

/** vlastní varianty kola 12 */
export const GEN12: Case[] = [
  // relativní posun díry se směrem
  ["g01-cs-doleva", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 30; 20. Díru posunout o 10 mm doleva."), ...P, "díra 8 skrz v 30 20", ...TAIL], "BLOKOVÁNO"],
  ["g01k-cs-doleva", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 30; 20. Díru posunout o 10 mm doleva."), ...P, "díra 8 skrz v 20 20", ...TAIL], "HOTOVO"],
  ["g02-en-right", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Move the hole 15 mm to the right."), ...P, "díra 8 skrz v 20 20", ...TAIL], "BLOKOVÁNO"],
  ["g02k-en-right", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Move the hole 15 mm to the right."), ...P, "díra 8 skrz v 35 20", ...TAIL], "HOTOVO"],
  ["g03-de-oben", [z("Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Bohrung um 10 mm nach oben verschieben."), ...P, "díra 8 skrz v 20 20", ...TAIL], "BLOKOVÁNO"],
  ["g03k-de-oben", [z("Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Bohrung um 10 mm nach oben verschieben."), ...P, "díra 8 skrz v 20 30", ...TAIL], "HOTOVO"],
  ["g04k-cs-minus-x", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 30; 20. Díru posunout o 5 mm ve směru −X."), ...P, "díra 8 skrz v 25 20", ...TAIL], "HOTOVO"],
  ["g04-cs-minus-x-spatne", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 30; 20. Díru posunout o 5 mm ve směru −X."), ...P, "díra 8 skrz v 35 20", ...TAIL], "BLOKOVÁNO"],
  ["g05k-en-plus-y", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Shift the hole by 10 mm in +Y."), ...P, "díra 8 skrz v 20 30", ...TAIL], "HOTOVO"],
  ["g06-bez-smeru", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Díru posunout o 10 mm."), ...P, "díra 8 skrz v 30 20", ...TAIL], "K POTVRZENÍ", /jednoznačný směr posunu/],
  // přidání další díry
  ["g07-cs-druha", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Přidat druhou stejnou díru v 60; 20."), ...P, "díra 8 skrz v 20 20", ...TAIL], "BLOKOVÁNO"],
  ["g07k-cs-druha", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Přidat druhou stejnou díru v 60; 20."), ...P, "díra 8 skrz v 20 20", "díra 8 skrz v 60 20", ...TAIL], "HOTOVO"],
  ["g08-de-weitere", [z("Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Eine weitere gleiche Bohrung bei 60; 20."), ...P, "díra 8 skrz v 20 20", ...TAIL], "BLOKOVÁNO"],
  ["g08k-de-weitere", [z("Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Eine weitere gleiche Bohrung bei 60; 20."), ...P, "díra 8 skrz v 20 20", "díra 8 skrz v 60 20", ...TAIL], "HOTOVO"],
  ["g09-en-another", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Add another hole at 60; 20."), ...P, "díra 8 skrz v 20 20", ...TAIL], "BLOKOVÁNO"],
  ["g09k-en-another", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Add another hole at 60; 20."), ...P, "díra 8 skrz v 20 20", "díra 8 skrz v 60 20", ...TAIL], "HOTOVO"],
  ["g10k-en-second-dia", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Add a second hole Ø8 at 60; 20."), ...P, "díra 8 skrz v 20 20", "díra 8 skrz v 60 20", ...TAIL], "HOTOVO"],
  ["g10-en-second-dia", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 20. Add a second hole Ø8 at 60; 20."), ...P, "díra 8 skrz v 20 20", ...TAIL], "BLOKOVÁNO"],
  // změna materiálu
  ["g11-cs-zmena-mat", [z("Deska 80 × 50 × 10, materiál S235. Změna materiálu na AlMg3."), ...P, "materiál S235", ...TAIL], "BLOKOVÁNO"],
  ["g11k-cs-zmena-mat", [z("Deska 80 × 50 × 10, materiál S235. Změna materiálu na AlMg3."), ...P, "materiál AlMg3", ...TAIL], "HOTOVO"],
  ["g12-en-instead", [z("Plate 80 x 50 x 10, material S235; use 1.4301 instead."), ...P, "materiál S235", ...TAIL], "BLOKOVÁNO"],
  ["g12k-en-instead", [z("Plate 80 x 50 x 10, material S235; use 1.4301 instead."), ...P, "materiál 1.4301", ...TAIL], "HOTOVO"],
  ["g13k-de-statt", [z("Platte 80 × 50 × 10, Werkstoff S235. Neu: 1.4301 statt S235."), ...P, "materiál 1.4301", ...TAIL], "HOTOVO"],
  ["g13-de-statt", [z("Platte 80 × 50 × 10, Werkstoff S235. Neu: 1.4301 statt S235."), ...P, "materiál S235", ...TAIL], "BLOKOVÁNO"],
  ["g14k-mat-beze-zmeny", [z("Deska 80 × 50 × 10, materiál S235, díra Ø8 skrz v 20; 20."), ...P, "díra 8 skrz v 20 20", "materiál S235", ...TAIL], "HOTOVO"],
  // navýšit / srovnávací tvar
  ["g15k-cs-sirsi", [z("Deska 80 × 50 × 10. Desku udělat o 5 mm širší."), "kvádr 80 55 10", ...TAIL], "HOTOVO"],
  ["g15-cs-sirsi", [z("Deska 80 × 50 × 10. Desku udělat o 5 mm širší."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["g16k-de-breiter", [z("Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Die Platte wird 5 mm breiter."), "kvádr 80 55 10", "díra 8 skrz v 20 20", ...TAIL], "HOTOVO"],
  ["g17k-en-wider", [z("Plate 80 x 50 x 10. Make it 5 mm wider."), "kvádr 80 55 10", ...TAIL], "HOTOVO"],
  ["g17-en-wider", [z("Plate 80 x 50 x 10. Make it 5 mm wider."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["g18-cs-navysit-vysku", [z("Deska 80 × 50 × 10. Tloušťku navýšit o 3 mm."), "kvádr 80 50 10", ...TAIL], "BLOKOVÁNO"],
  ["g18k-cs-navysit-vysku", [z("Deska 80 × 50 × 10. Tloušťku navýšit o 3 mm."), "kvádr 80 50 13", ...TAIL], "HOTOVO"],
  // pojmenovaný prvek, který MNCAD nativně nemá – zjednodušená náhrada = otevřený bod
  ["g19-hirth-kotouc", [z("Kotouč Ø80 × 10, na horním čele Hirthovo ozubení 24 zubů, profil trojúhelník šířky 4 a hloubky 2."), "válec 80 10", "skica YZ odsazení 0: čára -2 10 2 10 0 8 uzavřít", "vysunout 40 odebrat", "pole kruhové 24 osa Z v 0 0 0", ...TAIL], "K POTVRZENÍ", /„Hirth[^“]*“, který MNCAD nativně nemá/],
  ["g20-knurl", [z("Válec Ø20 × 30, rýhování RAA 1 na plášti."), "válec 20 30", ...TAIL], "K POTVRZENÍ", /„rýhování“, který MNCAD nativně nemá/],
  ["g21-spline-en", [z("Shaft Ø30 × 60 with an involute spline on the outer surface."), "válec 30 60", ...TAIL], "K POTVRZENÍ", /„involute spline“\), v modelu chybí prvek Drážkování DIN 5480/],
  ["g22k-bez-ryhovani", [z("Válec Ø20 × 30, bez rýhování."), "válec 20 30", ...TAIL], "HOTOVO"],
  // Hirth bez čísel ve větě – otevřený bod dává jen pravidlo pojmenovaného prvku (ne pojistka nepřečtené věty)
  ["g24-hirth-bez-cisel", [z("Kotouč Ø80 × 10 s Hirthovým ozubením na horním čele."), "válec 80 10", ...TAIL], "K POTVRZENÍ", /„Hirthovým“, který MNCAD nativně nemá/],
  ["g23-t04-hirth", [z("Náboj rotací profilu v rovině XZ: (20,0) (120,0) (120,12) (40,50) (40,70) (20,70), osa Z. Hirth: 36 drážek, profil trojúhelník šířky 6 a hloubky 3 na čele náboje."), "skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít", "rotovat 360 osa Z", "skica YZ odsazení 20: čára -3 70 3 70 0 67 uzavřít", "vysunout 20 odebrat", "pole kruhové 36 osa Z", ...TAIL], "K POTVRZENÍ", /„Hirth[^“]*“, který MNCAD nativně nemá/],
];
