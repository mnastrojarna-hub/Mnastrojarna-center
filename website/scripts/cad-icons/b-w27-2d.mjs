/** Vlna 27, DD27: 2D výkres – zobrazení, měření, měřítko, PDF, převod, skica do 3D. [skupina, funkce, kresba] */
import { kit } from "./b-kit.mjs";
import { mini } from "./b-asm.mjs";
const V = "Zobrazení 2D", Q = "Měření 2D", F = "Soubor 2D";
const mk = (fn) => () => { const k = kit(); fn(k); return k; };
const lens = (k) => { k.L("ink", 6, [[31, 31], [43, 43]]); k.C("ref", 3.6, 20, 20, 15.5); };
void mini;
export const BW27D = {
  zoomIn: [V, "Přiblížit", mk((k) => { lens(k); k.L("add", 4, [[12, 20], [28, 20]]); k.L("add", 4, [[20, 12], [20, 28]]); })],
  zoomOut: [V, "Oddálit", mk((k) => { lens(k); k.L("cut", 4, [[12, 20], [28, 20]]); })],
  zoomWin: [V, "Lupa oknem", mk((k) => { k.S("ref", 2.4, "M4 5H34V27H4Z", "4 3"); k.L("ink", 5, [[36, 36], [45, 45]]); k.C("ink", 3.2, 28, 28, 11); k.L("add", 3.2, [[22.5, 28], [33.5, 28]]); k.L("add", 3.2, [[28, 22.5], [28, 33.5]]); })],
  fit2d: [V, "Celý výkres", mk((k) => { k.S("ref", 3.4, "M4 14V4H14M34 4H44V14M44 34V44H34M14 44H4V34"); k.S("ink", 2.8, "M12 14H36V34H12Z"); k.C("ink", 2.4, 24, 24, 4.6); })],
  meas2d: [Q, "Změřit na výkresu", mk((k) => { k.poly("ref", "left", [[3, 6], [45, 6], [45, 15], [14, 15], [14, 33], [10, 38], [3, 30]]); for (let i = 0; i < 9; i++) k.L("white", 1.3, [[17 + i * 3.1, 7], [17 + i * 3.1, i % 2 ? 9.6 : 11.4]]); k.poly("ref", "right", [[27, 4], [40, 4], [40, 18], [36, 20], [36, 32], [32, 38], [27, 32]]); k.S("add", 2.6, "M14 42H27M17.500 38.500L14 42L17.500 45.500M23.500 38.500L27 42L23.500 45.500"); })],
  pan: [V, "Posunout výkres", mk((k) => { k.L("ref", 3.4, [[24, 5], [24, 43]]); k.L("ref", 3.4, [[5, 24], [43, 24]]); k.S("ref", 3.4, "M18 10L24 4L30 10M18 38L24 44L30 38M10 18L4 24L10 30M38 18L44 24L38 30"); })],
  measAngle: [Q, "Změřit úhel", mk((k) => { k.L("ink", 3.4, [[44, 40], [5, 40], [36, 7]]); k.A("ref", 3, 5, 40, 15, 0, 46); k.T("ref", "45°", 35, 24, 11, 2.4); })],
  measArea: [Q, "Změřit plochu", mk((k) => { k.S("ink", 3, "M5 8H43V40H22V26H5Z"); k.poly("ref", "right", [[9, 12], [39, 12], [39, 36], [26, 36], [26, 22], [9, 22]]); for (const [a, b] of [[[13, 21], [21, 13]], [[23, 21], [31, 13]], [[28, 26], [38, 16]], [[28, 35], [38, 25]]]) k.L("white", 1.8, [a, b]); })],
  scaleFix: [Q, "Opravit měřítko podle známé míry", mk((k) => { k.S("grey", 2.2, "M5 26H21V42H5Z"); k.S("ref", 3.2, "M5 12H37V42H5Z"); k.V("ref", 2.4, [5, 5], [37, 5], 7, true); k.S("add", 3.4, "M31 32L36 38L46 24"); })],
  pdf2d: [F, "PDF výkresu", mk((k) => { k.sheet(8, 2, 32, 43, 9); k.S("ink", 2, "M14 14H27V24H14Z"); k.C("ref", 1.8, 20.5, 19, 2.6); k.R("cut", "flat", 2, 27, 44, 15, 3); k.T("white", "PDF", 24, 30.8, 9.4, 2.6); })],
  draft3d: [F, "Použít výkres jako skicu do 3D", mk((k) => { k.sheet(2, 3, 20, 27, 6); k.C("ref", 2.4, 11, 18, 5); k.S("add", 3.4, "M8 35V41H18M14 36.500L18.500 41L14 45.500"); k.poly("base", "top", [[24, 20], [35, 14], [46, 20], [35, 26]]); k.poly("base", "left", [[24, 20], [35, 26], [35, 42], [24, 36]]); k.poly("base", "right", [[35, 26], [46, 20], [46, 36], [35, 42]]); })],
  convert2d: [F, "Převést DWG a DXF", mk((k) => { k.sheet(3, 3, 20, 25, 6); k.sheet(25, 20, 20, 25, 6); k.S("add", 3.4, "M27 9H38V17M33.500 13L38 18L42.500 13"); k.S("ref", 3.4, "M21 40H10V32M5.500 36L10 31L14.500 36"); })],
};
