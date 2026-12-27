// Vlna 27 (UK27-03): výstupní hřídel převodovky. Osa X, x = 0 na straně ložiska A; stejný díl nese i ukázková převodovka.
import { obrys, P, R } from "./lib.mjs";
export const DELKA = 204;
/** obrys poloviny řezu [x, r]; třetí hodnota = zaoblení rohu */
const PROFIL = [
  [0, 0], [0, 16.5], [1, 17.5], [3.4, 17.5], [3.4, 16.5], [5, 16.5], [5, 17.5], [28, 17.5], // čep Ø35 k6, drážka DIN 471
  [28, 20.5], [28.5, 21], [57.5, 21], [57.5, 20.7], [60, 20.7], // sedlo kola Ø42 h6, zápich
  [60, 25.5], [60.5, 26], [67.5, 26], [68, 25.5], [68, 22, 2], [101, 22], [102, 21], // osazení Ø52, tělo Ø44
  [102, 17.2], [104.5, 17.2], [104.5, 17.5], [137, 17.5], [138, 16.5], // zápich F2,5×0,3, čep Ø35 k6 a plocha pod těsnění
  [138, 13.2, 1], [142, 13.2], [142, 13.9], [143, 14.875], [177, 14.875], [178, 13.9], [178, 13.2], [181, 13.2], [181, 10.85, 0.6], [184, 10.85, 0.6], [184, 12], [203, 12], [204, 11], [204, 0],
];
export function hridel(nazev = "Výstupní hřídel převodovky") {
  const c = `čára ${PROFIL.map(([x, r, z]) => `${R(x)} ${R(r)}${z ? ` r ${z}` : ""}`).join(" ")} uzavřít`;
  return [
    `nový díl "${nazev}"`,
    `skica XY: ${c}`, "rotovat 360 osa X",
    // evolventní drážkování 30 × 1,25 × 22 (α = 30°), hlava Ø29,75, pata Ø27,25
    "kolo čelní m 1.25 z 22 úhel 30 profil custom ha 0.5 hf 0.8 rho 0.2 x 0.7 k 0.3 vůle 0.31 b 36 v 142 0 0 osa X výstup zuby",
    // drážka pro pero 12 × 8 (DIN 6885)
    "skica XY odsazení 16: drážka 28 12 v 43 0", "vysunout 8 odebrat",
    // středicí důlky A4 (DIN 332)
    "díra 4 hloubka 10 v 0 0 0 směr 1 0 0", `díra 4 hloubka 10 v ${DELKA} 0 0 směr -1 0 0`,
    "kužel 8.5 4 3.9 v 0 0 0 osa X odebrat", `kužel 8.5 4 3.9 v ${DELKA} 0 0 osa -X odebrat`,
    `závit M24x1.5 délka 20 v 184 0 0 osa X`,
    "materiál 1.7225", "barva #AEB8C4",
  ];
}
/** výkres hřídele: tolerance čepů, drážky, házení k základně, drsnosti */
export const vykres = () => [
  "výkres auto A3", "výkres tolerance Ø35 k6", "výkres tolerance Ø42 k6", "výkres tolerance a31 N9", "výkres tolerance a15 +0,2/0",
  "výkres značka základna A na Ø35", "výkres značka tolerance házení 0,02 A na Ø42", "výkres značka drsnost Ra 0,8 na Ø35", "výkres značka drsnost Ra 0,8 na Ø42",
  'výkres upravit a38 posun="11 -11"', "výkres upravit a2 odsazení=6", 'výkres upravit a39 posun="10 0"',
  'výkres razítko číslo="960-01-05" kreslil="MNCAD" datum="26. 12. 2026"',
];
