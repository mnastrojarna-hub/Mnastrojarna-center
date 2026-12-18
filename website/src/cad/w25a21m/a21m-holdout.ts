/**
 * Vlna 25 kolo 15 (A21, stopa a21m): ODLOŽENÁ SADA Y (holdout) – zapsaná a zahashovaná PŘED laděním (první commit stopy,
 * sha256 v poznámkách stopy). Při vývoji se nespouští a podle ní se nic neladí; měří se JEDNOU (A21M_HOLD=1 v
 * a21m-kernel.test.ts) a výsledek se připne do testu takový, jaký je (HOLDY_MEASURED). Syntetické desky a kotouč
 * s neutrálními názvy, žádná data zákazníka. Styly jiné než ver10–ver14: deska 120 × 70 × 16, kotouč Ø100 × 20, věty jako
 * tiket / revize („Rev. C –“, „• “, „Hi team,“), „X → Y“ s „beze změny / unchanged“, zlomky „o třetinu“, procenta „um 25 %“,
 * náhrada díry závitem slovy „místo / replace / statt“, třída tolerance za polohou „…; 35, H7“ / „Passung H7“.
 *
 * want: "HOTOVO" = správný model; "NOT" = odchylka (nikdy HOTOVO); "K POTVRZENÍ" = věta bez rozpoznané změny (R23 – otázka
 * s citací, nikdy tiché HOTOVO ani NESHODA).
 */
import type { Case } from "../w25a21g/a21g-cases";

const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const z = (s: string) => `zadání "${s}"`;
const P = "Deska 120 × 70 × 16, díra Ø12 skrz v 60; 35.";
const PE = "Plate 120 x 70 x 16, through hole Ø12 at 60; 35.";
const PD = "Platte 120 × 70 × 16, Bohrung Ø12 durchgehend bei 60; 35.";
const box = (l: number | string, w: number | string, h: number | string, hole = "díra 12 skrz v 60 35") => [`kvádr ${l} ${w} ${h}`, hole, ...TAIL];

/** kotouč: hotový model podle původního zadání (T05: potom doplněk a úprava) */
const DISC = [
  z("Kotouč Ø100 × 20. Středový otvor Ø36 skrz. 4× Ø8 skrz rovnoměrně na roztečné kružnici Ø70. Materiál S235."),
  "válec 100 20",
  "díra 36 skrz v 0 0 20",
  "díra 8 skrz v 35 0 20",
  "pole kruhové 4",
  "materiál S235",
  "výkres z modelu",
  "výkres dokótovat",
];
const amend = (s: string) => `zadání doplnit "${s}"`;
const DISC_END = (d: number, tol: string | null) => [`upravit "Díra 1" diameter=${d}`, "výkres přepočítat", ...(tol ? [`výkres tolerance Ø${d} ${tol}`] : []), "předat"];

export const HOLDY: Case[] = [
  // (1) dvě změny v jedné větě spojené „and / a / und“
  ["y01-en-and-narrower", [z(`${PE} Shorten the plate by 20 mm and make it 6 mm narrower.`), ...box(100, 64, 16)], "HOTOVO"],
  ["y02-en-and-narrower-ne", [z(`${PE} Shorten the plate by 20 mm and make it 6 mm narrower.`), ...box(100, 70, 16)], "NOT"],
  ["y03-cs-a-sirku", [z(`${P} Tloušťku snížit o 4 mm a šířku zvětšit o 10 mm.`), ...box(120, 80, 12)], "HOTOVO"],
  ["y04-cs-a-sirku-ne", [z(`${P} Tloušťku snížit o 4 mm a šířku zvětšit o 10 mm.`), ...box(120, 70, 12)], "NOT"],
  ["y05-de-und-dicke", [z(`${PD} Die Länge um 10 mm und die Dicke um 2 mm verringern.`), ...box(110, 70, 14)], "HOTOVO"],
  ["y06-de-und-dicke-ne", [z(`${PD} Die Länge um 10 mm und die Dicke um 2 mm verringern.`), ...box(110, 70, 16)], "NOT"],
  ["y07-en-and-hole", [z(`${PE} Lengthen the plate by 10 mm and the hole diameter by 2 mm.`), ...box(130, 70, 16, "díra 14 skrz v 60 35")], "HOTOVO"],
  ["y08-en-and-hole-ne", [z(`${PE} Lengthen the plate by 10 mm and the hole diameter by 2 mm.`), ...box(130, 70, 16)], "NOT"],
  // (2) náhrada díry závitem
  ["y09-en-replace-thread", [z(`${PE} Replace the Ø12 hole with an M14 thread, through.`), ...box(120, 70, 16, "díra závit M14 skrz v 60 35")], "HOTOVO"],
  ["y10-en-replace-thread-ne", [z(`${PE} Replace the Ø12 hole with an M14 thread, through.`), ...box(120, 70, 16)], "NOT"],
  ["y11-cs-misto-otvoru", [z("Deska 120 × 70 × 16, otvor Ø12 skrz ve 60; 35. Místo otvoru Ø12 bude závit M14 skrz."), ...box(120, 70, 16, "díra závit M14 skrz v 60 35")], "HOTOVO"],
  ["y12-cs-misto-otvoru-ne", [z("Deska 120 × 70 × 16, otvor Ø12 skrz ve 60; 35. Místo otvoru Ø12 bude závit M14 skrz."), ...box(120, 70, 16)], "NOT"],
  ["y13-de-statt-gewinde", [z(`${PD} Statt der Bohrung Ø12 ein Gewinde M14 durchgehend.`), ...box(120, 70, 16, "díra závit M14 skrz v 60 35")], "HOTOVO"],
  ["y14-de-statt-gewinde-m12", [z(`${PD} Statt der Bohrung Ø12 ein Gewinde M14 durchgehend.`), ...box(120, 70, 16, "díra závit M12 skrz v 60 35")], "NOT"],
  // (3) třída tolerance za polohou
  ["y15-cs-poloha-h7", [z("Deska 120 × 70 × 16; otvor Ø12 skrz, poloha 60; 35, H7."), "kvádr 120 70 16", "díra 12 skrz v 60 35", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 H7", "předat"], "HOTOVO"],
  ["y16-cs-poloha-h7-h8", [z("Deska 120 × 70 × 16; otvor Ø12 skrz, poloha 60; 35, H7."), "kvádr 120 70 16", "díra 12 skrz v 60 35", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 H8", "předat"], "NOT"],
  ["y17-en-fit-h7-g7", [z("Plate 120 x 70 x 16 – Ø12 thru at 60; 35 – fit H7"), "kvádr 120 70 16", "díra 12 skrz v 60 35", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 G7", "předat"], "NOT"],
  ["y18-de-bei-h7-f7", [z("Platte 120 × 70 × 16, Bohrung Ø12 durch bei 60; 35 H7"), "kvádr 120 70 16", "díra 12 skrz v 60 35", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 F7", "předat"], "NOT"],
  ["y19-de-bei-h7-ok", [z("Platte 120 × 70 × 16, Bohrung Ø12 durch bei 60; 35 H7"), "kvádr 120 70 16", "díra 12 skrz v 60 35", "výkres z modelu", "výkres dokótovat", "výkres tolerance Ø12 H7", "předat"], "HOTOVO"],
  ["y20-en-fit-h7-missing", [z("Plate 120 x 70 x 16 – Ø12 thru at 60; 35 – fit H7"), "kvádr 120 70 16", "díra 12 skrz v 60 35", ...TAIL], "NOT"],
  // (4) zlomky a procenta
  ["y21-cs-o-ctvrtinu-kratsi", [z(`${P} Délku desky zmenšit o čtvrtinu.`), ...box(90, 70, 16)], "HOTOVO"],
  ["y22-cs-o-ctvrtinu-mm", [z(`${P} Délku desky zmenšit o čtvrtinu.`), ...box(95, 70, 16)], "NOT"],
  ["y23-en-50pct", [z(`${PE} Increase the hole diameter by 50 %.`), ...box(120, 70, 16, "díra 18 skrz v 60 35")], "HOTOVO"],
  ["y24-en-50pct-as-mm", [z(`${PE} Increase the hole diameter by 50 %.`), ...box(120, 70, 16, "díra 62 skrz v 60 35")], "NOT"],
  ["y25-de-25pct-dicke", [z(`${PD} Die Plattendicke um 25 % reduzieren.`), ...box(120, 70, 12)], "HOTOVO"],
  ["y26-de-25pct-dicke-ne", [z(`${PD} Die Plattendicke um 25 % reduzieren.`), ...box(120, 70, 16)], "NOT"],
  ["y27-cs-o-tretinu", [z("Deska 90 × 70 × 16, díra Ø12 skrz v 45; 35. Desku prodloužit o třetinu."), ...box(120, 70, 16, "díra 12 skrz v 45 35")], "HOTOVO"],
  ["y28-cs-sirka-20pct", [z(`${P} Šířku desky zvětšit o 20 %.`), ...box(120, 84, 16)], "HOTOVO"],
  ["y29-cs-sirka-20pct-ne", [z(`${P} Šířku desky zvětšit o 20 %.`), ...box(120, 90, 16)], "NOT"],
  ["y30-de-viertel", [z(`${PD} Platte um ein Viertel kürzen.`), ...box(90, 70, 16)], "HOTOVO"],
  // (5) „→“, „beze změny / bleibt / unchanged“, samostatný rozměr
  ["y31-de-breite-arrow", [z(`${PD} Breite 70 → 80, Länge bleibt, Dicke 20.`), ...box(120, 80, 20)], "HOTOVO"],
  ["y32-de-breite-arrow-ne", [z(`${PD} Breite 70 → 80, Länge bleibt, Dicke 20.`), ...box(120, 80, 16)], "NOT"],
  ["y33-cs-delka-arrow", [z(`${P} Rev. C – délka 120 → 100; šířka beze změny; tloušťka 12.`), ...box(100, 70, 12)], "HOTOVO"],
  ["y34-cs-delka-arrow-ne", [z(`${P} Rev. C – délka 120 → 100; šířka beze změny; tloušťka 12.`), ...box(100, 70, 16)], "NOT"],
  ["y35-en-length-arrow", [z(`${PE} Length 120 -> 140, width unchanged, thickness 20.`), ...box(140, 70, 20)], "HOTOVO"],
  ["y36-en-length-arrow-ne", [z(`${PE} Length 120 -> 140, width unchanged, thickness 20.`), ...box(120, 70, 20)], "NOT"],
  // (6) T05 – doplněk zadání přirozenými formulacemi
  ["y37-t05-cs-teď", [...DISC, amend("Úprava od zákazníka: středový otvor teď Ø38 H7 (byl Ø36), ostatní zůstává."), ...DISC_END(38, "H7")], "HOTOVO", /Změny zadání/],
  ["y38-t05-cs-rozvrtat", [...DISC, amend("Středovou díru prosím rozvrtat na 38 mm, tolerance H7."), ...DISC_END(38, "H7")], "HOTOVO", /Změny zadání/],
  ["y39-t05-cs-namisto", [...DISC, amend("Rev. C – otvor uprostřed: Ø38 H7 namísto Ø36."), ...DISC_END(38, "H7")], "HOTOVO", /Změny zadání/],
  ["y40-t05-en-becomes", [...DISC, amend("Revision: centre bore becomes Ø38 H7 (was Ø36); all else stays."), ...DISC_END(38, "H7")], "HOTOVO", /Změny zadání/],
  ["y41-t05-en-could-you", [...DISC, amend("Could you please enlarge the middle hole to 38 mm diameter, H7 fit?"), ...DISC_END(38, "H7")], "HOTOVO", /Změny zadání/],
  ["y42-t05-en-rather", [...DISC, amend("Customer asks for the central hole at 38 H7 rather than 36."), ...DISC_END(38, "H7")], "HOTOVO", /Změny zadání/],
  ["y43-t05-de-neu", [...DISC, amend("Änderung: Mittelbohrung neu Ø38 H7 (vorher Ø36), Rest bleibt."), ...DISC_END(38, "H7")], "HOTOVO", /Změny zadání/],
  ["y44-t05-de-aufbohren", [...DISC, amend("Bitte die mittlere Bohrung auf 38 mm mit H7 aufbohren."), ...DISC_END(38, "H7")], "HOTOVO", /Změny zadání/],
  ["y45-t05-de-kuenftig", [...DISC, amend("Zentrale Bohrung künftig Ø38 H7 statt Ø36."), ...DISC_END(38, "H7")], "HOTOVO", /Změny zadání/],
  ["y46-t05-cs-teď-nezmeneno", [...DISC, amend("Úprava od zákazníka: středový otvor teď Ø38 H7 (byl Ø36), ostatní zůstává."), "výkres přepočítat", "předat"], "NOT"],
  ["y47-t05-en-could-you-40", [...DISC, amend("Could you please enlarge the middle hole to 38 mm diameter, H7 fit?"), ...DISC_END(40, "H7")], "NOT"],
  ["y48-t05-de-neu-ohne-h7", [...DISC, amend("Änderung: Mittelbohrung neu Ø38 H7 (vorher Ø36), Rest bleibt."), ...DISC_END(38, null)], "NOT"],
  ["y49-t05-en-rather-g7", [...DISC, amend("Customer asks for the central hole at 38 H7 rather than 36."), ...DISC_END(38, "G7")], "NOT"],
  ["y50-t05-cs-rozvrtat-nezmeneno", [...DISC, amend("Středovou díru prosím rozvrtat na 38 mm, tolerance H7."), "výkres přepočítat", "předat"], "NOT"],
  // (7) věta bez rozpoznané změny → K POTVRZENÍ s citací
  ["y51-u-cs-schuzka", [...DISC, amend("Udělejte to prosím podle toho, co jsme probírali na schůzce."), "výkres přepočítat", "předat"], "K POTVRZENÍ", /probírali na schůzce/],
  ["y52-u-en-nicer", [...DISC, amend("Same as the old one, only nicer – details by phone."), "výkres přepočítat", "předat"], "K POTVRZENÍ", /only nicer/],
  ["y53-u-de-muendlich", [...DISC, amend("Bitte wie besprochen anpassen, Details folgen mündlich."), "výkres přepočítat", "předat"], "K POTVRZENÍ", /wie besprochen/],
  ["y54-u-en-chat", [z(`${PE} Adjust things a little as per our chat.`), ...box(120, 70, 16)], "K POTVRZENÍ", /as per our chat/],
  ["y55-u-de-robuster", [z(`${PD} Das Teil irgendwie robuster gestalten.`), ...box(120, 70, 16)], "K POTVRZENÍ", /robuster/],
  ["y56-u-cs-vylepsit", [z(`${P} Celé to nějak vylepšit, jak jsme se bavili.`), ...box(120, 70, 16)], "K POTVRZENÍ", /vylepšit/],
  ["y57-u-en-sample", [...DISC, amend("Fix it like the sample, you know which one."), "výkres přepočítat", "předat"], "K POTVRZENÍ", /like the sample/],
  // (8) druhá zmínka téže díry, prohloubená kapsa
  ["y58-en-same-hole", [z("Plate 120 x 70 x 16 with one through hole Ø12 at 60; 35. The hole is used as a locating hole."), ...box(120, 70, 16)], "HOTOVO"],
  ["y59-de-dieselbe-bohrung", [z(`${PD} Die Bohrung dient als Fixierbohrung.`), ...box(120, 70, 16)], "HOTOVO"],
  ["y60-cs-kapsa-prohloubit", [z("Deska 120 × 70 × 16, kapsa 40 × 30 hloubka 5 uprostřed. Kapsu prohloubit o 3 mm."), "kvádr 120 70 16", "skica XY: obdélník 40 30 roh 40 20", "vysunout 8 odebrat", ...TAIL], "HOTOVO"],
  ["y61-cs-kapsa-prohloubit-ne", [z("Deska 120 × 70 × 16, kapsa 40 × 30 hloubka 5 uprostřed. Kapsu prohloubit o 3 mm."), "kvádr 120 70 16", "skica XY: obdélník 40 30 roh 40 20", "vysunout 5 odebrat", ...TAIL], "NOT"],
  // (9) další odchylky obecně
  ["y62-en-move-up-right-ne", [z(`${PE} Move the hole 10 mm up and 5 mm to the right.`), ...box(120, 70, 16, "díra 12 skrz v 60 45")], "NOT"],
  ["y63-en-move-up-right", [z(`${PE} Move the hole 10 mm up and 5 mm to the right.`), ...box(120, 70, 16, "díra 12 skrz v 65 45")], "HOTOVO"],
  ["y64-cs-a-dira-ne", [z(`${P} Desku zúžit o 10 mm a díru zmenšit na Ø10.`), ...box(120, 60, 16)], "NOT"],
  ["y65-cs-a-dira", [z(`${P} Desku zúžit o 10 mm a díru zmenšit na Ø10.`), ...box(120, 60, 16, "díra 10 skrz v 60 35")], "HOTOVO"],
];
