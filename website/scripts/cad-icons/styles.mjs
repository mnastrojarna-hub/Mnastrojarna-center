/** UI26-01: tři styly ikon nad týmiž scénami. Barvy jsou CSS proměnné, takže jedna sada platí pro světlý i tmavý režim. */
import { ICONS, prims } from "./scenes.mjs";

const ink = "var(--i-ink)";
const wrap = (body, defs = "", px = 48, label = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${px}" height="${px}" role="img" aria-label="${label}">${defs ? `<defs>${defs}</defs>` : ""}${body}</svg>`;
const clipOf = (p, id, i) => (p.clip ? { def: `<clipPath id="${id}c${i}"><path d="${p.clip}"/></clipPath>`, at: ` clip-path="url(#${id}c${i})"` } : { def: "", at: "" });

// ───────── A – Render: přechody, měkký stín, lesklá hrana ─────────
const A = {
  base: { top: ["#F4F6F9", "#CBD2DA"], left: ["#B4BDC8", "#939DAA"], right: ["#838E9C", "#5F6977"], curve: ["#A9B3BF", "#E3E8ED", "#6B7583"], deep: ["#3A424D", "#59636F"] },
  add: { top: ["#8CF0AC", "#4FD07B"], left: ["#2FB862", "#1E9C4E"], right: ["#168542", "#0D6731"], curve: ["#1E9C4E", "#6FE396", "#0F6E35"], flat: ["#35C069", "#168542"] },
  cut: { top: ["#FF9A92", "#F2655C"], left: ["#EF4E44", "#D2342A"], right: ["#B9281F", "#8F1B14"], round: ["#FF9D95", "#E03930", "#A8231B"], wall: ["#A8231B", "#FF7F76"], deep: ["#4B0F0B", "#6E1812"], flat: ["#F05A50", "#C92D24"] },
  ref: { top: ["#A6CBFF", "#6CA5F8"], left: ["#4E8EF2", "#2F6FDC"], right: ["#2A62C6", "#1C489A"], curve: ["#2F6FDC", "#93C0FF", "#1C489A"], wall: ["#1C489A", "#7FB2FF"], deep: ["#132E63", "#1C3F86"], plane: ["#D7E7FF", "#9CC4FB"], flat: ["var(--i-ref)", "var(--i-ref)"], glass: ["#6CA5F866", "#2F6FDC33"], tint: ["#CFE1FF", "#A9CBFF"] },
  ink: { flat: ["var(--i-ink)", "var(--i-ink)"] },
  paper: { top: ["#FFFFFF", "#E9EDF2"], right: ["#C3CBD5", "#AEB8C4"], flat: ["#FFFFFF", "#EEF2F6"] },
  wood: { flat: ["#F8DDB0", "#E5B878"] },
  pencil: { left: ["#4A525D", "#343B45"], right: ["#2B3139", "#1B2026"] },
};
const lineA = { ink, ref: "var(--i-ref)", hatch: "#FFD9D6", tick: "#DCE9FF", frame: "#9AA5B2", paperline: "#FFFFFF" };
export function styleA(id, small, px, uid) {
  let defs = "", body = "", n = 0;
  const grads = new Map();
  const grad = (stops, shade) => {
    const key = stops.join() + shade;
    if (!grads.has(key)) {
      const g = `${uid}g${n++}`;
      const horiz = shade === "curve" || shade === "wall";
      defs += `<linearGradient id="${g}" x1="0" y1="0" x2="${horiz ? 1 : shade === "round" ? 0.75 : 0.35}" y2="${horiz ? 0 : 1}">${stops.map((c, i) => `<stop offset="${stops.length === 3 && i === 1 ? 0.34 : i / (stops.length - 1)}" stop-color="${c.slice(0, 7).startsWith("#") && c.length === 9 ? c.slice(0, 7) : c}"${c.length === 9 && c[0] === "#" ? ` stop-opacity="${(parseInt(c.slice(7), 16) / 255).toFixed(2)}"` : ""}/>`).join("")}</linearGradient>`;
      grads.set(key, g);
    }
    return `url(#${grads.get(key)})`;
  };
  const noShadow = ["drawing", "measure", "sketchLine"].includes(id);
  if (!noShadow) {
    defs += `<radialGradient id="${uid}s"><stop offset="0" stop-color="#0B1118" stop-opacity=".42"/><stop offset=".6" stop-color="#0B1118" stop-opacity=".16"/><stop offset="1" stop-color="#0B1118" stop-opacity="0"/></radialGradient>`;
    body += `<ellipse cx="${id === "export" ? 18 : 25}" cy="${id === "dimension" ? 33 : 40}" rx="${id === "export" ? 17 : 22}" ry="7.500" fill="url(#${uid}s)"/>`;
  }
  prims(id, small).forEach((p, i) => {
    if (p.k === "stroke") { body += `<path d="${p.d}" fill="none" stroke="${lineA[p.role] ?? ink}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"${p.dash ? ` stroke-dasharray="${p.dash}"` : ""}${p.grid ? ' stroke-opacity=".35"' : p.soft ? ' stroke-opacity=".7"' : ""}/>`; return; }
    const m = A[p.role] ?? A.base, c = m[p.shade] ?? m.flat ?? m.left ?? m.top;
    const cl = clipOf(p, uid, i); defs += cl.def;
    const lit = p.shade === "top" && p.role !== "paper" ? ` stroke="#fff" stroke-opacity=".65" stroke-width="${small ? 0.9 : 0.6}" stroke-linejoin="round"` : p.role === "paper" ? ` stroke="#8A96A5" stroke-width="${small ? 1.4 : 0.8}" stroke-linejoin="round"` : p.shade === "flat" && p.role === "ink" ? ` stroke="var(--i-bg)" stroke-width="${small ? 1.6 : 1}" paint-order="stroke" stroke-linejoin="round"` : "";
    body += `<path d="${p.d}" fill="${grad(c, p.shade)}"${lit}${cl.at}/>`;
  });
  return wrap(body, defs, px, id);
}

// ───────── B – Ilustrace: ploché barvy, jednotný obrys ─────────
const B = {
  base: { top: "var(--b-1)", left: "var(--b-2)", right: "var(--b-3)", curve: "var(--b-2)", deep: "var(--b-4)" },
  add: { top: "#7BE495", left: "#34C46A", right: "#1F9E50", curve: "#34C46A", flat: "#34C46A" },
  cut: { top: "#FF8A82", left: "#E03930", right: "#B4261E", round: "#E03930", wall: "#E03930", deep: "#7A1711", flat: "#E03930" },
  ref: { top: "#9CC5FF", left: "#3B82F6", right: "#1F5FD0", curve: "#3B82F6", wall: "#3B82F6", deep: "#173F8C", plane: "var(--b-plane)", flat: "#3B82F6", glass: "#3B82F633", tint: "#BFD9FF" },
  ink: { flat: ink }, paper: { top: "var(--b-paper)", right: "var(--b-3)", flat: "#fff" }, wood: { flat: "#FFD79A" }, pencil: { left: "#FFC53D", right: "#E8A317" },
};
const lineB = { ink, ref: "#2F74EA", hatch: "#fff", tick: "#fff", frame: "var(--b-3)", paperline: "#fff" };
export function styleB(id, small, px, uid) {
  let defs = "", body = "";
  const w = small ? 2.2 : 1.5;
  prims(id, small).forEach((p, i) => {
    if (p.k === "stroke") {
      const thick = p.role === "ref" && !p.grid && p.w >= 1.6 && id !== "drawing" && id !== "dimension";
      const at = `fill="none" stroke-linecap="round" stroke-linejoin="round"${p.dash && !thick ? ` stroke-dasharray="${p.dash}"` : ""}`;
      if (thick) body += `<path d="${p.d}" ${at} stroke="${ink}" stroke-width="${p.w + 2 * w * 0.8}"/>`;
      body += `<path d="${p.d}" ${at} stroke="${lineB[p.role] ?? ink}" stroke-width="${p.w}"${p.grid ? ' stroke-opacity=".5"' : ""}/>`;
      return;
    }
    const m = B[p.role] ?? B.base, c = m[p.shade] ?? m.flat ?? m.left ?? m.top;
    const cl = clipOf(p, uid, i); defs += cl.def;
    const noLine = p.role === "ink" || p.shade === "deep" || (id === "drawing" && p.shade !== "top" && p.shade !== "right");
    body += `<path d="${p.d}" fill="${c}"${noLine ? "" : ` stroke="${ink}" stroke-width="${w}" stroke-linejoin="round"`}${cl.at}/>`;
  });
  return wrap(body, defs, px, id);
}

// ───────── C – Dlaždice: barva dlaždice = druh operace, bílé těleso = výsledek ─────────
const TILE = { add: ["#2FC46B", "#128244"], cut: ["#F2564C", "#B8241C"], ref: ["#4C92FF", "#1D55C4"] };
const op = { top: 1, left: 0.8, right: 0.6, curve: 0.8, round: 1, wall: 0.95, flat: 1, plane: 0.3, glass: 0.28, tint: 1 };
export function styleC(id, small, px, uid) {
  const kind = ICONS.find((i) => i.id === id).kind;
  const dark = TILE[kind][1];
  let defs = `<linearGradient id="${uid}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TILE[kind][0]}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`;
  let g = "";
  prims(id, small).forEach((p, i) => {
    if (p.k === "stroke") {
      const c = p.role === "hatch" || p.role === "tick" || p.role === "paperline" ? dark : id === "drawing" ? dark : "#fff";
      g += `<path d="${p.d}" fill="none" stroke="${c}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"${p.dash ? ` stroke-dasharray="${p.dash}"` : ""}${p.grid ? ' stroke-opacity=".3"' : ""}/>`;
      return;
    }
    const cl = clipOf(p, uid, i); defs += cl.def;
    const result = p.role !== "base";
    if (p.shade === "deep") { g += `<path d="${p.d}" fill="${dark}" fill-opacity="${result ? 1 : 0.75}"${cl.at}/>`; return; }
    if (id === "drawing") { const c = p.role === "paper" ? (p.shade === "right" ? "#C9D8F5" : "#fff") : p.shade === "tint" ? "#C9DBFB" : dark; g += `<path d="${p.d}" fill="${c}"/>`; return; }
    if (p.role === "paper") { g += `<path d="${p.d}" fill="${dark}"/>`; return; }
    if (p.role === "wood") { g += `<path d="${p.d}" fill="#DCE8FF"/>`; return; }
    const o = result ? op[p.shade] ?? 1 : { top: 0.5, left: 0.34, right: 0.2, curve: 0.34 }[p.shade] ?? 0.4;
    // plochy výsledku kryjí podklad (barva smíchaná s dlaždicí), základ prosvítá
    if (result && o > 0.5) g += `<path d="${p.d}" fill="${dark}"${cl.at}/>`;
    g += `<path d="${p.d}" fill="#fff" fill-opacity="${o}" stroke="#fff" stroke-opacity="${result ? 0.9 : 0.55}" stroke-width="${small ? 0.9 : 0.5}" stroke-linejoin="round"${cl.at}/>`;
  });
  const k = small ? 0.8 : 0.74, t = 24 * (1 - k);
  const body = `<rect x="1" y="1" width="46" height="46" rx="11" fill="url(#${uid}t)"/><path d="M12 1.700h24a10.300 10.300 0 0 1 10.300 10.300" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1"/><g transform="translate(${t} ${t}) scale(${k})">${g}</g>`;
  return wrap(body, defs, px, id);
}
export const STYLES = [
  { id: "A", name: "Render", fn: styleA, note: "Plné izometrické těleso s přechody, leskem horní hrany a měkkým stínem. Výsledek operace barevně." },
  { id: "B", name: "Ilustrace", fn: styleB, note: "Ploché barvy a jednotný obrys. Nejostřejší v malých velikostech, obrys se v tmavém režimu obrátí." },
  { id: "C", name: "Dlaždice", fn: styleC, note: "Barva dlaždice říká druh operace (zelená přidá, červená odebere, modrá reference), bílé těleso ukazuje výsledek." },
];
