/** UI26-02: volby zadání bodu (ref-field) – hrana, plocha nebo souřadnice modře, výsledný bod červeně. */
import { kit } from "./b-kit.mjs";
const G = "Zadání bodu";
const V = "Pohledy výkresu";
const mk = (fn) => () => { const k = kit(); fn(k); return k; };
const edge = (k) => { k.L("ink", 7.5, [[6, 38], [42, 14]]); k.L("ref", 4.5, [[6, 38], [42, 14]]); };
const pt = (k, x, y, r = 6) => k.D(x, y, r, "cut");
const face = (k) => k.poly("ref", "tint", [[3, 28], [24, 14], [45, 28], [24, 42]]);
export const BPTS = {
  "dw-project": [V, "Promítnout pohled", mk((k) => { k.poly("base", "top", [[2, 14], [20, 14], [20, 34], [2, 34]]); k.V("ref", 2.8, [22, 24], [33, 24], 8); k.S("grey", 1.6, "M20 14H34M20 34H34", "3 2"); k.poly("ref", "flat", [[34, 14], [46, 14], [46, 34], [34, 34]]); })],
  "dw-half": [V, "Poloviční řez", mk((k) => { k.R("base", "top", 4, 9, 40, 30, 1); k.R("cut", "glass", 24, 9, 20, 30); k.S("cut", 1.6, "M26 37L43 20M26 27L43 10M34 38L43 29"); k.S("ink", 1.8, "M24 4V44", "6 2 2 2"); })],
  "dw-crop": [V, "Výřez pohledu", mk((k) => { k.poly("base", "top", [[4, 8], [30, 8], [27, 16], [32, 24], [27, 32], [30, 40], [4, 40]]); k.S("ref", 2.4, "M30 8L27 16L32 24L27 32L30 40"); k.S("grey", 1.6, "M33 8H44V40H33", "3 2.4"); })],
  "dw-detail-win": [V, "Detail oknem", mk((k) => { k.R("base", "top", 3, 5, 22, 18); k.S("cut", 2.6, "M14 12H27V26H14Z"); k.R("ref", "flat", 22, 26, 23, 18); k.S("cut", 1.8, "M22 26H45V44H22Z"); k.S("ink", 1.8, "M26 40L41 30"); })],
  "dw-arrange": [V, "Uspořádat list", mk((k) => { k.poly("base", "top", [[5, 7], [23, 7], [23, 21], [5, 21]]); k.poly("base", "top", [[5, 29], [23, 29], [23, 42], [5, 42]]); k.poly("ref", "flat", [[33, 7], [44, 7], [44, 21], [33, 21]]); k.V("cut", 2.8, [44, 40], [31, 27], 9); k.S("grey", 1.6, "M23 14H33M14 21V29", "3 2"); })],
  "dw-dimlook": [V, "Vzhled kót", mk((k) => { k.poly("base", "top", [[6, 34], [42, 34], [42, 44], [6, 44]]); k.S("grey", 1.8, "M6 31V8M42 31V8"); k.L("ink", 2.2, [[6, 14], [42, 14]]); k.poly("cut", "flat", [[6, 14], [14, 10.5], [14, 17.5]]); k.L("cut", 3.2, [[38, 18.5], [46, 9.5]]); k.T("ref", "25", 24, 29, 12, 2.4); })],
  "dw-edge": [V, "Stav hrany (ISO 13715)", mk((k) => { k.S("ref", 3.2, "M12 5V25H42"); k.T("ink", "-0,3", 28, 13, 7, 1.8); k.V("ink", 2.4, [12, 25], [5, 43], 8); })],
  "dw-scale": [V, "Měřítko", mk((k) => { k.poly("base", "top", [[4, 26], [18, 26], [18, 42], [4, 42]]); k.poly("ref", "flat", [[22, 8], [44, 8], [44, 42], [22, 42]]); k.V("cut", 2.4, [8, 20], [18, 8], 7); })],
  "vt-aux": [V, "Pomocný pohled", mk((k) => { k.poly("base", "top", [[3, 44], [3, 24], [22, 13], [22, 44]]); k.L("cut", 4, [[3, 24], [22, 13]]); k.V("cut", 2.4, [14, 14], [19.5, 5], 7); k.poly("ref", "flat", [[24, 11], [41, 1.5], [47, 12], [30, 21.5]]); k.C("white", 2, 35.5, 11.5, 3); })],
  "vt-stepped": [V, "Zalomený řez", mk((k) => { k.R("base", "top", 5, 7, 38, 34, 2); k.C("ink", 2, 15, 16, 4.5); k.C("ink", 2, 33, 32, 4.5); k.S("cut", 3.2, "M2 16H24V32H46"); k.V("cut", 2.6, [3, 16], [3, 4], 8); k.V("cut", 2.6, [45, 32], [45, 20], 8); })],
  "vt-aligned": [V, "Natočený řez", mk((k) => { k.disk("base", "top", 24, 24, 20); k.disk("dark", "flat", 24, 24, 4); k.C("ink", 2, 24, 10, 3.4); k.C("ink", 2, 36, 31, 3.4); k.S("cut", 3.2, "M24 1V24L44 35.500"); k.W("ref", 2.2, 24, 24, 13, 75, -15, 7); })],
  "vt-removed": [V, "Vynesený průřez", mk((k) => { k.poly("base", "top", [[3, 4], [45, 4], [45, 19], [3, 19]]); k.L("cut", 2.8, [[24, 1], [24, 22]], { d: "7 2 2 2" }); k.disk("base", "flat", 24, 35, 10); k.C("ink", 2.4, 24, 35, 10); k.S("cut", 1.6, "M17 40L29 28M21 43L32 32M16 34L23 27"); })],
  "vt-revolved": [V, "Sklopený průřez", mk((k) => { k.poly("base", "top", [[3, 12], [45, 12], [45, 36], [3, 36]]); k.disk("ref", "flat", 24, 24, 11.5); k.C("ink", 2, 24, 24, 11.5); k.S("cut", 1.6, "M16 30L30 16M20 34L34 20M15 24L24 14"); k.L("cut", 2.4, [[24, 5], [24, 43]], { d: "7 2 2 2" }); })],
  "vt-bo": [V, "Částečný řez", mk((k) => { k.R("base", "top", 3, 10, 42, 28); k.F("cut", "glass", "M12 38V24C16 18 22 22 27 17C33 14 38 22 37 38Z"); k.S("cut", 2.8, "M12 38V24C16 18 22 22 27 17C33 14 38 22 37 38"); k.S("cut", 1.6, "M14 36L28 20M20 37L34 21M27 37L37 26"); })],
  "vt-bo1": [V, "Částečný řez jedním klikem", mk((k) => { k.R("base", "top", 3, 8, 42, 28); k.C("cut", 2.8, 20, 22, 11); k.S("cut", 1.6, "M11 27L25 13M14 31L29 17M20 32L30 23"); k.cur(24, 24, 1.1); })],
  "vt-break": [V, "Přerušení pohledu", mk((k) => { k.poly("base", "top", [[2, 14], [19, 14], [15, 21], [21, 27], [17, 34], [2, 34]]); k.poly("base", "top", [[46, 14], [28, 14], [24, 21], [30, 27], [26, 34], [46, 34]]); k.L("cut", 2.8, [[20, 9], [15, 21], [21, 27], [16, 39]]); k.L("cut", 2.8, [[29, 9], [24, 21], [30, 27], [25, 39]]); })],
  "pt-vertex": [G, "Vrchol / koncový bod", () => { const k = kit(27, 1.1, 22); k.blk("base", 10.5, -6, 6); const p = k.P(10.5, 10.5, 6); pt(k, p[0], p[1]); return k; }],
  "pt-edgeMid": [G, "Střed hrany", mk((k) => { edge(k); pt(k, 24, 26); k.S("ink", 2.6, "M12 24L15 29M17 21L20 26M28 14L31 19M33 11L36 16"); })],
  "pt-edgeStart": [G, "Začátek hrany", mk((k) => { edge(k); pt(k, 6, 38); k.V("ink", 2.6, [16, 18], [27, 10.5], 8); })],
  "pt-edgeEnd": [G, "Konec hrany", mk((k) => { edge(k); pt(k, 42, 14); k.V("ink", 2.6, [16, 18], [27, 10.5], 8); })],
  "pt-center": [G, "Střed kružnice / oblouku", mk((k) => { k.C("ink", 7.5, 24, 24, 18); k.C("ref", 4.5, 24, 24, 18); pt(k, 24, 24); })],
  "pt-faceCenter": [G, "Střed plochy", mk((k) => { face(k); k.S("grey", 1.8, "M24 14V42M3 28H45", "3 2.5"); pt(k, 24, 28); })],
  "pt-percent": [G, "Bod na hraně v % délky", mk((k) => { edge(k); pt(k, 16, 31.4); k.C("ink", 2.4, 31, 33, 2.8); k.C("ink", 2.4, 42, 42, 2.8); k.S("ink", 2.4, "M42 31L31 44"); })],
  "pt-mid": [G, "Střed mezi dvěma body", mk((k) => { k.L("grey", 2.2, [[7, 24], [41, 24]], { d: "4 3" }); k.D(7, 24, 4.5); k.D(41, 24, 4.5); pt(k, 24, 24); k.S("ink", 2.4, "M14 33V39M17 33V39M31 33V39M34 33V39"); })],
  "pt-between": [G, "Mezi dvěma body (poměr)", mk((k) => { k.L("grey", 2.2, [[7, 18], [41, 18]], { d: "4 3" }); k.D(7, 18, 4.5); k.D(41, 18, 4.5); pt(k, 18, 18); k.V("ink", 2, [6, 32], [18, 32], 6, 1); k.V("ink", 2, [18, 32], [42, 32], 6, 1); k.S("ink", 1.6, "M18 27V37"); })],
  "pt-offset": [G, "Odsazený bod podél hrany", mk((k) => { edge(k); k.D(12, 34, 4.5); pt(k, 34, 19.4); k.V("ink", 2.4, [15, 20], [30, 10], 7, 1); })],
  "pt-project": [G, "Průmět bodu na plochu", mk((k) => { face(k); k.D(24, 6, 4.5); k.V("ink", 2.4, [24, 11], [24, 23], 7); pt(k, 24, 29); })],
  "pt-intersect": [G, "Průsečík hrany s plochou", mk((k) => { k.L("ink", 6.5, [[24, 28], [15, 46]]); k.L("yel", 3.6, [[24, 28], [15, 46]]); face(k); k.L("ink", 6.5, [[34, 6], [24, 28]]); k.L("yel", 3.6, [[34, 6], [24, 28]]); pt(k, 24, 28); })],
  "pt-origin": [G, "Počátek souřadnic", mk((k) => { k.V("cut", 3, [20, 28], [43, 41], 8); k.V("add", 3, [20, 28], [4, 42], 8); k.V("ref", 3, [20, 28], [20, 4], 8); pt(k, 20, 28); })],
  "pt-xyz": [G, "Zadat souřadnice", mk((k) => { for (const [i, t] of ["X", "Y", "Z"].entries()) { k.R("paper", "flat", 14, 3 + i * 14.5, 31, 12, 2); k.T(["cut", "add", "ref"][i], t, 6, 5 + i * 14.5, 9, 2.4); k.T("ink", ["10", "25", "0"][i], 29, 5.5 + i * 14.5, 7, 1.8); } })],
};
