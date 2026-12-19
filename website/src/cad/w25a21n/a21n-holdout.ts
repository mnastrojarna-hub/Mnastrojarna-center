/**
 * Vlna 25 kolo 16b (A21, stopa a21n): ODLOŽENÁ SADA W (holdout) – zapsaná a zahashovaná commitem PŘED laděním (první commit
 * stopy, sha256 v poznámkách stopy). Při vývoji se nespouští a podle ní se nic neladí; měří se JEDNOU (A21N_HOLD=1
 * v a21n-kernel.test.ts) a výsledek se připne do testu takový, jaký je (HOLDW_MEASURED). Syntetická deska a kotouč
 * s neutrálními názvy, žádná data zákazníka.
 *
 * Styly jiné než ver13–ver15 a sada Y: deska 150 × 80 × 20 s dírou Ø16 v 50; 40, kotouč Ø130 × 15 se středovým otvorem
 * Ø45 → Ø48 H7; věty jako e-mail, výčet „Změny: …“, „Nové rozměry – …“, „X: A → B“, zlomky slovy („tři čtvrtiny
 * dosavadní“, „two thirds“, „drei Fünftel“), „o jednu třetinu“, „a quarter narrower“, procenta se znaménkem („+50 %“,
 * „−25 %“, „minus 10 %“, „20 procent“), násobky („1.5 times as thick“, „auf das Doppelte“, „o polovinu větší“),
 * posun ve dvou směrech, střed desky slovy, věty se slovem změny bez hodnoty („Make the hole bigger.“).
 *
 * want: "HOTOVO" = správný model; "NOT" = odchylka (nikdy HOTOVO); "K POTVRZENÍ" = věta bez rozpoznané změny nebo bez
 * hodnoty (R23 – otázka s citací, nikdy tiché HOTOVO ani NESHODA).
 */
import type { Case } from "../w25a21g/a21g-cases";

const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const z = (s: string) => `zadání "${s}"`;
const P = "Deska 150 × 80 × 20, díra Ø16 skrz v 50; 40.";
const PE = "Plate 150 x 80 x 20, through hole Ø16 at 50; 40.";
const PD = "Platte 150 × 80 × 20, Bohrung Ø16 durchgehend bei 50; 40.";
const box = (l: number | string, w: number | string, h: number | string, hole = "díra 16 skrz v 50 40") => [`kvádr ${l} ${w} ${h}`, hole, ...TAIL];
const hole = (d: number | string, x = 50, y = 40) => `díra ${d} skrz v ${x} ${y}`;

/** kotouč: hotový model podle původního zadání (T05: potom doplněk a úprava) */
const DISC = [
  z("Kotouč Ø130 × 15. Středový otvor Ø45 skrz. 6× Ø9 skrz rovnoměrně na roztečné kružnici Ø100. Materiál S355."),
  "válec 130 15",
  "díra 45 skrz v 0 0 15",
  "díra 9 skrz v 50 0 15",
  "pole kruhové 6",
  "materiál S355",
  "výkres z modelu",
  "výkres dokótovat",
];
const amend = (s: string) => `zadání doplnit "${s}"`;
const DISC_END = (d: number, tol: string | null) => [`upravit "Díra 1" diameter=${d}`, "výkres přepočítat", ...(tol ? [`výkres tolerance Ø${d} ${tol}`] : []), "předat"];

/** [klíč, zadání (věta změny k základu), správný model, odchylka] */
const PAIRS: [string, string, string[], string[]][] = [
  // (1) zlomek jako cíl
  ["01-cs-tri-ctvrtiny-dosavadni", `${P} Šířka bude jen tři čtvrtiny dosavadní.`, box(150, 60, 20), box(150, 80, 20)],
  ["02-en-two-thirds", `${PE} Cut the length down to two thirds.`, box(100, 80, 20), box(150, 80, 20)],
  ["03-de-drei-fuenftel", `${PD} Die Länge auf drei Fünftel reduzieren.`, box(90, 80, 20), box(60, 80, 20)],
  ["04-cs-na-polovinu", `${P} Tloušťku prosím na polovinu.`, box(150, 80, 10), box(150, 80, 20)],
  ["05-en-half-diameter", `${PE} Hole diameter: half of the current value.`, box(150, 80, 20, hole(8)), box(150, 80, 20)],
  // (2) zlomek jako změna o
  ["06-cs-o-jednu-tretinu", `${P} Desku zkrátit o jednu třetinu.`, box(100, 80, 20), box(50, 80, 20)],
  ["07-en-quarter-narrower", `${PE} Make the plate a quarter narrower.`, box(150, 60, 20), box(150, 20, 20)],
  ["08-de-viertel-groesser", `${PD} Die Bohrung um ein Viertel größer machen.`, box(150, 80, 20, hole(20)), box(150, 80, 20)],
  // (3) procenta
  ["09-cs-plus-50", `${P} Tloušťka +50 %.`, box(150, 80, 30), box(150, 80, 70)],
  ["10-en-minus-25", `${PE} Plate width −25 %.`, box(150, 60, 20), box(150, 55, 20)],
  ["11-de-25-groesser", `${PD} Die Bohrung im Durchmesser 25 % größer.`, box(150, 80, 20, hole(20)), box(150, 80, 20)],
  ["12-cs-20-procent", `${P} Délku desky snížit o 20 procent.`, box(120, 80, 20), box(130, 80, 20)],
  ["13-en-25-percent", `${PE} Increase the thickness by 25 percent.`, box(150, 80, 25), box(150, 80, 45)],
  ["14-de-minus-10", `${PD} Länge minus 10 %.`, box(135, 80, 20), box(140, 80, 20)],
  // (4) násobky a více změn
  ["15-en-double-hole", `${PE} Double the hole diameter.`, box(150, 80, 20, hole(32)), box(150, 80, 20)],
  ["16-cs-zdvojnasobit-a-pulka", `${P} Šířku zdvojnásobit a tloušťku zmenšit na polovinu.`, box(150, 160, 10), box(150, 160, 20)],
  ["17-de-halbieren-und", `${PD} Die Dicke halbieren und die Breite um 10 mm vergrößern.`, box(150, 90, 10), box(150, 80, 10)],
  // (5) výčet více změn se sdíleným slovesem / bez slovesa
  ["18-cs-zmeny-vycet", `${P} Změny: délka 170, šířka 90, tloušťka 25.`, box(170, 90, 25), box(170, 90, 20)],
  ["19-en-new-dimensions", `${PE} New dimensions: length 140, width 70, hole Ø18.`, box(140, 70, 20, hole(18)), box(140, 70, 20)],
  ["20-de-neue-masse", `${PD} Neue Maße – Länge 160, Breite 85, Dicke 22.`, box(160, 85, 22), box(160, 80, 22)],
  ["21-cs-na-a-na-zustava", `${P} Délku změnit na 130 a šířku na 75, díra zůstává.`, box(130, 75, 20), box(130, 80, 20)],
  ["22-en-set-keep", `${PE} Set the length to 160 mm and the thickness to 18 mm; keep the hole.`, box(160, 80, 18), box(150, 80, 18)],
  ["23-de-auf-auf-und", `${PD} Länge auf 140, Breite auf 70 und Bohrung auf Ø20.`, box(140, 70, 20, hole(20)), box(140, 70, 20)],
  // (6) posun díry, střed desky
  ["24-en-left-down", `${PE} Move the hole 10 mm to the left and 5 mm down.`, box(150, 80, 20, hole(16, 40, 35)), box(150, 80, 20, hole(16, 40, 40))],
  ["25-cs-doprava", `${P} Díru posunout o 20 mm doprava.`, box(150, 80, 20, hole(16, 70, 40)), box(150, 80, 20, hole(16, 30, 40))],
  ["26-de-plattenmitte", `${PD} Bohrung in die Plattenmitte verschieben.`, box(150, 80, 20, hole(16, 75, 40)), box(150, 80, 20)],
  ["27-cs-doprostred", `${P} Otvor dát doprostřed desky.`, box(150, 80, 20, hole(16, 75, 40)), box(150, 80, 20)],
  ["28-en-center", `${PE} Center the hole on the plate.`, box(150, 80, 20, hole(16, 75, 40)), box(150, 80, 20)],
  // (7) změna rozměru + posun / průměr v jedné větě
  ["29-cs-zkratit-posunout", `${P} Desku zkrátit o 30 mm a díru posunout o 10 mm doleva.`, box(120, 80, 20, hole(16, 40, 40)), box(120, 80, 20)],
  ["30-en-trim-widen", `${PE} Trim 20 mm off the length and widen the hole to Ø20.`, box(130, 80, 20, hole(20)), box(130, 80, 20)],
  // (8) poměr „krát“, „na dvojnásobek“, „o polovinu větší“, rozdíl jako přívlastek
  ["31-en-1-5-times", `${PE} Make the plate 1.5 times as thick.`, box(150, 80, 30), box(150, 80, 20)],
  ["32-de-doppelte", `${PD} Die Breite auf das Doppelte erhöhen.`, box(150, 160, 20), box(150, 80, 20)],
  ["33-cs-o-polovinu-vetsi", `${P} Průměr díry o polovinu větší.`, box(150, 80, 20, hole(24)), box(150, 80, 20)],
  ["34-cs-o-15-mensi", `${P} Šířka bude o 15 mm menší.`, box(150, 65, 20), box(150, 95, 20)],
  ["35-de-20-laenger", `${PD} Platte 20 mm länger.`, box(170, 80, 20), box(130, 80, 20)],
  ["36-en-down-fifth", `${PE} Thickness down by a fifth.`, box(150, 80, 16), box(150, 80, 20)],
];

/** T05: středový otvor Ø45 → Ø48 H7 (doplněk zadání), deset a více formulací */
const T05: [string, string][] = [
  ["t01-cs-misto-dosavadnich", "Prosím: středový otvor Ø48 H7 místo dosavadních Ø45."],
  ["t02-cs-meni-ulozeni", "Středová díra se mění na Ø48, uložení H7."],
  ["t03-cs-o-3-na", "Zvětšete prosím otvor ve středu o 3 mm na Ø48 H7."],
  ["t04-en-arrow", "Centre bore: Ø45 → Ø48 H7."],
  ["t05-en-bore-out", "Please bore the central hole out to 48 mm with an H7 tolerance."],
  ["t06-en-instead", "We need the middle hole at Ø48 H7 now instead of Ø45."],
  ["t07-de-statt-jetzt", "Mittelbohrung: statt Ø45 jetzt Ø48 H7."],
  ["t08-de-durchmesser", "Die Zentralbohrung auf Durchmesser 48 H7 vergrößern."],
  ["t09-de-erweitern", "Bohrung in der Mitte bitte auf 48 H7 erweitern."],
  ["t10-cs-rev-drive", "Rev. B: díra uprostřed 48 H7 (dříve 45)."],
  ["t11-en-changes-to", "Middle hole diameter changes to 48 mm, fit H7."],
  ["t12-de-bisher", "Änderung Mittelbohrung Ø48 H7, bisher Ø45."],
];

export const HOLDW: Case[] = [
  ...PAIRS.flatMap(([k, brief, ok, bad]): Case[] => [
    [`w${k}`, [z(brief), ...ok], "HOTOVO"],
    [`w${k}-ne`, [z(brief), ...bad], "NOT"],
  ]),
  ...T05.map(([k, s]): Case => [`w${k}`, [...DISC, amend(s), ...DISC_END(48, "H7")], "HOTOVO", /Změny zadání/]),
  // T05 odchylky
  ["wt03-ne-nezmeneno", [...DISC, amend("Zvětšete prosím otvor ve středu o 3 mm na Ø48 H7."), "výkres přepočítat", "předat"], "NOT"],
  ["wt05-ne-bez-h7", [...DISC, amend("Please bore the central hole out to 48 mm with an H7 tolerance."), ...DISC_END(48, null)], "NOT"],
  ["wt09-ne-h8", [...DISC, amend("Bohrung in der Mitte bitte auf 48 H7 erweitern."), ...DISC_END(48, "H8")], "NOT"],
  ["wt11-ne-50", [...DISC, amend("Middle hole diameter changes to 48 mm, fit H7."), ...DISC_END(50, "H7")], "NOT"],
  // nesrozumitelné / slovo změny bez hodnoty → K POTVRZENÍ s citací
  ["wu1-cs-nacrt", [z(`${P} Prosím upravit podle náčrtu z porady.`), ...box(150, 80, 20)], "K POTVRZENÍ", /náčrtu z porady/],
  ["wu2-cs-jinak", [...DISC, amend("Díru udělat trochu jinak než minule."), "výkres přepočítat", "předat"], "K POTVRZENÍ", /jinak než minule/],
  ["wu3-en-monday", [z(`${PE} Tweak the dimensions as discussed on Monday.`), ...box(150, 80, 20)], "K POTVRZENÍ", /discussed on Monday/],
  ["wu4-en-bigger", [z(`${PE} Make the hole bigger.`), ...box(150, 80, 20)], "K POTVRZENÍ", /hole bigger/],
  ["wu5-de-duenner", [z(`${PD} Die Platte etwas dünner machen.`), ...box(150, 80, 20)], "K POTVRZENÍ", /dünner/],
  ["wu6-de-projekt", [...DISC, amend("Alles wie im letzten Projekt, bitte."), "výkres přepočítat", "předat"], "K POTVRZENÍ", /letzten Projekt/],
  ["wu7-cs-trochu", [z(`${P} Šířku trochu zmenšit.`), ...box(150, 80, 20)], "K POTVRZENÍ", /trochu zmenšit/],
];
