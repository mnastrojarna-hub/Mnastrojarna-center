/** UI26-01: 12 vzorových ikon. `s` = malá předloha (20–24 px, méně detailů, silnější čáry), jinak velká (32–48 px). */
import { scene } from "./iso.mjs";

export const ICONS = [
  { id: "extrude", label: "Vysunout", kind: "add" },
  { id: "revolve", label: "Rotovat", kind: "add" },
  { id: "hole", label: "Díra", kind: "cut" },
  { id: "fillet", label: "Zaoblit", kind: "cut" },
  { id: "pattern", label: "Pole", kind: "add" },
  { id: "sketchLine", label: "Skica – úsečka", kind: "ref" },
  { id: "dimension", label: "Kóta", kind: "ref" },
  { id: "section", label: "Řez", kind: "cut" },
  { id: "concentric", label: "Vazba souosost", kind: "ref" },
  { id: "measure", label: "Měřit", kind: "ref" },
  { id: "export", label: "Export", kind: "add" },
  { id: "drawing", label: "Výkres", kind: "ref" },
];

export const drawBase = {
  extrude(s) {
    const c = scene(34);
    c.box("base", -10.5, -10.5, 0, 10.5, 10.5, s ? 4 : 3.5);
    c.box("add", -6, -6, s ? 4 : 3.5, 6, 6, 14);
    if (!s) c.stroke("ink", c.pts([[-6, -6, 14], [6, -6, 14], [6, 6, 14], [-6, 6, 14]].map((p) => c.P(...p))), 0.01);
    c.arrow("ink", [24, 19], [24, s ? 1.5 : 2.5], s ? 3.6 : 2.6, s ? 11 : 8.5, s ? 7 : 6);
    return c;
  },
  revolve(s) {
    const c = scene(34);
    c.cylZ("add", 0, 0, 0, 6, 12.6);
    c.cylZ("add", 0, 0, 6, s ? 13 : 14, 6.8);
    if (!s) c.cylZ("add", 0, 0, 14, 19, 3.6);
    const top = c.P(0, 0, s ? 13 : 19);
    c.l2("ref", top, [24, 2], s ? 3 : 2, s ? {} : { dash: "4 2" });
    // točivá šipka kolem osy
    const a = c.arcPts([0, 0, s ? 21 : 23.5], c.X, c.Y, s ? 10 : 8, -0.2, Math.PI * 1.28);
    c.stroke("ink", `M${a.start.join(" ")}${a.d}`, s ? 3 : 2.1);
    const b = c.arcPts([0, 0, s ? 21 : 23.5], c.X, c.Y, s ? 10 : 8, -0.2, 0.15);
    c.head("ink", [b.start[0] + (b.start[0] - b.end[0]) * (s ? 1.6 : 1.4), b.start[1] + (b.start[1] - b.end[1]) * (s ? 1.6 : 1.4)], b.end, s ? 11 : 7.5, s ? 9 : 6.5);
    return c;
  },
  hole(s) {
    const c = scene(27.5);
    c.box("base", -10.5, -10.5, -5, 10.5, 10.5, 6);
    c.holeZ("cut", 0, 0, 6, s ? 6.6 : 6.2, 7);
    // vrtaná díra: šipka dovnitř
    c.arrow("cut", [24, 1.5], [24, s ? 19.5 : 20], s ? 4 : 3, s ? 11 : 8.5, s ? 7.5 : 6);
    return c;
  },
  fillet(s) {
    const c = scene(30.5);
    const x0 = -10.5, x1 = 10.5, y0 = -10.5, y1 = 10.5, z0 = -5, z1 = 11, r = s ? 12 : 11;
    const cz = z1 - r, cx = x1 - r;
    const front = c.arcPts([cx, y1, cz], c.Z, c.X, r, 0, Math.PI / 2), back = c.arcPts([cx, y0, cz], c.Z, c.X, r, Math.PI / 2, 0);
    const j = (p) => p.map((n) => Math.round(n * 100) / 100).join(" ");
    c.fill("base", "left", `M${j(c.P(x0, y1, z0))}L${j(c.P(x0, y1, z1))}L${j(front.start)}${front.d}L${j(c.P(x1, y1, z0))}Z`);
    c.face("base", "right", [[x1, y1, z0], [x1, y0, z0], [x1, y0, cz], [x1, y1, cz]]);
    c.face("base", "top", [[x0, y0, z1], [cx, y0, z1], [cx, y1, z1], [x0, y1, z1]]);
    c.fill("cut", "round", `M${j(front.start)}${front.d}L${j(back.start)}${back.d}Z`);
    // původní ostrá hrana
    c.stroke("ink", `M${j(c.P(cx, y1, z1))}L${j(c.P(x1, y1, z1))}L${j(c.P(x1, y1, cz))}M${j(c.P(x1, y1, z1))}L${j(c.P(x1, y0, z1))}`, s ? 2 : 1.3, { dash: s ? "3.4 2.8" : "2.6 1.9", soft: true });
    return c;
  },
  pattern(s) {
    const c = scene(28.5);
    const d = 6.4, a = s ? 4.4 : 4.2, h = s ? 7.5 : 8;
    if (!s) c.box("base", -12, -12, -3, 12, 12, -1);
    const at = (role, x, y) => c.box(role, x - a, y - a, -1, x + a, y + a, -1 + h);
    at("base", -d, -d);
    at("add", d, -d);
    at("add", -d, d);
    at("add", d, d);
    return c;
  },
  sketchLine(s) {
    const c = scene(32);
    c.face("ref", "plane", [[-11, -11, 0], [11, -11, 0], [11, 11, 0], [-11, 11, 0]]);
    if (!s) for (const t of [-5.5, 0, 5.5]) { c.line("ref", [t, -11, 0], [t, 11, 0], 0.6, { grid: true }); c.line("ref", [-11, t, 0], [11, t, 0], 0.6, { grid: true }); }
    const A = s ? [9, 34] : [9.5, 33], B = s ? [27, 29] : [27.5, 28];
    c.l2("ref", A, B, s ? 4 : 2.8);
    c.dot("ref", A, s ? 4 : 3);
    // tužka s hrotem na konci úsečky
    const t = [0.6, -0.8], n = [0.8, 0.6], w = s ? 4.4 : 3.6, q = (l, o) => [B[0] + t[0] * l + n[0] * o, B[1] + t[1] * l + n[1] * o];
    c.fill("wood", "flat", c.pts([B, q(9, -w), q(9, w)]));
    c.fill("ink", "flat", c.pts([B, q(3.4, -w * 0.38), q(3.4, w * 0.38)]));
    c.fill("pencil", "left", c.pts([q(9, -w), q(26, -w), q(26, 0), q(9, 0)]));
    c.fill("pencil", "right", c.pts([q(9, 0), q(26, 0), q(26, w), q(9, w)]));
    c.fill("base", "left", c.pts([q(26, -w), q(29.5, -w), q(29.5, w), q(26, w)]));
    return c;
  },
  dimension(s) {
    // kvádr a pod ním vodorovná kóta: tahy leží na pixelové mřížce, proto jsou ostré i v 20 px
    const c = scene(s ? 17.5 : 18);
    c.box("base", -9.5, -9.5, -4, 9.5, 9.5, s ? 5 : 6);
    const y = s ? 40.8 : 41, L = 5, R = 43;
    c.l2("ref", [L, s ? 26 : 25], [L, 46], s ? 2.8 : 1.6);
    c.l2("ref", [R, s ? 26 : 25], [R, 46], s ? 2.8 : 1.6);
    if (s) c.l2("ref", [L + 6, y], [R - 6, y], 3.2);
    else { c.l2("ref", [L + 5, y], [17, y], 1.8); c.l2("ref", [31, y], [R - 5, y], 1.8); }
    c.head("ref", [L + 1, y], [R, y], s ? 9.5 : 7, s ? 9 : 7);
    c.head("ref", [R - 1, y], [L, y], s ? 9.5 : 7, s ? 9 : 7);
    // číslo „25“ jako tahy (bez písma)
    if (!s) c.stroke("ref", "M19 38.6c0-2.800 4.200-2.800 4.200 0 0 1.700-4.200 3.200-4.200 5h4.400M30 36.600h-3.800v2.900c4-.900 4.300 4.300.900 4.300-.900 0-1.500-.200-2-.800", 1.5);
    return c;
  },
  section(s) {
    const c = scene(29);
    const x = 11, y0 = -9, z0 = -6, z1 = 11, r = 4.5;
    c.box("base", -x, y0, z0, x, 1, z1);
    // plocha řezu s dírou uprostřed
    c.face("cut", "left", [[-x, 1, z0], [-r, 1, z0], [-r, 1, z1], [-x, 1, z1]]);
    c.face("cut", "left", [[r, 1, z0], [x, 1, z0], [x, 1, z1], [r, 1, z1]]);
    c.face("base", "deep", [[-r, 1, z0], [r, 1, z0], [r, 1, z1], [-r, 1, z1]]);
    const half = c.arcPts([0, 1, z1], c.X, c.Y, r, Math.PI, 2 * Math.PI);
    c.fill("base", "deep", `M${half.start.join(" ")}${half.d}Z`);
    const hatch = (a, b, n) => { for (let i = 1; i < n; i++) { const t = i / n; const zc = z0 + (z1 - z0) * t; c.line("hatch", [a, 1, zc - (z1 - z0) / n / 1.2], [b, 1, zc + (z1 - z0) / n / 3], s ? 1.8 : 1); } };
    hatch(-x, -r, s ? 3 : 5); hatch(r, x, s ? 3 : 5);
    // rovina řezu
    const m = s ? 0 : 3, yy = s ? 9 : 8;
    if (s) c.stroke("ref", c.pts([[-x, yy, z0], [x, yy, z0], [x, yy, z1], [-x, yy, z1]].map((p) => c.P(...p))), 0.01);
    else c.face("ref", "glass", [[-x - 1, yy, z0 - 1], [x + 1, yy, z0 - 1], [x + 1, yy, z1 + m - 3], [-x - 1, yy, z1 + m - 3]]);
    return c;
  },
  concentric(s) {
    const c = scene(34);
    c.cylZ("base", 0, 0, 0, 6.5, 13);
    c.holeZ("ref", 0, 0, 6.5, s ? 6.8 : 6.4, 5);
    if (!s) c.l2("ref", c.P(0, 0, 5), c.P(0, 0, 13), 1.8, { dash: "3 1.8" });
    else c.l2("ref", c.P(0, 0, 4.5), c.P(0, 0, 14), 3);
    c.cylZ("ref", 0, 0, s ? 14 : 13, s ? 24.5 : 24, s ? 5.4 : 5.2);
    c.l2("ref", c.P(0, 0, 24), [24, 1.5], s ? 3 : 1.8, s ? {} : { dash: "3 1.8" });
    return c;
  },
  measure(s) {
    const c = scene(36, 1.1, 21.5);
    c.box("base", -3.9, -3.9, -1, 3.9, 3.9, 7);
    const J = (l) => c.pts(l);
    // posuvka: pevná čelist + tyč, posuvná čelist s displejem
    c.fill("ref", "left", J([[3, 8], [46, 8], [46, 15], [13, 15], [13, 41], [9, 45], [3, 34]]));
    if (!s) for (let i = 0; i < 9; i++) c.l2("tick", [17 + i * 3.2, 8.4], [17 + i * 3.2, i % 2 ? 10.4 : 11.6], 0.9);
    c.fill("ref", "right", J([[26, 5], [42, 5], [42, 20], [36, 22], [36, 34], [33, 45], [30, 41], [30, 20], [26, 20]]));
    c.rect("paper", "flat", 29, 8, s ? 10 : 10, s ? 6.5 : 6.5, 1);
    if (!s) { c.l2("ink", [31, 11.2], [37, 11.2], 1.6); }
    return c;
  },
  export(s) {
    const c = scene(29, 1.1, 17);
    c.box("base", -7.5, -7.5, -5, 7.5, 7.5, 9);
    c.arrow("add", [s ? 15 : 16, 27], [47, s ? 27 : 27], s ? 9 : 7.5, s ? 23 : 20, s ? 14 : 12.5);
    return c;
  },
  drawing(s) {
    const c = scene(24);
    c.fill("paper", "top", "M2 8.5h35l9 9v22H2Z");
    c.fill("paper", "right", "M37 8.5v9h9Z");
    if (s) {
      c.fill("ref", "flat", "M7.5 15h8v7.5h9V34h-17Z");
      c.fill("cut", "flat", "M29 27.5h12.5v7.5H29Z");
      c.l2("ref", [29, 21], [35, 21], 2.4);
    } else {
      c.stroke("frame", "M5 11.5h29v7.5h9v17.500H5Z", 0.7);
      c.fill("ref", "tint", "M9 15.500h6v5h7v7H9Z");
      c.stroke("ref", "M9 15.500h6v5h7v7H9Z", 1.5);
      c.stroke("ref", "M26.500 20.500h5v7h-5Z", 1.5);
      c.l2("ref", [9, 32], [22, 32], 1); c.head("ref", [9, 32], [22, 32], 3.4, 3.2); c.head("ref", [22, 32], [9, 32], 3.4, 3.2);
      c.fill("cut", "flat", "M29 30h14v6H29Z");
      c.l2("paperline", [29, 33], [43, 33], 0.8); c.l2("paperline", [36, 30], [36, 36], 0.8);
    }
    return c;
  },
};
/** Primitiva ikony (prázdné pomocné tahy vynechány). */
export const prims = (id, small) => drawBase[id](small).out.filter((p) => !(p.k === "stroke" && p.w < 0.1));
