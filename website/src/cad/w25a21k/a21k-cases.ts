/**
 * Vlna 25 kolo 14 (A21, stopa a21k): případy z ověření kola 13 (ver13 bod 2) pro a21k-kernel.test.ts. Syntetické desky
 * a příruba T01 s neutrálními názvy, žádná data zákazníka (`předat pdf step` zkráceno na `předat`).
 *
 *  - VER13: c01–c12 správné modely (HOTOVO), e01–e16 odchylky (nikdy HOTOVO),
 *  - T05V: změna na pokyn zákazníka přirozenými formulacemi cs/en/de po hotové přírubě T01 (doplněk zadání → HOTOVO se změnou
 *    ve zprávě; model nezměněn / jiný Ø → BLOKOVÁNO; přepis zadání druhým `zadání` s celým novým textem → K POTVRZENÍ).
 */
import type { Case } from "../w25a21g/a21g-cases";

/** T01 tak, jak ho spustilo ověření kola 13 (první běh, předání HOTOVO) */
export const T01V: string[] = [
  "zadání \"Příruba. Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Obecné tolerance ISO 2768-mK. Úkol: vymodelovat díl a vytvořit výrobní výkres A3 (kótovaný, PDF).\"",
  "válec 120 12",
  "válec 60 20 v 0 0 12",
  "díra 40 skrz v 0 0 32",
  "díra 10 skrz v 45 0 12",
  "pole kruhové 4",
  "materiál 11 523",
  "výkres A3 na šířku pohledy přední,horní,iso",
  "výkres dokótovat",
  "výkres nepředepsané ISO 2768-mK",
  "předat",
];

export const VER13: Case[] = [
  ["c01-cs-dve-zmeny", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Desku zkrátit o 10 mm a díru zvětšit na Ø12.\"", "kvádr 70 50 10", "díra 12 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c02-en-tri-zmeny", ["zadání \"Plate 80 × 50 × 10, hole Ø8 through at 20; 20. Make the plate 2 mm thinner, move the hole 5 mm right and enlarge it to Ø10.\"", "kvádr 80 50 8", "díra 10 skrz v 25 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c03-de-zwei-aenderungen", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Zweite Bohrung Ø8 bei 60; 30 hinzufügen und Platte 10 mm breiter.\"", "kvádr 80 60 10", "díra 8 skrz v 20 20", "díra 8 skrz v 60 30", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c04-cs-doleva", ["zadání \"Deska 100 × 60 × 12, díra Ø10 skrz v 50; 30. Díru posunout o 20 mm doleva.\"", "kvádr 100 60 12", "díra 10 skrz v 30 30", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c05-en-twice-deep", ["zadání \"Plate 100 × 60 × 12, blind hole Ø10 depth 6 at 50; 30. Make the hole twice as deep.\"", "kvádr 100 60 12", "díra 10 hloubka 12 v 50 30", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c06-cs-polovina", ["zadání \"Deska 80 × 40 × 10, díra Ø12 skrz v 40; 20. Průměr díry zmenšit na polovinu.\"", "kvádr 80 40 10", "díra 6 skrz v 40 20", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c07-en-mat-and-dim", ["zadání \"Plate 80 × 50 × 10 in 1.4301, hole Ø8 through at 40; 25. Change the material to EN AW-6061 and make it 12 thick.\"", "kvádr 80 50 12", "díra 8 skrz v 40 25", "materiál EN AW-6061", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c08-de-M10", ["zadání \"Platte 80 × 50 × 20, Gewindebohrung M8 Tiefe 12 bei 40; 25, nachträglich auf M10 ändern.\"", "kvádr 80 50 20", "díra závit M10 hloubka 12 v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c09-de-zwei-richtungen", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Bohrung um 15 mm nach oben und um 10 mm nach rechts.\"", "kvádr 80 50 10", "díra 10 skrz v 50 40", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c10-cs-kapsa-prohloubit", ["zadání \"Deska 80 × 50 × 10, kapsa 30 × 20 hloubka 4 uprostřed. Kapsu prohloubit o 2 mm.\"", "kvádr 80 50 10", "skica XY: obdélník 30 20 roh 25 15", "vysunout 6 odebrat", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"], // kolo 15 (a21m): hloubka kapsy z vysunutí obdélníku se čte a sedí (6 = 4 + 2); nesedící hloubka → BLOKOVÁNO, nečitelná → K POTVRZENÍ (w25a21m/a21m-cases.ts e14, c10b)
  ["c11-en-4-holes", ["zadání \"Plate 80 × 50 × 10 with 4 holes Ø6 through on a 60 × 30 pattern centred on the plate.\"", "kvádr 80 50 10", "díra 6 skrz v 10 10", "díra 6 skrz v 70 10", "díra 6 skrz v 10 40", "díra 6 skrz v 70 40", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["c12-cs-zavit-M8", ["zadání \"Deska 80 × 50 × 10, závitová díra M8 hloubka 8 v 40; 25.\"", "kvádr 80 50 10", "díra závit M8 hloubka 8 v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["e01-cs-zavit-M10", ["zadání \"Deska 80 × 50 × 10, díra se závitem M10 skrz v 40; 25\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e02-en-counterbore-iso4762", ["zadání \"Plate 80 × 50 × 10 with a counterbore for an M6 socket head cap screw ISO 4762 at 40; 25\"", "kvádr 80 50 10", "díra 6,6 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e03-de-zentrierbohrung", ["zadání \"Platte 80 × 50 × 10, Zentrierbohrung DIN 332 A2,5 bei 40; 25\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e04-cs-dve-zmeny", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Desku zkrátit o 10 mm a díru zvětšit na Ø12.\"", "kvádr 70 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e05-en-tri-zmeny", ["zadání \"Plate 80 × 50 × 10, hole Ø8 through at 20; 20. Make the plate 2 mm thinner, move the hole 5 mm right and enlarge it to Ø10.\"", "kvádr 80 50 8", "díra 10 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e06-de-zwei-aenderungen", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20. Zweite Bohrung Ø8 bei 60; 30 hinzufügen und Platte 10 mm breiter.\"", "kvádr 80 60 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e07-cs-doleva-spatne", ["zadání \"Deska 100 × 60 × 12, díra Ø10 skrz v 50; 30. Díru posunout o 20 mm doleva.\"", "kvádr 100 60 12", "díra 10 skrz v 70 30", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e08-en-twice-deep", ["zadání \"Plate 100 × 60 × 12, blind hole Ø10 depth 6 at 50; 30. Make the hole twice as deep.\"", "kvádr 100 60 12", "díra 10 hloubka 6 v 50 30", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e09-cs-polovina", ["zadání \"Deska 80 × 40 × 10, díra Ø12 skrz v 40; 20. Průměr díry zmenšit na polovinu.\"", "kvádr 80 40 10", "díra 12 skrz v 40 20", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e10-en-mat-and-dim", ["zadání \"Plate 80 × 50 × 10 in 1.4301, hole Ø8 through at 40; 25. Change the material to EN AW-6061 and make it 12 thick.\"", "kvádr 80 50 12", "díra 8 skrz v 40 25", "materiál 1.4301", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e11-cs-srazeni-hran", ["zadání \"Deska 80 × 50 × 10, všechny svislé hrany sražené 2×45°\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e12-de-M8-auf-M10", ["zadání \"Platte 80 × 50 × 20, Gewindebohrung M8 Tiefe 12 bei 40; 25, nachträglich auf M10 ändern.\"", "kvádr 80 50 20", "díra závit M8 hloubka 12 v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e13-de-zwei-richtungen", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Bohrung um 15 mm nach oben und um 10 mm nach rechts.\"", "kvádr 80 50 10", "díra 10 skrz v 40 40", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e14-cs-kapsa-prohloubit", ["zadání \"Deska 80 × 50 × 10, kapsa 30 × 20 hloubka 4 uprostřed. Kapsu prohloubit o 2 mm.\"", "kvádr 80 50 10", "skica XY: obdélník 30 20 roh 25 15", "vysunout 4 odebrat", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e15-en-4-holes-only-2", ["zadání \"Plate 80 × 50 × 10 with 4 holes Ø6 through on a 60 × 30 pattern centred on the plate.\"", "kvádr 80 50 10", "díra 6 skrz v 10 10", "díra 6 skrz v 70 10", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["e16-cs-zavit-chybi", ["zadání \"Deska 80 × 50 × 10, závitová díra M8 hloubka 8 v 40; 25.\"", "kvádr 80 50 10", "díra 6,8 hloubka 8 v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
];

export const T05V: Case[] = [
  ["t05-cs-ok", [...T01V, "zadání doplnit \"Pokyn zákazníka: díru uprostřed prosím udělat Ø42 H7 místo Ø40, jinak nic neměnit.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "HOTOVO", /Změny zadání/],
  ["t05-en-ok", [...T01V, "brief amend \"Customer request: bore the centre hole out from Ø40 to Ø42 H7; everything else unchanged.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "HOTOVO", /Změny zadání/],
  ["t05-de-ok", [...T01V, "vorgabe ergänzen \"Kundenwunsch: Mittelbohrung von Ø40 auf Ø42 H7 aufweiten, sonst unverändert.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "HOTOVO", /Změny zadání/],
  ["t05-cs-doc", [...T01V, "zadání doplnit \"Pokyn zákazníka: středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "HOTOVO", /Změny zadání/],
  ["t05-cs-v2", [...T01V, "zadání doplnit \"Pokyn zákazníka: středový otvor změnit na Ø42 H7 (dříve Ø40).\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "HOTOVO", /Změny zadání/],
  ["t05-cs-v3", [...T01V, "zadání doplnit \"Zákazník volal: střední díru zvětšit o 2 mm na průměru, tolerance H7.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "HOTOVO", /Změny zadání/],
  ["t05-de-v2", [...T01V, "vorgabe ergänzen \"Kundenwunsch: Mittelbohrung Ø42 H7 statt Ø40, Rest unverändert.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "HOTOVO", /Změny zadání/],
  ["t05-en-v2", [...T01V, "brief amend \"Customer: change the central bore to Ø42 H7 instead of Ø40, nothing else.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "HOTOVO", /Změny zadání/],
  ["t05-cs-k12f4", [...T01V, "zadání doplnit \"Pokyn zákazníka: středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny (talíř Ø120, náboj Ø60, 4× Ø10 skrz na roztečné kružnici Ø90).\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "HOTOVO", /Změny zadání/],
  ["t05-cs-nochange", [...T01V, "zadání doplnit \"Pokyn zákazníka: díru uprostřed prosím udělat Ø42 H7 místo Ø40, jinak nic neměnit.\"", "výkres přepočítat", "předat"], "BLOKOVÁNO"],
  ["t05-cs-wrong", [...T01V, "zadání doplnit \"Pokyn zákazníka: díru uprostřed prosím udělat Ø42 H7 místo Ø40, jinak nic neměnit.\"", "upravit \"Díra 1\" diameter=44", "výkres přepočítat", "výkres tolerance Ø44 H7", "předat"], "BLOKOVÁNO"],
  ["t05-cs-notol", [...T01V, "zadání doplnit \"Pokyn zákazníka: díru uprostřed prosím udělat Ø42 H7 místo Ø40, jinak nic neměnit.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "předat"], "NOT"],
  ["t05-cs-extra", [...T01V, "zadání doplnit \"Pokyn zákazníka: díru uprostřed prosím udělat Ø42 H7 místo Ø40, jinak nic neměnit.\"", "upravit \"Díra 1\" diameter=42", "upravit \"Válec 1\" radius=65", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "NOT"],
  ["t05-de-two", [...T01V, "vorgabe ergänzen \"Kundenwunsch: Mittelbohrung auf Ø42 H7 und Teilkreis der 4 Bohrungen auf Ø92.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "NOT"],
  ["t05-cs-rewrite", [...T01V, "zadání \"Příruba. Talíř Ø120 × 12. Náboj Ø60, celková výška 32. Středový otvor Ø42 H7 skrz. 4× Ø10 skrz na roztečné kružnici Ø90. Materiál: ocel 11 523.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "K POTVRZENÍ"],
  ["t05-cs-rewrite2", [...T01V, "zadání \"Příruba. Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø42 H7 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Obecné tolerance ISO 2768-mK.\"", "upravit \"Díra 1\" diameter=42", "výkres přepočítat", "výkres tolerance Ø42 H7", "předat"], "K POTVRZENÍ"],
];
