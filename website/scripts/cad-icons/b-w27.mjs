/** TV27, styl B: tvary s N hranami, klín, prstenec a práce s hotovými tělesy. [skupina, funkce, kresba] */
import { kit } from "./b-kit.mjs";
const T = "Tvorba těles";
/** n-boký hranol / jehlan: podstava r0 v z0, horní r1 v z1, natočení a0 [°]; kreslí se jen stěny otočené k oku */
const ngon = (k, role, n, r0, r1, z0, z1, a0, x = 0, y = 0) => {
  const at = (i, r, z) => { const a = ((a0 + (360 * i) / n) * Math.PI) / 180; return [x + r * Math.cos(a), y + r * Math.sin(a), z]; };
  const list = [];
  for (let i = 0; i < n; i++) {
    const m = ((a0 + (360 * (i + 0.5)) / n) * Math.PI) / 180;
    const see = Math.cos(m) + Math.sin(m); // oko je ve směru +X +Y
    if (see > 0.05) list.push([see, i, Math.cos(m) - Math.sin(m)]);
  }
  for (const [, i, side] of list.sort((a, b) => a[0] - b[0])) k.face(role, side > 0.35 ? "right" : side < -0.35 ? "top" : "left", r1 > 0 ? [at(i, r0, z0), at(i + 1, r0, z0), at(i + 1, r1, z1), at(i, r1, z1)] : [at(i, r0, z0), at(i + 1, r0, z0), at(0, 0, z1)]);
  if (r1 > 0) k.face(role, "top", Array.from({ length: n }, (_, i) => at(i, r1, z1)));
};
export const BW27 = {
  "prim-prism": [T, "Hranol s N hranami", () => { const k = kit(33); ngon(k, "add", 6, 14.5, 14.5, 0, 15, 15); return k; }],
  "prim-pyramid": [T, "Jehlan s N hranami", () => { const k = kit(35); ngon(k, "add", 4, 15.5, 0, 0, 28, 45); return k; }],
  "prim-wedge": [T, "Klín", () => { const k = kit(29); const [a, b, h] = [12, 11, 19]; k.face("add", "left", [[-a, b, -5], [a, b, -5], [-a, b, h - 5]]); k.face("add", "curve", [[a, b, -5], [a, -b, -5], [-a, -b, h - 5], [-a, b, h - 5]]); k.N("add", "right", k.pts([[a, b, -5], [a, -b, -5], [a - 5, -b, -1], [a - 5, b, -1]].map((q) => k.P(...q)))); return k; }],
  "prim-torus": [T, "Prstenec", () => { const k = kit(); k.F("add", "curve", "M2.500 25A21.500 13.500 0 1 0 45.500 25A21.500 13.500 0 1 0 2.500 25ZM14.500 23A9.500 4.300 0 1 1 33.500 23A9.500 4.300 0 1 1 14.500 23Z"); k.N("add", "right", "M5 29A21 13 0 0 0 43 29A20.500 11 0 0 1 5 29Z"); k.N("add", "top", "M8 20A17 9 0 0 1 24 13.500V16.500A14 7 0 0 0 11 21.500Z"); return k; }],
  // --- práce s hotovými tělesy: zelená = přidá / zůstane, modrá = pohyb, červená = odebere ---
  "body-insert": [T, "Vložit díl jako těleso", () => { const k = kit(31, 1.1, 24); k.box("base", -11, -11, -4, 11, 11, 1); k.cylZ("add", 0, 0, 1, 9, 6); k.V("add", 3.2, [24, 1], [24, 14], 10); return k; }],
  "body-place": [T, "Umístit těleso k jinému", () => { const k = kit(32); k.box("base", -11, -11, -4, 11, 11, 1); k.holeZ("ref", 0, 0, 1, 6.5, 4); k.cylZ("add", 0, 0, 14, 24, 5); k.L("ref", 2, [[24, 19], [24, 33]], { d: "4 2.5" }); k.V("ref", 2.8, [40, 7], [40, 21], 9); return k; }],
  "body-delete": [T, "Smazat těleso", () => { const k = kit(27); k.blk("base", 11, -6, 8); k.badge("x", "cut", 37, 37, 9.5); return k; }],
  "body-add": [T, "Sloučit tělesa", () => { const k = kit(29); k.box("add", -11, -11, -5, 11, 11, 3); k.cylZ("add", 0, 0, 3, 16, 7.5); k.badge("plus", "add", 38, 38, 8.5); return k; }],
  "body-cut": [T, "Odečíst těleso", () => { const k = kit(29); k.box("base", -11, -11, -6, 11, 11, 5); k.holeZ("cut", 0, 0, 5, 7, 9); k.badge("minus", "cut", 38, 38, 8.5); return k; }],
  "body-common": [T, "Průnik těles", () => { const k = kit(); k.disk("base", "top", 17, 24, 14); k.disk("base", "right", 31, 24, 14); k.F("add", "top", "M24 11.880A14 14 0 0 1 24 36.120A14 14 0 0 1 24 11.880Z"); return k; }],
  "body-pattern": [T, "Pole z celého tělesa", () => { const k = kit(); for (const [x, y, r] of [[13, 15, "base"], [24, 25.5, "add"], [35, 36, "add"]]) { const m = kit(y, 1.1, x); m.blk(r, 5.5, -4, 5); k.out.push(...m.out); } k.V("ref", 2.6, [24, 7], [42, 22], 9); return k; }],
  "body-scale": [T, "Zvětšit nebo zmenšit těleso", () => { const k = kit(29, 1.1, 22); k.wire("ref", 1.8, -10.5, -10.5, -6, 10.5, 10.5, 13); k.box("base", -6, -6, -6, 6, 6, 4); k.V("add", 3, [30, 18], [44, 4], 10); return k; }],
};
