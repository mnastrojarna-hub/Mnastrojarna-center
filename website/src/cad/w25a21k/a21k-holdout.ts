/**
 * Vlna 25 kolo 14 (A21, stopa a21k): ODLOŽENÁ SADA (holdout) – zapsaná a zahashovaná PŘED laděním (první commit stopy,
 * sha256 v poznámkách stopy). Při vývoji se nespouští a podle ní se nic neladí; měří se JEDNOU (A21K_HOLD=1
 * v a21k-kernel.test.ts) a výsledek se připne do testu takový, jaký je (HOLD14_MEASURED). Syntetické desky a pouzdra
 * s neutrálními názvy, žádná data zákazníka. Styly jiné než ver10–ver13: deska 90 × 60 × 15, pouzdro Ø80 × 30, věty
 * v podobě e-mailu, poznámky revize, „/“ mezi souřadnicemi, „anstelle von“, „verdreifachen“, „two thirds“, „in mm“.
 *
 * want: "HOTOVO" = správný model; "NOT" = odchylka (nikdy HOTOVO); "K POTVRZENÍ" = věta bez čísla, které kontrola nerozumí
 * (R23 – otázka, nikdy tiché HOTOVO ani NESHODA), nebo přepis zadání.
 */
import type { Case } from "../w25a21g/a21g-cases";

const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const z = (s: string) => `zadání "${s}"`;
const D = "kvádr 90 60 15";
/** pouzdro: hotový model podle původního zadání, pak doplněk / přepis a úprava */
const BUSH = [z("Pouzdro Ø80 × 30, otvor Ø30 skrz uprostřed."), "válec 80 30", "díra 30 skrz v 0 0 30", "výkres z modelu", "výkres dokótovat"];
const BUSH_END = (d: number, tol: boolean) => [`upravit "Díra 1" diameter=${d}`, "výkres přepočítat", ...(tol ? [`výkres tolerance Ø${d} H7`] : []), "předat"];

export const HOLD14: Case[] = [
  // (1) „in“ + materiál / „in mm“ není palec
  ["k01-en-in-steel", [z("Block 90 x 60 x 15 in S355, hole Ø10 thru at 45/30."), D, "díra 10 skrz v 45 30", "materiál S355", ...TAIL], "HOTOVO"],
  ["k02-en-in-mm", [z("Plate 90 x 60 x 15 in mm, through hole Ø10 at 45; 30"), D, "díra 10 skrz v 45 30", ...TAIL], "HOTOVO"],
  ["k03-en-in-alu", [z("Plate 90 x 60 x 15 in EN AW-5083, through hole Ø10 at 45; 30"), D, "díra 10 skrz v 45 30", "materiál EN AW-5083", ...TAIL], "HOTOVO"],
  ["e01-en-in-steel-thin", [z("Block 90 x 60 x 15 in S355, hole Ø10 thru at 45/30."), "kvádr 90 60 12", "díra 10 skrz v 45 30", "materiál S355", ...TAIL], "NOT"],
  ["e02-en-in-mm-hole", [z("Plate 90 x 60 x 15 in mm, through hole Ø10 at 45; 30"), D, "díra 12 skrz v 45 30", ...TAIL], "NOT"],
  // (2) ISO tolerance za průměrem
  ["k04-cs-h7", [z("Destička 90 × 60 × 15 z oceli 1.0503; otvor Ø12 H7 průchozí ve 45; 30."), D, "díra 12 skrz v 45 30", "materiál 1.0503", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 H7", "předat"], "HOTOVO"],
  ["k05-de-h7", [z("Platte 90 × 60 × 15 aus 1.4404, Bohrung Ø16 H7 durchgehend bei 45; 30."), D, "díra 16 skrz v 45 30", "materiál 1.4404", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø16 H7", "předat"], "HOTOVO"],
  ["e03-cs-h7-jako-7", [z("Destička 90 × 60 × 15 z oceli 1.0503; otvor Ø12 H7 průchozí ve 45; 30."), D, "díra 7 skrz v 45 30", "materiál 1.0503", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø7 H7", "předat"], "NOT"],
  ["e04-de-h7-material", [z("Platte 90 × 60 × 15 aus 1.4404, Bohrung Ø16 H7 durchgehend bei 45; 30."), D, "díra 16 skrz v 45 30", "materiál 1.4301", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø16 H7", "předat"], "NOT"],
  // (3) relativní násobné změny
  ["k06-cs-zdvojnasobit", [z("Deska 90 × 60 × 15, slepá díra Ø8 hloubka 5 v 45; 30. Hloubku díry zdvojnásobit."), D, "díra 8 hloubka 10 v 45 30", ...TAIL], "HOTOVO"],
  ["e05-cs-zdvojnasobit-ne", [z("Deska 90 × 60 × 15, slepá díra Ø8 hloubka 5 v 45; 30. Hloubku díry zdvojnásobit."), D, "díra 8 hloubka 5 v 45 30", ...TAIL], "NOT"],
  ["k07-en-halve", [z("Plate 90 x 60 x 15, through hole Ø16 at 45; 30. Halve the hole diameter."), D, "díra 8 skrz v 45 30", ...TAIL], "HOTOVO"],
  ["e06-en-halve-doubled", [z("Plate 90 x 60 x 15, through hole Ø16 at 45; 30. Halve the hole diameter."), D, "díra 32 skrz v 45 30", ...TAIL], "NOT"],
  ["k08-de-verdreifachen", [z("Platte 90 × 60 × 15, Sackloch Ø8 Tiefe 4 bei 45; 30. Die Bohrungstiefe verdreifachen."), D, "díra 8 hloubka 12 v 45 30", ...TAIL], "HOTOVO"],
  ["e07-de-verdreifachen-2x", [z("Platte 90 × 60 × 15, Sackloch Ø8 Tiefe 4 bei 45; 30. Die Bohrungstiefe verdreifachen."), D, "díra 8 hloubka 8 v 45 30", ...TAIL], "NOT"],
  ["k09-cs-tloustka-polovina", [z("Deska 90 × 60 × 15, díra Ø10 skrz v 45; 30. Tloušťku desky snížit na polovinu."), "kvádr 90 60 7,5", "díra 10 skrz v 45 30", ...TAIL], "HOTOVO"],
  ["e08-cs-tloustka-beze-zmeny", [z("Deska 90 × 60 × 15, díra Ø10 skrz v 45; 30. Tloušťku desky snížit na polovinu."), D, "díra 10 skrz v 45 30", ...TAIL], "NOT"],
  ["e09-en-two-thirds", [z("Plate 90 x 60 x 15, hole Ø10 through at 45; 30. Reduce the plate thickness to two thirds."), D, "díra 10 skrz v 45 30", ...TAIL], "NOT"],
  ["e10-de-halbe-dicke", [z("Platte 90 × 60 × 15, Bohrung Ø10 durch bei 45; 30. Platte auf halbe Dicke abfräsen."), D, "díra 10 skrz v 45 30", ...TAIL], "NOT"],
  // (4) více změn v jedné větě, změna závitu, poloha „centred“
  ["k10-en-three", [z("Plate 90 x 60 x 15, hole Ø10 through at 45; 30. Please widen the plate by 10 mm, shorten it by 20 mm and move the hole 5 mm down."), "kvádr 70 70 15", "díra 10 skrz v 45 25", ...TAIL], "HOTOVO"],
  ["e11-en-three-hole-stays", [z("Plate 90 x 60 x 15, hole Ø10 through at 45; 30. Please widen the plate by 10 mm, shorten it by 20 mm and move the hole 5 mm down."), "kvádr 70 70 15", "díra 10 skrz v 45 30", ...TAIL], "NOT"],
  ["e12-en-three-wrong-dir", [z("Plate 90 x 60 x 15, hole Ø10 through at 45; 30. Please widen the plate by 10 mm, shorten it by 20 mm and move the hole 5 mm down."), "kvádr 70 70 15", "díra 10 skrz v 45 35", ...TAIL], "NOT"],
  ["k11-de-m8-umstellen", [z("Platte 90 × 60 × 15, Gewindebohrung M6 Tiefe 10 bei 45; 30 – bitte auf M8 umstellen."), D, "díra závit M8 hloubka 10 v 45 30", ...TAIL], "HOTOVO"],
  ["e13-de-m6-bleibt", [z("Platte 90 × 60 × 15, Gewindebohrung M6 Tiefe 10 bei 45; 30 – bitte auf M8 umstellen."), D, "díra závit M6 hloubka 10 v 45 30", ...TAIL], "NOT"],
  ["k12-cs-zavit-zmenit", [z("Deska 90 × 60 × 15, závit M8 hloubka 12 v 45; 30, změnit na M10."), D, "díra závit M10 hloubka 12 v 45 30", ...TAIL], "HOTOVO"],
  ["e14-cs-zavit-hloubka", [z("Deska 90 × 60 × 15, závit M8 hloubka 12 v 45; 30, změnit na M10."), D, "díra závit M10 hloubka 10 v 45 30", ...TAIL], "NOT"],
  ["k13-en-centred-4", [z("Plate 90 x 60 x 15 with 4 through holes Ø8 on a 70 x 40 rectangle, centred on the plate."), D, "díra 8 skrz v 10 10", "díra 8 skrz v 80 10", "díra 8 skrz v 10 50", "díra 8 skrz v 80 50", ...TAIL], "HOTOVO"],
  ["e15-en-centred-shifted", [z("Plate 90 x 60 x 15 with 4 through holes Ø8 on a 70 x 40 rectangle, centred on the plate."), D, "díra 8 skrz v 15 15", "díra 8 skrz v 85 15", "díra 8 skrz v 15 55", "díra 8 skrz v 85 55", ...TAIL], "NOT"],
  ["e16-en-centred-three", [z("Plate 90 x 60 x 15 with 4 through holes Ø8 on a 70 x 40 rectangle, centred on the plate."), D, "díra 8 skrz v 10 10", "díra 8 skrz v 80 10", "díra 8 skrz v 10 50", ...TAIL], "NOT"],
  // (5) přepis zadání druhým zadáním
  ["p01-cs-prepis", [...BUSH, z("Pouzdro Ø80 × 30, otvor Ø32 H7 skrz uprostřed."), ...BUSH_END(32, true)], "K POTVRZENÍ"],
  ["e17-cs-prepis-stary-model", [...BUSH, z("Pouzdro Ø80 × 30, otvor Ø32 H7 skrz uprostřed."), "výkres přepočítat", "předat"], "NOT"],
  // (6) T05 přirozenými formulacemi (doplněk zadání)
  ["k14-cs-misto", [...BUSH, 'zadání doplnit "Dobrý den, zákazník chce otvor Ø32 H7 místo Ø30, zbytek platí."', ...BUSH_END(32, true)], "HOTOVO", /Změny zadání/],
  ["k15-en-open-up", [...BUSH, 'brief amend "Customer: please open the Ø30 bore up to Ø32 H7, rest as before."', ...BUSH_END(32, true)], "HOTOVO", /Změny zadání/],
  ["k16-de-anstelle", [...BUSH, 'vorgabe ergänzen "Kunde: Bohrung bitte Ø32 H7 anstelle von Ø30, sonst alles gleich."', ...BUSH_END(32, true)], "HOTOVO", /Änderungen der Vorgabe|Změny zadání|Vorgabe/],
  ["k17-cs-rozsirit-o", [...BUSH, 'zadání doplnit "Rev. B: otvor rozšířit o 4 mm na průměru, H7."', ...BUSH_END(34, true)], "HOTOVO", /Změny zadání/],
  ["e18-cs-misto-nezmeneno", [...BUSH, 'zadání doplnit "Dobrý den, zákazník chce otvor Ø32 H7 místo Ø30, zbytek platí."', "výkres přepočítat", "předat"], "NOT"],
  ["e19-en-open-up-wrong", [...BUSH, 'brief amend "Customer: please open the Ø30 bore up to Ø32 H7, rest as before."', ...BUSH_END(34, true)], "NOT"],
  ["e20-de-anstelle-ohne-h7", [...BUSH, 'vorgabe ergänzen "Kunde: Bohrung bitte Ø32 H7 anstelle von Ø30, sonst alles gleich."', ...BUSH_END(32, false)], "NOT"],
  ["e21-cs-rozsirit-o-polomer", [...BUSH, 'zadání doplnit "Rev. B: otvor rozšířit o 4 mm na průměru, H7."', ...BUSH_END(38, true)], "NOT"],
  // (7) věta, které kontrola nerozumí → K POTVRZENÍ, ne tiché HOTOVO ani NESHODA
  ["u01-cs-o-kus", [z("Deska 90 × 60 × 15, díra Ø10 skrz v 45; 30. Díru udělat o kus větší, ať tam projde čep."), D, "díra 10 skrz v 45 30", ...TAIL], "K POTVRZENÍ"],
  ["u02-en-closer", [z("Plate 90 x 60 x 15, hole Ø10 through at 45; 30. The hole should sit a bit closer to the edge."), D, "díra 10 skrz v 45 30", ...TAIL], "K POTVRZENÍ"],
  ["u03-de-etwas", [z("Platte 90 × 60 × 15, Bohrung Ø10 durch bei 45; 30. Die Bohrung etwas weiter nach außen verschieben."), D, "díra 10 skrz v 45 30", ...TAIL], "K POTVRZENÍ"],
];
