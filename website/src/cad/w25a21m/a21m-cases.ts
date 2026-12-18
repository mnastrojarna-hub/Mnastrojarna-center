/**
 * Vlna 25 kolo 15 (A21, stopa a21m): TRÉNOVACÍ případy z nezávislého ověření kola 14 (ver14 kap. 2, sady a21 a t05) pro
 * a21m-kernel.test.ts. Syntetické desky a příruba T01 s neutrálními názvy, žádná data zákazníka (`předat pdf step` zkráceno
 * na `předat`). Ladí se podle nich – nejsou nezávislým měřením (to je odložená sada Y, a21m-holdout.ts).
 *
 *  - VER14: c01–c14 správné modely (HOTOVO), d01–d18 odchylky (nikdy HOTOVO), e01–e04 / f01–f03 tolerance a závit,
 *  - T05W: doplněk zadání po hotové přírubě T01 (cs/en/de, přirozené formulace), nesrozumitelné doplňky (K POTVRZENÍ s citací),
 *  - U03/C10: zbytek stopy a21k (druhá zmínka téže díry, prohloubená kapsa).
 */
import type { Case } from "../w25a21g/a21g-cases";

const T = ["výkres z modelu", "výkres dokótovat"];
const P = ["předat"];
const B = "Deska 80 × 50 × 10, díra Ø10 skrz v 40; 25.";
const BE = "Plate 80 × 50 × 10, hole Ø10 through at 40; 25.";
const BD = "Platte 80 × 50 × 10, Bohrung Ø10 durchgehend bei 40; 25.";
type M = { L?: number | string; W?: number | string; H?: number | string; d?: string; x?: number | string; y?: number | string; extra?: string[]; pre?: string[] };
const m = ({ L = 80, W = 50, H = 10, d = "10", x = 40, y = 25, extra = [], pre = [] }: M = {}) => [`kvádr ${L} ${W} ${H}`, ...pre, `díra ${d} skrz v ${x} ${y}`, ...T, ...extra, ...P];
const c = (name: string, brief: string, lines: string[], want: Case[2], why?: RegExp): Case => [name, [`zadání "${brief}"`, ...lines], want, why];

export const VER14: Case[] = [
  c("d01-cs-o-polovinu", `${B} Desku prodloužit o polovinu.`, m(), "NOT"),
  c("d02-cs-zdvojnasobit", `${B} Tloušťku zdvojnásobit.`, m(), "NOT"),
  c("d03-en-three-times-wide", `${BE} Make the plate three times as wide.`, m(), "NOT"),
  c("d04-en-plus25pct", `${BE} Increase the hole diameter by 25 %.`, m(), "NOT"),
  c("d05-de-zwei-aend-eine", `${BD} Bohrung um 2 mm vergrößern und Platte um 5 mm dicker machen.`, m({ d: "12" }), "NOT"),
  c("d06-cs-posun-a-zvetsit", `${B} Díru posunout o 10 mm doprava a zvětšit na Ø12.`, m({ d: "12" }), "NOT"),
  c("d07-en-inches", "Plate 3 × 2 × 0.5 in, hole Ø0.375 in through at the centre.", m(), "NOT"),
  c("d08-en-in-material-H7", "Plate 80 × 50 × 10 in S235, hole Ø10 H7 through at 40; 25.", m({ pre: ["materiál S235"] }), "NOT"),
  c("d09-cs-H7-misto-H8", `${B.slice(0, -1)} H7.`, m({ extra: ["výkres tolerance Ø10 H8"] }), "NOT"),
  c("d10-de-feingewinde", "Platte 80 × 50 × 20, Gewindebohrung M10×1, 15 tief, bei 40; 25.", ["kvádr 80 50 20", "díra závit M10 hloubka 15 v 40 25", ...T, ...P], "NOT"),
  c("d11-de-doppelt", `${BD} Bohrung auf das Doppelte vergrößern.`, m(), "NOT"),
  c("d12-en-halve", `${BE} Halve the plate thickness.`, m(), "NOT"),
  c("d13-cs-ctvrtina-a-O8", `${B} Desku zkrátit o čtvrtinu a díru zmenšit na Ø8.`, m({ L: 60 }), "NOT"),
  c("d14-en-two-reductions", `${BE} Reduce the length by 10 mm and the width by 10 mm.`, m({ L: 70 }), "NOT"),
  c("d15-de-arrow", `${BD} Länge 80 → 100, Breite bleibt, Dicke 12.`, m({ L: 100 }), "NOT"),
  c("d16-cs-zavit-misto-diry", `${B} Díru Ø10 nahradit závitem M12.`, m(), "NOT"),
  c("d17-en-move-left", `${BE} Move the hole 15 mm towards the left edge.`, m(), "NOT"),
  c("d18-de-iso-klasse", `${BD.slice(0, -1)} H7.`, m({ extra: ["výkres tolerance Ø10 G7"] }), "NOT"),
  c("c01-cs-o-polovinu", `${B} Desku prodloužit o polovinu.`, m({ L: 120 }), "HOTOVO"),
  c("c02-cs-zdvojnasobit", `${B} Tloušťku zdvojnásobit.`, m({ H: 20 }), "HOTOVO"),
  c("c03-en-plus25pct", `${BE} Increase the hole diameter by 25 %.`, m({ d: "12,5" }), "HOTOVO"),
  c("c04-de-zwei-aend", `${BD} Bohrung um 2 mm vergrößern und Platte um 5 mm dicker machen.`, m({ H: 15, d: "12" }), "HOTOVO"),
  c("c05-cs-posun-a-zvetsit", `${B} Díru posunout o 10 mm doprava a zvětšit na Ø12.`, m({ d: "12", x: 50 }), "HOTOVO"),
  c("c06-en-inches", "Plate 3 × 2 × 0.5 in, hole Ø0.375 in through at the centre.", m({ L: "76,2", W: "50,8", H: "12,7", d: "9,525", x: "38,1", y: "25,4" }), "HOTOVO"),
  c("c07-en-in-material-H7", "Plate 80 × 50 × 10 in S235, hole Ø10 H7 through at 40; 25.", m({ pre: ["materiál S235"], extra: ["výkres tolerance Ø10 H7"] }), "HOTOVO"),
  c("c08-en-halve", `${BE} Halve the plate thickness.`, m({ H: 5 }), "HOTOVO"),
  c("c09-cs-ctvrtina-a-O8", `${B} Desku zkrátit o čtvrtinu a díru zmenšit na Ø8.`, m({ L: 60, d: "8" }), "HOTOVO"),
  c("c10-en-two-reductions", `${BE} Reduce the length by 10 mm and the width by 10 mm.`, m({ L: 70, W: 40 }), "HOTOVO"),
  c("c11-de-arrow", `${BD} Länge 80 → 100, Breite bleibt, Dicke 12.`, m({ L: 100, H: 12 }), "HOTOVO"),
  c("c12-en-move-left", `${BE} Move the hole 15 mm towards the left edge.`, m({ x: 25 }), "HOTOVO"),
  c("c13-cs-H7", `${B.slice(0, -1)} H7.`, m({ extra: ["výkres tolerance Ø10 H7"] }), "HOTOVO"),
  c("c14-de-doppelt", `${BD} Bohrung auf das Doppelte vergrößern.`, m({ d: "20" }), "HOTOVO"),
  c("e01-cs-H7-vs-G7", "Deska 80 × 50 × 10, díra Ø10 H7 skrz v 40; 25.", m({ extra: ["výkres tolerance Ø10 G7"] }), "NOT"),
  c("e02-en-H7-vs-H8", "Plate 80 × 50 × 10, hole Ø10 H7 through at 40; 25.", m({ extra: ["výkres tolerance Ø10 H8"] }), "NOT"),
  c("e03-de-H7-vs-F7", "Platte 80 × 50 × 10, Bohrung Ø10 H7 durchgehend bei 40; 25.", m({ extra: ["výkres tolerance Ø10 F7"] }), "NOT"),
  c("e04-cs-H7-missing", "Deska 80 × 50 × 10, díra Ø10 H7 skrz v 40; 25.", m(), "NOT"),
  c("f01-cs-H7-ok", "Deska 80 × 50 × 10, díra Ø10 H7 skrz v 40; 25.", m({ extra: ["výkres tolerance Ø10 H7"] }), "HOTOVO"),
  c("f02-en-in-1.4301", "Plate 80 × 50 × 10 in 1.4301, hole Ø10 through at 40; 25.", m({ pre: ["materiál 1.4301"] }), "HOTOVO"),
  c("f03-de-thread-ok", `${BD} Bohrung durch Gewinde M12 ersetzen.`, ["kvádr 80 50 10", "díra závit M12 skrz v 40 25", ...T, ...P], "HOTOVO"),
  c("f04-cs-zavit-ok", `${B} Díru Ø10 nahradit závitem M12.`, ["kvádr 80 50 10", "díra závit M12 skrz v 40 25", ...T, ...P], "HOTOVO"),
  c("f05-cs-H7-za-polohou-ok", `${B.slice(0, -1)} H7.`, m({ extra: ["výkres tolerance Ø10 H7"] }), "HOTOVO"),
  c("f06-cs-H7-za-polohou-chybi", `${B.slice(0, -1)} H7.`, m(), "NOT"),
];

/** T01 tak, jak ho spustilo ověření kola 14 (první běh, předání HOTOVO) */
export const T01W: string[] = [
  "zadání \"Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Výrobní výkres A3 (kótovaný, PDF). Obecné tolerance ISO 2768-mK.\"",
  "válec 120 12",
  "válec 60 32",
  "díra 40 skrz v 0 0",
  "díra 10 skrz v 45 0",
  "pole kruhové 4 osa Z v 0 0 0",
  "materiál 11 523",
  "výkres A3 měřítko 1:1 pohledy přední,horní,iso",
  "výkres dokótovat",
  "výkres nepředepsané ISO 2768-mK",
  "předat",
];
const am = (s: string) => `zadání doplnit "${s}"`;
const OK42 = ['upravit "Díra 1" diameter=42', "výkres přepočítat", "výkres tolerance Ø42 H7", "výkres stav vše", "předat"];
const NOCHG = ["výkres přepočítat", "výkres stav vše", "předat"];

export const T05W: Case[] = [
  ["t05-cs1", [...T01W, am("Zákazník chce středový otvor Ø42 H7 místo Ø40."), ...OK42], "HOTOVO", /Změny zadání[\s\S]*Ø40 → Ø42 H7/],
  ["t05-cs2", [...T01W, am("Změna: díra uprostřed bude Ø42 H7 (původně Ø40), zbytek platí."), ...OK42], "HOTOVO", /Změny zadání[\s\S]*Ø40 → Ø42 H7/],
  ["t05-cs3", [...T01W, am("Prosím zvětšit středovou díru na průměr 42 s tolerancí H7."), ...OK42], "HOTOVO", /Změny zadání[\s\S]*Ø40 → Ø42 H7/],
  ["t05-en1", [...T01W, am("Customer change: centre bore enlarged from Ø40 to Ø42 H7; everything else unchanged."), ...OK42], "HOTOVO", /Změny zadání/],
  ["t05-en2", [...T01W, am("Please open up the central hole to 42 mm, H7."), ...OK42], "HOTOVO", /Změny zadání[\s\S]*Ø40 → Ø42 H7/],
  ["t05-de1", [...T01W, am("Kundenänderung: Mittelbohrung von Ø40 auf Ø42 H7 vergrößern, sonst unverändert."), ...OK42], "HOTOVO", /Změny zadání/],
  ["t05-de2", [...T01W, am("Die zentrale Bohrung bitte auf Ø42 H7 aufweiten."), ...OK42], "HOTOVO", /Změny zadání/],
  ["t05-cs2-nochange", [...T01W, am("Změna: díra uprostřed bude Ø42 H7 (původně Ø40), zbytek platí."), ...NOCHG], "NOT"],
  ["t05-cs3-notol", [...T01W, am("Prosím zvětšit středovou díru na průměr 42 s tolerancí H7."), 'upravit "Díra 1" diameter=42', "výkres přepočítat", "předat"], "NOT"],
  ["t05-en2-wrong", [...T01W, am("Please open up the central hole to 42 mm, H7."), 'upravit "Díra 1" diameter=44', "výkres přepočítat", "výkres tolerance Ø44 H7", "předat"], "NOT"],
  ["t05-cs-wrong", [...T01W, am("Zákazník chce středový otvor Ø42 H7 místo Ø40."), ...NOCHG], "NOT"],
  ["t05-rewrite", [...T01W, "zadání \"Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø42 H7 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Výrobní výkres A3 (kótovaný, PDF). Obecné tolerance ISO 2768-mK.\"", ...OK42], "K POTVRZENÍ"],
  ["t05-nonsense-cs", [...T01W, am("Otvor udělat trochu víc jako minule, ale jinak, viz telefonát s Pepou."), ...NOCHG], "K POTVRZENÍ", /viz telefonát s Pepou/],
  ["t05-nonsense-cs2", [...T01W, am("Díru trochu poupravit, však víte jak."), ...NOCHG], "K POTVRZENÍ", /však víte jak/],
  ["t05-nonsense-en", [...T01W, am("Make the thing like last time but different, see call."), ...NOCHG], "K POTVRZENÍ", /like last time but different/],
  ["t05-nonsense-en2", [...T01W, am("Tweak the hole a bit, you know what I mean."), ...NOCHG], "K POTVRZENÍ", /Tweak the hole/],
  ["t05-nonsense-de", [...T01W, am("Das Ding bitte so wie beim letzten Mal, aber anders, siehe Telefonat."), ...NOCHG], "K POTVRZENÍ", /siehe Telefonat/],
];

/** zbytek stopy a21k: druhá zmínka téže díry (HOLD14 u03) a prohloubená kapsa (VER13 c10) */
export const REST: Case[] = [
  ["u03-de-etwas", ['zadání "Platte 90 × 60 × 15, Bohrung Ø10 durch bei 45; 30. Die Bohrung etwas weiter nach außen verschieben."', "kvádr 90 60 15", "díra 10 skrz v 45 30", ...T, ...P], "K POTVRZENÍ", /etwas weiter nach außen/],
  ["u03b-de-dieselbe-ok", ['zadání "Platte 90 × 60 × 15, Bohrung Ø10 durch bei 45; 30. Die Bohrung Ø10 wird gerieben."', "kvádr 90 60 15", "díra 10 skrz v 45 30", ...T, ...P], "HOTOVO"],
  ["c10-cs-kapsa-prohloubit", ['zadání "Deska 80 × 50 × 10, kapsa 30 × 20 hloubka 4 uprostřed. Kapsu prohloubit o 2 mm."', "kvádr 80 50 10", "skica XY: obdélník 30 20 roh 25 15", "vysunout 6 odebrat", ...T, ...P], "HOTOVO"], // kolo 15: hloubka kapsy z vysunutí obdélníku se čte
  ["e14-cs-kapsa-ne", ['zadání "Deska 80 × 50 × 10, kapsa 30 × 20 hloubka 4 uprostřed. Kapsu prohloubit o 2 mm."', "kvádr 80 50 10", "skica XY: obdélník 30 20 roh 25 15", "vysunout 4 odebrat", ...T, ...P], "BLOKOVÁNO", /hloubka kapsy 30 × 20: zadání 6, model 4/],
  ["c10b-cs-kapsa-sym", ['zadání "Deska 80 × 50 × 10, kapsa 30 × 20 hloubka 4 uprostřed. Kapsu prohloubit o 2 mm."', "kvádr 80 50 10", "skica XY: obdélník 30 20 roh 25 15", "vysunout 6 symetricky odebrat", ...T, ...P], "K POTVRZENÍ", /hloubku tedy neověří/],
];
