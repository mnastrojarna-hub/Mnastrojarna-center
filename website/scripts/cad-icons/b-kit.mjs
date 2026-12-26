/** UI26-02: stavebnice pro celou sadu ikon ve stylu B (Ilustrace). Nad izometrickým kresličem (iso.mjs) přidává 2D tahy,
 *  písmo z tahů, odznaky a společné předlohy. Osa y ve 2D míří dolů, úhly oblouků jsou matematicky (proti směru hodin). */
import { scene, f } from "./iso.mjs";

// písmo z tahů na mřížce 4 × 6 (y dolů)
const G = {
  A: "M0 6L2 0L4 6M.8 4H3.2", B: "M0 0V6H2.4A1.6 1.6 0 0 0 2.4 2.8H0M2.2 2.8A1.4 1.4 0 0 0 2.2 0H0", C: "M4 1A2.3 2.8 0 1 0 4 5", D: "M0 0V6H1.4A2.6 3 0 0 0 1.4 0Z", E: "M4 0H0V6H4M0 3H3.2", F: "M4 0H0V6M0 3H3.2",
  G: "M4 1A2.3 2.8 0 1 0 4 5V3.4H2.4", H: "M0 0V6M4 0V6M0 3H4", I: "M2 0V6", J: "M3.4 0V4.2A1.7 1.8 0 0 1 0 4.2", K: "M0 0V6M4 0L0 3.6M1.4 2.5L4 6", L: "M0 0V6H3.8", M: "M0 6V0L2 3.6L4 0V6", N: "M0 6V0L4 6V0",
  O: "M2 0A2 3 0 1 0 2 6A2 3 0 1 0 2 0Z", P: "M0 6V0H2.4A1.7 1.7 0 0 1 2.4 3.4H0", Q: "M2 0A2 3 0 1 0 2 6A2 3 0 1 0 2 0ZM2.6 4.4L4.2 6.4", R: "M0 6V0H2.4A1.6 1.6 0 0 1 2.4 3.2H0M2.2 3.2L4 6", S: "M3.8 .9C3 -.4 .2 -.2 .2 1.6C.2 3.3 3.9 2.7 3.9 4.4C3.9 6.3 .8 6.4 0 5",
  T: "M0 0H4M2 0V6", U: "M0 0V4A2 2 0 0 0 4 4V0", V: "M0 0L2 6L4 0", W: "M0 0L1 6L2 2.4L3 6L4 0", X: "M0 0L4 6M4 0L0 6", Y: "M0 0L2 3L4 0M2 3V6", Z: "M0 0H4L0 6H4",
  0: "M2 0A2 3 0 1 0 2 6A2 3 0 1 0 2 0Z", 1: "M.8 1.2L2.4 0V6", 2: "M.1 1.6A1.9 1.7 0 0 1 3.9 1.7C3.9 3.2 .6 4.4 0 6H4", 3: "M.2 .8C1.200 -.4 3.700 -.1 3.700 1.500C3.700 2.800 2.400 2.900 1.500 2.900C2.700 2.900 4 3.200 4 4.500C4 6.300 1 6.500 0 5", 4: "M3 6V0L0 4.2H4", 5: "M3.700 0H.6L.3 2.700C2 1.800 4 2.500 4 4.200C4 6.300 1.200 6.500 0 5.200", 6: "M3.500 .5C1.500 -.4 0 1.500 0 4A2 2 0 1 0 .3 3.200", 7: "M0 0H4L1.500 6", 8: "M2 2.800A1.700 1.400 0 1 0 2 0A1.700 1.400 0 1 0 2 2.800A2 1.600 0 1 0 2 6A2 1.600 0 1 0 2 2.800Z", 9: "M3.900 2.200A1.900 2 0 1 0 3.600 3C3.600 4.500 2.500 6 .6 5.700",
  "Ø": "M2 .4A2 2.600 0 1 0 2 5.600A2 2.600 0 1 0 2 .4ZM-.4 6.400L4.400 -.4", "°": "M1 0A1 1 0 1 0 1 2A1 1 0 1 0 1 0Z", ">": "M.4 1L3.200 3L.4 5", _: "M0 6H4", "?": "M.3 1.400C.6 -.5 3.800 -.4 3.700 1.600C3.600 2.900 2 2.900 2 4.200M2 6V6.050", "!": "M2 0V4M2 6V6.050", "=": "M.3 2H3.700M.3 4H3.700", "%": "M.2 6L3.800 0M.9 .4V1.200M3.100 4.800V5.600", "±": "M2 .4V4M.2 2.200H3.800M.2 5.800H3.800", ":": "M2 1.600V1.650M2 4.600V4.650", ",": "M2 5.400V6L1.300 7", ".": "M2 6V6.050", "×": "M.5 1.500L3.500 4.500M3.500 1.500L.5 4.500", "+": "M2 1V5M0 3H4", "-": "M.5 3H3.500", "*": "M2 1V5M.3 2L3.700 4M3.700 2L.3 4", "#": "M1.200 .5L.7 5.500M3.300 .5L2.800 5.500M0 2H4M0 4H4", "/": "M3.500 0L.5 6",
};
const NUM = /-?\d*\.?\d+/g;
/** posun a měřítko cesty s absolutními příkazy M L H V A C Z */
function place(d, x, y, s) {
  return d.replace(/([MLHVACZ])([^MLHVACZ]*)/g, (_, c, a) => {
    const n = (a.match(NUM) ?? []).map(Number);
    if (c === "H") return "H" + f(x + n[0] * s);
    if (c === "V") return "V" + f(y + n[0] * s);
    if (c === "A") { let o = ""; for (let i = 0; i < n.length; i += 7) o += `A${f(n[i] * s)} ${f(n[i + 1] * s)} ${n[i + 2]} ${n[i + 3]} ${n[i + 4]} ${f(x + n[i + 5] * s)} ${f(y + n[i + 6] * s)}`; return o; }
    return c + n.map((v, i) => f(i % 2 ? y + v * s : x + v * s)).join(" ");
  });
}

export function kit(oy = 27, h = 1.1, ox = 24) {
  const c = scene(oy, h, ox);
  const rad = (a) => (a * Math.PI) / 180;
  const at = (x, y, r, a, ry = r) => [x + r * Math.cos(rad(a)), y - ry * Math.sin(rad(a))];
  const k = {
    ...c,
    /** lomená čára; o.c = uzavřít, o.d = čárkování */
    L: (role, w, p, o = {}) => c.stroke(role, "M" + p.map((q) => q.map(f).join(" ")).join("L") + (o.c ? "Z" : ""), w, o.d ? { dash: o.d } : {}),
    S: (role, w, d, dash) => c.stroke(role, d, w, dash ? { dash } : {}),
    C: (role, w, x, y, r, dash, ry = r) => c.stroke(role, `M${f(x - r)} ${f(y)}A${f(r)} ${f(ry)} 0 1 0 ${f(x + r)} ${f(y)}A${f(r)} ${f(ry)} 0 1 0 ${f(x - r)} ${f(y)}Z`, w, dash ? { dash } : {}),
    A(role, w, x, y, r, a0, a1, dash, ry = r) {
      const s = at(x, y, r, a0, ry), e = at(x, y, r, a1, ry);
      c.stroke(role, `M${s.map(f).join(" ")}A${f(r)} ${f(ry)} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 0 : 1} ${e.map(f).join(" ")}`, w, dash ? { dash } : {});
      return [s, e];
    },
    at,
    F: (role, shade, d) => c.fill(role, shade, d),
    /** výplň bez obrysu */
    N: (role, shade, d) => c.out.push({ k: "fill", role, shade, d, nl: 1 }),
    poly: (role, shade, p) => c.fill(role, shade, c.pts(p)),
    R: (role, shade, x, y, w, hh, r) => c.rect(role, shade, x, y, w, hh, r),
    disk: (role, shade, x, y, r) => c.fill(role, shade, `M${f(x - r)} ${f(y)}A${f(r)} ${f(r)} 0 1 0 ${f(x + r)} ${f(y)}A${f(r)} ${f(r)} 0 1 0 ${f(x - r)} ${f(y)}Z`),
    /** bod (uzel) */
    D: (x, y, r = 3, role = "ref") => c.dot(role, [x, y], r),
    /** hrot šipky bez obrysu */
    H(role, tip, from, hw = 7, hl = 7) { const n = c.out.length; c.head(role, tip, from, hw, hl); c.out[n].nl = 1; c.out[n].shade = "ln"; },
    /** tenká šipka */
    V(role, w, a, b, hw = 7, both) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = hw * 0.8;
      c.l2(role, both ? [a[0] + t[0] * m, a[1] + t[1] * m] : a, [b[0] - t[0] * m, b[1] - t[1] * m], w);
      k.H(role, b, a, hw, hw); if (both) k.H(role, a, b, hw, hw);
    },
    /** točivá šipka po oblouku, hrot na konci a1 */
    W(role, w, x, y, r, a0, a1, hw = 8, ry = r) {
      const s = a1 > a0 ? 1 : -1, da = ((hw * 0.75) / r) * 57.3;
      k.A(role, w, x, y, r, a0, a1 - s * da, undefined, ry);
      k.H(role, at(x, y, r, a1, ry), at(x, y, r, a1 - s * da, ry), hw, hw);
    },
    /** text z tahů: střed x, horní okraj y, výška hh */
    T(role, str, x, y, hh, w = 1.6) {
      const s = hh / 6, st = 5.5 * s, W = str.length * st - 1.5 * s;
      [...str].forEach((ch, i) => G[ch] && c.stroke(role, place(G[ch], x - W / 2 + i * st, y, s), w));
    },
    sheet(x = 7, y = 3, w = 32, hh = 42, e = 9) {
      c.fill("paper", "top", `M${x} ${y}H${x + w - e}L${x + w} ${y + e}V${y + hh}H${x}Z`);
      c.fill("paper", "right", `M${x + w - e} ${y}V${y + e}H${x + w}Z`);
    },
    /** kurzor myši */
    cur(x, y, s = 1) { c.fill("paper", "flat", place("M0 0L0 17L4.300 13L7.500 20L11 18.500L7.800 11.700L13.500 11.500Z", x, y, s)); },
    /** tužka hrotem v bodě b */
    pen(x, y, s = 1) {
      const t = [0.66, -0.75], n = [0.75, 0.66], w = 3.4 * s, q = (l, o) => [x + t[0] * l * s + n[0] * o, y + t[1] * l * s + n[1] * o];
      c.fill("wood", "flat", c.pts([[x, y], q(8, -w), q(8, w)]));
      c.fill("ink", "flat", c.pts([[x, y], q(3.2, -w * 0.4), q(3.2, w * 0.4)]));
      c.fill("pencil", "left", c.pts([q(8, -w), q(21, -w), q(21, 0), q(8, 0)]));
      c.fill("pencil", "right", c.pts([q(8, 0), q(21, 0), q(21, w), q(8, w)]));
      c.fill("cut", "top", c.pts([q(21, -w), q(24.5, -w), q(24.5, w), q(21, w)]));
    },
    /** odznak vpravo dole (nebo jinde): druh = plus, minus, check, x, in, out, up, down, eq, q, pen, rot */
    badge(sym, role = "add", x = 37.5, y = 37.5, r = 8.5) {
      k.disk(role, "flat", x, y, r);
      const u = r * 0.5, w = 2.8, L = (...p) => k.L("white", w, p.map(([a, b]) => [x + a * u, y + b * u]));
      if (sym === "plus") { L([-1, 0], [1, 0]); L([0, -1], [0, 1]); }
      if (sym === "minus") L([-1, 0], [1, 0]);
      if (sym === "check") L([-1, 0.1], [-0.25, 0.85], [1, -0.8]);
      if (sym === "x") { L([-0.8, -0.8], [0.8, 0.8]); L([0.8, -0.8], [-0.8, 0.8]); }
      if (sym === "up") { L([0, 1], [0, -1]); L([-0.8, -0.2], [0, -1], [0.8, -0.2]); }
      if (sym === "down") { L([0, -1], [0, 1]); L([-0.8, 0.2], [0, 1], [0.8, 0.2]); }
      if (sym === "right") { L([-1, 0], [1, 0]); L([0.2, -0.8], [1, 0], [0.2, 0.8]); }
      if (sym === "left") { L([1, 0], [-1, 0]); L([-0.2, -0.8], [-1, 0], [-0.2, 0.8]); }
      if (sym === "eq") { L([-0.9, -0.45], [0.9, -0.45]); L([-0.9, 0.45], [0.9, 0.45]); }
      if (sym === "ne") { L([-0.9, -0.45], [0.9, -0.45]); L([-0.9, 0.45], [0.9, 0.45]); L([-0.6, 1.1], [0.6, -1.1]); }
      if (sym === "play") k.N("white", "flat", c.pts([[x - 0.6 * u, y - u], [x + u, y], [x - 0.6 * u, y + u]]));
      if (sym === "excl") { L([0, -1], [0, 0.25]); L([0, 1], [0, 1.02]); }
      if (sym === "i") { L([0, -0.1], [0, 1]); L([0, -1.05], [0, -1.02]); }
      if (sym === "?" || /^[A-Z0-9]$/.test(sym)) k.T("white", sym, x, y - r * 0.55, r * 1.1, 2.4);
    },
    /** základní kvádr */
    blk: (role = "base", a = 10, z0 = -5, z1 = 6) => c.box(role, -a, -a, z0, a, a, z1),
    /** kapsa v horní ploše: stěny a dno oříznuté otvorem */
    pocket(role, x0, y0, x1, y1, z, d, floor = "deep") {
      const top = c.pts([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => c.P(x, y, z)));
      const add = (sh, l) => c.out.push({ k: "fill", role, shade: sh, d: c.pts(l.map((q) => c.P(...q))), clip: top });
      c.fill(role, "left", top);
      add("right", [[x0, y0, z], [x0, y1, z], [x0, y1, z - d], [x0, y0, z - d]]);
      add("left", [[x0, y0, z], [x1, y0, z], [x1, y0, z - d], [x0, y0, z - d]]);
      add(floor, [[x0, y0, z - d], [x1, y0, z - d], [x1, y1, z - d], [x0, y1, z - d]]);
      c.stroke("ink", top, 1.5);
    },
    /** hrany kvádru viditelné (bez skrytých) */
    wire(role, w, x0, y0, z0, x1, y1, z1, hid) {
      const P = c.P, E = (a, b, o) => c.l2(role, P(...a), P(...b), w, o);
      if (hid) for (const e of [[[x0, y0, z0], [x1, y0, z0]], [[x0, y0, z0], [x0, y1, z0]], [[x0, y0, z0], [x0, y0, z1]]]) E(...e, hid === true ? {} : { dash: hid });
      for (const e of [[[x0, y1, z0], [x1, y1, z0]], [[x1, y1, z0], [x1, y0, z0]], [[x0, y0, z1], [x1, y0, z1]], [[x1, y0, z1], [x1, y1, z1]], [[x1, y1, z1], [x0, y1, z1]], [[x0, y1, z1], [x0, y0, z1]], [[x0, y1, z0], [x0, y1, z1]], [[x1, y1, z0], [x1, y1, z1]], [[x1, y0, z0], [x1, y0, z1]]]) E(...e);
    },
    /** hranol z průřezu v rovině XZ [x,z] (viditelná čelní plocha y1) podél Y; pořadí ploch zadává volající */
    prism(role, sec, y0, y1, edges, front = "left") {
      for (const [i, sh] of edges) { const a = sec[i], b = sec[(i + 1) % sec.length]; c.face(role, sh, [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]]); }
      c.face(role, front, sec.map(([x, z]) => [x, y1, z]));
    },
  };
  return k;
}
