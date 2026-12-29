/**
 * UI26-02: styl B (Ilustrace) – zápis kresby do krátkého řetězce a zpět do SVG. Vrstvy odděluje „|“, první znaky říkají styl:
 * výplň `a1 M…` (písmeno barvy + číslo odstínu, velké písmeno = bez obrysu), tah `-r2.4 M…`, čárkovaný `-r2.4/3_2 M…`,
 * oříznutí `^<cesta>^a1 M…`. Stejné tabulky používá i kreslení v aplikaci (src/components/cad/icons-b.tsx je z nich generuje).
 */
export const FILL = {
  base: ["b", { top: 1, left: 2, right: 3, curve: 2, deep: 4, wall: 3, flat: 2, round: 2 }], add: ["a", { top: 1, left: 2, right: 3, curve: 2, flat: 2, wall: 3, deep: 4 }], cut: ["c", { top: 1, left: 2, right: 3, round: 2, wall: 3, deep: 4, flat: 2, curve: 2, glass: 5 }],
  ref: ["r", { top: 1, left: 2, right: 3, curve: 2, wall: 3, deep: 4, flat: 2, glass: 5, plane: 6, tint: 6 }], ink: ["i", { flat: 1 }], paper: ["p", { top: 1, flat: 1, right: 2 }], wood: ["w", { flat: 1 }], pencil: ["y", { left: 1, right: 2 }],
  yel: ["y", { flat: 1, top: 1, left: 1, right: 2, curve: 1 }], surf: ["s", { flat: 1, top: 2, left: 1, right: 3 }], weld: ["y", { flat: 2 }], white: ["h", { flat: 1 }], grey: ["g", { flat: 1 }], dark: ["k", { flat: 1 }],
};
export const COLORS = {
  b1: "var(--b-1)", b2: "var(--b-2)", b3: "var(--b-3)", b4: "var(--b-4)", a1: "#7BE495", a2: "#34C46A", a3: "#1F9E50", a4: "#0F5C2C", c1: "#FF8A82", c2: "#E03930", c3: "#B4261E", c4: "#7A1711", c5: "#E0393040",
  r1: "#9CC5FF", r2: "#3B82F6", r3: "#1F5FD0", r4: "#173F8C", r5: "#3B82F640", r6: "var(--b-plane)", i1: "var(--i-ink)", p1: "var(--b-paper)", p2: "var(--b-3)", w1: "#FFD79A", y1: "#FFC53D", y2: "#E8A317", s1: "#F9A8D4", s2: "#FBCFE8", s3: "#DB70AC", h1: "#fff", g1: "#94A1B0", k1: "#2B3139", r7: "var(--i-ref)", a7: "var(--i-add)", c7: "var(--i-cut)", y7: "#E8A317", g7: "#94A1B0",
};
/** barvy tahů */
export const LINES = { i: "var(--i-ink)", r: "var(--i-ref)", a: "var(--i-add)", c: "var(--i-cut)", h: "#fff", g: "#94A1B0", y: "#E8A317", b: "var(--b-3)", s: "#DB70AC", };
const LK = { ink: "i", ref: "r", add: "a", cut: "c", white: "h", grey: "g", yel: "y", base: "b", surf: "s", hatch: "h", tick: "h", frame: "f", paperline: "h" };
const num = (d) => d.replace(/-?\d*\.?\d+/g, (m) => String(Math.round(Number(m) * 10) / 10).replace(/^(-?)0\./, "$1.")).replace(/ -/g, "-").replace(/\s*([A-Za-z])\s*/g, "$1").replace(/ +/g, " ");
export function encode(k) {
  return k.out.filter((p) => !(p.k === "stroke" && p.w < 0.1)).map((p) => {
    if (p.k === "stroke") return `-${LK[p.role]}${p.w}${p.dash ? "/" + p.dash.replace(/ /g, "_") : ""} ${num(p.d)}`;
    const [l, sh] = FILL[p.role]; const n = p.shade === "ln" ? (p.role === "ink" ? 1 : 7) : sh[p.shade]; if (!n) throw new Error(`odstín ${p.role}.${p.shade}`);
    const nl = p.nl || p.role === "ink" || p.role === "white" || p.shade === "deep";
    return `${p.clip ? `^${num(p.clip)}^` : ""}${nl ? l.toUpperCase() : l}${n} ${num(p.d)}`;
  }).join("|");
}
export function toSvg(code, px, uid) {
  let defs = "", body = "";
  code.split("|").forEach((s, i) => {
    let clip = "";
    if (s[0] === "^") { const e = s.indexOf("^", 1); defs += `<clipPath id="${uid}-${i}"><path d="${s.slice(1, e)}"/></clipPath>`; clip = ` clip-path="url(#${uid}-${i})"`; s = s.slice(e + 1); }
    const sp = s.indexOf(" "), h = s.slice(0, sp), d = s.slice(sp + 1);
    if (h[0] === "-") { const [w, dash] = h.slice(2).split("/"); body += `<path d="${d}" fill="none" stroke="${LINES[h[1]]}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash.replace(/_/g, " ")}"` : ""}/>`; }
    else { const low = h.toLowerCase(); body += `<path d="${d}" fill="${COLORS[low]}"${h === low ? ' stroke="var(--i-ink)" stroke-width="1.5" stroke-linejoin="round"' : ""}${clip}/>`; }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${px}" height="${px}" aria-hidden="true">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`;
}
export const LIGHT = "--i-ink:#272425;--i-ref:#2563EB;--i-add:#15883F;--i-cut:#D92E25;--b-1:#fff;--b-2:#DDE3EA;--b-3:#B9C2CD;--b-4:#6C7683;--b-paper:#fff;--b-plane:#D3E4FF";
export const DARK = "--i-ink:#F1F4F7;--i-ref:#78AEFF;--i-add:#4ADE80;--i-cut:#FF6B62;--b-1:#8E9AA8;--b-2:#66717F;--b-3:#48525E;--b-4:#20262D;--b-paper:#3A4350;--b-plane:#234575";
