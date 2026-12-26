/** Vlna 27, DD27: 2D výkres – zobrazení, měření, měřítko, PDF, převod, skica do 3D. [skupina, funkce, kresba] */
import { kit } from "./b-kit.mjs";
import { mini } from "./b-asm.mjs";
const V = "Zobrazení 2D", Q = "Měření 2D", F = "Soubor 2D";
const mk = (fn) => () => { const k = kit(); fn(k); return k; };
const lens = (k) => { k.L("ink", 6, [[31, 31], [43, 43]]); k.C("ref", 3.6, 20, 20, 15.5); };
void mini;
export const BW27D = {
  zoomIn: [V, "Přiblížit", mk((k) => { lens(k); k.L("grn", 4, [[12, 20], [28, 20]]); k.L("grn", 4, [[20, 12], [20, 28]]); })],
  zoomOut: [V, "Oddálit", mk((k) => { lens(k); k.L("cut", 4, [[12, 20], [28, 20]]); })],
  zoomWin: [V, "Lupa oknem", mk((k) => { k.S("ref", 2.4, "M4 5H34V27H4Z", "4 3"); k.L("ink", 5, [[36, 36], [45, 45]]); k.C("ink", 3.2, 28, 28, 11); k.L("grn", 3.2, [[22.5, 28], [33.5, 28]]); k.L("grn", 3.2, [[28, 22.5], [28, 33.5]]); })],
  pan: [V, "Posunout výkres", mk((k) => { k.L("ref", 3.4, [[24, 5], [24, 43]]); k.L("ref", 3.4, [[5, 24], [43, 24]]); k.S("ref", 3.4, "M18 10L24 4L30 10M18 38L24 44L30 38M10 18L4 24L10 30M38 18L44 24L38 30"); })],
  measAngle: [Q, "Změřit úhel", mk((k) => { k.L("ink", 3.4, [[44, 40], [5, 40], [36, 7]]); k.A("ref", 3, 5, 40, 23, 0, 46); k.T("ref", "45°", 35, 31, 11, 2.2); })],
  measArea: [Q, "Změřit plochu", mk((k) => { k.S("ink", 3, "M5 8H43V40H22V26H5Z"); k.poly("ref", "right", [[9, 12], [39, 12], [39, 36], [26, 36], [26, 22], [9, 22]]); k.T("white", "m²", 30, 19, 10, 2.2); })],
  scaleFix: [Q, "Opravit měřítko podle známé míry", mk((k) => { k.S("grey", 2.2, "M5 26H21V42H5Z"); k.S("ref", 3.2, "M5 12H37V42H5Z"); k.V("ref", 2.4, [5, 5], [37, 5], 7, true); k.S("grn", 3.4, "M31 32L36 38L46 24"); })],
  pdf2d: [F, "PDF výkresu", mk((k) => { k.sheet(8, 2, 32, 43, 9); k.S("ink", 2, "M14 14H27V24H14Z"); k.C("ref", 1.8, 20.5, 19, 2.6); k.R("cut", "flat", 2, 27, 44, 15, 3); k.T("white", "PDF", 24, 34.5, 11, 2.4); })],
  convert2d: [F, "Převést DWG a DXF", mk((k) => { k.sheet(3, 3, 20, 25, 6); k.sheet(25, 20, 20, 25, 6); k.S("grn", 3.4, "M27 9H38V17M33.500 13L38 18L42.500 13"); k.S("ref", 3.4, "M21 40H10V32M5.500 36L10 31L14.500 36"); })],
};
