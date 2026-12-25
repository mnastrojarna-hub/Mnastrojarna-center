/** UI26-02, styl B: sestava, vazby, pohledy, výběr, kontrola. [skupina, funkce, kresba] */
import { kit } from "./b-kit.mjs";
import { gearD, spring, table, undoArc, brush } from "./b-3d.mjs";
const A = "Sestava", M = "Vazby sestavy", V = "Pohledy a zobrazení", N = "Nástroje a kontrola", L = "Výběr a filtr";
const two = (k, a = "base", b = "ref", dx = 0) => { k.box(a, -12 - dx, -5, -6, -1 - dx, 6, 5); k.box(b, 1 + dx, -5, -6, 12 + dx, 6, 5); };
/** kostka pohledů: s = kostka, které stěny zvýraznit */
const cube = (hl) => () => {
  const k = kit(26.5), a = 10.5, F = { top: [[-a, -a, a], [a, -a, a], [a, a, a], [-a, a, a]], front: [[-a, a, -a], [a, a, -a], [a, a, a], [-a, a, a]], right: [[a, a, -a], [a, -a, -a], [a, -a, a], [a, a, a]], back: [[-a, -a, -a], [a, -a, -a], [a, -a, a], [-a, -a, a]], left: [[-a, -a, -a], [-a, a, -a], [-a, a, a], [-a, -a, a]], bottom: [[-a, -a, -a], [a, -a, -a], [a, a, -a], [-a, a, -a]] };
  const s = 0.92; for (const n in F) F[n] = F[n].map(([x, y, z]) => [x, y, z * s]);
  if (["back", "left", "bottom"].includes(hl)) { k.face("ref", "flat", F[hl]); k.wire("ink", 1.8, -a, -a, -a * s, a, a, a * s, false); }
  else for (const [n, sh] of [["front", "left"], ["right", "right"], ["top", "top"]]) k.face(hl === n ? "ref" : "base", hl === n ? "flat" : hl ? "top" : sh, F[n]);
  return k;
};
const viewArrow = (hl, a, b) => () => { const k = cube(hl)(); k.V("cut", 3.2, a, b, 9); return k; };
const folder = (k, x = 3, y = 10, w = 42, h = 32) => { k.F("yel", "right", `M${x} ${y + h}V${y}H${x + w * 0.38}L${x + w * 0.48} ${y + 5}H${x + w}V${y + h}Z`); k.F("yel", "flat", `M${x} ${y + h}L${x + 4} ${y + 12}H${x + w}V${y + h}Z`); };
export const mouse = (hl, sym) => () => { const k = kit(); k.R("base", "top", 9, 3, 26, 42, 13); if (hl === "l" || hl === "lr") k.F("ref", "flat", "M22 3V20H9V16A13 13 0 0 1 22 3Z"); if (hl === "r" || hl === "lr") k.F("ref", "flat", "M22 3V20H35V16A13 13 0 0 0 22 3Z"); k.S("ink", 1.5, "M9 20H35M22 3V20"); k.R(hl === "m" ? "ref" : "base", hl === "m" ? "flat" : "right", 19, 8, 6, 10, 3); if (sym) { k.disk("add", "flat", 37, 36, 9.5); k.T("white", sym, 37, 31, 10, 2.4); } return k; };
const eye = (k, role = "ref", y = 24) => { k.F("paper", "flat", `M3 ${y}C11 ${y - 14} 37 ${y - 14} 45 ${y}C37 ${y + 14} 11 ${y + 14} 3 ${y}Z`); k.disk(role, "flat", 24, y, 7.5); k.N("ink", "flat", `M21 ${y}A3 3 0 1 0 27 ${y}A3 3 0 1 0 21 ${y}Z`); };
const lock = (k, x, y, open, s = 1) => { k.S("ink", 4.6 * s, `M${x - 6 * s} ${y}V${y - 5 * s}A6 6 0 0 1 ${x + 6 * s} ${y - 5 * s}${open ? "" : `V${y}`}`.replace("A6 6", `A${6 * s} ${6 * s}`)); k.R(open ? "add" : "cut", "flat", x - 9 * s, y, 18 * s, 14 * s, 2); k.N("white", "flat", `M${x - 2 * s} ${y + 5 * s}H${x + 2 * s}V${y + 10 * s}H${x - 2 * s}Z`); };
const mini = (k, role, x, y, a, o = 1.1) => { const m = kit(y, o, x); m.box(role, -a, -a, 0, a, a, a * 1.8); k.out.push(...m.out); };
export { folder, eye, lock, mini };

export const BASM = {
  asm: [A, "Sestava", () => { const k = kit(29); k.box("base", -12, -12, -6, 12, 12, -1); k.box("ref", -9, -4, -1, -1, 8, 8); k.cylZ("add", 5, -3, -1, 12, 5); return k; }],
  asmNew: [A, "Nová prázdná sestava", () => { const k = kit(29); k.box("base", -12, -12, -6, 12, 12, -1); k.wire("ink", 1.6, -8, -5, -1, 2, 5, 9, false); k.badge("plus", "add"); return k; }],
  asmFromPart: [A, "Sestava z aktuálního dílu", () => { const k = kit(33); k.box("base", -12, -12, -5, 12, 12, 0); k.box("add", -5, -5, 5, 5, 5, 14); k.V("ink", 2.400, [41, 6], [41, 23], 8); return k; }],
  asmInsert: [A, "Vložit díl do sestavy", () => { const k = kit(34); k.box("base", -12, -12, -5, 12, 12, 0); k.face("base", "deep", [[-5, -5, 0], [5, -5, 0], [5, 5, 0], [-5, 5, 0]]); k.arrow("add", [24, 2], [24, 32], 9, 21, 13); return k; }],
  asmImport: [A, "Import do sestavy", () => { const k = kit(); folder(k); k.arrow("add", [24, 1], [24, 26], 7, 17, 11); mini(k, "ref", 24, 38, 5); return k; }],
  subasm: [A, "Podsestava", () => { const k = kit(); k.R("ref", "glass", 2, 14, 44, 32, 4); mini(k, "add", 14, 36, 5.5); mini(k, "ref", 33, 36, 5.5); mini(k, "base", 24, 12, 3.500); return k; }],
  subasmMake: [A, "Vytvořit podsestavu z vybraných", () => { const k = kit(); k.S("ref", 2.400, "M3 9H45V45H3Z", "5 3"); mini(k, "add", 15, 29, 5.5); mini(k, "ref", 31, 29, 5.5); k.badge("plus", "add"); return k; }],
  subasmDissolve: [A, "Rozpustit podsestavu", () => { const k = kit(); k.S("cut", 2.400, "M11 12H37V38H11Z", "5 3"); mini(k, "add", 10, 13, 4.500); mini(k, "ref", 38, 13, 4.500); mini(k, "base", 24, 38, 4.500); k.V("cut", 2.400, [20, 20], [14, 14], 7); k.V("cut", 2.400, [28, 20], [34, 14], 7); return k; }],
  subasmEdit: [A, "Upravit podsestavu v kontextu", () => { const k = kit(); mini(k, "base", 11, 33, 4.500); mini(k, "ref", 22, 38, 4.500); k.S("ref", 2, "M3 14H33V46H3Z", "4 3"); k.pen(28, 30, 1); return k; }],
  partEdit: [A, "Upravit díl v kontextu", () => { const k = kit(31, 1.1, 20); k.blk("ref", 8.500, -5, 6); k.pen(27, 27, 1.050); return k; }],
  openTab: [A, "Otevřít v nové záložce", () => { const k = kit(); k.F("paper", "top", "M3 43V10H18L21 4H37L40 10H45V43Z"); k.S("ink", 1.500, "M3 14H45"); mini(k, "ref", 21, 34, 6); k.V("add", 3, [28, 31], [41, 18], 9); return k; }],
  hideComp: [A, "Skrýt", () => { const k = kit(); eye(k); k.L("ink", 7, [[8, 42], [40, 6]]); k.L("cut", 4, [[8, 42], [40, 6]]); return k; }],
  showComp: [A, "Zobrazit", () => { const k = kit(); eye(k); return k; }],
  showAll: [A, "Zobrazit vše", () => { const k = kit(); eye(k, "ref", 17); mini(k, "add", 10, 38, 3.800); mini(k, "ref", 24, 40, 3.800); mini(k, "yel", 38, 38, 3.800); return k; }],
  isolate: [A, "Izolovat (skrýt ostatní)", () => { const k = kit(); for (const [x, y] of [[9, 14], [39, 14], [9, 40], [39, 40]]) { const m = kit(y, 1, x); m.wire("grey", 1.400, -4, -4, 0, 4, 4, 7, false); k.out.push(...m.out); } mini(k, "ref", 24, 29, 8); return k; }],
  dupComp: [A, "Duplikovat s posunem X", () => { const k = kit(); mini(k, "base", 12, 28, 6); mini(k, "add", 35, 28, 6); k.V("cut", 2.600, [8, 43], [40, 43], 8); return k; }],
  ground: [A, "Ukotvit / uvolnit", () => { const k = kit(18); k.blk("base", 8, -4, 6); k.S("ink", 2.400, "M24 31V37M8 37H40M12 37L7 45M21 37L16 45M30 37L25 45M39 37L34 45"); return k; }],
  derive: [A, "Svařenec / odvozený díl ze sestavy", () => { const k = kit(); mini(k, "base", 10, 17, 4.500); mini(k, "ref", 10, 38, 4.500); k.V("ink", 2.600, [18, 24], [29, 24], 8); const m = kit(28, 1.1, 37); m.box("add", -5, -5, -6, 5, 5, 8); k.out.push(...m.out); return k; }],
  moldFrame: [A, "Rám vstřikovací formy", () => { const k = kit(31); k.box("base", -12, -12, -8, 12, 12, -4); k.box("ref", -10, -10, -4, 10, 10, 1); k.box("add", -10, -10, 4, 10, 10, 9); k.box("base", -12, -12, 9, 12, 12, 13); return k; }],
  moldTools: [A, "Formařské nástroje", () => { const k = kit(30); k.blk("base", 12, -6, 3); k.face("cut", "flat", [[-7, -7, 3], [7, -7, 3], [7, 7, 3], [-7, 7, 3]]); k.face("cut", "deep", [[-3, -3, 3], [7, -3, 3], [7, 7, 3], [-3, 7, 3]]); k.l2("ink", [24, 2], [24, 26], 6); k.l2("yel", [24, 2], [24, 26], 3); return k; }],
  library: [A, "Knihovna normálií", () => { const k = kit(); k.R("base", "right", 5, 3, 16, 8, 2); k.R("base", "top", 8.500, 11, 9, 32); k.S("ink", 1.400, "M8.500 20L17.500 23M8.500 26L17.500 29M8.500 32L17.500 35M8.500 38L17.500 41"); k.poly("ref", "flat", [[34, 6], [43, 11], [43, 21], [34, 26], [25, 21], [25, 11]]); k.disk("paper", "flat", 34, 16, 4.500); k.F("add", "flat", "M25 37A9 6 0 1 0 43 37A9 6 0 1 0 25 37ZM30 37A4 2.500 0 1 0 38 37A4 2.500 0 1 0 30 37Z"); return k; }],
  screw: [A, "Šroub s vnitřním šestihranem", () => { const k = kit(); k.R("base", "right", 13, 3, 22, 13, 2); k.R("base", "top", 18, 16, 12, 29); k.S("cut", 1.800, "M18 22L30 25M18 27L30 30M18 32L30 35M18 37L30 40"); k.S("ink", 1.400, "M18 4V14M24 4V14M30 4V14"); return k; }],
  pillar: [A, "Vodicí sloupek", () => { const k = kit(41); k.cylZ("base", 0, 0, 0, 5, 11); k.cylZ("ref", 0, 0, 5, 33, 6.500); return k; }],
  bush: [A, "Vodicí pouzdro", () => { const k = kit(35); k.cylZ("ref", 0, 0, 0, 14, 8.500); k.cylZ("ref", 0, 0, 14, 20, 12); k.holeZ("base", 0, 0, 20, 5.500, 6); return k; }],
  ejectorPin: [A, "Vyhazovač", () => { const k = kit(); k.poly("base", "right", [[15, 38], [33, 38], [33, 45], [15, 45]]); k.R("yel", "flat", 21.500, 10, 5, 28); k.V("cut", 2.600, [38, 32], [38, 12], 9); k.S("ink", 2.400, "M9 6H34"); return k; }],
  locatingRing: [A, "Středicí kroužek", () => { const k = kit(29); k.cylZ("ref", 0, 0, 0, 6, 14); k.holeZ("base", 0, 0, 6, 6, 4); for (const a of [0, 2.1, 4.2]) k.F("ink", "flat", k.disc([10 * Math.cos(a), 10 * Math.sin(a), 6], k.X, k.Y, 1.500)); return k; }],
  // --- vazby ---
  "mate-contact": [M, "Kontakt (plochy proti sobě)", () => { const k = kit(27); k.box("base", -13, -7, -7, -4, 7, 6); k.face("cut", "flat", [[-4, 7, -7], [-4, -7, -7], [-4, -7, 6], [-4, 7, 6]]); k.box("ref", 5, -7, -7, 13, 7, 6); k.V("ink", 2.800, [40, 9], [27, 9], 9); return k; }],
  "mate-flush": [M, "Zarovnat (plochy do jedné roviny)", () => { const k = kit(29); k.box("base", -12, -6, -7, -1, 6, 5); k.box("ref", 1, -6, -3, 12, 6, 5); k.face("cut", "top", [[-12, -6, 5], [-1, -6, 5], [-1, 6, 5], [-12, 6, 5]]); k.face("cut", "top", [[1, -6, 5], [12, -6, 5], [12, 6, 5], [1, 6, 5]]); k.l2("cut", [5, 11], [44, 30.500], 1.800, { dash: "4 2.500" }); return k; }],
  "mate-center": [M, "Vystředit", () => { const k = kit(31); k.box("base", -12, -12, -5, 12, 12, 0); k.box("ref", -5, -5, 0, 5, 5, 10); k.V("cut", 2.200, [6, 37], [16, 32], 7); k.V("cut", 2.200, [42, 37], [32, 32], 7); k.l2("cut", [24, 2], [24, 14], 2, { dash: "4 2" }); return k; }],
  "mate-concentric": [M, "Souosost", () => { const k = kit(34); k.cylZ("base", 0, 0, 0, 6.500, 13); k.holeZ("ref", 0, 0, 6.500, 6.400, 5); k.cylZ("ref", 0, 0, 13, 23, 5.200); k.l2("cut", [24, 1], [24, 47], 2.200, { dash: "5 2 1.500 2" }); return k; }],
  "mate-distance": [M, "Vzdálenost ploch", () => { const k = kit(22); k.box("base", -14, -6, -6, -7, 6, 6); k.box("ref", 6, -6, -6, 13, 6, 6); k.V("cut", 2.600, [18, 41], [37, 41], 7, true); k.L("cut", 1.600, [[18, 33], [18, 46]]); k.L("cut", 1.600, [[37, 38], [37, 46]]); return k; }],
  "mate-angle": [M, "Úhel ploch", () => { const k = kit(); k.poly("base", "right", [[4, 36], [44, 36], [44, 44], [4, 44]]); k.poly("ref", "flat", [[4, 35], [33, 4], [39, 9.500], [12, 39]].slice(0, 3).concat([[13.500, 35]])); k.W("cut", 2.800, 10, 36, 28, 2, 42, 8); return k; }],
  "mate-parallel": [M, "Rovnoběžnost", () => { const k = kit(27); k.face("base", "right", [[-12, -10, -8], [12, -10, -8], [12, 10, -8], [-12, 10, -8]]); k.face("ref", "flat", [[-12, -10, 8], [12, -10, 8], [12, 10, 8], [-12, 10, 8]]); k.S("cut", 3.400, "M18 31L22 24M26 31L30 24"); return k; }],
  "mate-fixed": [M, "Ukotvit komponentu", () => { const k = kit(29); k.blk("base", 11, -6, 5); k.disk("cut", "flat", 24, 9, 6.500); k.poly("ink", "flat", [[22, 15], [26, 15], [24, 25]]); return k; }],
  "mate-perpendicular": [M, "Kolmost", () => { const k = kit(30); k.face("base", "right", [[-10, -11, 0], [13, -11, 0], [13, 11, 0], [-10, 11, 0]]); k.face("ref", "flat", [[-10, -11, 0], [-10, 11, 0], [-10, 11, 18], [-10, -11, 18]]); k.L("cut", 2.800, [k.P(-10, 0, 7), k.P(-3, 0, 7), k.P(-3, 0, 0)]); return k; }],
  "mate-tangent": [M, "Tečnost", () => { const k = kit(); k.poly("base", "right", [[3, 38], [45, 38], [45, 45], [3, 45]]); k.disk("ref", "flat", 24, 22, 15.500); k.disk("cut", "flat", 24, 38, 3.500); return k; }],
  "mate-coincident": [M, "Shodnost bodů a hran", () => { const k = kit(); mini(k, "base", 14, 29, 7.500); mini(k, "ref", 34, 19, 7.500); k.disk("cut", "flat", 24, 24, 4.500); return k; }],
  "mate-symmetric": [M, "Symetricky k rovině", () => { const k = kit(27); k.box("base", -14, -5, -6, -7, 5, 5); k.face("cut", "glass", [[0, -11, -8], [0, 11, -8], [0, 11, 9], [0, -11, 9]]); k.box("ref", 7, -5, -6, 14, 5, 5); return k; }],
  "mate-width": [M, "Šířka (střed mezi plochami)", () => { const k = kit(); k.F("base", "right", "M4 6H12V34H36V6H44V44H4Z"); k.R("ref", "flat", 19, 10, 10, 20); k.V("cut", 2.200, [12, 20], [19, 20], 5, false); k.V("cut", 2.200, [36, 20], [29, 20], 5, false); return k; }],
  "mate-path": [M, "Dráha (bod po křivce)", () => { const k = kit(); k.S("cut", 3, "M4 42C8 16 26 46 42 24"); mini(k, "ref", 19, 25, 6); k.V("ink", 2.400, [32, 14], [44, 8], 8); k.D(19, 31, 3.200, "cut"); return k; }],
  "mate-slot": [M, "Drážka (čep v drážce)", () => { const k = kit(31); k.box("base", -13, -9, -5, 13, 9, 1); const a = k.P(-7, 0, 1), b = k.P(7, 0, 1); k.S("ink", 12, `M${a}L${b}`); k.S("cut", 9, `M${a}L${b}`); k.cylZ("ref", 0, 0, 1, 12, 4); return k; }],
  "mate-hinge": [M, "Závěs (pant)", () => { const k = kit(); k.poly("base", "right", [[24, 18], [45, 9], [45, 33], [24, 42]]); k.poly("ref", "flat", [[24, 18], [3, 9], [3, 33], [24, 42]]); k.R("yel", "flat", 21, 10, 6, 35, 2); k.W("cut", 2.400, 24, 12, 13, 150, 30, 7, 7); return k; }],
  "mate-lock": [M, "Zámek polohy", () => { const k = kit(17); k.box("base", -11, -4, -4, -0.500, 6, 5); k.box("ref", -0.500, -4, -4, 10, 6, 5); lock(k, 24, 31); return k; }],
  "mate-limitDistance": [M, "Mez vzdálenosti", () => { const k = kit(); k.R("base", "right", 3, 8, 8, 22); k.R("ref", "flat", 21, 8, 8, 22); k.S("ref", 1.600, "M37 8H45V30H37Z", "3 2"); k.V("cut", 2.400, [11, 36], [21, 36], 5, true); k.V("cut", 2.400, [11, 43], [37, 43], 6, true); return k; }],
  "mate-limitAngle": [M, "Mez úhlu", () => { const k = kit(); k.L("ink", 7, [[7, 41], [43, 41]]); k.L("base", 4, [[7, 41], [43, 41]]); k.L("ref", 5, [[7, 41], [36, 20]]); k.L("ref", 2, [[7, 41], [16, 6]], { d: "4 3" }); k.W("cut", 2.600, 7, 41, 24, 38, 74, 8); k.W("cut", 2.600, 7, 41, 24, 34, 4, 8); return k; }],
  "mate-gear": [M, "Převod ozubených kol", () => { const k = kit(); k.F("base", "right", gearD(16, 30, 11, 11)); k.F("ref", "flat", gearD(35.500, 14, 8, 8, 0.300, 0.350)); k.W("cut", 2.400, 16, 30, 5.500, 200, 480, 6); k.W("cut", 2.200, 35.500, 14, 4, 340, 60, 5); return k; }],
  "mate-rack": [M, "Hřeben a pastorek", () => { const k = kit(); k.F("ref", "flat", gearD(24, 16, 11, 11)); k.disk("base", "top", 24, 16, 3.500); k.F("base", "right", "M3 45V38L6 32H10L13 38H16L19 32H23L26 38H29L32 32H36L39 38H45V45Z"); return k; }],
  "mate-screw": [M, "Šroubový pohyb", () => { const k = kit(); k.R("base", "right", 17, 3, 14, 42); k.S("ink", 1.800, "M17 9L31 13M17 15L31 19M17 33L31 37M17 39L31 43"); k.R("ref", "flat", 9, 20, 30, 11, 2); k.V("cut", 2.600, [43, 36], [43, 14], 8); k.W("cut", 2.400, 24, 25, 19, 215, 325, 7, 7); return k; }],
  "mate-cam": [M, "Vačka", () => { const k = kit(); k.F("ref", "flat", "M14 33A11 11 0 0 1 16 21C19 14 28 13 33 19C38 26 36 40 26 43A11 11 0 0 1 14 33Z"); k.disk("base", "top", 25, 32, 3.500); k.R("base", "right", 20, 2, 9, 11); k.V("cut", 2.400, [39, 15], [39, 2], 7, true); return k; }],
  "mate-universal": [M, "Kardanový kloub", () => { const k = kit(); k.L("ink", 10, [[3, 38], [15, 30]]); k.L("base", 7, [[3, 38], [15, 30]]); k.L("ink", 10, [[33, 18], [45, 10]]); k.L("ref", 7, [[33, 18], [45, 10]]); k.S("ink", 7, "M17 40C10 26 14 22 24 20"); k.S("base", 4, "M17 40C10 26 14 22 24 20"); k.S("ink", 7, "M31 8C38 22 34 26 24 28"); k.S("ref", 4, "M31 8C38 22 34 26 24 28"); k.disk("yel", "flat", 24, 24, 5.500); return k; }],
  mateAdvanced: [M, "Pokročilé vazby", () => { const k = kit(); mini(k, "base", 13, 24, 6); mini(k, "ref", 34, 24, 6); k.V("cut", 2.400, [13, 38], [34, 38], 6, true); k.V("cut", 2.400, [24, 4], [24, 32], 6, true); return k; }],
  mateMechanical: [M, "Mechanické vazby", () => { const k = kit(); k.F("ref", "flat", gearD(16, 27, 11, 11)); k.disk("base", "top", 16, 27, 4); k.R("base", "right", 32, 4, 11, 40); k.S("ink", 1.800, "M32 10L43 14M32 17L43 21M32 24L43 28M32 31L43 35"); return k; }],
  mateEdit: [M, "Vazba", () => { const k = kit(); k.S("ink", 8.500, "M20 28L28 20M22 14L27 9A8.500 8.500 0 0 1 39 21L34 26M26 34L21 39A8.500 8.500 0 0 1 9 27L14 22"); k.S("ref", 5, "M20 28L28 20M22 14L27 9A8.500 8.500 0 0 1 39 21L34 26M26 34L21 39A8.500 8.500 0 0 1 9 27L14 22"); return k; }],
  motion: [A, "Pohybová studie", () => { const k = kit(); k.R("dark", "flat", 3, 8, 42, 32, 3); for (let i = 0; i < 5; i++) { for (const y of [10.500, 33.500]) k.N("white", "flat", `M${6.500 + i * 7.800} ${y}h4v4h-4Z`); } k.poly("add", "flat", [[18, 16], [33, 24], [18, 32]]); return k; }],
  clash: [N, "Kolize dílů", () => { const k = kit(29); k.box("base", -12, -9, -6, 3, 9, 5); k.box("ref", -2, -6, -3, 13, 12, 9); k.F("cut", "flat", "M24 9L27.500 16.500L35 14L32 21.500L39 25L31.500 27.500L34 35L26.500 32L23 39L20 31.500L12.500 34L15.500 26.500L8 23L15.500 20L13 12.500L20.500 15.500Z"); return k; }],
  bom: [A, "Kusovník", () => { const k = kit(); table(k); k.R("add", "flat", 7.500, 16.500, 6, 6); k.disk("ref", "flat", 10.500, 29, 3.200); k.poly("yel", "flat", [[6.500, 41], [14.500, 41], [10.500, 35]]); return k; }],
  explodeAsm: [A, "Rozložit / složit sestavu", () => { const k = kit(41); k.box("base", -9, -9, -1, 9, 9, 3); k.box("ref", -9, -9, 12, 9, 9, 16); k.box("add", -9, -9, 25, 9, 9, 29); k.l2("ink", [24, 1], [24, 9], 1.600, { dash: "3 2" }); return k; }],
  // --- pohledy ---
  iso: [V, "Izometrie", cube(null)],
  front: [V, "Přední", cube("front")], top: [V, "Horní", cube("top")], right: [V, "Pravý", cube("right")],
  back: [V, "Zadní", viewArrow("back", [44, 3], [33, 13])], left: [V, "Levý", viewArrow("left", [4, 3], [15, 13])], bottom: [V, "Spodní", viewArrow("bottom", [24, 47], [24, 36])],
  shadedEdges: [V, "Stínovaný s hranami", () => { const k = kit(33); k.blk("ref", 11, -7, 0); k.cylZ("ref", 0, 0, 0, 14, 7.500); return k; }],
  shaded: [V, "Stínovaný (bez hran)", () => { const k = kit(33), n = k.out.length; k.blk("ref", 11, -7, 0); k.cylZ("ref", 0, 0, 0, 14, 7.500); for (let i = n; i < k.out.length; i++) k.out[i].nl = 1; return k; }],
  wireframe: [V, "Drátový", () => { const k = kit(26.500); k.wire("ink", 2.200, -10.500, -10.500, -9, 10.500, 10.500, 9, true); return k; }],
  hiddenLine: [V, "Skryté hrany čárkovaně", () => { const k = kit(26.500); k.wire("ref", 2, -10.500, -10.500, -9, 10.500, 10.500, 9, "3 3"); k.wire("ink", 2.400, -10.500, -10.500, -9, 10.500, 10.500, 9, false); return k; }],
  xray: [V, "Průhledný", () => { const k = kit(27); k.cylZ("cut", 0, 0, -6, 5, 5); k.face("ref", "glass", [[-10.500, 10.500, -9], [10.500, 10.500, -9], [10.500, 10.500, 9], [-10.500, 10.500, 9]]); k.face("ref", "glass", [[10.500, 10.500, -9], [10.500, -10.500, -9], [10.500, -10.500, 9], [10.500, 10.500, 9]]); k.face("ref", "glass", [[-10.500, -10.500, 9], [10.500, -10.500, 9], [10.500, 10.500, 9], [-10.500, 10.500, 9]]); return k; }],
  transparency: [V, "Průhlednost tělesa", () => { const k = kit(27); k.face("base", "left", [[-10.500, 10.500, -9], [10.500, 10.500, -9], [10.500, 10.500, 9], [-10.500, 10.500, 9]]); k.face("base", "top", [[-10.500, -10.500, 9], [0, -10.500, 9], [0, 10.500, 9], [-10.500, 10.500, 9]]); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) k.N("grey", "flat", k.pts([k.P(10.500, 10.500 - i * 5.250, -9 + j * 4.500), k.P(10.500, 5.250 - i * 5.250, -9 + j * 4.500), k.P(10.500, 5.250 - i * 5.250, -4.500 + j * 4.500), k.P(10.500, 10.500 - i * 5.250, -4.500 + j * 4.500)])); k.wire("ink", 1.500, -10.500, -10.500, -9, 10.500, 10.500, 9, false); return k; }],
  perspective: [V, "Perspektiva", () => { const k = kit(); k.poly("base", "top", [[4, 14], [20, 4], [44, 14], [24, 20]].slice(0, 4)); k.poly("ref", "flat", [[24, 20], [44, 14], [40, 33], [24, 44]]); k.poly("base", "right", [[4, 14], [24, 20], [24, 44], [9, 33]]); return k; }],
  ortho: [V, "Pravoúhlé promítání", () => { const k = kit(); k.R("ref", "flat", 4, 18, 26, 26); k.poly("base", "top", [[4, 18], [18, 5], [44, 5], [30, 18]]); k.poly("base", "right", [[30, 18], [44, 5], [44, 31], [30, 44]]); return k; }],
  grid: [V, "Mřížka a osy", () => { const k = kit(25); for (let i = -12; i <= 12; i += 6) { k.line("grey", [i, -12, 0], [i, 12, 0], 1.400); k.line("grey", [-12, i, 0], [12, i, 0], 1.400); } const o = k.P(-6, -6, 0); k.V("cut", 3, o, k.P(13, -6, 0), 8); k.V("add", 3, o, k.P(-6, 13, 0), 8); k.V("ref", 3, o, [o[0], 1], 8); return k; }],
  fit: [V, "Přizpůsobit oknu", () => { const k = kit(27); k.blk("base", 6.500, -5, 5); k.S("ref", 3.400, "M4 14V4H14M34 4H44V14M44 34V44H34M14 44H4V34"); return k; }],
  background: [V, "Barva pozadí", () => { const k = kit(); k.R("ref", "top", 3, 5, 42, 38, 3); k.N("ref", "flat", "M4 24H44V42H4Z"); mini(k, "base", 24, 32, 7); return k; }],
  mouse: [V, "Ovládání myši", mouse("")],
  "mouse-zw3d": [V, "Myš jako ZW3D (otáčí pravé)", mouse("r", "Z")],
  "mouse-solidworks": [V, "Myš jako SolidWorks (otáčí prostřední)", mouse("m", "S")],
  "mouse-touchpad": [V, "Touchpad (otáčí levé)", () => { const k = kit(); k.R("base", "top", 3, 7, 42, 34, 4); k.S("ink", 1.500, "M3 31H45M24 31V41"); k.F("ref", "flat", "M4 31H24V41H7L4 38Z"); k.W("ink", 2.600, 24, 19, 8, 200, 480, 8); return k; }],
  // --- nástroje, kontrola ---
  measure: [N, "Měřit", () => { const k = kit(36, 1.1, 21.500); k.box("base", -3.900, -3.900, -1, 3.900, 3.900, 7); k.poly("ref", "left", [[3, 8], [46, 8], [46, 15], [13, 15], [13, 41], [9, 45], [3, 34]]); for (let i = 0; i < 9; i++) k.l2("white", [17 + i * 3.200, 8.900], [17 + i * 3.200, i % 2 ? 10.600 : 11.800], 0.900); k.poly("ref", "right", [[26, 5], [42, 5], [42, 20], [36, 22], [36, 34], [33, 45], [30, 41], [30, 20], [26, 20]]); k.R("paper", "flat", 29, 8, 10, 6.500, 1); k.l2("ink", [31, 11.200], [37, 11.200], 1.600); return k; }],
  info: [N, "Informace", () => { const k = kit(); k.disk("ref", "flat", 24, 24, 20); k.S("white", 5.500, "M24 22V34M24 13V13.100"); return k; }],
  props: [N, "Vlastnosti vybraného", () => { const k = kit(25, 1.1, 17); k.blk("ref", 7.500, -4, 6); k.R("paper", "flat", 25, 4, 20, 40, 2); k.S("ink", 2.200, "M29 12H41M29 19H41M29 26H37M29 33H41"); return k; }],
  mass: [N, "Hmotnost", () => { const k = kit(); k.S("ink", 7, "M18 15A6 6 0 1 1 30 15"); k.S("base", 3.500, "M18 15A6 6 0 1 1 30 15"); k.poly("base", "right", [[12, 15], [36, 15], [44, 44], [4, 44]]); k.T("ink", "KG", 24, 24, 12, 3); return k; }],
  section: [N, "Řez modelem", () => drawSection()],
  compare: [N, "Porovnat s referencí", () => { const k = kit(29, 1.1, 18); k.blk("ref", 8.500, -5, 6); const m = kit(25, 1.1, 30); m.wire("cut", 2.800, -8.500, -8.500, -5, 8.500, 8.500, 6, false); k.out.push(...m.out); k.badge("ne", "dark", 39, 40, 7.500); return k; }],
  variables: [N, "Proměnné modelu", () => { const k = kit(); k.R("paper", "flat", 3, 6, 42, 36, 4); k.T("cut", "D", 12, 12, 10, 2.600); k.T("ink", "=25", 30, 12, 9, 2.200); k.T("cut", "H", 12, 27, 10, 2.600); k.T("ink", "=9", 27, 27, 9, 2.200); return k; }],
  configs: [N, "Stavy dílu", () => { const k = kit(); mini(k, "ref", 13, 36, 4); mini(k, "add", 34, 36, 7); k.S("ink", 2.400, "M13 19V12H34V15M24 12V5"); k.disk("yel", "flat", 24, 6, 3.500); return k; }],
  functional: [N, "Označit jako funkční plochu", () => { const k = kit(29); k.blk("base", 10.500, -6, 6); k.face("ref", "flat", [[-10.500, -10.500, 6], [10.500, -10.500, 6], [10.500, 10.500, 6], [-10.500, 10.500, 6]]); k.T("white", "F", 24, 18.500, 10, 3); k.badge("check", "add"); return k; }],
  datumMark: [N, "Označit jako základnu", () => { const k = kit(17); k.blk("base", 9, -4, 5); k.poly("ink", "flat", [[17, 28], [31, 28], [24, 35]].map(([x, y]) => [x, y - 1])); k.L("ink", 2, [[24, 30], [24, 36]]); k.R("paper", "flat", 17.500, 34, 13, 12); k.T("cut", "A", 24, 36, 8, 2.200); return k; }],
  coords: [N, "Souřadnice bodu", () => { const k = kit(); k.S("ref", 2, "M6 42V28H22", "3 2.500"); k.V("ink", 2.200, [6, 42], [6, 4], 7); k.V("ink", 2.200, [6, 42], [44, 42], 7); k.S("ref", 2, "M24 42V26H6", "3 2.500"); k.D(24, 26, 4.500, "cut"); k.T("cut", "X,Y", 32, 7, 9, 2.200); return k; }],
  // --- výběr ---
  select: [L, "Výběr myší", () => { const k = kit(); k.cur(12, 4, 2); return k; }],
  selectAll: [L, "Vybrat vše", () => { const k = kit(); k.S("ref", 2.400, "M3 3H45V45H3Z", "5 3"); k.R("ref", "flat", 8, 8, 13, 13); k.disk("ref", "flat", 34, 15, 7); k.poly("ref", "flat", [[8, 40], [15, 26], [22, 40]]); k.cur(28, 25, 1); return k; }],
  selectNone: [L, "Zrušit výběr", () => { const k = kit(); k.S("grey", 2.400, "M4 4H36V36H4Z", "5 3"); k.R("base", "top", 11, 11, 18, 18); k.badge("x", "cut", 36, 36, 9); return k; }],
  "flt-all": [L, "Filtr: vše", () => { const k = kit(); funnel(k); mini(k, "add", 37, 40, 5); return k; }],
  "flt-feature": [L, "Filtr: prvky", () => { const k = kit(29); k.blk("base", 10.500, -6, 3); k.cylZ("ref", 0, 0, 3, 12, 5.500); k.cur(28, 25, 1); return k; }],
  "flt-component": [L, "Filtr: komponenty", () => { const k = kit(); mini(k, "base", 13, 33, 7); mini(k, "ref", 31, 15, 7.500); k.cur(31, 22, 1); return k; }],
  "flt-subasm": [L, "Filtr: podsestavy", () => { const k = kit(); k.R("ref", "glass", 2, 4, 40, 32, 4); mini(k, "ref", 13, 24, 6); mini(k, "ref", 29, 15, 6); k.cur(30, 25, 1); return k; }],
  "flt-face": [L, "Filtr: plochy", () => { const k = kit(29); k.blk("base", 10.500, -6, 6); k.face("ref", "flat", [[-10.500, -10.500, 6], [10.500, -10.500, 6], [10.500, 10.500, 6], [-10.500, 10.500, 6]]); k.cur(28, 24, 1); return k; }],
  "flt-edge": [L, "Filtr: hrany", () => { const k = kit(29); k.blk("base", 10.500, -6, 6); const p = [k.P(-10.500, 10.500, 6), k.P(10.500, 10.500, 6)]; k.L("ink", 7.500, p); k.L("ref", 4.500, p); k.cur(28, 25, 1); return k; }],
  "flt-vertex": [L, "Filtr: vrcholy", () => { const k = kit(29); k.blk("base", 10.500, -6, 6); const p = k.P(10.500, 10.500, 6); k.D(p[0], p[1], 5); k.cur(28, 36, 0.600); return k; }],
  "flt-body": [L, "Filtr: tělesa", () => { const k = kit(29); k.blk("ref", 10.500, -6, 6); k.cur(28, 25, 1); return k; }],
  filter: [L, "Filtr výběru", () => { const k = kit(); funnel(k, 4, 6, 1.250); return k; }],
  selThrough: [L, "Okno vybírá i skryté", () => { const k = kit(); mini(k, "ref", 30, 25, 6.500); const m = kit(37, 1.1, 18); m.box("base", -7, -7, 0, 7, 7, 13); k.out.push(...m.out); k.S("ref", 2.800, "M3 3H45V45H3Z", "5 3"); return k; }],
  hintTags: [L, "Popisky prvků u myši (F1, E2, V3)", () => { const k = kit(31, 1.1, 19); k.blk("base", 9, -6, 6); k.R("yel", "flat", 26, 3, 20, 14, 3); k.T("ink", "F1", 36, 6, 8, 2); k.R("ref", "flat", 28, 29, 18, 13, 3); k.T("white", "E2", 37, 32, 7.500, 1.900); return k; }],
};
function funnel(k, x = 2, y = 3, s = 0.9) { k.poly("yel", "flat", [[x, y], [x + 32 * s, y], [x + 20 * s, y + 15 * s], [x + 20 * s, y + 29 * s], [x + 12 * s, y + 24 * s], [x + 12 * s, y + 15 * s]]); }
function drawSection() {
  const k = kit(29), x = 11, z0 = -6, z1 = 10, r = 4.5;
  k.box("base", -x, -10, z0, x, 1, z1);
  k.face("cut", "left", [[-x, 1, z0], [-r, 1, z0], [-r, 1, z1], [-x, 1, z1]]); k.face("cut", "left", [[r, 1, z0], [x, 1, z0], [x, 1, z1], [r, 1, z1]]); k.face("base", "deep", [[-r, 1, z0], [r, 1, z0], [r, 1, z1], [-r, 1, z1]]);
  for (const [a, b] of [[-x, -r], [r, x]]) for (let i = 1; i < 5; i++) { const z = z0 + ((z1 - z0) * i) / 5; k.line("white", [a, 1, z - 2.6], [b, 1, z + 1], 1); }
  k.face("ref", "glass", [[-x - 2, 8, z0 - 1], [x + 2, 8, z0 - 1], [x + 2, 8, z1], [-x - 2, 8, z1]]);
  return k;
}
void undoArc; void brush; void spring;
