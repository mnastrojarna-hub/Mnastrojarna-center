/** Vlna 27, OK27-02: obrázky voleb v oknech příkazů – co se s tělesem stane a kam až vysunutí sahá. */
import { kit } from "./b-kit.mjs";
const O = "Volby v oknech";
/** řez zepředu: základ dole, vysunutý kus na něm; konec řekne šipka nebo cíl */
const ext = (draw) => () => { const k = kit(); k.R("base", "left", 4, 35, 40, 9); draw(k); return k; };
const slab = (k, x, w, y) => k.R("add", "left", x, y, w, 35 - y);
export const BOKNA = {
  "op-add": [O, "Přidat materiál", () => { const k = kit(31); k.box("base", -12, -12, -5, 12, 12, 1); k.box("add", -5, -5, 1, 5, 5, 13); k.badge("plus", "add"); return k; }],
  "op-cut": [O, "Odebrat materiál", () => { const k = kit(29); k.blk("base", 12, -6, 5); k.pocket("cut", -6, -6, 6, 6, 5, 6); k.badge("minus", "cut"); return k; }],
  "op-intersect": [O, "Nechat průnik", () => { const k = kit(); k.disk("base", "top", 17, 24, 13); k.disk("base", "top", 31, 24, 13); k.F("add", "left", "M24 13.05A13 13 0 0 1 24 34.95A13 13 0 0 1 24 13.05Z"); return k; }],
  "op-new": [O, "Nové samostatné těleso", () => { const k = kit(30); k.box("base", -14, -6, -6, -3, 7, 4); k.box("add", 3, -7, -6, 14, 6, 9); k.badge("plus", "ref", 9, 10, 7.5); return k; }],
  "ext-blind": [O, "Na vzdálenost", ext((k) => { slab(k, 9, 17, 14); k.L("ref", 2.2, [[29, 14], [42, 14]]); k.L("ref", 2.2, [[29, 34], [42, 34]]); k.V("ref", 2.6, [36, 34], [36, 14], 7, true); })],
  "ext-mid": [O, "Na obě strany stejně", () => { const k = kit(); k.R("add", "left", 13, 8, 22, 32); k.L("ref", 2.6, [[3, 24], [45, 24]], { d: "5 3" }); k.V("ink", 2.6, [24, 21], [24, 11], 7); k.V("ink", 2.6, [24, 27], [24, 37], 7); return k; }],
  "ext-all": [O, "Skrz vše", () => { const k = kit(); k.R("base", "left", 4, 11, 40, 10); k.R("base", "left", 4, 27, 40, 10); k.R("cut", "flat", 16, 11, 16, 26); k.V("ink", 3.2, [24, 3], [24, 45], 9); return k; }],
  "ext-next": [O, "K dalšímu", ext((k) => { k.R("base", "left", 4, 4, 40, 8); slab(k, 14, 20, 12); k.V("ink", 3, [24, 32], [24, 14], 8); })],
  "ext-vertex": [O, "K bodu", ext((k) => { slab(k, 7, 17, 13); k.L("ref", 2, [[4, 13], [44, 13]], { d: "4 3" }); k.D(37, 13, 5, "ref"); })],
  "ext-face": [O, "K ploše", ext((k) => { k.F("add", "left", "M11 35V17.5L33 9.500V35Z"); k.L("ref", 5, [[4, 20], [44, 5.500]]); k.V("ink", 3, [22, 32], [22, 17], 8); })],
  "ext-offset": [O, "Odsazeně od plochy", ext((k) => { slab(k, 9, 18, 19); k.L("ref", 5, [[4, 6], [44, 6]]); k.V("ref", 2.4, [36, 19], [36, 9], 6, true); k.L("ref", 2, [[29, 19], [42, 19]]); })],
  "ext-body": [O, "K tělesu", ext((k) => { k.disk("base", "top", 24, 11, 9.5); k.F("add", "left", "M15 35V14A9.500 9.500 0 0 0 33 14V35Z"); k.V("ink", 3, [24, 33], [24, 24], 8); })],
  "fil-table": [O, "Poloměry tabulkou", () => { const k = kit(); k.F("base", "left", "M4 44V22C4 12 12 4 22 4H44V44Z"); k.A("ref", 3.4, 22, 22, 18, 90, 180); k.R("paper", "top", 19, 19, 23, 21); for (const y of [26, 33]) k.L("ink", 1.8, [[19, y], [42, y]]); k.L("ink", 1.8, [[27, 19], [27, 40]]); return k; }],
  "pat-sketch": [O, "Pole podle bodů skici", () => { const k = kit(); k.R("ref", "plane", 3, 3, 42, 42); for (const [x, y] of [[13, 34], [22, 15], [35, 27]]) { k.disk(x === 13 ? "base" : "add", "top", x, y, 6.5); k.D(x, y, 1.8, "ink"); } return k; }],
  "cha-two": [O, "Sražení dvěma délkami", () => { const k = kit(); k.F("base", "left", "M4 44V26L22 10H44V44Z"); k.L("cut", 4, [[4, 26], [22, 10]]); k.V("ref", 2.4, [4, 4], [22, 4], 6, true); k.V("ref", 2.4, [12, 26], [12, 11], 6, true); return k; }],
  "cha-angle": [O, "Sražení délkou a úhlem", () => { const k = kit(); k.F("base", "left", "M4 44V28L24 10H44V44Z"); k.L("cut", 4, [[4, 28], [24, 10]]); k.L("ref", 2, [[4, 28], [22, 28]], { d: "3 2.5" }); k.A("ref", 2.6, 4, 28, 14, 0, 42); k.V("ref", 2.4, [4, 4], [24, 4], 6, true); return k; }],
  "cha-vertex": [O, "Sražení rohu", () => { const k = kit(29); k.blk("base", 11, -7, 8); k.face("cut", "top", [[11, 11, -1], [11, 1, 8], [1, 11, 8]]); return k; }],
};
