/** UI26-02, styl B: skica, 2D výkres, kóty, poznámky, hladiny, bloky a rozvržení. Tmavá čára = stávající geometrie, modrá = nová
 *  nebo referenční, zelená = výsledek, červená = odebrané. [skupina, funkce, kresba] */
import { kit } from "./b-kit.mjs";
import { mini, eye, lock } from "./b-asm.mjs";
import { table } from "./b-3d.mjs";
const D = "Kreslení 2D", E = "Úpravy 2D", C = "Vazby skici", K = "Kóty", N = "Poznámky a značky", H = "Hladiny a čáry", B = "Bloky a atributy", L = "Rozvržení a výřezy", S = "Uchopení a pomůcky skici", Q = "Dotazy a výběr 2D";
const mk = (fn) => () => { const k = kit(); fn(k); return k; };
const kn = (k, ...p) => p.forEach(([x, y]) => k.R("yel", "flat", x - 3.2, y - 3.2, 6.4, 6.4));
/** kóta: vynášecí čáry z bodů a, b do čáry posunuté o vektor o; text t */
function dim(k, a, b, o, t, col = "ref", h = 9) {
  const p = [a[0] + o[0], a[1] + o[1]], q = [b[0] + o[0], b[1] + o[1]], n = Math.hypot(...o), u = [o[0] / n, o[1] / n], e = 3;
  k.L(col, 1.6, [[a[0] + u[0] * 2.5, a[1] + u[1] * 2.5], [p[0] + u[0] * e, p[1] + u[1] * e]]); k.L(col, 1.6, [[b[0] + u[0] * 2.5, b[1] + u[1] * 2.5], [q[0] + u[0] * e, q[1] + u[1] * e]]);
  k.V(col, 2.2, p, q, 8, true);
  if (t) k.T(col, t, t.x ?? (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - h - 3, h, 2.2);
}
const zig = "M4 40L15 14L27 31L44 8";
const spl = "M4 38C12 2 24 4 26 24S38 46 44 12";
/** stejný tvar „součástka“ pro úpravy */
const part = (k, r, w, x, y, s = 1, dash) => k.L(r, w, [[0, 0], [14, 0], [14, 7], [7, 7], [7, 14], [0, 14]].map(([a, b]) => [x + a * s, y + b * s]), { c: 1, d: dash });
const fillPart = (k, r, sh, x, y, s = 1) => k.poly(r, sh, [[0, 0], [14, 0], [14, 7], [7, 7], [7, 14], [0, 14]].map(([a, b]) => [x + a * s, y + b * s]));
/** uchopení: geometrie + žlutý terč v bodě */
const snap = (geo, x, y, extra) => mk((k) => { geo(k); if (extra) extra(k); k.S("cut", 2.600, `M${x - 6.500} ${y - 6.500}H${x + 6.500}V${y + 6.500}H${x - 6.500}Z`); k.D(x, y, 2.600, "yel"); });
/** vazba: geometrie modře, značka vazby v červeném kruhu není – znak zeleně */
const G = 2.6;

export const B2D = {
  // --- kreslení ---
  line: [D, "Úsečka", mk((k) => { k.L("ref", 3.600, [[8, 40], [40, 8]]); k.D(8, 40, 4.500); k.D(40, 8, 4.500); })],
  polyline: [D, "Lomená čára", mk((k) => { k.S("ref", 3.400, "M5 40L14 14L30 34L43 9"); for (const p of [[5, 40], [14, 14], [30, 34], [43, 9]]) k.D(...p, 3.800); })],
  pline: [D, "Křivka (úseky a oblouky)", mk((k) => { k.S("ref", 3.400, "M5 41V22A10 10 0 0 1 25 22V30H43V9"); for (const p of [[5, 41], [5, 22], [25, 22], [25, 30], [43, 30], [43, 9]]) k.D(...p, 3.200); })],
  centerline: [D, "Osa", mk((k) => { k.C("ink", 2.200, 24, 24, 12); k.L("ref", 3, [[3, 45], [45, 3]], { d: "9 4 1 4" }); })],
  rect: [D, "Obdélník dvěma rohy", mk((k) => { k.S("ref", 3.400, "M6 11H42V37H6Z"); k.D(6, 37, 4.500); k.D(42, 11, 4.500); })],
  rectCenter: [D, "Obdélník ze středu", mk((k) => { k.S("ref", 3.400, "M6 11H42V37H6Z"); k.L("ref", 1.800, [[24, 24], [42, 11]], { d: "3 2.5" }); k.D(24, 24, 4.500); k.D(42, 11, 4.500); })],
  rect3: [D, "Natočený obdélník 3 body", mk((k) => { k.S("ref", 3.400, "M4 28L26 4L44 20L22 44Z"); k.D(4, 28, 4.200); k.D(26, 4, 4.200); k.D(44, 20, 4.200); })],
  circle: [D, "Kružnice – střed, poloměr", mk((k) => { k.C("ref", 3.400, 24, 24, 19); k.L("ref", 2, [[24, 24], [43, 24]], { d: "3 2.5" }); k.D(24, 24, 4); k.D(43, 24, 4); })],
  circle2: [D, "Kružnice 2 body průměru", mk((k) => { k.C("ref", 3.400, 24, 24, 18); k.L("ref", 2, [[6, 24], [42, 24]], { d: "3 2.5" }); k.D(6, 24, 4.500); k.D(42, 24, 4.500); })],
  circle3: [D, "Kružnice 3 body", mk((k) => { k.C("ref", 3.400, 24, 24, 18); k.D(8.500, 15, 4.500); k.D(39.500, 15, 4.500); k.D(24, 42, 4.500); })],
  circleTtr: [D, "Kružnice tečná, tečná, poloměr", mk((k) => { k.L("ink", 2.800, [[4, 43], [4, 3]]); k.L("ink", 2.800, [[4, 43], [45, 43]]); k.C("ref", 3.400, 21, 26, 15.200); k.D(5, 26, 3.600); k.D(21, 42, 3.600); k.T("ref", "R", 24, 20, 10, 2.200); })],
  arc: [D, "Oblouk 3 body", mk((k) => { k.A("ref", 3.600, 24, 34, 19, 180, 0); k.D(5, 34, 4.500); k.D(43, 34, 4.500); k.D(24, 15, 4.500); })],
  arcCenter: [D, "Oblouk ze středu", mk((k) => { k.A("ref", 3.600, 12, 38, 28, 0, 80); k.L("ref", 2, [[40, 38], [12, 38], [17, 11]], { d: "3 2.5" }); k.D(12, 38, 4.500); k.D(40, 38, 3.800); k.D(17, 10.500, 3.800); })],
  arcSce: [D, "Oblouk počátek, střed, konec", mk((k) => { k.A("ref", 3.600, 24, 33, 18, 180, 40); k.L("ref", 1.800, [[6, 33], [24, 33], [37.800, 21.500]], { d: "3 2.5" }); [["1", 6, 33], ["2", 24, 36], ["3", 38, 21]].forEach(([t, x, y]) => { k.disk("ref", "flat", x, y, 6); k.T("white", t, x, y - 3.500, 7, 1.800); }); })],
  arcTangent: [D, "Tečný oblouk", mk((k) => { k.L("ink", 3, [[4, 40], [22, 40]]); k.A("ref", 3.600, 22, 22, 18, -90, 40); k.D(22, 40, 4.500); k.D(35.800, 10.400, 4); })],
  polygon: [D, "Mnohoúhelník", mk((k) => { k.C("ref", 1.600, 24, 24, 19, "3 2.5"); k.S("ref", 3.400, "M24 5L40.500 14.500V33.500L24 43L7.500 33.500V14.500Z"); k.D(24, 24, 4); })],
  slot: [D, "Drážka", mk((k) => { k.S("ref", 3.400, "M14 14H34A10 10 0 0 1 34 34H14A10 10 0 0 1 14 14Z"); k.L("ref", 1.800, [[14, 24], [34, 24]], { d: "3 2.5" }); k.D(14, 24, 3.800); k.D(34, 24, 3.800); })],
  slotArc: [D, "Drážka obloukem", mk((k) => { k.S("ref", 3.400, "M4 31A21 21 0 0 1 44 31A6 6 0 0 1 33 35A10 10 0 0 0 15 35A6 6 0 0 1 4 31Z"); k.A("ref", 1.800, 24, 37, 15, 165, 15, "3 2.5"); k.D(9.500, 33, 3.200); k.D(38.500, 33, 3.200); k.D(24, 43, 3.200); })],
  ellipse: [D, "Elipsa ze středu", mk((k) => { k.C("ref", 3.400, 24, 24, 20, undefined, 12); k.S("ref", 1.800, "M24 24H44M24 24V12", "3 2.5"); k.D(24, 24, 4); k.D(44, 24, 3.600); k.D(24, 12, 3.600); })],
  ellipseAxis: [D, "Elipsa osou a koncem", mk((k) => { k.C("ref", 3.400, 24, 24, 19, undefined, 11); k.L("ref", 1.800, [[5, 24], [43, 24]], { d: "3 2.5" }); k.D(5, 24, 4.200); k.D(43, 24, 4.200); k.D(24, 35, 4.200); })],
  ellipseArc: [D, "Eliptický oblouk", mk((k) => { k.C("grey", 2, 24, 24, 20, "3 3", 12); k.A("ref", 3.800, 24, 24, 20, 200, 20, undefined, 12); k.D(5.200, 28, 4); k.D(42.800, 20, 4); })],
  spline: [D, "Spline", mk((k) => { k.S("ref", 3.600, spl); k.D(4, 38, 3.800); k.D(14.500, 11.500, 3.800); k.D(26, 24, 3.800); k.D(44, 12, 3.800); })],
  splineCv: [D, "Spline řídicími body", mk((k) => { k.S("ref", 3.600, "M4 40C12 0 30 48 44 9"); k.L("ink", 1.600, [[4, 40], [12, 5], [32, 43], [44, 9]], { d: "3 2.5" }); kn(k, [4, 40], [12, 5], [32, 43], [44, 9]); })],
  splinedit: [E, "Upravit spline", mk((k) => { k.S("ink", 3, "M3 34C10 6 22 10 25 26S34 40 38 34"); kn(k, [3, 34], [13, 13], [25, 26]); k.pen(29, 26, 0.950); })],
  xline: [D, "Nekonečná přímka", mk((k) => { k.V("ref", 3.200, [3, 45], [45, 3], 10, true); k.D(24, 24, 4.500); })],
  ray: [D, "Polopřímka", mk((k) => { k.V("ref", 3.200, [9, 39], [45, 3], 10); k.D(9, 39, 5); })],
  point: [D, "Bod", mk((k) => { k.S("ref", 2.800, "M24 5V15M24 33V43M5 24H15M33 24H43"); k.D(24, 24, 5.500); })],
  // --- vazby ---
  cHorizontal: [C, "Vodorovně", mk((k) => { k.L("grey", 2.400, [[6, 34], [42, 14]], { d: "4 3" }); k.L("ref", 4, [[4, 24], [44, 24]]); k.D(4, 24, 4); k.D(44, 24, 4); k.T("cut", "H", 24, 33, 11, 3); })],
  cVertical: [C, "Svisle", mk((k) => { k.L("grey", 2.400, [[10, 6], [28, 42]], { d: "4 3" }); k.L("ref", 4, [[20, 4], [20, 44]]); k.D(20, 4, 4); k.D(20, 44, 4); k.T("cut", "V", 36, 18, 12, 3); })],
  cCoincident: [C, "Totožnost bodů", mk((k) => { k.L("ref", 3.400, [[4, 42], [24, 24]]); k.L("ink", 3.400, [[24, 24], [44, 38]]); k.D(24, 24, 7, "cut"); })],
  cParallel: [C, "Rovnoběžně", mk((k) => { k.L("ref", 3.800, [[5, 36], [31, 5]]); k.L("ref", 3.800, [[17, 43], [43, 12]]); k.S("cut", 3, "M14 21L22 28M26 27L34 34"); })],
  cPerpendicular: [C, "Kolmo", mk((k) => { k.L("ref", 3.800, [[4, 40], [44, 40]]); k.L("ref", 3.800, [[16, 40], [16, 5]]); k.S("cut", 3, "M16 27H29V40"); })],
  cTangent: [C, "Tečně", mk((k) => { k.C("ref", 3.600, 22, 29, 14.500); k.L("ref", 3.600, [[4, 14.500], [45, 14.500]]); k.D(22, 14.500, 5, "cut"); })],
  cEqual: [C, "Stejná velikost", mk((k) => { k.L("ref", 3.800, [[6, 38], [18, 6]]); k.L("ref", 3.800, [[30, 42], [42, 10]]); k.S("cut", 3.400, "M18 21H30M18 28H30"); })],
  cFixed: [C, "Pevně", mk((k) => { k.L("ref", 3.600, [[4, 12], [24, 24], [44, 12]]); k.S("ink", 2.600, "M24 24V34M10 35H38M14 35L9 43M23 35L18 43M32 35L27 43"); k.D(24, 24, 5, "cut"); })],
  cConcentric: [C, "Soustředně", mk((k) => { k.C("ref", 3.400, 24, 24, 19); k.C("ref", 3.400, 24, 24, 10); k.D(24, 24, 4, "cut"); })],
  cMidpoint: [C, "Ve středu úsečky", mk((k) => { k.L("ref", 3.800, [[4, 32], [44, 32]]); k.S("cut", 2.600, "M13 27V37M16.500 27V37M31.500 27V37M35 27V37"); k.L("ink", 3, [[24, 32], [24, 7]]); k.D(24, 32, 5, "cut"); })],
  cPointOnCurve: [C, "Bod na křivce", mk((k) => { k.A("ref", 3.800, 24, 44, 28, 160, 20); k.D(24, 16, 6, "cut"); k.V("cut", 2, [32, 9], [40, 14], 6); k.V("cut", 2, [16, 9], [8, 14], 6); })],
  cSymmetric: [C, "Symetrie podle osy", mk((k) => { k.L("ink", 2.200, [[24, 3], [24, 45]], { d: "7 3 1.5 3" }); k.S("ref", 3.400, "M17 12L5 36H17M31 12L43 36H31"); k.D(17, 12, 3.800, "cut"); k.D(31, 12, 3.800, "cut"); })],
  cCollinear: [C, "Kolineárně", mk((k) => { k.L("grey", 1.800, [[3, 44], [45, 4]], { d: "3 3" }); k.L("ref", 4.400, [[5, 42], [19, 28.700]]); k.L("ref", 4.400, [[29, 19.200], [43, 6]]); k.D(19, 28.700, 3.600, "cut"); k.D(29, 19.200, 3.600, "cut"); })],
  // --- úpravy ---
  trim: [E, "Oříznout", mk((k) => { k.L("ink", 3, [[24, 4], [24, 44]]); k.L("ref", 3.600, [[4, 24], [24, 24]]); k.L("cut", 3.600, [[27, 24], [45, 24]], { d: "4 3.5" }); k.S("ink", 2.400, "M31 9L41 20M41 9L31 20"); k.C("ink", 2.200, 29.500, 7, 3); k.C("ink", 2.200, 42.500, 7, 3); })],
  extend: [E, "Prodloužit k hranici", mk((k) => { k.L("ink", 3.200, [[41, 5], [41, 43]]); k.L("ref", 3.600, [[4, 24], [17, 24]]); k.V("add", 3.600, [20, 24], [39.500, 24], 10); })],
  lengthen: [E, "Změnit délku", mk((k) => { k.L("ref", 3.800, [[5, 34], [25, 34]]); k.L("add", 3.800, [[28, 34], [44, 34]], { d: "4 3.5" }); k.D(5, 34, 3.600); k.V("ink", 2.200, [25, 20], [44, 20], 8, true); k.L("ink", 1.600, [[25, 14], [25, 28]]); k.T("ink", "+", 34, 5, 11, 2.400); })],
  break: [E, "Přerušit mezi dvěma body", mk((k) => { k.L("ref", 3.800, [[3, 30], [15, 30]]); k.L("ref", 3.800, [[33, 30], [45, 30]]); k.L("cut", 2.600, [[18, 30], [30, 30]], { d: "3 3" }); k.D(15, 30, 4.200, "cut"); k.D(33, 30, 4.200, "cut"); k.S("ink", 2.400, "M15 7V20M33 7V20"); })],
  splitPoint: [E, "Rozdělit v bodě", mk((k) => { k.L("ref", 3.800, [[4, 38], [22, 26]]); k.L("add", 3.800, [[26, 23], [44, 11]]); k.D(24, 24.500, 5, "cut"); k.L("ink", 2.200, [[17, 13], [31, 36]]); })],
  join: [E, "Spojit", mk((k) => { k.L("ref", 3.800, [[4, 36], [20, 26]]); k.L("ref", 3.800, [[28, 22], [44, 12]]); k.S("add", 6, "M19 26.700L29 21.400"); k.badge("plus", "add", 35, 36, 8.500); })],
  offset: [E, "Odsadit (ekvidistanta)", mk((k) => { k.S("ink", 3, "M4 44V20A14 14 0 0 1 18 6H44"); k.S("ref", 3.400, "M16 44V24A6 6 0 0 1 22 18H44"); k.V("ref", 2.200, [6, 33], [14.500, 33], 6, false); })],
  "s-fillet": [E, "Zaoblit roh", mk((k) => { k.S("ink", 3.200, "M8 44V26M26 8H44"); k.A("ref", 4, 26, 26, 18, 180, 90); k.S("cut", 2.200, "M8 22V8H22", "3 3"); k.T("ref", "R", 30, 23, 13, 3); })],
  "fillet-poly": [E, "Zaoblit všechny vrcholy", mk((k) => { k.S("ink", 3.200, "M14 6H34M42 14V34M34 42H14M6 34V14"); k.S("ref", 4, "M34 6A8 8 0 0 1 42 14M42 34A8 8 0 0 1 34 42M14 42A8 8 0 0 1 6 34M6 14A8 8 0 0 1 14 6"); k.T("ref", "R", 24, 17, 14, 3); })],
  "fillet-zero": [E, "Dotáhnout do rohu (R0)", mk((k) => { k.S("ink", 3.200, "M8 44V22M22 8H44"); k.S("add", 4, "M8 20V8H20"); k.T("ref", "R0", 29, 23, 12, 2.600); })],
  "s-chamfer": [E, "Srazit roh", mk((k) => { k.S("ink", 3.200, "M8 44V26M26 8H44"); k.L("ref", 4, [[8, 26], [26, 8]]); k.S("cut", 2.200, "M8 21V8H21", "3 3"); k.T("ref", "45°", 31, 25, 11, 2.400); })],
  "chamfer-poly": [E, "Zkosit všechny vrcholy", mk((k) => { k.S("ink", 3.200, "M15 6H33M42 15V33M33 42H15M6 33V15"); k.S("ref", 4, "M33 6L42 15M42 33L33 42M15 42L6 33M6 15L15 6"); k.T("ref", "45°", 24, 19, 10, 2.300); })],
  "s-mirror": [E, "Zrcadlit podle osy", mk((k) => { k.L("cut", 2.400, [[24, 3], [24, 45]], { d: "7 3 1.5 3" }); k.poly("base", "right", [[18, 8], [18, 40], [4, 40]]); k.poly("ref", "top", [[30, 8], [30, 40], [44, 40]]); })],
  move: [E, "Přesunout", mk((k) => { part(k, "grey", 2.200, 4, 24, 1.350, "3 2.5"); fillPart(k, "ref", "top", 24, 5, 1.350); k.V("cut", 3, [14, 28], [27, 15], 9); })],
  copy: [E, "Kopírovat", mk((k) => { fillPart(k, "base", "top", 4, 23, 1.450); fillPart(k, "add", "top", 23, 4, 1.450); k.badge("plus", "add", 38, 37, 8); })],
  rotate: [E, "Otočit", mk((k) => { part(k, "grey", 2.200, 21, 24, 1.350, "3 2.5"); k.poly("ref", "top", [[21, 22], [8, 8], [15, 2], [21, 9], [28, 3], [34, 10]].map(([x, y]) => [x - 2, y + 2])); k.W("cut", 3, 20, 25, 21, 0, 62, 9); k.D(20, 25, 4, "cut"); })],
  "s-scale": [E, "Změnit měřítko", mk((k) => { fillPart(k, "base", "top", 4, 29, 1.050); part(k, "ref", 3, 4, 5, 2.750); k.V("cut", 2.600, [21, 27], [36, 12], 8); k.D(4, 43.700, 3.600, "cut"); })],
  stretch: [E, "Protáhnout", mk((k) => { k.poly("base", "top", [[4, 16], [22, 16], [22, 34], [4, 34]]); k.poly("ref", "top", [[22, 16], [40, 16], [40, 34], [22, 34]]); k.S("add", 2, "M17 9H45V41H17Z", "4 3"); k.V("cut", 3, [27, 25], [45, 25], 9); })],
  align: [E, "Zarovnat objekt k objektu", mk((k) => { k.L("ink", 3.400, [[3, 43], [45, 25]]); k.poly("ref", "top", [[8, 33], [30, 23.500], [25, 12], [3, 21.500]]); k.poly("grey", "flat", [[30, 3], [45, 3], [45, 11], [30, 11]]); k.D(8, 33, 3.400, "cut"); k.D(30, 23.500, 3.400, "cut"); })],
  explode: [E, "Rozložit na úsečky", mk((k) => { k.S("ref", 3.400, "M15 8H33M40 15V33M33 40H15M8 33V15"); for (const [a, b] of [[[13, 13], [4, 4]], [[35, 13], [44, 4]], [[35, 35], [44, 44]], [[13, 35], [4, 44]]]) k.V("cut", 2.600, a, b, 7); })],
  pedit: [E, "Upravit křivku", mk((k) => { k.S("ink", 3, "M4 40L10 14L24 30"); kn(k, [4, 40], [10, 14], [24, 30]); k.pen(28, 28, 1); })],
  reverse: [E, "Obrátit směr", mk((k) => { k.V("grey", 3, [5, 14], [43, 14], 10); k.V("ref", 3.600, [43, 33], [5, 33], 11); })],
  divide: [E, "Rozdělit na N dílů", mk((k) => { k.L("ref", 3.800, [[4, 32], [44, 32]]); for (const x of [14, 24, 34]) { k.L("cut", 2.800, [[x, 25], [x, 39]]); } k.T("ink", "N=4", 24, 8, 11, 2.400); })],
  measureAlong: [E, "Rozměřit po délce", mk((k) => { k.S("ref", 3.600, "M4 36C14 20 30 44 44 26"); for (const [x, y] of [[13.500, 29.500], [25, 32], [36, 32]]) k.S("cut", 2.800, `M${x - 1} ${y - 6}L${x + 1} ${y + 6}`); k.V("ink", 2, [4, 12], [15, 12], 6, true); k.V("ink", 2, [15, 12], [26, 12], 6, true); k.T("ink", "L", 37, 5, 11, 2.400); })],
  patternRect: [E, "Obdélníkové pole", mk((k) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.R(i + j ? "ref" : "base", i + j ? "top" : "right", 4 + i * 15, 4 + j * 15, 10, 10); })],
  patternLinear: [E, "Lineární pole", mk((k) => { for (let i = 0; i < 3; i++) k.R(i ? "ref" : "base", i ? "top" : "right", 3 + i * 15.500, 12, 11, 15); k.V("cut", 2.800, [6, 38], [44, 38], 9); })],
  patternCircular: [E, "Kruhové pole", mk((k) => { k.C("grey", 1.800, 24, 24, 15.500, "3 3"); for (let i = 0; i < 6; i++) { const [x, y] = k.at(24, 24, 15.500, 90 + i * 60); k.disk(i ? "ref" : "base", i ? "top" : "right", x, y, 5.500); } k.D(24, 24, 3, "cut"); })],
  patternPath: [E, "Pole po dráze", mk((k) => { k.S("cut", 2.400, "M4 40C10 4 34 52 44 8", "4 3"); [[6, 32, 0], [17, 24, 1], [30, 29, 1], [41, 16, 1]].forEach(([x, y, n]) => k.R(n ? "ref" : "base", n ? "top" : "right", x - 4.500, y - 4.500, 9, 9)); })],
  construction: [E, "Pomocná geometrie", mk((k) => { k.C("ref", 2.600, 24, 24, 17, "5 4"); k.L("ink", 2.600, [[3, 45], [45, 3]], { d: "5 4" }); })],
  projectEdges: [E, "Promítnout hrany modelu", () => { const k = kit(17); k.blk("base", 9, -3, 6); const q = [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([x, y]) => [24 + x - y, 37 + (x + y) / 2]); k.poly("ref", "plane", [[24, 23.500], [48, 37], [24, 49], [0, 37]].map(([x, y]) => [x, Math.min(47, y)])); k.L("cut", 3, q.map(([x, y]) => [24 + (x - 24) * 0.800, 36 + (y - 37) * 0.800]), { c: 1 }); k.S("cut", 1.800, "M6 20V33M42 20V33", "2.5 2.5"); return k; }],
  matchprop: [E, "Přenést vlastnosti", mk((k) => { k.R("ref", "flat", 3, 29, 15, 15, 2); k.R("base", "top", 29, 29, 16, 15, 2); k.N("ref", "flat", "M30 30H37V43H30Z"); k.W("cut", 2.600, 22, 26, 14, 175, 20, 8, 11); k.poly("wood", "flat", [[36, 2], [42, 2], [42, 11], [36, 11]]); k.R("base", "right", 33.500, 11, 11, 5); k.F("ref", "flat", "M33.500 16H44.500V24L41 27L39 23L36.500 27L33.500 23Z"); })],
  draworder: [E, "Pořadí objektů", mk((k) => { k.R("base", "right", 20, 4, 24, 24); k.R("ref", "flat", 4, 20, 24, 24); k.V("cut", 2.600, [38, 33], [38, 45], 8); k.V("cut", 2.600, [12, 15], [12, 3], 8); })],
  "order-front": [E, "Dopředu", mk((k) => { k.R("base", "right", 4, 4, 24, 24); k.R("base", "right", 20, 20, 24, 24); k.R("ref", "flat", 11, 11, 26, 26); })],
  "order-back": [E, "Dozadu", mk((k) => { k.R("ref", "flat", 11, 11, 26, 26); k.R("base", "right", 4, 4, 20, 20); k.R("base", "right", 24, 24, 20, 20); })],
  "order-above": [E, "Nad vybrané objekty", mk((k) => { k.R("base", "right", 4, 22, 26, 22); k.R("ref", "flat", 18, 12, 26, 22); k.V("cut", 2.800, [10, 17], [10, 3], 9); })],
  "order-under": [E, "Pod vybrané objekty", mk((k) => { k.R("ref", "flat", 18, 4, 26, 22); k.R("base", "right", 4, 14, 26, 22); k.V("cut", 2.800, [38, 31], [38, 45], 9); })],
  overkill: [E, "Odstranit duplicity", mk((k) => { k.L("ink", 3.200, [[4, 34], [30, 8]]); k.L("cut", 2.800, [[10, 40], [36, 14]], { d: "4 3.5" }); k.badge("x", "cut", 37, 37, 9); })],
  // --- text ---
  "text-line": [N, "Jednořádkový text", mk((k) => { k.T("ref", "ABC", 23, 14, 17, 3.600); k.L("ink", 2, [[4, 38], [44, 38]]); })],
  "text-multi": [N, "Odstavcový text", mk((k) => { k.S("grey", 2, "M3 5H45V43H3Z", "4 3"); k.T("ref", "A", 13, 10, 13, 3); k.S("ink", 2.800, "M24 13H40M24 21H40M8 29H40M8 36H30"); })],
  "text-edit": [N, "Upravit text", mk((k) => { k.T("ref", "Ab", 15, 12, 20, 3.800); k.T("ref", "A", 13, 14, 20, 0.050); k.L("ink", 2, [[4, 42], [26, 42]]); k.pen(26, 34, 1.050); })],
  "text-style": [N, "Textový styl", mk((k) => { k.T("ink", "A", 13, 8, 20, 4.600); k.S("ref", 2, "M27 28L34 8L41 28M29.500 21H38.500"); k.S("cut", 2.400, "M4 38H44"); k.S("cut", 1.200, "M4 43H44"); })],
  // --- kóty ---
  dimension: [K, "Kóta (podle objektu)", mk((k) => { k.S("ink", 2.800, "M4 5H31V24H4Z"); dim(k, [4, 24], [31, 24], [0, 15], null); k.cur(33, 6, 1); })],
  dimAuto: [K, "Kóta automaticky", mk((k) => { k.S("ink", 2.800, "M4 5H31V24H4Z"); dim(k, [4, 24], [31, 24], [0, 15], null); k.T("ref", "A", 40, 8, 13, 3); })],
  "dim-linear": [K, "Lineární kóta", mk((k) => { k.S("ink", 2.800, "M5 22L15 6H43V22"); dim(k, [5, 22], [43, 22], [0, 18], "25"); })],
  "dim-h": [K, "Vodorovná kóta", mk((k) => { k.L("ink", 3.400, [[6, 20], [42, 5]]); dim(k, [6, 20], [42, 5], [0, 0.001], null); }), 1],
  "dim-v": [K, "Svislá kóta", mk(() => {})],
  "dim-aligned": [K, "Šikmá (zarovnaná) kóta", mk(() => {})],
  "dim-angle": [K, "Úhlová kóta", mk((k) => { k.L("ink", 3.400, [[45, 42], [5, 42], [30, 5]]); const [s] = k.A("ref", 2.400, 5, 42, 28, 9, 48); void s; k.H("ref", k.at(5, 42, 28, 1), k.at(5, 42, 28, 14), 9, 8); k.H("ref", k.at(5, 42, 28, 55.500), k.at(5, 42, 28, 42), 9, 8); k.T("ref", "56°", 40, 14, 9, 2.200); })],
  "dim-radius": [K, "Poloměr", mk((k) => { k.A("ink", 3.200, 8, 40, 32, -3, 93); k.V("ref", 2.600, [8, 40], [30.600, 17.400], 10); k.D(8, 40, 3); k.T("ref", "R8", 14, 15, 11, 2.600); })],
  "dim-jogged": [K, "Zalomená kóta velkého poloměru", mk((k) => { k.A("ink", 3.200, 6, 60, 52, 38, 88); k.L("ref", 2.400, [[6, 42], [19, 32], [17, 25], [22, 21]]); k.V("ref", 2.400, [17, 25], [34, 15.500], 9); k.T("ref", "R", 36, 32, 11, 2.600); })],
  "dim-diameter": [K, "Průměr", mk((k) => { k.C("ink", 3.200, 24, 24, 20); k.V("ref", 2.600, [9.900, 38.100], [38.100, 9.900], 9, true); k.T("ref", "Ø", 16, 10, 12, 2.600); })],
  "dim-arc": [K, "Délka oblouku", mk((k) => { k.A("ink", 3.200, 24, 44, 20, 160, 20); k.A("ref", 2.400, 24, 44, 31, 151, 29); k.H("ref", k.at(24, 44, 31, 160), k.at(24, 44, 31, 145), 8, 8); k.H("ref", k.at(24, 44, 31, 20), k.at(24, 44, 31, 35), 8, 8); k.A("ref", 1.800, 17, 7, 4, 150, 30); k.T("ref", "25", 30, 1, 8, 2); })],
  "dim-ordinate": [K, "Souřadnicová kóta", mk((k) => { k.S("ink", 2.800, "M16 5H43V29H16Z"); k.S("ref", 2, "M16 32V43M26 32V43M40 32V43"); k.S("ref", 2, "M13 29H9M13 5H9"); k.D(16, 29, 4, "cut"); k.T("ref", "0", 6, 25.500, 7, 1.800); k.T("ref", "9", 5, 2, 7, 1.800); k.C("ink", 2, 29, 17, 5); })],
  "dim-baseline": [K, "Kóty od základny", mk((k) => { k.S("ink", 2.800, "M5 5H43V13H5Z"); k.S("ref", 1.800, "M5 16V46M22 16V29M43 16V46"); k.V("ref", 2.200, [5, 25], [22, 25], 8, true); k.V("ref", 2.200, [5, 40], [43, 40], 8, true); })],
  "dim-continue": [K, "Řetězová kóta", mk((k) => { k.S("ink", 2.800, "M4 7H44V19H4Z"); k.S("ref", 1.800, "M4 22V41M17 22V41M31 22V41M44 22V41"); k.V("ref", 2, [4, 35], [17, 35], 6.500, true); k.V("ref", 2, [17, 35], [31, 35], 6.500, true); k.V("ref", 2, [31, 35], [44, 35], 6.500, true); })],
  "dim-toggle": [K, "Řídicí / referenční kóta", mk((k) => { dim(k, [5, 6], [43, 6], [0, 24], null); k.T("ref", "(25)", 24, 12, 11, 2.400); k.S("cut", 2, "M12 10A9 9 0 0 0 12 25M36 10A9 9 0 0 1 36 25"); })],
  "dim-value": [K, "Upravit hodnotu kóty", mk((k) => { dim(k, [4, 12], [44, 12], [0, 26], null); k.T("ref", "25", 17, 19, 10, 2.300); k.pen(26, 31, 0.950); })],
  "dim-style": [K, "Kótovací styly", mk((k) => { dim(k, [4, 4], [44, 4], [0, 14], null); k.disk("base", "right", 24, 34, 9); for (let i = 0; i < 8; i++) { const a = k.at(24, 34, 8.500, i * 45), b = k.at(24, 34, 12, i * 45); k.L("ink", 4, [a, b]); } k.disk("base", "right", 24, 34, 8.500); k.disk("paper", "flat", 24, 34, 3.500); })],
  "dim-current": [K, "Aktuální kótovací styl", mk((k) => { dim(k, [4, 4], [44, 4], [0, 14], null); k.badge("check", "add", 24, 34, 9.500); })],
  "anno-scale": [K, "Měřítko poznámek", mk((k) => { k.T("ref", "A", 10, 21, 11, 2.600); k.T("ref", "A", 33, 5, 26, 5); k.V("cut", 2.200, [6, 41], [44, 41], 8); })],
  // --- značky ---
  "center-mark": [N, "Značka středu", mk((k) => { k.C("ink", 3, 24, 24, 15); k.S("ref", 2.400, "M24 1V14M24 34V47M1 24H14M34 24H47M24 19V29M19 24H29"); })],
  "axis-between": [N, "Osa mezi dvěma úsečkami", mk((k) => { k.L("ink", 3.200, [[5, 9], [43, 9]]); k.L("ink", 3.200, [[5, 39], [43, 39]]); k.L("ref", 2.800, [[2, 24], [46, 24]], { d: "9 4 1 4" }); })],
  leader: [N, "Odkaz s textem", mk((k) => { k.V("ref", 2.600, [20, 14], [5, 40], 10); k.L("ref", 2.600, [[20, 14], [44, 14]]); k.S("ink", 2.600, "M25 7H42M25 21H42M25 28H36"); })],
  roughness: [N, "Drsnost povrchu", mk((k) => { k.L("ink", 3.200, [[4, 41], [44, 41]]); k.S("ref", 3.400, "M10 27L17 41L34 9H44M10 27H25"); k.T("ref", "3", 15, 8, 11, 2.400); })],
  "rough-basic": [N, "Drsnost – základní značka", mk((k) => { k.L("ink", 3.200, [[4, 41], [44, 41]]); k.S("ref", 3.400, "M12 27L19 41L37 7"); })],
  "rough-removal": [N, "Drsnost s úběrem materiálu", mk((k) => { k.L("ink", 3.200, [[4, 41], [44, 41]]); k.S("ref", 3.400, "M12 27L19 41L37 7M12 27H26.500"); })],
  "rough-noremoval": [N, "Drsnost bez úběru materiálu", mk((k) => { k.L("ink", 3.200, [[4, 41], [44, 41]]); k.S("ref", 3.400, "M12 27L19 41L37 7"); k.C("cut", 2.800, 19.500, 31, 4.200); })],
  gdt: [N, "Geometrická tolerance", mk((k) => { k.R("paper", "flat", 2, 8, 44, 17); k.S("ink", 1.800, "M18 8V25M34 8V25"); k.C("ref", 2.200, 10, 16.500, 4); k.S("ref", 1.800, "M10 10V23M3.500 16.500H16.500"); k.T("ink", "0,1", 26, 14, 5.200, 1.500); k.T("cut", "A", 40, 12, 9, 2.200); k.V("ink", 2.200, [10, 25], [10, 45], 8); })],
  datumFeature: [N, "Základna A, B, C", mk((k) => { k.L("ink", 3.200, [[4, 43], [44, 43]]); k.poly("ink", "flat", [[17, 42], [31, 42], [24, 32]]); k.L("ink", 2.200, [[24, 33], [24, 23]]); k.R("paper", "flat", 14, 3, 20, 20); k.T("cut", "A", 24, 7, 12, 3); })],
  detail: [N, "Detailní pohled", mk((k) => { k.S("ink", 2.600, "M3 40V30H9V24H15V40Z"); k.C("cut", 2.400, 11, 29, 8.500); k.L("cut", 1.800, [[18, 23], [24, 18]]); k.disk("paper", "flat", 33, 16, 13); k.S("ink", 3.600, "M22 22H30V12H40"); k.T("cut", "A", 35, 33, 11, 2.600); })],
  revcloud: [N, "Revizní obláček", mk((k) => { k.S("cut", 3, "M9 14A7 7 0 0 1 21 10A7 7 0 0 1 34 10A7 7 0 0 1 41 20A7 7 0 0 1 40 32A7 7 0 0 1 30 39A7 7 0 0 1 17 39A7 7 0 0 1 7 31A7 7 0 0 1 9 14Z"); k.S("ink", 2.600, "M17 20H31V29H17Z"); })],
  hatch: [N, "Šrafa", mk((k) => { k.S("ref", 2, "M5 20L20 5M5 32L32 5M5 43L43 5M16 43L43 16M28 43L43 28"); k.S("ink", 3, "M4 4H44V44H4Z"); })],
  hatchEdit: [N, "Upravit šrafu", mk((k) => { k.S("ref", 2, "M4 18L17 5M4 30L29 5M6 40L33 13M17 41L33 25"); k.S("ink", 2.800, "M3 4H34V42H3Z"); k.pen(26, 31, 1); })],
  hatchMore: [N, "Další vzory šraf", mk((k) => { k.S("ref", 1.800, "M4 13L13 4M4 21L21 4M13 21L21 13"); k.S("ref", 1.800, "M27 9H44M27 16H44M32 4V21M39 4V21"); k.S("ref", 1.800, "M4 32H21M4 38H21M10 27V32M16 32V38M10 38V44"); k.S("ink", 2.400, "M4 4H21V21H4ZM27 4H44V21H27ZM4 27H21V44H4Z"); for (const x of [30, 36, 42]) k.D(x, 36, 2, "ink"); })],
  hatchSolid: [N, "Plná výplň", mk((k) => { k.F("ref", "flat", "M4 12L24 4L44 12V36L24 44L4 36Z"); })],
  hatchUser: [N, "Uživatelská šrafa (rozteč, úhel)", mk((k) => { k.S("ref", 2.200, "M5 26L26 5M5 43L43 5M22 43L43 22"); k.S("ink", 3, "M4 4H44V44H4Z"); k.disk("paper", "flat", 34, 34, 10); k.T("cut", "45°", 34.500, 31, 6.200, 1.600); })],
  hatchGradient: [N, "Přechodová výplň", mk((k) => { [["ref", "right"], ["ref", "flat"], ["ref", "top"], ["ref", "plane"], ["paper", "flat"]].forEach(([r, s], i) => k.N(r, s, `M${4 + i * 8} 5H${12.400 + i * 8}V43H${4 + i * 8}Z`)); k.S("ink", 3, "M4 5H44V43H4Z"); })],
  hatchObjects: [N, "Šrafa výběrem objektů", mk((k) => { k.S("ref", 2, "M8 24L24 8M7 33L33 7M12 39L39 12M22 41L41 22"); k.C("ink", 3, 24, 24, 20); k.cur(26, 24, 1.050); })],
  ...Object.fromEntries(Object.entries({ j: ["Poloha", (k) => { k.C("ref", 3.200, 24, 20, 8); k.S("ref", 2.600, "M24 7V33M11 20H37"); }], r: ["Soustřednost / souosost", (k) => { k.C("ref", 3.200, 24, 20, 12); k.C("ref", 3.200, 24, 20, 5.500); }], i: ["Souměrnost", (k) => k.S("ref", 3.600, "M10 20H38M16 12H32M16 28H32")], f: ["Rovnoběžnost", (k) => k.S("ref", 3.800, "M15 32L25 8M25 32L35 8")], b: ["Kolmost", (k) => k.S("ref", 3.800, "M10 31H38M24 31V8")], a: ["Sklon", (k) => k.S("ref", 3.800, "M36 9L11 31H38")], g: ["Válcovitost", (k) => { k.C("ref", 3.200, 24, 20, 7.500); k.S("ref", 3.200, "M11 31L21 8M27 32L37 9"); }], c: ["Rovinnost", (k) => k.S("ref", 3.600, "M10 30L18 10H38L30 30Z")], e: ["Kruhovitost", (k) => k.C("ref", 3.800, 24, 20, 11)], u: ["Přímost", (k) => k.L("ref", 4.400, [[10, 20], [38, 20]])], d: ["Tvar plochy", (k) => k.S("ref", 3.600, "M10 28A14 15 0 0 1 38 28Z")], k: ["Tvar čáry", (k) => k.S("ref", 3.800, "M10 28A14 15 0 0 1 38 28")], h: ["Házení obvodové", (k) => k.V("ref", 3.600, [14, 32], [34, 8], 11)], t: ["Házení celkové", (k) => { k.S("ref", 3, "M10 32H30"); k.V("ref", 3, [10, 32], [23, 9], 9); k.V("ref", 3, [27, 32], [40, 9], 9); }] }).map(([c, [l, fn]]) => ["gdt-" + c, [N, l, mk((k) => { k.R("paper", "flat", 3, 3, 42, 34, 2); fn(k); k.V("ink", 2.400, [10, 38], [10, 47], 7); })]])),
  ...Object.fromEntries(Object.entries({ ANSI31: "M4 24L24 4M4 44L44 4M24 44L44 24", ANSI32: "M4 22L22 4M4 28L28 4M4 42L42 4M9 44L44 9M27 44L44 27M34 44L44 34", ANSI33: "M4 24L24 4M24 44L44 24", ANSI34: "M4 14L14 4M4 19L19 4M4 24L24 4M4 29L29 4M19 44L44 19M24 44L44 24M29 44L44 29M34 44L44 34", ANSI35: "M4 24L24 4M4 44L44 4M24 44L44 24", ANSI36: "M4 14L14 4M4 24L24 4M4 34L34 4M4 44L44 4M14 44L44 14M24 44L44 24M34 44L44 34", ANSI37: "M4 24L24 4M4 44L44 4M24 44L44 24M4 24L24 44M4 4L44 44M24 4L44 24", ANSI38: "M4 24L24 4M4 44L44 4M24 44L44 24", NET: "M4 14H44M4 24H44M4 34H44M14 4V44M24 4V44M34 4V44", LINE: "M4 12H44M4 20H44M4 28H44M4 36H44", DOTS: "", STEEL: "M4 20L20 4M4 26L26 4M4 40L40 4M4 44L44 6M22 44L44 22M28 44L44 28", BRICK: "M4 14H44M4 24H44M4 34H44M17 4V14M34 4V14M10 14V24M26 14V24M40 14V24M17 24V34M34 24V34M10 34V44M26 34V44M40 34V44", HONEY: "M4 13L11 9L18 13V21L11 25L4 21M18 13L25 9L32 13V21L25 25L18 21M32 13L39 9L44 12M32 21L39 25L44 22M11 25V33L18 37L25 33V25M25 33L32 37L39 33V25M18 37V44M32 37V44M11 33L4 37M39 33L44 36M11 4V9M25 4V9M39 4V9", GRATE: "M4 9H44M4 14H44M4 19H44M4 24H44M4 29H44M4 34H44M4 39H44M16 4V44M30 4V44", CROSS: "M9 14H19M14 9V19M29 14H39M34 9V19M19 24H29M24 19V29M9 34H19M14 29V39M29 34H39M34 29V39" }).map(([n, d]) => ["hatch-" + n, [N, `Vzor ${n}`, mk((k) => { if (d) k.S("ref", 2, d); if (n === "ANSI33") k.S("ref", 2, "M4 34L34 4M14 44L44 14", "4 3.5"); if (n === "ANSI35") k.S("ref", 2, "M4 34L34 4M14 44L44 14", "7 3 1 3"); if (n === "ANSI38") k.S("ref", 2, "M9 9L19 19M29 29L39 39M9 29L19 39M29 9L39 19"); if (n === "DOTS") for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.S("ref", 3, `M${10 + i * 9.300} ${10 + j * 9.300}v.1`); k.S("ink", 3, "M4 4H44V44H4Z"); })]])),
  // --- hladiny ---
  layers: [H, "Hladiny", () => { const k = kit(); lay(k); return k; }],
  layerCurrent: [H, "Aktuální hladina", () => { const k = kit(); lay(k); k.badge("check", "add", 38, 38, 8); return k; }],
  layerPick: [H, "Aktuální hladina podle objektu", () => { const k = kit(); lay(k); k.cur(28, 24, 1.150); return k; }],
  layerOff: [H, "Vypnout hladinu objektu", () => { const k = kit(); lay(k, 2); bulb(k, false); return k; }],
  layerFreeze: [H, "Zmrazit hladinu objektu", () => { const k = kit(); lay(k, 2); k.disk("paper", "flat", 36, 35, 11); k.S("ref", 2.600, "M36 26V44M28.200 30.500L43.800 39.500M43.800 30.500L28.200 39.500"); return k; }],
  layerLock: [H, "Zamknout hladinu objektu", () => { const k = kit(); lay(k, 2); lock(k, 36, 31, false, 0.950); return k; }],
  layerAllOn: [H, "Zapnout a rozmrazit vše", () => { const k = kit(); lay(k, 3); bulb(k, true); return k; }],
  layerAllUnlock: [H, "Odemknout všechny hladiny", () => { const k = kit(); lay(k, 3); lock(k, 36, 31, true, 0.950); return k; }],
  linetype: [H, "Typ čáry", mk((k) => { k.L("ink", 3, [[4, 9], [44, 9]]); k.L("ref", 3, [[4, 19], [44, 19]], { d: "7 5" }); k.L("ref", 3, [[4, 29], [44, 29]], { d: "9 4 1 4" }); k.L("ref", 3, [[4, 39], [44, 39]], { d: "0.5 5" }); })],
  linetypeScale: [H, "Měřítko typů čar", mk((k) => { k.L("ref", 3, [[4, 12], [44, 12]], { d: "4 4" }); k.L("ref", 3.400, [[4, 36], [44, 36]], { d: "11 8" }); k.V("cut", 2.800, [24, 17], [24, 31], 9); })],
  lineweight: [H, "Zobrazit tloušťky čar", mk((k) => { [[8, 1.500], [18, 3.500], [30, 6], [42, 9]].forEach(([y, w]) => k.L("ink", w, [[6, y - 0.500], [42, y - 0.500]])); })],
  // --- bloky ---
  blockNew: [B, "Vytvořit blok", () => { const k = kit(); block(k, "base", 2, 5); k.badge("plus", "add", 37, 36, 9); return k; }],
  blockInsert: [B, "Vložit blok", () => { const k = kit(); block(k, "ref", 8, 17); k.arrow("add", [40, 2], [40, 24], 5, 13, 9); return k; }],
  blockManager: [B, "Správce bloků", mk((k) => { table(k); k.S("ref", 2, "M6 18H16V22H11V27H6Z"); k.C("cut", 2, 11, 37, 3.500); })],
  blockEdit: [B, "Upravit blok", () => { const k = kit(); block(k, "ref", 2, 11); k.pen(27, 27, 1.050); return k; }],
  blockClose: [B, "Zavřít editor bloku", () => { const k = kit(); block(k, "ref", 2, 5); k.badge("check", "add", 37, 36, 9); return k; }],
  blockSave: [B, "Uložit blok jako soubor", () => { const k = kit(); block(k, "ref", 1, 2, 0.750); floppy(k, 21, 21, 25); return k; }],
  attDef: [B, "Definovat atribut", mk((k) => { k.poly("yel", "flat", [[3, 24], [14, 10], [45, 10], [45, 38], [14, 38]]); k.disk("paper", "flat", 13, 24, 3); k.T("ink", "A", 26, 17, 14, 3); k.T("ink", "_", 38, 17, 14, 2.600); })],
  attEdit: [B, "Upravit atributy", mk((k) => { k.poly("yel", "flat", [[2, 22], [11, 10], [36, 10], [36, 34], [11, 34]]); k.disk("paper", "flat", 10, 22, 2.600); k.T("ink", "A", 22, 15, 13, 3); k.pen(28, 34, 1); })],
  attCsv: [B, "Atributy do CSV", mk((k) => { k.sheet(9, 2, 30, 40, 8); k.S("ink", 2, "M14 14H32M14 20H32"); k.R("add", "flat", 4, 25, 40, 17, 3); k.T("white", "CSV", 24, 29, 9, 2.200); })],
  attBom: [B, "Kusovník z atributů", mk((k) => { table(k); k.poly("yel", "flat", [[4, 23], [9, 18], [18, 18], [18, 28], [9, 28]]); k.T("ink", "2×", 11, 34, 6.500, 1.500); })],
  purge: [B, "Vyčistit nepoužité", mk((k) => { broom(k); })],
  purgeBlocks: [B, "Vyčistit bloky", () => { const k = kit(); block(k, "ref", 1, 3, 0.700); broom(k, 1); return k; }],
  purgeLayers: [B, "Vyčistit hladiny", () => { const k = kit(); lay(k, 2, 0.620); broom(k, 1); return k; }],
  purgeLinetypes: [B, "Vyčistit typy čar", mk((k) => { k.L("ref", 2.600, [[3, 6], [27, 6]], { d: "6 4" }); k.L("ref", 2.600, [[3, 14], [22, 14]], { d: "7 3.5 1 3.5" }); broom(k, 1); })],
  purgeStyles: [B, "Vyčistit textové styly", mk((k) => { k.T("ref", "A", 12, 3, 18, 4); broom(k, 1); })],
  // --- rozvržení ---
  drawing: [L, "Výkres", mk((k) => { page(k); k.S("ref", 2.600, "M10 16H18V23H27V31H10Z"); k.S("ref", 2.200, "M33 16H40V23H33Z"); k.R("cut", "flat", 30, 31, 13, 8); })],
  drawingNew: [L, "Nový výkres z modelu", () => { const k = kit(); page(k); mini(k, "ref", 17, 30, 6.500); k.badge("plus", "add"); return k; }],
  drawingAttach: [L, "Připojit výkresy dílů k sestavě", mk((k) => { k.sheet(2, 3, 24, 30, 7); k.S("ref", 2.200, "M7 15H15V21H20V27H7Z"); k.sheet(22, 15, 24, 30, 7); k.R("add", "flat", 27, 28, 13, 9, 1); k.S("cut", 3, "M9 39V44H27M14 44H18"); k.V("cut", 3, [9, 45], [9, 36], 8); })],
  draftSource: [L, "Zdrojový model 2D listu (revize)", mk((k) => { k.sheet(20, 13, 25, 32, 8); k.S("ref", 2.200, "M25 24H33V30H39V38H25Z"); k.V("cut", 3, [18, 38], [18, 26], 8, true); const m = kit(17, 1.1, 13); m.box("base", -6, -6, -4, 6, 6, 6); k.out.push(...m.out); })],
  drawingCheck: [L, "Náhled sestavy jen pro kontrolu", mk((k) => { k.sheet(4, 2, 32, 43, 9); k.S("ink", 2, "M9 13H22M9 19H30"); k.S("ref", 2.400, "M9 25H20V33H9Z"); k.disk("ref", "plane", 31, 31, 9.500); k.C("ink", 2.800, 31, 31, 9.500); k.S("ink", 4.600, "M38 38L45 45"); k.S("cut", 3.400, "M31 25.500V32M31 36.200V36.400"); })],
  drawingOpen: [L, "Otevřít výkres", mk((k) => { k.F("yel", "right", "M3 42V8H18L22 13H40V42Z"); k.F("paper", "top", "M10 18H38V36H10Z"); k.S("ref", 2.200, "M14 22H21V27H28V32H14Z"); k.F("yel", "flat", "M3 42L10 25H46L39 42Z"); })],
  layoutNew: [L, "Nové rozvržení s rámečkem a razítkem", mk((k) => { page(k); k.S("ink", 1.600, "M7 13H41V39H7Z"); k.R("cut", "flat", 25, 30, 16, 9); k.badge("plus", "add", 12, 12, 8.500); })],
  layoutPlain: [L, "Rozvržení bez rámečku", mk((k) => { page(k); k.badge("plus", "add", 24, 25, 8.500); })],
  layoutCopy: [L, "Kopie rozvržení", mk((k) => { k.R("paper", "right", 3, 4, 32, 25, 1); k.R("paper", "flat", 13, 16, 32, 27, 1); k.S("ink", 1.600, "M17 20H41V39H17Z"); k.R("cut", "flat", 29, 32, 12, 7); })],
  pageSetup: [L, "Vzhled stránky", mk((k) => { k.sheet(5, 3, 28, 38, 8); k.V("cut", 2.200, [5, 45.500], [33, 45.500], 6, true); k.disk("base", "right", 35, 30, 7.500); for (let i = 0; i < 8; i++) k.L("ink", 4, [k.at(35, 30, 8, i * 45), k.at(35, 30, 10.500, i * 45)]); k.disk("base", "right", 35, 30, 7.500); k.disk("paper", "flat", 35, 30, 3); })],
  viewport: [L, "Výřez listu", mk((k) => { page(k); k.R("ref", "plane", 10, 14, 26, 20); k.S("cut", 2.200, "M10 14H36V34H10Z"); k.D(10, 34, 3.600, "cut"); k.D(36, 14, 3.600, "cut"); })],
  viewportFit: [L, "Výřez na celou plochu", mk((k) => { page(k); k.R("ref", "plane", 7, 13, 34, 26); k.S("cut", 2.200, "M13 20V26V19H13M12 18L19 25M36 34L29 27M12 24V18H18M36 28V34H30"); })],
  viewport2v: [L, "Dva výřezy vedle sebe", vps([[6, 12, 17, 28], [25, 12, 17, 28]])],
  viewport2h: [L, "Dva výřezy nad sebou", vps([[6, 12, 36, 13], [6, 27, 36, 13]])],
  viewport3: [L, "Tři výřezy", vps([[6, 12, 17, 28], [25, 12, 17, 13], [25, 27, 17, 13]])],
  viewport4: [L, "Čtyři výřezy", vps([[6, 12, 17, 13], [25, 12, 17, 13], [6, 27, 17, 13], [25, 27, 17, 13]])],
  viewportPoly: [L, "Mnohoúhelníkový výřez", mk((k) => { page(k); k.poly("ref", "plane", [[9, 20], [22, 13], [39, 18], [35, 37], [13, 36]]); for (const p of [[9, 20], [22, 13], [39, 18], [35, 37], [13, 36]]) k.D(...p, 2.800, "cut"); })],
  viewportObj: [L, "Výřez z objektu", mk((k) => { page(k); k.disk("ref", "plane", 22, 26, 12); k.cur(26, 26, 0.950); })],
  viewportScale: [L, "Měřítko výřezu", mk((k) => { k.R("ref", "plane", 4, 6, 40, 36); k.S("cut", 2.200, "M4 6H44V42H4Z"); k.T("ink", "1:2", 24, 18, 12, 3); })],
  viewportLock: [L, "Zamknout výřez", () => { const k = kit(); k.R("ref", "plane", 3, 4, 34, 28); k.S("cut", 2.200, "M3 4H37V32H3Z"); lock(k, 33, 30, false, 1.050); return k; }],
  viewportLayers: [L, "Hladiny výřezu", () => { const k = kit(); k.R("ref", "plane", 3, 3, 42, 42); k.S("cut", 2.200, "M3 3H45V45H3Z"); lay(k, 3, 0.720, 7, 8); return k; }],
  modelSpace: [L, "Modelový prostor", () => { const k = kit(27); k.blk("ref", 9, -5, 6); k.S("ink", 2.400, "M3 12V3H12M36 3H45V12"); return k; }],
  paperSpace: [L, "Papírový prostor", mk((k) => { page(k); k.S("ref", 2.200, "M8 15H24V27H8Z", "4 3"); k.T("ink", "A3", 33, 21, 10, 2.200); })],
  plot: [L, "Tisk", mk((k) => { k.F("paper", "top", "M12 18V3H36V18Z"); k.R("base", "right", 4, 17, 40, 18, 3); k.F("paper", "top", "M11 29H37V45H11Z"); k.S("ref", 2, "M16 34H32M16 39H27"); k.D(38, 23, 2, "add"); })],
  plotPdf: [L, "PDF všech rozvržení", mk((k) => { k.R("paper", "right", 12, 2, 28, 32); k.sheet(5, 7, 28, 36, 8); k.R("cut", "flat", 12, 26, 34, 16, 3); k.T("white", "PDF", 29, 29.500, 9, 2.200); })],
  exportPng: [L, "Obrázek PNG", mk((k) => { k.R("ref", "top", 4, 4, 40, 28, 2); k.D(14, 12, 4, "yel"); k.poly("add", "flat", [[4, 32], [18, 17], [27, 26], [33, 20], [44, 32]]); k.R("ref", "flat", 7, 29, 34, 16, 3); k.T("white", "PNG", 24, 32.500, 9, 2.200); })],
  exportSvg: [L, "Vektor SVG", mk((k) => { k.sheet(9, 2, 30, 40, 8); k.S("cut", 2.400, "M14 22C18 8 28 28 33 14"); kn(k, [14, 22], [33, 15]); k.R("add", "flat", 5, 28, 38, 16, 3); k.T("white", "SVG", 24, 31.500, 9, 2.200); })],
  // --- dotazy ---
  dist: [Q, "Vzdálenost dvou bodů", mk((k) => { k.D(6, 38, 4.500, "cut"); k.D(42, 10, 4.500, "cut"); k.L("ref", 2.400, [[9, 35.700], [39, 12.300]], { d: "4 3" }); k.T("ref", "?", 15, 6, 14, 3); k.T("ink", "MM", 35, 34, 8, 2); })],
  area: [Q, "Plocha", mk((k) => { k.F("ref", "plane", "M5 12L26 4L44 16L38 42L10 38Z"); k.S("ref", 3, "M5 12L26 4L44 16L38 42L10 38Z"); k.T("ink", "M2", 24, 17, 13, 3); })],
  pointId: [Q, "Souřadnice bodu", mk((k) => { k.S("ref", 2, "M3 22H15M15 3V22", "3 2.5"); k.S("ref", 2.600, "M8 22H22M15 15V29"); k.D(15, 22, 4, "cut"); k.T("cut", "X", 32, 6, 10, 2.400); k.T("add", "Y", 32, 20, 10, 2.400); k.S("ink", 2, "M20 37H44M20 43H38"); })],
  listing: [Q, "Výpis vlastností objektu", mk((k) => { k.R("paper", "flat", 5, 3, 38, 42, 3); k.C("ref", 2.600, 14, 13, 4.500); k.S("ink", 2.600, "M23 13H38M11 24H38M11 31H38M11 38H28"); })],
  // --- uchopení ---
  magnet: [S, "Uchopení", mk((k) => { k.S("ink", 13, "M12 10V24A12 12 0 0 0 36 24V10"); k.S("cut", 10, "M12 12V24A12 12 0 0 0 36 24V12"); k.R("base", "top", 7, 4, 10, 10); k.R("base", "top", 31, 4, 10, 10); })],
  "snap-end": [S, "Uchopit koncový bod", snap((k) => k.L("ref", 3.400, [[4, 40], [36, 13]]), 36, 13)],
  "snap-mid": [S, "Uchopit střed úsečky", snap((k) => { k.L("ref", 3.400, [[4, 38], [44, 10]]); k.D(4, 38, 3); k.D(44, 10, 3); }, 24, 24)],
  "snap-center": [S, "Uchopit střed křivky", snap((k) => k.C("ref", 3.400, 24, 24, 19), 24, 24)],
  "snap-quad": [S, "Uchopit kvadrant", snap((k) => { k.C("ref", 3.400, 24, 28, 16); k.S("grey", 1.600, "M24 12V44M8 28H40", "3 2.5"); }, 24, 12)],
  "snap-int": [S, "Uchopit průsečík", snap((k) => { k.L("ref", 3.400, [[4, 38], [44, 10]]); k.L("ink", 3.400, [[10, 6], [38, 42]]); }, 24, 24)],
  "snap-near": [S, "Uchopit kdekoli na křivce", snap((k) => k.S("ref", 3.400, "M3 34C14 6 28 46 45 14"), 13, 23.500, (k) => k.cur(27, 22, 1.150))],
  "snap-perp": [S, "Uchopit kolmo", snap((k) => { k.L("ref", 3.400, [[4, 40], [44, 40]]); k.L("ink", 2.800, [[24, 40], [24, 4]]); k.S("ink", 2, "M24 28H35V40"); }, 24, 39)],
  "snap-tan": [S, "Uchopit tečně", snap((k) => { k.C("ref", 3.400, 20, 30, 14); k.L("ink", 2.800, [[3, 16], [45, 16]]); }, 20, 16)],
  "snap-origin": [S, "Uchopit počátek", snap((k) => { k.V("ref", 2.800, [12, 36], [12, 4], 8); k.V("ref", 2.800, [12, 36], [45, 36], 8); k.T("ref", "0", 27, 17, 11, 2.400); }, 12, 36)],
  "snap-infer": [S, "Zarovnání (vodítka)", mk((k) => { k.D(10, 38, 4); k.D(38, 38, 4); k.D(38, 10, 4.500, "cut"); k.S("add", 2.400, "M10 32V3M38 32V16M4 10H32M16 38H32", "4 3"); })],
  "snap-auto": [S, "Automatické vazby", mk((k) => { k.L("ref", 3.600, [[5, 42], [5, 14]]); k.L("ref", 3.600, [[5, 42], [30, 42]]); k.S("cut", 2.800, "M5 32H15V42"); k.T("add", "A", 34, 7, 18, 4); k.W("add", 2.400, 34, 17, 14, 215, -20, 7); })],
  "snap-grid": [S, "Přichytit k mřížce", mk((k) => { k.S("grey", 1.800, "M4 10H44M4 24H44M4 38H44M10 4V44M24 4V44M38 4V44"); k.D(24, 24, 5.500, "cut"); k.cur(27, 26, 1.050); })],
  // --- soubory skici ---
  dxfOut: [S, "Export skici do DXF", mk((k) => { fmt(k, "DXF", "ref"); k.arrow("add", [30, 13], [47, 13], 5, 13, 8); })],
  dxfIn: [S, "Import DXF", mk((k) => { fmt(k, "DXF", "ref"); k.arrow("add", [1, 13], [21, 13], 5, 13, 8); })],
  coordList: [S, "Body ze seznamu souřadnic", mk((k) => { k.R("paper", "flat", 2, 3, 27, 42, 2); k.T("cut", "X", 9, 8, 6, 1.600); k.T("add", "Y", 21, 8, 6, 1.600); k.S("ink", 2, "M6 20H13M18 20H25M6 28H13M18 28H25M6 36H13M18 36H25"); k.S("ref", 2.200, "M34 40L38 24L44 9"); k.D(34, 40, 3); k.D(38, 24, 3); k.D(43.500, 9, 3); })],
  underlay: [S, "Podklad pod skicou", mk((k) => { k.R("paper", "right", 5, 5, 39, 30, 1); k.poly("base", "top", [[5, 35], [18, 16], [28, 28], [33, 22], [44, 35]]); k.S("ref", 3, "M6 43L19 24L29 36L43 20"); k.D(6, 43, 3); k.D(19, 24, 3); k.D(29, 36, 3); k.D(43, 20, 3); })],
  finish: [S, "Dokončit skicu", mk((k) => { k.poly("ref", "plane", [[2, 24], [22, 13], [42, 24], [22, 35]]); k.L("ref", 2.800, [[13, 24], [22, 19], [31, 24], [22, 29]], { c: 1 }); k.badge("check", "add", 35, 35, 11); })],
};
// délkové kóty: stejná šikmá hrana, pokaždé jiná kóta – rozdíl je hned vidět
{
  const edge = (k) => { k.poly("base", "right", [[8, 31], [36, 10], [36, 31]]); k.L("ink", 3.600, [[8, 31], [36, 10]]); };
  B2D["dim-h"][2] = mk((k) => { edge(k); k.S("ref", 1.800, "M8 34V46M36 34V46"); k.V("ref", 2.400, [8, 42], [36, 42], 9, true); });
  B2D["dim-v"][2] = mk((k) => { edge(k); k.S("ref", 1.800, "M39 10H47M39 31H47"); k.V("ref", 2.400, [43, 10], [43, 31], 8, true); });
  B2D["dim-aligned"][2] = mk((k) => { edge(k); const n = [-0.6, -0.8], o = (p, d) => [p[0] + n[0] * d, p[1] + n[1] * d], a = [8, 31], b = [36, 10]; k.L("ref", 1.800, [o(a, 3), o(a, 13)]); k.L("ref", 1.800, [o(b, 3), o(b, 13)]); k.V("ref", 2.400, o(a, 9.500), o(b, 9.500), 9, true); });
  B2D["dim-h"].length = 3;
}
function lay(k, n = 3, s = 1, x = 2, y = 3) { const cols = [["base", "right"], ["add", "flat"], ["ref", "flat"]]; for (let i = n - 1; i >= 0; i--) { const o = i * 9 * s, Y = y + o; k.poly(...cols[2 - i], [[x + 20 * s, Y], [x + 40 * s, Y + 10 * s], [x + 20 * s, Y + 20 * s], [x, Y + 10 * s]]); } }
function bulb(k, on) { k.F(on ? "yel" : "base", on ? "flat" : "right", "M30 41V37A9.500 9.500 0 1 1 42 37V41Z"); k.R("ink", "flat", 31.500, 42, 9, 3.500); if (on) k.S("yel", 2.600, "M24 20L22 18M36 17V14M47 21L48 20"); else k.S("cut", 3.400, "M27 45L45 20"); }
function block(k, role, x, y, s = 1) { const q = (a, b) => [x + a * s, y + b * s]; k.poly(role, role === "base" ? "top" : "plane", [q(0, 0), q(32, 0), q(32, 27), q(0, 27)]); k.L("ref", 2.600 * s, [q(6, 6), q(18, 6), q(18, 13), q(12, 13), q(12, 21), q(6, 21)], { c: 1 }); const c = q(24, 18); k.C("ref", 2.600 * s, c[0], c[1], 4 * s); const o = q(0, 27); k.D(o[0] + 1, o[1], 3.400 * s, "cut"); }
export function floppy(k, x = 4, y = 4, s = 40) { const u = s / 40, p = (a) => (a * u).toFixed(1); k.F("ref", "flat", `M${x} ${y}h${p(32)}l${p(8)} ${p(8)}v${p(32)}h${p(-40)}Z`.replace(/h([\d.-]+)l/, "h$1l")); k.R("base", "top", x + 9 * u, y, 20 * u, 13 * u); k.R("ink", "flat", x + 21 * u, y + 2.500 * u, 5 * u, 8 * u); k.R("paper", "flat", x + 7 * u, y + 20 * u, 26 * u, 20 * u); if (s > 30) k.S("ink", 2, `M${x + 12 * u} ${y + 26 * u}h${p(16)}M${x + 12 * u} ${y + 32 * u}h${p(16)}`); }
function broom(k, small) { if (!small) { k.R("base", "right", 4, 6, 9, 9, 1); k.C("ref", 2.400, 25, 9, 4.500); k.poly("yel", "flat", [[4, 31], [12, 31], [8, 23]]); } k.L("ink", 6, [[45, 5], [31, 24]]); k.poly("wood", "flat", [[45, 3], [47, 6], [34, 26], [30, 23]]); k.poly("cut", "flat", [[26, 21], [37, 28.500], [31, 44], [27, 41], [24, 43], [21, 39], [17, 40], [15, 35]]); k.S("ink", 1.500, "M27 30L24 39M31 32L28 41M23 28L18 36"); }
export function page(k) { k.F("paper", "top", "M3 9H37L45 17V43H3Z"); k.F("paper", "right", "M37 9V17H45Z"); }
function vps(l) { return mk((k) => { page(k); for (const [x, y, w, h] of l) { k.R("ref", "plane", x, y, w, h); k.S("cut", 2, `M${x} ${y}H${x + w}V${y + h}H${x}Z`); } }); }
export function fmt(k, t, role = "ref") { k.sheet(9, 2, 30, 40, 8); k.R(role, "flat", 4, 23, 40, 19, 3); k.T("white", t, 24, 27, t.length > 3 ? 9 : 11, t.length > 3 ? 2.200 : 2.600); }
void eye;
