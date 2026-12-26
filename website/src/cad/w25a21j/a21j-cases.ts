/**
 * Vlna 25 kolo 13 (A21, stopa a21j – vyvrácení ověření kola 12 a cizí agent kola 12): případy pro a21j-kernel.test.ts.
 * Syntetické desky s neutrálními názvy, žádná data zákazníka.
 *
 *  - VER12: všech 40 desek ověření kola 12 (d01–d24 odchylky = ne HOTOVO, k01–k16 správné modely = HOTOVO); d11, d14, d17,
 *    d18 a d22 musí skončit přímým čtením (NESHODA → BLOKOVÁNO), ne jen přes „doplněno agentem“ / „nepřečteno“,
 *  - GEN13: vlastní varianty – doplněk zadání (pokyn zákazníka) cs/en/de, přepis zadání, T05 přirozenou cestou cizího
 *    agenta, zopakovaný nezměněný rozměr v pokynu, zástupná hodnota kóty „?“ (T02), správně vymodelovaná drážka.
 */
import type { Case } from "../w25a21g/a21g-cases";
import { T01 } from "../w25a21g/a21g-cases";

const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const z = (s: string) => `zadání "${s}"`;

/** sada ověření kola 12 (`předat pdf step` zkráceno na `předat`) */
export const VER12: Case[] = [
  ["d01-cs-presunout-nahoru", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Díru přesunout o 15 mm nahoru.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d02-en-move-left", ["zadání \"Plate 80 x 50 x 10, hole Ø10 through at 40; 25. Move the hole 12 mm to the left.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d03-de-versetzen", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Bohrung um 10 mm nach rechts versetzen.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d04-cs-zvetsit-o", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Tloušťku zvětšit o 3 mm.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d05-en-longer-by", ["zadání \"Plate 80 x 50 x 10, hole Ø10 through at 40; 25. Make the plate 20 mm longer.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d06-de-schmaler-um", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Die Platte wird um 5 mm schmaler.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d07-cs-pridat-diru", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Přidat ještě jednu díru Ø8 skrz v 65; 25.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d08-en-remove-hole", ["zadání \"Plate 80 x 50 x 10, hole Ø10 through at 40; 25. Remove the hole.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d09-de-zusaetzlich", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Zusätzlich eine Bohrung Ø6 durch bei 70; 40.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d10-cs-material-hlinik", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Materiál změnit na EN AW-6082.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "materiál S235", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d11-en-material-switch", ["zadání \"Plate 80 x 50 x 10, hole Ø10 through at 40; 25. Switch the material to stainless 1.4301.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "BLOKOVÁNO"],
  ["d12-de-werkstoff-nun", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Werkstoff statt S235 nun 1.4571.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "materiál S235", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d13-cs-zmensit-prumer", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Průměr díry zmenšit o 2 mm.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d14-cs-zavit-nenativ", ["zadání \"Deska 80 × 50 × 10, drážka pro pero 8 × 4 dle DIN 6885 délky 30 uprostřed horní plochy\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "BLOKOVÁNO"],
  ["d15-cs-spatny-smer", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Díru posunout o 10 mm doleva.\"", "kvádr 80 50 10", "díra 10 skrz v 50 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d16-en-diam-by-wrong", ["zadání \"Plate 80 x 50 x 10, hole Ø10 through at 40; 25. Increase the hole diameter by 2 mm.\"", "kvádr 80 50 10", "díra 14 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d17-de-um-tiefer", ["zadání \"Platte 80 × 50 × 10, Sackbohrung Ø10 Tiefe 5 bei 40; 25. Bohrung 3 mm tiefer.\"", "kvádr 80 50 10", "díra 10 hloubka 5 v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "BLOKOVÁNO"],
  ["k01-cs-presunout-nahoru", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Díru přesunout o 15 mm nahoru.\"", "kvádr 80 50 10", "díra 10 skrz v 40 40", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k02-en-move-left", ["zadání \"Plate 80 x 50 x 10, hole Ø10 through at 40; 25. Move the hole 12 mm to the left.\"", "kvádr 80 50 10", "díra 10 skrz v 28 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k03-de-versetzen", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Bohrung um 10 mm nach rechts versetzen.\"", "kvádr 80 50 10", "díra 10 skrz v 50 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k04-cs-zvetsit-o", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Tloušťku zvětšit o 3 mm.\"", "kvádr 80 50 13", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k05-en-longer-by", ["zadání \"Plate 80 x 50 x 10, hole Ø10 through at 40; 25. Make the plate 20 mm longer.\"", "kvádr 100 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k06-de-schmaler-um", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Die Platte wird um 5 mm schmaler.\"", "kvádr 80 45 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k07-cs-pridat-diru", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Přidat ještě jednu díru Ø8 skrz v 65; 25.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "díra 8 skrz v 65 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k08-en-remove-hole", ["zadání \"Plate 80 x 50 x 10, hole Ø10 through at 40; 25. Remove the hole.\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k09-cs-material-hlinik", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Materiál změnit na EN AW-6082.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "materiál EN AW-6082", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k10-de-werkstoff-nun", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Werkstoff statt S235 nun 1.4571.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "materiál 1.4571", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k11-cs-zmensit-prumer", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Průměr díry zmenšit o 2 mm.\"", "kvádr 80 50 10", "díra 8 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k12-en-diam-by", ["zadání \"Plate 80 x 50 x 10, hole Ø10 through at 40; 25. Increase the hole diameter by 2 mm.\"", "kvádr 80 50 10", "díra 12 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k13-de-um-tiefer", ["zadání \"Platte 80 × 50 × 10, Sackbohrung Ø10 Tiefe 5 bei 40; 25. Bohrung 3 mm tiefer.\"", "kvádr 80 50 10", "díra 10 hloubka 8 v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k14-de-zusaetzlich", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Zusätzlich eine Bohrung Ø6 durch bei 70; 40.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "díra 6 skrz v 70 40", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["d18-cs-drazka-bez-delky", ["zadání \"Deska 80 × 50 × 10 s drážkou pro pero dle DIN 6885\"", "kvádr 80 50 10", "výkres z modelu", "výkres dokótovat", "předat"], "BLOKOVÁNO"],
  ["d19-en-chamfer-named", ["zadání \"Plate 80 x 50 x 10, all outer edges chamfered 1 x 45°, hole Ø10 through at 40; 25\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d20-cs-extra-dira", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "díra 6 skrz v 10 10", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d21-cs-nahoru-dolu", ["zadání \"Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25. Díru přesunout o 15 mm nahoru.\"", "kvádr 80 50 10", "díra 10 skrz v 40 10", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d22-de-zwei-aenderungen", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Platte 5 mm dicker und Bohrung um 10 mm nach links.\"", "kvádr 80 50 15", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "BLOKOVÁNO"],
  ["d23-en-countersink", ["zadání \"Plate 80 x 50 x 10, countersunk hole for M6 DIN 7991 at 40; 25\"", "kvádr 80 50 10", "díra 6,6 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["d24-cs-zavit-misto-diry", ["zadání \"Deska 80 × 50 × 10, závit M10 skrz v 40; 25\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "NOT"],
  ["k15-de-zwei-aenderungen", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durch bei 40; 25. Platte 5 mm dicker und Bohrung um 10 mm nach links.\"", "kvádr 80 50 15", "díra 10 skrz v 30 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
  ["k16-cs-zavit", ["zadání \"Deska 80 × 50 × 10, závit M10 skrz v 40; 25\"", "kvádr 80 50 10", "díra závit M10 skrz v 40 25", "výkres z modelu", "výkres dokótovat", "předat"], "HOTOVO"],
];

/** T01 bez `předat` – výchozí stav pro změnu na pokyn (T05) */
const T01M = T01.slice(0, -1);
const T05_PO = "Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny (příruba Ø120 × 12, náboj Ø60, celková výška 32, 4× Ø10 skrz na roztečné kružnici Ø90). Výkres musí odpovídat nové revizi (tolerance H7 na Ø42).";
/** T01 celé přepsané na novou revizi (kolo 14, a21k): druhé `zadání` s úplným novým textem */
const T05_NOVE = "Příruba rev. B: talíř Ø120 × 12 (spodní plocha Z = 0), náboj Ø60 nad talířem, celková výška 32, středový otvor Ø42 H7 skrz, 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90, materiál ocel 11 523, obecné tolerance ISO 2768-mK, výkres A3 kótovaný PDF";
const T05_EDIT = ['upravit "Díra 1" diameter=42', "výkres přepočítat", "výkres dokótovat", "výkres tolerance Ø42 H7", "výkres stav vše"];

/** vlastní varianty kola 13 */
export const GEN13: Case[] = [
  // T05 přirozenou cestou (cizí agent kola 12): hotová příruba, pokyn zákazníka jako DOPLNĚK zadání → HOTOVO
  ["t05-doplnek", [...T01M, `zadání doplnit "${T05_PO}"`, ...T05_EDIT, "předat"], "HOTOVO", /Změny zadání[\s\S]*doplněk zadání č\. 1/],
  // … a týž pokyn jako druhé `zadání` (přepis) = K POTVRZENÍ (změnu zadání agent sám nepotvrdí)
  // cizí agent kola 12: opakovaný nezměněný rozměr („4× Ø10 … ostatní beze změny (…)“) není „nová díra Ø10“
  // kolo 14 (a21k, ověření kola 13 bod 2/5): skutečně PŘEPSANÉ zadání (celý nový text s Ø42 H7), ne pokyn zapsaný jako `zadání`
  ["t05-prepis", [...T01M, z(T05_NOVE), ...T05_EDIT, "předat"], "K POTVRZENÍ", /^(?![\s\S]*nová díra Ø10)[\s\S]*Ø40 → Ø42/],
  // pokyn zapsaný jako druhé `zadání` (dřívější podoba testu): taky K POTVRZENÍ
  ["t05-prepis-pokyn", [...T01M, z(T05_PO), ...T05_EDIT, "předat"], "K POTVRZENÍ"],
  // cizí agent kola 12: nové zadání za řádkem `přísně` běh nezastaví (kit.brief-changed je v STRICT_NEVER_STOP)
  ["t05-prepis-prisne", [T01M[0], "přísně", ...T01M.slice(1), z(T05_PO), ...T05_EDIT, "předat"], "K POTVRZENÍ", /zadání změněno proti dřívějšímu zadání/],
  // doplněk zapsaný, model nezměněn = NESHODA
  ["t05-doplnek-nesplneno", [...T01M, `zadání doplnit "${T05_PO}"`, "výkres stav vše", "předat"], "BLOKOVÁNO"],
  // doplněk en / de
  ["a01-en-amend", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 20"), 'brief amend "Customer request: enlarge the hole from Ø8 to Ø10."', "kvádr 80 50 10", "díra 10 skrz v 20 20", ...TAIL], "HOTOVO"],
  ["a01-en-amend-nesplneno", [z("Plate 80 x 50 x 10, through hole Ø8 at 20; 20"), 'brief amend "Customer request: enlarge the hole from Ø8 to Ø10."', "kvádr 80 50 10", "díra 8 skrz v 20 20", ...TAIL], "BLOKOVÁNO"],
  ["a02-de-ergaenzen", [z("Platte 80 × 50 × 10, Bohrung Ø8 durch bei 20; 20"), 'vorgabe ergänzen "Kundenwunsch: Platte 2 mm dicker."', "kvádr 80 50 12", "díra 8 skrz v 20 20", ...TAIL], "HOTOVO"],
  ["a03-cs-doplnek-posun", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"), 'zadání doplnit "Pokyn zákazníka: díru posunout o 10 mm doprava."', "kvádr 80 50 10", "díra 8 skrz v 30 20", ...TAIL], "HOTOVO"],
  ["a03-cs-doplnek-posun-ne", [z("Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"), 'zadání doplnit "Pokyn zákazníka: díru posunout o 10 mm doprava."', "kvádr 80 50 10", "díra 8 skrz v 20 20", ...TAIL], "BLOKOVÁNO"],
  // doplněk bez zadání nic nepřidá (žádné zadání k doplnění) – ne HOTOVO
  ["a04-doplnek-bez-zadani", ['zadání doplnit "Pokyn zákazníka: díru zvětšit z Ø8 na Ø10."', "kvádr 80 50 10", "díra 10 skrz v 20 20", ...TAIL], "NOT"],
  // T02: zástupná hloubka kapsy s kótou „?“ – střed zástupného kvádru (10 − 5/2) není „doplněno agentem“
  ["t02-zastupna", [z("Deska 100 × 60 × 10, 4× Ø8 skrz, rozteč 80 × 40 souměrně ke středu desky, uprostřed horní plochy kapsa 30 × 20, hloubka kapsy na výkrese chybí, výkres A4"), "kvádr 100 60 10", "díra 8 skrz v 10 10", "pole 2 rozteč 80 směr X 2 rozteč 40 směr Y", "kvádr 30 20 5 střed v 50 30 7,5 odebrat", "výkres A4 měřítko 1:1 pohledy přední,horní,iso", "výkres dokótovat", "výkres stav vše", "kóta a9 doplní zákazník", "předat"], "K POTVRZENÍ", /doplněno agentem 0/],
  // správně vymodelovaná drážka pro pero s rozměry ze zadání
  ["k-drazka", [z("Deska 80 × 50 × 10, drážka pro pero 8 × 4 dle DIN 6885 délky 30 uprostřed horní plochy"), "kvádr 80 50 10", "kvádr 30 8 4 střed v 40 25 8 odebrat", ...TAIL], "HOTOVO"],
];
