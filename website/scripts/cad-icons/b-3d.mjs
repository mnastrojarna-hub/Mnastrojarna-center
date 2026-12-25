/** UI26-02, styl B: modelování 3D (tvorba, úpravy, reference, plochy, plech, svary, ozubení). [skupina, funkce, kresba] */
import { kit } from "./b-kit.mjs";
import { drawBase } from "./scenes.mjs";
const T = "Tvorba těles", U = "Úpravy těles", R = "Reference", P = "Plochy", S = "Plech", W = "Svařence", O = "Ozubení a pružiny", V = "Pohledy a zobrazení";
const old = (id) => () => drawBase[id](false);
const sin = Math.sin, cos = Math.cos, PI = Math.PI;

/** zakřivená plocha (list): profil z(x) podél Y */
const sheetSurf = (k, role, x0, x1, y0, y1, z, n = 10, shade = "top") => {
  const p = [];
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; p.push([x, y0, z(x, y0)]); }
  for (let i = n; i >= 0; i--) { const x = x0 + ((x1 - x0) * i) / n; p.push([x, y1, z(x, y1)]); }
  k.face(role, shade, p);
};
const iso = (k, role, w, pts, o) => k.L(role, w, pts.map((p) => k.P(...p)), o);
/** ohnutý plech tvaru L: základ + stěna vpravo vzadu */
const lsheet = (k, r1 = "base", r2 = "base", h = 15) => {
  k.box(r2, -12, -12, 0, -9.5, 10, h);
  k.box(r1, -9.5, -12, 0, 12, 10, 2.4);
};
const gearD = (x, y, r, n, d = 0.26, ph = 0) => {
  const p = [];
  for (let i = 0; i < n; i++) for (const [a, q] of [[-0.3, 1], [-0.17, 1 + d], [0.17, 1 + d], [0.3, 1]]) { const t = ((i + a) / n) * 2 * PI + ph; p.push(`${(x + r * q * cos(t)).toFixed(1)} ${(y + r * q * sin(t)).toFixed(1)}`); }
  return "M" + p.join("L") + "Z";
};
const helix = (k, role, w, x, y, rx, ry, y0, y1, turns, o = {}) => {
  const p = [], n = turns * 14;
  for (let i = 0; i <= n; i++) { const t = (i / n) * turns * 2 * PI; p.push([x + rx * cos(t), y0 + ((y1 - y0) * i) / n + ry * sin(t)]); }
  k.L(role, w, p, o);
};
const spring = (k, x, y0, y1, r, n, w = 3) => { for (let i = 0; i < n; i++) { const a = y0 + ((y1 - y0) * i) / n, st = (y1 - y0) / n; k.L("ink", w + 2.4, [[x - r, a + st * 0.25], [x + r, a + st * 0.75]]); } for (let i = 0; i < n; i++) { const a = y0 + ((y1 - y0) * i) / n, st = (y1 - y0) / n; k.L("add", w, [[x - r, a + st * 0.25], [x + r, a + st * 0.75]]); if (i < n - 1) k.L("add", w * 0.55, [[x + r, a + st * 0.75], [x - r, a + st * 1.25]]); } };
/** řez deskou s dírou: tvar díry = seznam [polovina šířky, hloubka] */
const holeCut = (k, prof, through) => {
  k.poly("base", "right", [[3, 12], [45, 12], [45, 42], [3, 42]]);
  const l = [], r = [];
  let y = 12;
  for (const [hw, dy] of prof) { l.push([24 - hw, y], [24 - hw, y + dy]); r.push([24 + hw, y], [24 + hw, y + dy]); y += dy; }
  const tip = through ? [] : [[24, y + 4]];
  k.poly("cut", "flat", [...l, ...tip, ...r.reverse()]);
  k.S("ink", 1, "M6 38l6-6M6 30l6-6M40 40l3-3M38 30l5-5M8 20l4-4M39 20l3-3");
};

export const B3D = {
  sketch: [T, "Skica", () => { const k = kit(29); k.face("ref", "plane", [[-13, -11, 0], [11, -11, 0], [11, 13, 0], [-13, 13, 0]]); const q = (x, y) => k.P(x, y, 0); k.L("ref", 2.6, [q(-7, -5), q(5, -5), q(5, 6), q(-7, 6)], { c: 1 }); k.S("ref", 2.6, k.disc([-1, 0.5, 0], k.X, k.Y, 3.2)); k.pen(26, 27, 1); return k; }],
  extrude: [T, "Vysunout", old("extrude")],
  extrudeCut: [T, "Vyříznout vysunutím", () => { const k = kit(29); k.blk("base", 10.5, -5, 6); k.pocket("cut", -6.5, -6.5, 6.5, 6.5, 6, 5); k.arrow("cut", [24, 1], [24, 24], 4, 11, 8); return k; }],
  revolve: [T, "Rotovat", old("revolve")],
  revolveCut: [T, "Rotací vyříznout", () => { const k = kit(33); k.cylZ("base", 0, 0, 0, 6, 13); k.cylZ("cut", 0, 0, 6, 11, 8.5); k.cylZ("base", 0, 0, 11, 17, 13); k.l2("ref", [24, 1], [24, 14], 1.8, { dash: "4 2" }); k.W("cut", 2.6, 24, 27, 21, 250, 372, 9, 11); return k; }],
  sweep: [T, "Tažení po dráze", () => { const k = kit(); const d = "M9 40C9 20 36 32 38 12"; k.S("ink", 13, d); k.S("add", 10, d); k.S("ref", 1.8, d, "3 2.5"); k.F("add", "top", "M32.500 11.500A5.700 3.200 0 1 0 43.900 11.500A5.700 3.200 0 1 0 32.500 11.500Z"); k.H("ink", [39, 1], [38.3, 9], 8, 7); return k; }],
  loft: [T, "Šablonovat mezi profily", () => { const k = kit(36); k.F("add", "left", "M4 36L24 46L44 36L33 11H15Z"); k.F("add", "right", "M24 46L44 36L33 11A9 4.500 0 0 1 24 15.500Z"); k.face("ref", "glass", [[-10, -10, 0], [10, -10, 0], [10, 10, 0], [-10, 10, 0]]); k.S("ref", 2.4, "M4 36L24 46L44 36"); k.F("ref", "top", "M15 11A9 4.500 0 1 0 33 11A9 4.500 0 1 0 15 11Z"); return k; }],
  text: [T, "Text na modelu", () => { const k = kit(30); k.blk("base", 11, -4, 3); k.T("ink", "A", 24, 6, 24, 9); k.T("add", "A", 24, 6, 24, 5.6); return k; }],
  box: [T, "Kvádr", () => { const k = kit(27); k.blk("add", 10.5, -7, 8); return k; }],
  cylinder: [T, "Válec", () => { const k = kit(33); k.cylZ("add", 0, 0, 0, 20, 11); return k; }],
  tube: [T, "Trubka", () => { const k = kit(33); k.cylZ("add", 0, 0, 0, 20, 11.5); k.holeZ("add", 0, 0, 20, 7, 6); return k; }],
  cone: [T, "Kužel", () => { const k = kit(); k.F("add", "curve", "M24 3L42 35A18 9.500 0 0 1 6 35Z"); k.N("add", "right", "M24.300 5L41 35A17.500 9 0 0 1 28 43.500Z"); k.N("add", "top", "M21.500 10L16 38.500L11.500 37Z"); k.S("ink", 1.200, "M6.500 34A18 9.500 0 0 1 41.500 34", "2 2.500"); return k; }],
  sphere: [T, "Koule", () => { const k = kit(); k.disk("add", "curve", 24, 24, 19); k.N("add", "right", "M36 9A19 19 0 0 1 12 38.500A21 21 0 0 0 36 9Z"); k.S("ink", 1.5, "M5 24A19 7.500 0 0 0 43 24"); k.N("add", "top", "M13 15A9 6 -40 0 1 23 9A8 5 -40 0 1 13 15Z"); return k; }],
  hole: [T, "Díra", old("hole")],
  "hole-through": [T, "Díra průchozí", () => { const k = kit(); holeCut(k, [[6, 30]], true); k.V("cut", 2.6, [24, 1], [24, 11], 7); k.H("cut", [24, 48], [24, 40], 8, 6); return k; }],
  "hole-blind": [T, "Díra slepá", () => { const k = kit(); holeCut(k, [[6, 16]]); k.V("cut", 2.6, [24, 1], [24, 11], 7); return k; }],
  "hole-tap": [T, "Díra se závitem", () => { const k = kit(); holeCut(k, [[6, 17]]); for (let i = 0; i < 4; i++) k.L("white", 1.8, [[18.5, 16.5 + i * 3.6], [29.5, 14.5 + i * 3.6]]); k.L("ink", 1.4, [[14.500, 12], [14.500, 27]]); k.L("ink", 1.4, [[33.500, 12], [33.500, 27]]); k.T("ink", "M8", 24, 2, 7, 1.8); return k; }],
  "hole-cbore": [T, "Díra s válcovým zahloubením", () => { const k = kit(); holeCut(k, [[12, 9], [6, 21]], true); k.V("cut", 2.6, [24, 1], [24, 11], 7); return k; }],
  "hole-csk": [T, "Díra s kuželovým zahloubením", () => { const k = kit(); k.poly("base", "right", [[3, 12], [45, 12], [45, 42], [3, 42]]); k.poly("cut", "flat", [[11, 12], [37, 12], [29, 21], [29, 42], [19, 42], [19, 21]]); k.S("ink", 1, "M6 38l6-6M6 30l6-6M40 40l3-3M38 30l5-5"); k.V("cut", 2.6, [24, 1], [24, 11], 7); return k; }],
  thread: [T, "Závit", () => { const k = kit(38); k.cylZ("base", 0, 0, 0, 26, 9); for (let i = 0; i < 4; i++) { const y = 17 + i * 6.300; k.S("cut", 3.2, `M11.300 ${y}Q23 ${y + 9} 36.700 ${y + 2.500}`); } return k; }],
  split: [U, "Rozříznout rovinou", () => { const k = kit(33); k.box("base", -9, -9, -5, 9, 9, 1.500); k.face("ref", "glass", [[-13, -13, 6], [13, -13, 6], [13, 13, 6], [-13, 13, 6]]); k.box("base", -9, -9, 10.500, 9, 9, 17); return k; }],
  rib: [T, "Žebro", () => { const k = kit(28); k.box("base", -12, -11, 0, -8, 11, 18); k.box("base", -8, -11, -4, 13, 11, 0); k.face("base", "left", [[-12, 11, -4], [-8, 11, -4], [-8, 11, 0], [-12, 11, 0]]); k.face("add", "top", [[-8, -2, 15], [10, -2, 0], [10, 2, 0], [-8, 2, 15]]); k.face("add", "left", [[-8, 2, 0], [10, 2, 0], [-8, 2, 15]]); return k; }],
  spring: [O, "Pružina", () => { const k = kit(); spring(k, 24, 5, 43, 12, 5, 4); return k; }],
  "spring-ext": [O, "Tažná pružina", () => { const k = kit(); spring(k, 24, 13, 35, 9, 4, 4); k.C("add", 3.6, 24, 7, 5); k.C("add", 3.6, 24, 41, 5); k.V("cut", 2, [41, 20], [41, 4], 7); k.V("cut", 2, [41, 28], [41, 44], 7); return k; }],
  "spring-torsion": [O, "Zkrutná pružina", () => { const k = kit(); for (const [r, w] of [["ink", 7], ["add", 4]]) { k.C(r, w, 22, 28, 10); k.L(r, w, [[32, 28], [32, 5]]); k.L(r, w, [[22, 38], [45, 38]]); } k.W("cut", 2.2, 30, 36, 14, 10, 75, 7); return k; }],
  "spring-disc": [O, "Talířová pružina", () => { const k = kit(); for (const y of [0, 15]) k.poly("add", "flat", [[3, y + 24], [16, y + 10], [32, y + 10], [45, y + 24], [38, y + 24], [29, y + 15.500], [19, y + 15.500], [10, y + 24]]); k.V("cut", 2.400, [24, 1], [24, 9], 7); return k; }],
  "gear-herringbone": [O, "Kolo se šípovým ozubením", () => { const k = kit(); k.R("add", "flat", 5, 8, 38, 32, 2); k.S("white", 2.600, "M8 35L14 24L8 13M16 35L22 24L16 13M24 35L30 24L24 13M32 35L38 24L32 13"); k.S("grey", 1.800, "M24 2V7M24 41V46"); return k; }],
  "gear-hypoid": [O, "Hypoidní soukolí", () => { const k = kit(); k.disk("add", "flat", 21, 27, 19); k.disk("base", "top", 21, 27, 7); for (let i = 0; i < 10; i++) { const a = i * 36, p = k.at(21, 27, 9, a), q = k.at(21, 27, 18, a + 28); k.L("white", 2, [p, q]); } k.poly("yel", "flat", [[27, 3], [45, 3], [41, 17], [31, 17]]); k.S("ink", 1.600, "M32 4L34 16M37 4L37 16M41 4L39 16"); return k; }],
  "gear-cycloid": [O, "Cykloidní ozubení", () => { const k = kit(); const p = []; for (let i = 0; i <= 160; i++) { const t = (i / 160) * 2 * PI, r = 17.500 + 3.600 * cos(8 * t); p.push([24 + r * cos(t), 24 + r * sin(t)]); } k.poly("add", "flat", p.slice(0, -1)); k.disk("base", "top", 24, 24, 6); return k; }],
  "gear-cyclodisc": [O, "Cykloidní kotouč převodovky", () => { const k = kit(); const p = []; for (let i = 0; i < 160; i++) { const t = (i / 160) * 2 * PI, r = 16 + 1.700 * cos(11 * t); p.push([25.500 + r * cos(t), 24 + r * sin(t)]); } for (let i = 0; i < 12; i++) { const q = k.at(24, 24, 20.500, i * 30); k.disk("yel", "flat", q[0], q[1], 2.400); } k.poly("add", "flat", p); k.disk("dark", "flat", 25.500, 24, 4.500); for (let i = 0; i < 6; i++) { const q = k.at(25.500, 24, 9.800, i * 60 + 30); k.disk("paper", "flat", q[0], q[1], 2.400); } return k; }],
  "gear-ratchet": [O, "Rohatka se západkou", () => { const k = kit(); const p = []; for (let i = 0; i < 10; i++) { p.push(k.at(20, 28, 18, i * 36)); p.push(k.at(20, 28, 12.500, i * 36 + 4)); } k.poly("add", "flat", p); k.disk("base", "top", 20, 28, 5); k.poly("cut", "flat", [[42, 3], [46, 9], [32, 18], [28, 16]]); k.disk("base", "top", 41, 8, 4); return k; }],
  "asm-derived": [O, "Přidružený díl", () => { const k = kit(); k.R("ref", "tint", 3, 3, 22, 22, 3); k.S("ref", 2.600, "M3 3H25V25H3Z", "4 3"); k.R("add", "flat", 23, 23, 22, 22, 3); k.arrow("cut", [12, 12], [30, 30], 4, 12, 9); return k; }],
  springBetween: [O, "Pružina mezi díly", () => { const k = kit(); k.R("base", "right", 6, 2, 36, 7); k.R("base", "right", 6, 39, 36, 7); spring(k, 24, 9, 39, 9, 4, 3.4); return k; }],
  springTable: [O, "Tabulka pružin", () => { const k = kit(); table(k); spring(k, 11, 16, 41, 4.500, 4, 2); return k; }],
  fillet: [U, "Zaoblit hranu", old("fillet")],
  chamfer: [U, "Srazit hranu", () => { const k = kit(30.500); const a = 10.500, d = 9, z = 11; k.face("base", "left", [[-a, a, -5], [a, a, -5], [a, a, z - d], [a - d, a, z], [-a, a, z]]); k.face("base", "right", [[a, a, -5], [a, -a, -5], [a, -a, z - d], [a, a, z - d]]); k.face("base", "top", [[-a, -a, z], [a - d, -a, z], [a - d, a, z], [-a, a, z]]); k.face("cut", "round", [[a - d, -a, z], [a, -a, z - d], [a, a, z - d], [a - d, a, z]]); iso(k, "ink", 1.300, [[a - d, a, z], [a, a, z], [a, a, z - d]], { d: "2.6 1.9" }); iso(k, "ink", 1.300, [[a, a, z], [a, -a, z], [a, -a, z - d]], { d: "2.6 1.9" }); return k; }],
  chamfer2: [U, "Sražení D1×D2 / úhel", () => { const k = kit(); k.poly("base", "right", [[4, 44], [4, 14], [18, 14], [40, 30], [40, 44]]); k.poly("cut", "flat", [[18, 14], [40, 14], [40, 30]]); k.V("ref", 1.800, [18, 7], [40, 7], 6, true); k.V("ref", 1.800, [45, 14], [45, 30], 6, true); k.L("ink", 3, [[18, 14], [40, 30]]); return k; }],
  draft: [U, "Úkos stěn", () => { const k = kit(31); k.face("base", "right", [[11, 11, -4], [11, -11, -4], [6, -6, 14], [6, 6, 14]]); k.face("cut", "left", [[-11, 11, -4], [11, 11, -4], [6, 6, 14], [-6, 6, 14]]); k.face("base", "top", [[-6, -6, 14], [6, -6, 14], [6, 6, 14], [-6, 6, 14]]); iso(k, "ref", 1.800, [[11, 11, -4], [11, 11, 16]], { d: "3 2" }); k.A("ref", 1.800, 24, 46, 26, 90, 105); return k; }],
  shell: [U, "Skořepina", () => { const k = kit(30); k.blk("base", 11, -6, 9); k.pocket("cut", -7.8, -7.8, 7.8, 7.8, 9, 8); return k; }],
  pushPull: [U, "Vytáhnout / Zatlačit plochu", () => { const k = kit(31); k.blk("base", 10.500, -5, 3); k.face("ref", "top", [[-10.500, -10.500, 3], [10.500, -10.500, 3], [10.500, 10.500, 3], [-10.500, 10.500, 3]]); k.arrow("add", [24, 25], [24, 2], 5, 13, 9); k.arrow("cut", [24, 22], [24, 38], 5, 13, 9); return k; }],
  offsetFace: [U, "Odsadit plochu", () => { const k = kit(33); k.blk("base", 10.500, -5, 2); k.face("ref", "glass", [[-10.500, -10.500, 11], [10.500, -10.500, 11], [10.500, 10.500, 11], [-10.500, 10.500, 11]]); for (const [x, y] of [[-10.500, 10.500], [10.500, 10.500], [10.500, -10.500]]) { const a = k.P(x, y, 2), b = k.P(x, y, 11); k.V("ref", 1.800, a, b, 5); } return k; }],
  deleteFace: [U, "Odstranit plochu", () => { const k = kit(28); k.blk("base", 10.500, -6, 7); k.face("cut", "top", [[-10.500, -10.500, 7], [10.500, -10.500, 7], [10.500, 10.500, 7], [-10.500, 10.500, 7]]); k.badge("x", "cut", 24, 20.500, 8); return k; }],
  thicken: [U, "Zesílit plochu tělesa", () => { const k = kit(31); k.blk("base", 10.500, -6, 1); k.box("add", -10.500, -10.500, 1, 10.500, 10.500, 7); k.V("ink", 2, [24, 3], [24, 16], 8); return k; }],
  faceColor: [U, "Barva plochy", () => { const k = kit(31); k.blk("base", 10.500, -7, 6); k.face("yel", "flat", [[-10.500, 10.500, -7], [10.500, 10.500, -7], [10.500, 10.500, 6], [-10.500, 10.500, 6]]); brush(k, 17, 30); return k; }],
  bodyColor: [V, "Barva tělesa", () => { const k = kit(31); k.face("yel", "flat", [[-10.500, 10.500, -7], [10.500, 10.500, -7], [10.500, 10.500, 6], [-10.500, 10.500, 6]]); k.face("yel", "right", [[10.500, 10.500, -7], [10.500, -10.500, -7], [10.500, -10.500, 6], [10.500, 10.500, 6]]); k.face("yel", "top", [[-10.500, -10.500, 6], [10.500, -10.500, 6], [10.500, 10.500, 6], [-10.500, 10.500, 6]]); brush(k, 17, 30); return k; }],
  colorReset: [U, "Výchozí barva", () => { const k = kit(29); k.blk("base", 10.500, -7, 6); undoArc(k, 24, 24); return k; }],
  colorSwatch: [U, "Barva z palety", () => { const k = kit(); [["cut", 4, 4], ["add", 26, 4], ["ref", 4, 26], ["yel", 26, 26]].forEach(([r, x, y]) => k.R(r, "flat", x, y, 18, 18, 4)); return k; }],
  pattern: [U, "Lineární pole", old("pattern")],
  mirror: [U, "Zrcadlit těleso", () => { const k = kit(27); const wedge = (r, s) => { const X = (x) => 24 + s * x; k.poly(r, "left", [[X(6), 37], [X(20), 30], [X(20), 24], [X(6), 14]]); k.poly(r, s < 0 ? "right" : "top", [[X(6), 14], [X(20), 24], [X(20), 24], [X(20), 24]]); }; wedge("base", -1); wedge("add", 1); k.poly("ref", "glass", [[21, 8], [27, 3], [27, 40], [21, 45]]); return k; }],
  transform: [U, "Přesunout / otočit těleso", () => { const k = kit(27); k.box("base", -5, -5, -5, 5, 5, 5); k.V("ref", 2.600, [24, 14], [24, 1], 9); k.V("cut", 2.600, [33, 33], [45, 39], 9); k.V("add", 2.600, [15, 33], [3, 39], 9); k.W("ink", 2.200, 24, 25, 19, 15, 62, 8); return k; }],
  splitBodies: [U, "Rozdělit na samostatná tělesa", () => { const k = kit(27); k.box("base", -12, -9, -6, -2.500, 9, 6); k.face("ref", "glass", [[0, -13, -8], [0, 13, -8], [0, 13, 9], [0, -13, 9]]); k.box("add", 2.500, -9, -6, 12, 9, 6); return k; }],
  copyBody: [U, "Kopie tělesa", () => { const k = kit(19, 1.1, 17); k.blk("base", 7, -5, 5); const m = kit(31, 1.1, 30); m.blk("add", 7.500, -5, 5); k.out.push(...m.out); return k; }],
  combine: [U, "Sloučit tělesa", () => { const k = kit(29); k.box("add", -11, -11, -5, 5, 5, 4); k.cylZ("add", 5, 5, -5, 12, 7.500); k.badge("plus", "ref", 10, 10, 8); return k; }],
  combineTool: [U, "Znovu použít nástroj", () => { const k = kit(30); k.blk("base", 10.500, -5, 4); k.cylZ("ref", 0, 0, 7, 16, 5); k.holeZ("cut", 0, 0, 4, 5, 4); k.W("ink", 2.400, 24, 15, 17, 170, 30, 9, 9); return k; }],
  // --- pomocná geometrie ---
  datum: [R, "Pomocná rovina", () => { const k = kit(27); k.face("base", "right", [[-13, -13, -7], [13, -13, -7], [13, 13, -7], [-13, 13, -7]].map(([x, y, z]) => [x * 0.75, y * 0.75, z])); k.face("ref", "plane", [[-12, -12, 5], [12, -12, 5], [12, 12, 5], [-12, 12, 5]]); k.badge("plus", "ref", 38, 38, 8); return k; }],
  datumAxis: [R, "Pomocná osa", () => { const k = kit(33); k.cylZ("base", 0, 0, 0, 14, 10); k.l2("ref", [24, 1], [24, 47], 3, { dash: "7 3 2 3" }); return k; }],
  datumPoint: [R, "Pomocný bod", () => { const k = kit(31); k.blk("base", 9.500, -6, 6); k.D(24, 15, 4.500); k.S("ref", 2.200, "M24 2V8M11 15H17M31 15H37"); return k; }],
  csys: [R, "Souřadný systém", () => { const k = kit(); k.V("ref", 3.200, [20, 29], [20, 5], 9); k.V("cut", 3.200, [20, 29], [40, 39], 9); k.V("add", 3.200, [20, 29], [4, 37], 9); k.D(20, 29, 3.600, "yel"); k.T("ref", "Z", 28.500, 5, 8, 2.200); k.T("cut", "X", 40, 25, 8, 2.200); k.T("add", "Y", 6, 23, 8, 2.200); return k; }],
  "plane-xy": [R, "Rovina XY", plane("XY", (a, b, o) => [a, b, o])],
  "plane-xz": [R, "Rovina XZ", plane("XZ", (a, b, o) => [a, o, b])],
  "plane-yz": [R, "Rovina YZ", plane("YZ", (a, b, o) => [o, -a, b])],
  "plane-xy-off": [R, "Rovina XY s odsazením", plane("XY", (a, b, o) => [a, b, o], 1)],
  "plane-xz-off": [R, "Rovina XZ s odsazením", plane("XZ", (a, b, o) => [a, o, b], 1)],
  "plane-yz-off": [R, "Rovina YZ s odsazením", plane("YZ", (a, b, o) => [o, -a, b], 1)],
  "plane-face": [R, "Rovina na ploše modelu", () => { const k = kit(29); k.blk("base", 10.500, -6, 7); k.face("ref", "flat", [[-10.500, -10.500, 7], [10.500, -10.500, 7], [10.500, 10.500, 7], [-10.500, 10.500, 7]]); k.cur(23, 20, 1.100); return k; }],
  "plane-face-off": [R, "Rovnoběžně s plochou", () => { const k = kit(34); k.blk("base", 10, -6, 2); k.face("ref", "flat", [[-10, -10, 2], [10, -10, 2], [10, 10, 2], [-10, 10, 2]]); k.face("ref", "plane", [[-12, -12, 14], [12, -12, 14], [12, 12, 14], [-12, 12, 14]]); k.V("ink", 2.200, [24, 32], [24, 21], 8, false); return k; }],
  "plane-mid": [R, "Střední rovina mezi plochami", () => { const k = kit(27); k.box("base", -13, -9, -6, -8, 9, 6); k.face("ref", "plane", [[0, -13, -9], [0, 13, -9], [0, 13, 10], [0, -13, 10]]); k.box("base", 8, -9, -6, 13, 9, 6); return k; }],
  "plane-3pt": [R, "Rovina třemi body", () => { const k = kit(26); k.poly("ref", "plane", [[3, 26], [27, 6], [45, 21], [21, 43]]); k.D(10, 27, 4, "cut"); k.D(29, 12, 4, "cut"); k.D(27, 34, 4, "cut"); return k; }],
  "plane-csys": [R, "Rovina souřadného systému", () => { const k = kit(30); k.face("ref", "plane", [[-13, -13, 0], [11, -13, 0], [11, 11, 0], [-13, 11, 0]]); const o = k.P(-1, -1, 0); k.V("ref", 3, o, [o[0], 4], 8); k.V("cut", 3, o, k.P(11, -1, 0), 8); k.V("add", 3, o, k.P(-1, 11, 0), 8); return k; }],
  // --- pokročilé ---
  filletSetback: [U, "Zaoblení se setbackem v rohu", () => { const k = kit(30); k.blk("base", 11, -7, 9); const c = k.P(11, 11, 9); k.S("ink", 8.500, `M${c}L${k.P(-11, 11, 9)}M${c}L${k.P(11, -11, 9)}M${c}L${k.P(11, 11, -7)}`); k.S("cut", 5.500, `M${c}L${k.P(-10, 11, 9)}M${c}L${k.P(11, -10, 9)}M${c}L${k.P(11, 11, -6)}`); k.disk("yel", "flat", c[0], c[1], 7); return k; }],
  filletConic: [U, "Eliptické zaoblení", () => { const k = kit(); k.F("base", "right", "M4 44V26C5 12 18 7 44 7V44Z"); k.F("cut", "flat", "M4 26V7H44C18 7 5 12 4 26Z"); k.S("ref", 2, "M4 26H26M26 26V7", "3 2.500"); k.D(26, 26, 2.800); return k; }],
  "adv-varfillet": [U, "Proměnné zaoblení", () => { const k = kit(31); const a = 11; k.face("base", "left", [[-a, a, -6], [a, a, -6], [a, a, 3], [a - 9, a, 10], [-a, a, 10]]); k.face("base", "right", [[a, a, -6], [a, -a, -6], [a, -a, 8], [a, a, 3]]); k.face("base", "top", [[-a, -a, 10], [a - 2, -a, 10], [a - 9, a, 10], [-a, a, 10]]); k.face("cut", "round", [[a - 2, -a, 10], [a, -a, 8], [a, a, 3], [a - 9, a, 10]]); k.T("cut", "R1", 40, 3, 8, 2); k.T("cut", "R9", 40, 36, 9.500, 2.400); return k; }],
  "adv-fullround": [U, "Plné zaoblení žebra", () => { const k = kit(33); k.box("base", -12, -10, -4, 12, 10, 1); const c = k.arcPts([0, 10, 12], k.X, k.Z, 5, PI, 0), b = k.arcPts([0, -10, 12], k.X, k.Z, 5, 0, PI); const j = (p) => p.join(" "); k.face("base", "right", [[5, 10, 1], [5, -10, 1], [5, -10, 12], [5, 10, 12]]); k.F("cut", "round", `M${j(c.start)}${c.d}L${j(b.start)}${b.d}Z`); k.F("base", "left", `M${j(k.P(-5, 10, 1))}L${j(c.start)}${c.d}L${j(k.P(5, 10, 1))}Z`); return k; }],
  "adv-chain": [U, "Zaoblení řetězce hran", () => { const k = kit(30); const top = [[-11, -9], [4, -9], [11, -2], [11, 11], [-11, 11]]; k.face("base", "left", [[-11, 11, -6], [11, 11, -6], [11, 11, 7], [-11, 11, 7]]); k.face("base", "right", [[11, 11, -6], [11, -2, -6], [11, -2, 7], [11, 11, 7]]); k.face("base", "right", [[11, -2, -6], [4, -9, -6], [4, -9, 7], [11, -2, 7]]); k.face("base", "top", top.map(([x, y]) => [x, y, 7])); iso(k, "ink", 6.500, [...top, top[0]].map(([x, y]) => [x, y, 7])); iso(k, "cut", 3.800, [...top, top[0]].map(([x, y]) => [x, y, 7])); return k; }],
  draftParting: [U, "Úkos s dělicí křivkou", () => { const k = kit(); k.poly("base", "right", [[13, 4], [35, 4], [42, 22], [6, 22]]); k.poly("base", "left", [[6, 22], [42, 22], [35, 44], [13, 44]]); k.S("cut", 4, "M3 22C12 14 18 30 24 22S38 14 45 22"); k.L("ref", 1.600, [[42, 4], [42, 44]], { d: "3 2.500" }); return k; }],
  "adv-partdraft": [U, "Úkos od dělicí roviny", () => { const k = kit(); k.poly("cut", "top", [[14, 4], [34, 4], [41, 24], [7, 24]]); k.poly("cut", "flat", [[7, 24], [41, 24], [34, 44], [14, 44]]); k.poly("ref", "glass", [[1, 22.500], [47, 22.500], [47, 25.500], [1, 25.500]]); k.S("ref", 3, "M1 24H47"); return k; }],
  "adv-lip": [U, "Lem / drážka po obvodu", () => { const k = kit(30); k.blk("base", 11.500, -5, 4); k.face("add", "top", [[-8.500, -8.500, 9], [8.500, -8.500, 9], [8.500, 8.500, 9], [-8.500, 8.500, 9]]); k.face("add", "left", [[-8.500, 8.500, 4], [8.500, 8.500, 4], [8.500, 8.500, 9], [-8.500, 8.500, 9]]); k.face("add", "right", [[8.500, 8.500, 4], [8.500, -8.500, 4], [8.500, -8.500, 9], [8.500, 8.500, 9]]); k.face("base", "deep", [[-5.500, -5.500, 9], [5.500, -5.500, 9], [5.500, 5.500, 9], [-5.500, 5.500, 9]]); return k; }],
  "adv-mirrorfeat": [U, "Zrcadlit vybrané prvky", () => { const k = kit(31); k.box("base", -13, -10, -4, 13, 10, 2); k.box("base", -10, -4, 2, -5, 4, 9); k.face("ref", "glass", [[0, -13, -4], [0, 13, -4], [0, 13, 13], [0, -13, 13]]); k.box("add", 5, -4, 2, 10, 4, 9); return k; }],
  "adv-curvepattern": [U, "Pole prvků podél křivky", () => { const k = kit(33); k.S("ref", 2.200, "M4 39C10 18 30 40 44 10", "4 3"); [[5, 36], [22, 28], [40, 14]].forEach(([x, y], i) => { const m = kit(y, 1, x + 0.500); m.box(i ? "add" : "base", -3.500, -3.500, 0, 3.500, 3.500, 6); k.out.push(...m.out); }); return k; }],
  "adv-fillpattern": [U, "Výplňové pole v oblasti", () => { const k = kit(); k.F("ref", "plane", "M4 12L24 3L44 12L41 38L22 45L5 36Z"); for (const [x, y] of [[14, 15], [24, 11], [34, 15], [14, 25], [24, 21], [34, 25], [14, 35], [24, 31], [34, 34]]) k.disk("add", "flat", x, y, 3.600); return k; }],
  "adv-twist": [T, "Zkrut", () => { const k = kit(); k.F("add", "left", "M8 36L22 44C18 34 14 20 14 8L8 14C6 22 6 30 8 36Z"); k.F("add", "right", "M22 44L40 37C38 28 34 18 30 12L14 8C14 20 18 34 22 44Z"); k.F("add", "top", "M8 14L14 8L30 12L23 17Z"); k.W("ink", 2.600, 24, 9, 17, 190, 345, 9, 7); return k; }],
  "adv-dome": [T, "Kopule", () => { const k = kit(35); k.cylZ("base", 0, 0, -4, 5, 12.500); k.F("add", "curve", "M8.500 29.500C8.500 12 18 6 24 6S39.500 12 39.500 29.500A15.500 7.800 0 0 1 8.500 29.500Z"); k.N("add", "right", "M29 7.500C35 12 38.700 19 38.700 29.500Q38 33 31 35.500Q36 20 29 7.500Z"); k.N("add", "top", "M14 24C14.500 17 17 12 20.500 9C18.500 13 17.500 18 17.500 24Z"); return k; }],
  "adv-textcyl": [T, "Text na válci", () => { const k = kit(38); k.cylZ("base", 0, 0, 0, 24, 12); k.T("ink", "A", 24, 20, 17, 7); k.T("add", "A", 24, 20, 17, 4); return k; }],
  "adv-scale": [U, "Měřítko kolem bodu", () => { const k = kit(29); k.box("base", -11, 1, -5, -1, 11, 4); k.wire("add", 2.600, -11, -11, -5, 11, 11, 15, false); const o = k.P(-11, 11, -5); k.V("add", 2.600, k.P(-1, 1, 4), k.P(9, -9, 14), 8); k.D(o[0] + 1, o[1], 4, "cut"); return k; }],
  "adv-holes": [T, "Díry v bodech skici", () => { const k = kit(28); k.blk("base", 12, -5, 4); for (const [x, y] of [[-6, -6], [6, -6], [-6, 6], [6, 6], [0, 0]]) { k.holeZ("cut", x, y, 4, 3, 3); } return k; }],
  "adv-check": [U, "Kontrola geometrie", () => { const k = kit(27); k.blk("base", 10.500, -6, 7); k.badge("check", "add"); return k; }],
  "adv-simplify": [U, "Sjednotit souplošné plochy", () => { const k = kit(28); k.blk("base", 11, -5, 5); k.face("add", "top", [[-11, -11, 5], [11, -11, 5], [11, 11, 5], [-11, 11, 5]]); for (const t of [-4, 4]) { iso(k, "cut", 2.200, [[t, -11, 5], [t, 11, 5]], { d: "3 2.500" }); } iso(k, "cut", 2.200, [[-11, 0, 5], [11, 0, 5]], { d: "3 2.500" }); return k; }],
  "adv-wall": [U, "Tloušťka stěn", () => { const k = kit(); k.F("base", "right", "M5 7H43V43H5ZM14 13V37H38V13Z"); k.N("cut", "flat", "M38 13H43V37H38Z"); k.L("ink", 1.600, [[38, 13], [38, 37]]); k.V("cut", 2.400, [27, 25], [38, 25], 7); k.V("cut", 2.400, [48, 25], [43, 25], 5); return k; }],
  // --- plochy ---
  "surf-extrude": [P, "Plošné vysunutí", () => { const k = kit(35); const z = (x) => 3 * sin(x / 3.500); const p = [], q = []; for (let i = 0; i <= 12; i++) { const x = -12 + i * 2; p.push([x, z(x), 0]); q.unshift([x, z(x), 17]); } k.face("surf", "flat", [...p, ...q]); iso(k, "ref", 3, p); k.V("ink", 2, [40, 24], [40, 6], 8); return k; }],
  "surf-revolve": [P, "Plošná rotace", () => { const k = kit(); k.F("surf", "flat", "M7 9C17 18 15 27 5 38A19 7 0 0 0 43 38C33 27 31 18 41 9A17 5 0 0 1 7 9Z"); k.F("surf", "top", "M7 9A17 5 0 1 0 41 9A17 5 0 1 0 7 9Z"); k.l2("ref", [24, 1], [24, 47], 1.800, { dash: "5 2.500" }); k.W("ink", 2.200, 24, 25, 15, 200, 330, 8, 6); return k; }],
  "surf-planar": [P, "Rovinná plocha", () => { const k = kit(26); k.face("surf", "flat", [[-14, -11, 0], [11, -11, 0], [11, 13, 0], [-14, 13, 0]]); k.F("paper", "flat", k.disc([-1, 1, 0], k.X, k.Y, 5.500)); return k; }],
  "surf-sweep": [P, "Tažení plochy po dráze", () => { const k = kit(); k.F("surf", "flat", "M4 24C12 6 26 30 40 6L45 22C32 44 18 22 11 43Z"); k.S("ref", 3, "M4 24L11 43"); k.S("add", 2.600, "M4 24C12 6 26 30 40 6"); return k; }],
  "surf-loft": [P, "Šablonování ploch", () => { const k = kit(); k.F("surf", "flat", "M5 10C14 2 22 14 32 5L43 38C32 46 20 34 9 43Z"); k.S("ref", 3, "M5 10C14 2 22 14 32 5M43 38C32 46 20 34 9 43"); k.S("ref", 2, "M7 26C18 18 26 28 38 21", "4 2.500"); return k; }],
  "surf-offset": [P, "Odsazená plocha", () => { const k = kit(35); sheetSurf(k, "base", -11, 11, -9, 9, (x) => 4 * cos(x / 8), 8); sheetSurf(k, "surf", -11, 11, -9, 9, (x) => 14 + 4 * cos(x / 8), 8, "flat"); k.V("ink", 2.200, [24, 31], [24, 20], 8); return k; }],
  "surf-extend": [P, "Prodloužit plochu po obvodu", () => { const k = kit(25); k.face("add", "top", [[-13, -13, 0], [13, -13, 0], [13, 13, 0], [-13, 13, 0]].map(([x, y, z]) => [x * 0.900, y * 0.900, z])); k.face("surf", "flat", [[-6, -6, 0], [6, -6, 0], [6, 6, 0], [-6, 6, 0]]); for (const [a, b] of [[[33, 19.500], [42, 15]], [[15, 19.500], [6, 15]], [[33, 30.500], [42, 35]], [[15, 30.500], [6, 35]]]) k.V("ink", 2, a, b, 7); return k; }],
  "surf-extend-g": [P, "Prodloužit přes hranu", () => { const k = kit(29); sheetSurf(k, "surf", -12, 0, -9, 9, (x) => -((x + 12) ** 2) / 40 + 4, 6, "flat"); sheetSurf(k, "add", 0, 13, -9, 9, (x) => -((x + 12) ** 2) / 40 + 4, 6, "top"); iso(k, "ref", 3.200, [[0, -9, 0.400], [0, 9, 0.400]]); k.V("ink", 2.200, k.P(2, 0, 2), k.P(12, 0, -8), 8); return k; }],
  "surf-trim": [P, "Oříznout plochu rovinou", () => { const k = kit(25); k.face("surf", "flat", [[-12, -10, 0], [0, -10, 0], [0, 10, 0], [-12, 10, 0]]); k.face("cut", "top", [[0, -10, 0], [12, -10, 0], [12, 10, 0], [0, 10, 0]]); k.face("ref", "glass", [[0, -14, -9], [0, 14, -9], [0, 14, 10], [0, -14, 10]]); return k; }],
  "surf-trim-sketch": [P, "Oříznout plochu skicou", () => { const k = kit(26); k.face("surf", "flat", [[-13, -13, 0], [13, -13, 0], [13, 13, 0], [-13, 13, 0]]); k.F("cut", "top", k.disc([0, 0, 0], k.X, k.Y, 7)); k.S("ref", 3, k.disc([0, 0, 0], k.X, k.Y, 7)); return k; }],
  "surf-sew": [P, "Sešít plochy", () => { const k = kit(25); k.face("surf", "flat", [[-13, -10, 3], [0, -10, 0], [0, 10, 0], [-13, 10, 3]]); k.face("surf", "top", [[0, -10, 0], [13, -10, 3], [13, 10, 3], [0, 10, 0]]); for (let i = -3; i <= 3; i++) { const a = k.P(-2.500, i * 2.800, 0), b = k.P(2.500, i * 2.800, 0); k.l2("cut", a, b, 2.600); } return k; }],
  "surf-close": [P, "Uzavřít plochy do tělesa", () => { const k = kit(30); k.blk("surf", 10, -5, 5); k.face("add", "top", [[-10, -10, 13], [10, -10, 13], [10, 10, 13], [-10, 10, 13]]); k.V("ink", 2.200, [24, 14], [24, 24], 8); return k; }],
  "surf-thicken": [P, "Zesílit volnou plochu na těleso", () => { const k = kit(32); sheetSurf(k, "surf", -12, 12, -9, 9, (x) => 9 + 4 * cos(x / 7), 8, "flat"); const f1 = [], b1 = []; for (let i = 0; i <= 8; i++) { const x = -12 + i * 3; f1.push([x, 9, 9 + 4 * cos(x / 7)]); b1.unshift([x, 9, 2 + 4 * cos(x / 7)]); } k.face("add", "left", [...f1, ...b1]); k.face("add", "right", [[12, 9, 9 + 4 * cos(12 / 7)], [12, -9, 9 + 4 * cos(12 / 7)], [12, -9, 2 + 4 * cos(12 / 7)], [12, 9, 2 + 4 * cos(12 / 7)]]); return k; }],
  "surf-split": [P, "Rozdělit těleso rovinou", () => { const k = kit(27); k.box("base", -12, -9, -7, -1, 9, 6); k.box("surf", 1, -9, -7, 12, 9, 6); k.face("ref", "glass", [[0, 11, -9], [0, 11, 9], [0, -11, 9], [0, -11, 6], [0, 9, 6], [0, 9, -9]]); return k; }],
  "surf-replace": [P, "Nahradit plochu posunem", () => { const k = kit(33); k.blk("base", 10, -5, 1); k.wire("ink", 1.400, -10, -10, 1, 10, 10, 11, false); k.face("surf", "flat", [[-10, -10, 11], [10, -10, 11], [10, 10, 11], [-10, 10, 11]]); k.V("cut", 2.800, [24, 31], [24, 20], 9); return k; }],
  "surf-patch": [P, "Záplata z hran", () => { const k = kit(28); k.blk("base", 12, -5, 4); const o = [[-5, -7], [5, -6], [8, 2], [2, 8], [-7, 5]]; k.face("surf", "flat", o.map(([x, y]) => [x, y, 4])); iso(k, "ref", 3, o.map(([x, y]) => [x, y, 4]), { c: 1 }); return k; }],
  "surf-section": [P, "Křivka průniku", () => { const k = kit(33); k.cylZ("base", 0, 0, -2, 18, 9.500); k.face("ref", "glass", [[-13, -13, 8], [13, -13, 8], [13, 13, 8], [-13, 13, 8]]); k.S("ink", 5.500, k.disc([0, 0, 8], k.X, k.Y, 9.500)); k.S("cut", 3, k.disc([0, 0, 8], k.X, k.Y, 9.500)); return k; }],
  "surf-project": [P, "Promítnout skicu na plochu", () => { const k = kit(38); sheetSurf(k, "surf", -12, 12, -9, 9, (x) => 4 * cos(x / 7), 8, "flat"); k.S("ref", 2.800, k.disc([0, 0, 26], k.X, k.Y, 6)); k.S("ref", 2.800, k.disc([0, 0, 3.500], k.X, k.Y, 6)); k.V("ink", 1.800, [15.500, 13], [15.500, 30], 6); k.V("ink", 1.800, [32.500, 13], [32.500, 30], 6); return k; }],
  "surf-helix": [P, "Šroubovice (křivka)", () => { const k = kit(); k.l2("ink", [24, 1], [24, 47], 1.400, { dash: "4 2.500" }); helix(k, "ref", 3, 24, 0, 14, 3.500, 8, 40, 3); return k; }],
  "surf-helix-sweep": [P, "Tažení po šroubovici", () => { const k = kit(); helix(k, "ink", 9, 24, 0, 13, 4, 10, 39, 2.750); helix(k, "add", 6, 24, 0, 13, 4, 10, 39, 2.750); k.disk("add", "top", 37, 10, 4.500); return k; }],
  "surf-fill": [P, "Výplň plochou", () => { const k = kit(); k.F("base", "right", "M4 24A20 20 0 1 0 44 24A20 20 0 1 0 4 24ZM12 24C12 10 36 10 36 24C36 38 12 38 12 24Z"); k.F("surf", "flat", "M12 24C12 10 36 10 36 24C36 38 12 38 12 24Z"); k.S("ink", 1.200, "M14 18C20 22 28 22 34 18M14 30C20 26 28 26 34 30M24 13.500V34.500"); return k; }],
  "surf-blend": [P, "Přechodová plocha", () => { const k = kit(); k.poly("base", "left", [[2, 30], [16, 36], [16, 44], [2, 38]]); k.poly("base", "top", [[32, 4], [46, 10], [46, 18], [32, 12]]); k.F("surf", "flat", "M16 36C26 40 20 8 32 4V12C24 16 30 46 16 44Z"); k.S("ref", 3, "M16 36V44M32 4V12"); return k; }],
  "surf-cv": [P, "Řídicí body plochy", () => { const k = kit(33); sheetSurf(k, "surf", -12, 12, -10, 10, (x) => 7 * cos(x / 8), 8, "flat"); const p = [[7, 22], [24, 3], [41, 22], [24, 38]]; k.L("ink", 1.400, [[7, 22], [24, 5], [41, 22]], { d: "3 2" }); for (const [x, y] of p) k.R("yel", "flat", x - 3, y - 2.500, 6, 6); return k; }],
  "surf-analysis": [P, "Analýza křivosti", () => { const k = kit(31); const z = (x) => 9 * cos(x / 8); const cols = ["ref", "add", "yel", "cut", "yel", "add", "ref"]; cols.forEach((r, i) => { const x0 = -13 + (i * 26) / 7, x1 = x0 + 26 / 7; sheetSurf(k, r, x0, x1, -9, 9, z, 2, "flat"); }); return k; }],
  // --- plech ---
  "sheet-params": [S, "Parametry plechu", () => { const k = kit(33); lsheet(k); k.badge("P", "ref", 36, 11, 9); return k; }],
  "sheet-base": [S, "Základní plech", () => { const k = kit(26); k.box("add", -13, -11, -1.500, 13, 11, 1.200); return k; }],
  "sheet-flange": [S, "Lem (ohnutá stěna)", () => { const k = kit(35); lsheet(k, "base", "add", 17); k.W("ink", 2.400, 13, 37, 24, 10, 68, 9); return k; }],
  "sheet-hem": [S, "Přehyb okraje", () => { const k = kit(); k.S("ink", 8, "M3 38H34A7 7 0 0 0 34 24H20"); k.S("base", 5, "M3 38H20"); k.S("add", 5, "M20 38H34A7 7 0 0 0 34 24H20"); k.W("ink", 2.400, 30, 30, 21, 20, 110, 9); return k; }],
  "sheet-bend": [S, "Ohyb podle čáry", () => { const k = kit(33); k.poly("base", "top", [[3, 27], [15, 21], [35, 31], [23, 37]]); k.poly("add", "left", [[15, 21], [25, 6], [45, 16], [35, 31]]); k.l2("cut", [13, 20], [37, 32], 2.600, { dash: "5 3" }); k.W("ink", 2.400, 19, 25, 17, 175, 95, 8); return k; }],
  "sheet-cut": [S, "Výřez v plechu", () => { const k = kit(26); k.box("base", -13, -11, -1.500, 13, 11, 1.200); k.F("cut", "flat", k.disc([-5, 1, 1.200], k.X, k.Y, 4)); k.face("cut", "flat", [[3, -6, 1.200], [9, -6, 1.200], [9, 6, 1.200], [3, 6, 1.200]]); return k; }],
  "sheet-relief": [S, "Úleva v rohu ohybu", () => { const k = kit(); k.F("base", "right", "M4 44V4H26V18A4 4 0 0 1 26 26H44V44Z"); k.F("cut", "flat", "M22 22A5 5 0 1 0 32 22A5 5 0 1 0 22 22Z"); k.S("ref", 2, "M4 22H20M27 44V29", "4 2.500"); return k; }],
  "sheet-rib": [S, "Prolis (žebro v plechu)", () => { const k = kit(29); k.box("base", -13, -11, -2, 13, 11, 0.500); k.face("add", "top", [[-8, -2, 4], [8, -2, 4], [8, 2, 4], [-8, 2, 4]]); k.face("add", "left", [[-10, 4, 0.500], [10, 4, 0.500], [8, 2, 4], [-8, 2, 4]]); k.face("add", "right", [[10, 4, 0.500], [10, -4, 0.500], [8, -2, 4], [8, 2, 4]]); return k; }],
  "sheet-louvre": [S, "Žaluzie", () => { const k = kit(29); k.box("base", -13, -12, -2, 13, 12, 0.500); for (const x of [-8, 0, 8]) { k.face("base", "deep", [[x - 3, -7, 0.500], [x + 2.500, -7, 0.500], [x + 2.500, 7, 0.500], [x - 3, 7, 0.500]]); k.face("add", "top", [[x + 2.500, -7, 0.500], [x - 1.500, -7, 5], [x - 1.500, 7, 5], [x + 2.500, 7, 0.500]]); k.face("add", "left", [[x + 2.500, 7, 0.500], [x - 3, 7, 0.500], [x - 1.500, 7, 5]]); } return k; }],
  "sheet-dimple": [S, "Důlek", () => { const k = kit(27); k.box("base", -13, -13, -2, 13, 13, 0.500); k.F("add", "top", k.disc([0, 0, 0.500], k.X, k.Y, 8)); k.F("add", "right", k.disc([0, 0, -2.500], k.X, k.Y, 4.500)); return k; }],
  "sheet-bead": [S, "Lemovací drážka", () => { const k = kit(27); k.box("base", -13, -13, -2, 13, 13, 0.500); k.S("ink", 7.500, k.disc([0, 0, 1], k.X, k.Y, 8)); k.S("add", 4.800, k.disc([0, 0, 1], k.X, k.Y, 8)); return k; }],
  "sheet-lance": [S, "Prostřih s vyhnutím", () => { const k = kit(31); k.box("base", -13, -11, -2, 13, 11, 0.500); k.face("base", "deep", [[-6, -5, 0.500], [6, -5, 0.500], [6, 5, 0.500], [-6, 5, 0.500]]); k.face("add", "top", [[6, -5, 0.500], [-3, -5, 10], [-3, 5, 10], [6, 5, 0.500]]); return k; }],
  "sheet-bridge": [S, "Můstek", () => { const k = kit(30); k.box("base", -13, -11, -2, 13, 11, 0.500); k.face("base", "deep", [[-7, -4, 0.500], [7, -4, 0.500], [7, 4, 0.500], [-7, 4, 0.500]]); k.face("add", "top", [[-4, -4, 6], [4, -4, 6], [4, 4, 6], [-4, 4, 6]]); k.face("add", "top", [[-8, -4, 0.500], [-4, -4, 6], [-4, 4, 6], [-8, 4, 0.500]]); k.face("add", "right", [[8, -4, 0.500], [4, -4, 6], [4, 4, 6], [8, 4, 0.500]]); return k; }],
  "sheet-collar": [S, "Vytažené hrdlo", () => { const k = kit(31); k.box("base", -13, -13, -2, 13, 13, 0.500); k.cylZ("add", 0, 0, 0.500, 8, 7.500); k.holeZ("add", 0, 0, 8, 4.800, 6); return k; }],
  "sheet-cardguide": [S, "Vodítko karty", () => { const k = kit(30); k.box("base", -13, -11, -2, 13, 11, 0.500); k.box("add", -9, -8, 0.500, 9, -5, 5); k.box("ref", -8, -1, 0.500, 8, 0.500, 13); k.box("add", -9, 4, 0.500, 9, 7, 5); return k; }],
  "sheet-crossbreak": [S, "Křížové prolomení", () => { const k = kit(29); const c = [0, 0, 5], a = 13; k.face("base", "top", [[-a, -a, 0], [a, -a, 0], c]); k.face("add", "right", [[a, -a, 0], [a, a, 0], c]); k.face("add", "left", [[a, a, 0], [-a, a, 0], c]); k.face("base", "left", [[-a, a, 0], [-a, -a, 0], c]); return k; }],
  "sheet-unfold": [S, "Rozvin", () => { const k = kit(25); k.face("base", "top", [[-13, -10, 0], [13, -10, 0], [13, 10, 0], [-13, 10, 0]]); for (const x of [-6, 6]) iso(k, "cut", 2.200, [[x, -10, 0], [x, 10, 0]], { d: "4 2.500" }); k.V("ink", 2.600, [12, 38], [4, 45], 8); k.V("ink", 2.600, [36, 12], [44, 5], 8); return k; }],
  "sheet-dxf": [S, "Rozvin do DXF", () => { const k = kit(); flat(k); k.R("ref", "flat", 12, 29, 33, 16, 3); k.T("white", "DXF", 28.500, 33, 8, 2); return k; }],
  "sheet-svg": [S, "Rozvin do SVG", () => { const k = kit(); flat(k); k.R("add", "flat", 12, 29, 33, 16, 3); k.T("white", "SVG", 28.500, 33, 8, 2); return k; }],
  "sheet-table": [S, "Tabulka ohybů", () => { const k = kit(); table(k); k.S("ink", 6, "M5 39H12V19"); k.S("add", 3, "M5 39H12V19"); return k; }],
  // --- svařence ---
  "weld-member": [W, "Profil (nosník)", () => { const k = kit(27); const sec = [[-7, -9], [7, -9], [7, -6], [1.500, -6], [1.500, 6], [7, 6], [7, 9], [-7, 9], [-7, 6], [-1.500, 6], [-1.500, -6], [-7, -6]]; k.prism("add", sec, -12, 9, [[1, "right"], [3, "right"], [5, "right"], [6, "top"], [2, "top"]]); return k; }],
  "weld-frame": [W, "Rám z profilů", () => { const k = kit(27); const a = 13, t = 4; k.box("add", -a, -a, -2, a, -a + t, 2); k.box("add", -a, -a + t, -2, -a + t, a - t, 2); k.box("add", a - t, -a + t, -2, a, a - t, 2); k.box("add", -a, a - t, -2, a, a, 2); return k; }],
  "weld-plate": [W, "Plech do svařence", () => { const k = kit(30); k.box("base", -12, -12, -4, 12, 12, -1); k.box("add", -2, -12, -1, 1.500, 12, 15); return k; }],
  "weld-trim": [W, "Zakrácení profilů", () => { const k = kit(); k.poly("base", "left", [[3, 18], [22, 18], [30, 26], [3, 30]].map(([x, y], i) => (i === 2 ? [34, 30] : [x, y]))); k.poly("base", "right", [[34, 46], [46, 46], [46, 18], [22, 18], [34, 30]]); k.poly("cut", "top", [[22, 18], [46, 18], [46, 5], [34, 5]].slice(0, 2).concat([[46, 18]])); k.l2("cut", [17, 13], [40, 36], 3, { dash: "5 3" }); return k; }],
  "weld-cap": [W, "Koncovka profilu", () => { const k = kit(27); k.box("base", -6, -12, -6, 6, 5, 6); k.box("add", -7.500, 9.500, -7.500, 7.500, 12.500, 7.500); return k; }],
  "weld-gusset": [W, "Výztuha rohu", () => { const k = kit(28); k.box("base", -13, -4, -5, -7, 4, 18); k.box("base", -7, -4, -5, 13, 4, 0); k.face("add", "top", [[-7, -1, 13], [8, -1, 0], [8, 1.500, 0], [-7, 1.500, 13]]); k.face("add", "left", [[-7, 1.500, 0], [8, 1.500, 0], [-7, 1.500, 13]]); return k; }],
  "weld-bead": [W, "Koutový svar", () => { const k = kit(); k.R("base", "right", 3, 33, 42, 10); k.R("base", "left", 19, 4, 10, 29); k.F("weld", "flat", "M29 21C36 23 39 27 41 33H29Z"); k.F("weld", "flat", "M19 21C12 23 9 27 7 33H19Z"); return k; }],
  "weld-groove": [W, "Tupý svar (V)", () => { const k = kit(); k.poly("base", "right", [[3, 18], [14, 18], [21, 36], [3, 36]]); k.poly("base", "right", [[45, 18], [34, 18], [27, 36], [45, 36]]); k.F("weld", "flat", "M13 18C18 12 30 12 35 18L27 36H21Z"); return k; }],
  "weld-plug": [W, "Děrový svar", () => { const k = kit(); k.R("base", "right", 3, 28, 42, 10); k.poly("base", "left", [[3, 16], [16, 16], [16, 28], [3, 28]]); k.poly("base", "left", [[45, 16], [32, 16], [32, 28], [45, 28]]); k.F("weld", "flat", "M16 16C20 12 28 12 32 16V30H16Z"); return k; }],
  "weld-spot": [W, "Bodový svar", () => { const k = kit(); k.R("base", "right", 3, 24, 42, 6); k.R("base", "left", 3, 18, 42, 6); k.F("weld", "flat", "M15 24A9 5 0 1 0 33 24A9 5 0 1 0 15 24Z"); k.V("cut", 3, [24, 2], [24, 16], 9); k.V("cut", 3, [24, 46], [24, 32], 9); return k; }],
  "weld-symbol": [W, "Značka svaru", () => { const k = kit(); k.V("ink", 2.400, [15, 25], [4, 42], 8); k.L("ink", 2.400, [[15, 25], [45, 25]]); k.L("ink", 1.600, [[15, 30], [45, 30]], { d: "4 2.500" }); k.poly("weld", "flat", [[23, 25], [23, 10], [38, 25]]); k.T("ink", "5", 14, 11, 10, 2); return k; }],
  "weld-list": [W, "Kusovník řezů", () => { const k = kit(); table(k); k.poly("base", "right", [[4, 27], [17, 21], [17, 29], [4, 35]]); k.l2("cut", [8, 18], [15, 38], 2.400); return k; }],
  "weld-table": [W, "Tabulka svarů", () => { const k = kit(); table(k); k.poly("weld", "flat", [[5, 37], [5, 20], [18, 37]]); return k; }],
  // --- ozubení ---
  gear: [O, "Ozubené kolo", () => { const k = kit(); k.F("add", "flat", gearD(24, 24, 16, 12)); k.disk("base", "top", 24, 24, 6); return k; }],
  "gear-pair": [O, "Soukolí", () => { const k = kit(); k.F("add", "flat", gearD(17, 28, 12, 12)); k.disk("base", "top", 17, 28, 4); k.F("ref", "flat", gearD(36.500, 13.500, 7.500, 8, 0.300, 0.300)); k.disk("base", "top", 36.500, 13.500, 2.600); return k; }],
  gearTable: [O, "Tabulka ozubení", () => { const k = kit(); table(k); k.F("add", "flat", gearD(11.500, 29, 6.500, 8, 0.350)); return k; }],
  gears: [O, "Kola a ozubení", () => { const k = kit(); k.F("add", "flat", gearD(16, 17, 10, 10)); k.disk("base", "top", 16, 17, 3.500); k.F("base", "right", "M3 46V38L8 33H12L15 38H18L21 33H25L28 38H31L34 33H38L41 38H45V46Z"); return k; }],
};
function plane(txt, map, off) {
  return () => {
    const k = kit(off ? 28 : 26), a = 11, q = (o) => [[-a, -a], [a, -a], [a, a], [-a, a]].map(([x, y]) => map(x, y, o));
    const back = txt === "YZ" ? 1 : txt === "XZ" ? 1 : 0;
    if (off) { k.face("base", "right", q(back ? -7 : -8)); }
    const o = off ? 7 : 0;
    k.face("ref", "plane", q(o));
    if (off) k.V("cut", 2.600, k.P(...map(0, 0, -6)), k.P(...map(0, 0, 5)), 8);
    if (txt === "XY") { if (off) k.T("ref", txt, 24, 14, 9, 2.400); else k.T("ref", txt, 24, 20, 12, 2.800); }
    else if (txt === "XZ") k.T("ref", txt, off ? 14 : 24, off ? 24 : 21, off ? 9 : 12, off ? 2.400 : 2.800);
    else k.T("ref", txt, off ? 34 : 24, off ? 24 : 21, off ? 9 : 12, off ? 2.400 : 2.800);
    return k;
  };
}
function brush(k, x, y) { k.F("ink", "flat", `M${x - 9} ${y + 12}C${x - 6} ${y + 10} ${x - 6} ${y + 4} ${x - 1} ${y + 2}L${x + 5} ${y + 7}C${x + 4} ${y + 13} ${x - 4} ${y + 14} ${x - 9} ${y + 12}Z`); k.poly("wood", "flat", [[x - 1, y + 2], [x + 21, y - 21], [x + 27, y - 16], [x + 5, y + 7]]); }
function undoArc(k, x, y) { k.W("ref", 4, x, y, 12, -120, 170, 12); }
export function table(k) { k.R("paper", "flat", 3, 5, 42, 38, 2); k.N("ref", "flat", "M4 6H44V14H4Z"); k.S("ink", 1.500, "M3 14.500H45M20 14.500V43M20 24H45M20 33.500H45M33 14.500V43"); }
function flat(k) { k.poly("base", "top", [[12, 3], [36, 3], [36, 9], [44, 9], [44, 25], [36, 25], [36, 34], [12, 34], [12, 25], [4, 25], [4, 9], [12, 9]]); k.S("cut", 2, "M12 9V25M36 9V25", "3 2"); }
export { gearD, spring, sheetSurf, brush, undoArc };
