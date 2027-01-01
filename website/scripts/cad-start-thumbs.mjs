// Vlna 26 (UI26-09): obrázky úvodní obrazovky CADu.
//  * ukázkové modely = SKUTEČNÉ modely z jádra (EXAMPLES v src/cad/defaults.ts se postaví a vykreslí); velké ukázky
//    (public/cad/ukazky/*.mnu) v barvách svých dílů – scripts/cad-ukazky/pohledy.mjs,
//  * ilustrace akcí = tělesa z téhož jádra + kreslené části (papír, okno, složka), jeden úhel pohledu 2 : 1 a jedna paleta.
// Styl B – Ilustrace: tři ploché odstíny, jednotný obrys; zelená = přidaný materiál, červená = odebraný (stěny děr),
// modrá = reference, šedá = základ. Světlá a tmavá sada (obrys se v tmavém režimu obrátí); prohlížeč načte jen jednu.
// Použití: node scripts/cad-start-thumbs.mjs [název …]   → public/cad/start/<název>.webp a <název>-t.webp (průhledné pozadí)
import fs from "node:fs";
import path from "node:path";
import opentype from "opentype.js";
import sharp from "sharp";
import { load, WEB } from "./cad-harness/bundle.mjs";
import { renderExample } from "./cad-harness/example-view.mjs";
import { POHLEDY, scena } from "./cad-ukazky/pohledy.mjs";

const OUT = path.join(WEB, "public", "cad", "start");
const SS = 3; // převzorkování
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const pal = (...h) => h.map(rgb);
const LIGHT_PAL = {
  ink: "#272425",
  paper: "#FFFFFF",
  paper2: "#E3E9F0",
  screen: "#272425",
  ref: "#2563EB",
  add: "#34C46A",
  addD: "#1F9E50",
  cut: "#E03930",
  amber: "#F7BC3B",
  amberD: "#D9971C",
  amberL: "#FFDC85",
  glass: "#D9E8FF",
  steelP: pal("#FAFBFC", "#D4DBE3", "#A8B2BE"),
  cutP: pal("#F06A62", "#E03930", "#9E221B"),
  addP: pal("#7BE495", "#34C46A", "#1F9E50"),
  refP: pal("#8DB8FF", "#3F7FF0", "#2257BF"),
  brassP: pal("#FFDC85", "#F7BC3B", "#C98A17"),
};
const DARK_PAL = {
  ...LIGHT_PAL,
  ink: "#F1F4F7",
  paper: "#4B5563",
  paper2: "#39424D",
  screen: "#12161A",
  ref: "#78AEFF",
  glass: "#234575",
  amberL: "#C98A17",
  amber: "#A8700F",
  amberD: "#7D520A",
  steelP: pal("#8E9AA8", "#66717F", "#48525E"),
  addP: pal("#3FBF6D", "#1F9E50", "#14753A"),
  refP: pal("#4C86E8", "#2B62C4", "#1C4691"),
  brassP: pal("#D79A25", "#B27A12", "#83590B"),
};

const norm = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// dimetrie 2 : 1 jako ikony: pohled z (+x, +y dopředu)
const EL = Math.asin(0.5);
const R = [Math.SQRT1_2, Math.SQRT1_2, 0];
const D = norm([Math.cos(EL) * Math.SQRT1_2, -Math.cos(EL) * Math.SQRT1_2, Math.sin(EL)]); // k pozorovateli
const U = [D[1] * R[2] - D[2] * R[1], D[2] * R[0] - D[0] * R[2], D[0] * R[1] - D[1] * R[0]];
const LIGHT = norm([-0.35, -0.55, 0.9]);

/** body hran, které nejsou ostré (šev válce, tečný přechod zaoblení) – v ilustraci se nekreslí */
function smoothEdges(m) {
  const key = (a, i) => `${a[i].toFixed(2)},${a[i + 1].toFixed(2)},${a[i + 2].toFixed(2)}`;
  const nor = new Map();
  for (let i = 0; i < m.vertices.length; i += 3) {
    const k = key(m.vertices, i);
    if (!nor.has(k)) nor.set(k, []);
    nor.get(k).push([m.normals[i], m.normals[i + 1], m.normals[i + 2]]);
  }
  const out = new Set();
  for (let g = 0; g < m.edgeGroups.length; g += 3) {
    const [st, ct] = [m.edgeGroups[g], m.edgeGroups[g + 1]];
    const mid = st + 2 * Math.floor(ct / 4);
    // dvoubodová hrana má jen konce (vrcholy se třetí plochou) → rozhoduje společná dvojice normál obou konců
    const ends = ct > 2 ? [mid, mid + 1] : [st, st + 1];
    const lists = ends.map((q) => nor.get(key(m.lines, 3 * q)) ?? []);
    if (lists.some((l) => l.length < 2)) continue;
    const both = lists[0].filter((a) => lists[1].some((b) => dot(a, b) > 0.985));
    if (both.length >= 2 && both.every((a) => both.every((b) => dot(a, b) > 0.985))) for (let q = st; q < st + ct; q++) out.add(q);
  }
  return out;
}

/**
 * Vykreslí tělesa [{role, mesh, threads}] do průhledného obrázku W×H. `fit` = [x0, y0, x1, y1] oblast obrázku, kam se tělesa
 * vejdou; `under` / `over` = kreslené části (dostanou promítání bodů modelu do obrázku a paletu).
 */
async function render({ bodies = [], W, H, fit = [6, 6, W - 6, H - 6], under, over, turn: tw }, C) {
  LINE = W === 640 ? 6 : 4.5;
  const turn = (v) => (tw === "x" ? [v[2], v[1], -v[0]] : v);
  const pr = (p) => [dot(p, R), dot(p, U), dot(p, D)];
  const w = W * SS,
    h = H * SS;
  const lim = [Infinity, Infinity, -Infinity, -Infinity];
  const items = bodies.map(({ role, mesh: m, threads }) => {
    const P = [],
      N = [];
    for (let i = 0; i < m.vertices.length; i += 3) {
      P.push(turn([m.vertices[i], m.vertices[i + 1], m.vertices[i + 2]]));
      N.push(turn([m.normals[i], m.normals[i + 1], m.normals[i + 2]]));
    }
    const Q = P.map(pr);
    for (const q of Q) {
      lim[0] = Math.min(lim[0], q[0]);
      lim[1] = Math.min(lim[1], q[1]);
      lim[2] = Math.max(lim[2], q[0]);
      lim[3] = Math.max(lim[3], q[1]);
    }
    return { role, m, P, N, Q, threads };
  });
  const [fx0, fy0, fx1, fy1] = fit.map((x) => x * SS);
  const s = bodies.length ? Math.min((fx1 - fx0) / (lim[2] - lim[0]), (fy1 - fy0) / (lim[3] - lim[1])) : 1;
  const cx = (lim[0] + lim[2]) / 2,
    cy = (lim[1] + lim[3]) / 2;
  const S = (q) => [(fx0 + fx1) / 2 + (q[0] - cx) * s, (fy0 + fy1) / 2 - (q[1] - cy) * s, q[2]];
  const at = (p) => {
    const q = S(pr(turn(p)));
    return [q[0] / SS, q[1] / SS];
  };
  const z = new Float32Array(w * h).fill(-Infinity);
  const own = new Uint8Array(w * h);
  const px = Buffer.alloc(w * h * 4);
  items.forEach(({ role, m, P, N, Q }, bi) => {
    const V = Q.map(S);
    for (let g = 0; g < m.faceGroups.length; g += 3) {
      const [st, ct] = [m.faceGroups[g], m.faceGroups[g + 1]];
      // stěna díry: plocha obíhající celou osu, normály míří dovnitř
      const c = [0, 0, 0],
        mn = [0, 0, 0];
      for (let i = st; i < st + ct; i++) {
        const v = m.triangles[i];
        for (let k = 0; k < 3; k++) {
          c[k] += P[v][k] / ct;
          mn[k] += N[v][k] / ct;
        }
      }
      let conc = 0;
      for (let i = st; i < st + ct; i++) {
        const v = m.triangles[i];
        conc += dot(
          N[v],
          P[v].map((x, k) => x - c[k]),
        );
      }
      const ref = N[m.triangles[st]];
      let curved = false;
      for (let i = st; i < st + ct && !curved; i++) curved = dot(ref, N[m.triangles[i]]) < 0.9;
      const p3 = curved && conc < 0 && Math.hypot(...mn) < 0.75 ? C.cutP : C[role + "P"];
      for (let i = st; i < st + ct; i += 3) {
        const ids = [m.triangles[i], m.triangles[i + 1], m.triangles[i + 2]];
        const [a, b, d] = ids.map((x) => V[x]);
        const area = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]);
        if (Math.abs(area) < 1e-9) continue;
        const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))),
          x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], d[0])));
        const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))),
          y1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const X = x + 0.5,
              Y = y + 0.5;
            const wb = ((X - a[0]) * (d[1] - a[1]) - (Y - a[1]) * (d[0] - a[0])) / area;
            const wd = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / area;
            const wa = 1 - wb - wd;
            if (wa < -1e-6 || wb < -1e-6 || wd < -1e-6) continue;
            const zz = wa * a[2] + wb * b[2] + wd * d[2],
              o = y * w + x;
            if (zz <= z[o]) continue;
            z[o] = zz;
            own[o] = bi + 1;
            const nn = norm([0, 1, 2].map((k) => wa * N[ids[0]][k] + wb * N[ids[1]][k] + wd * N[ids[2]][k]));
            const l = dot(nn, LIGHT);
            const col = l > 0.62 ? p3[0] : l > 0.12 ? p3[1] : p3[2];
            px[4 * o] = col[0];
            px[4 * o + 1] = col[1];
            px[4 * o + 2] = col[2];
            px[4 * o + 3] = 255;
          }
      }
    }
  });
  // obrys: hrany z jádra (viditelné) + silueta (skok hloubky / okraj)
  const ink = new Uint8Array(w * h);
  const eps = 3 / s + (lim[2] - lim[0]) * 0.004;
  const dab = (x, y, r) => {
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++)
        if (i * i + j * j <= r * r + 0.5) {
          const a = x + i,
            b = y + j;
          if (a >= 0 && b >= 0 && a < w && b < h) ink[b * w + a] = 1;
        }
  };
  const lw = (k) => Math.max(1, Math.round((k * SS * LINE) / 2));
  for (const { m } of items) {
    const L = m.lines;
    const hidden = smoothEdges(m);
    for (let i = 0; i + 5 < L.length; i += 6) {
      if (hidden.has(i / 3)) continue;
      const a = S(pr(turn([L[i], L[i + 1], L[i + 2]]))),
        b = S(pr(turn([L[i + 3], L[i + 4], L[i + 5]])));
      const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
      for (let t = 0; t <= k; t++) {
        const f = t / k,
          x = Math.round(a[0] + (b[0] - a[0]) * f - 0.5),
          y = Math.round(a[1] + (b[1] - a[1]) * f - 0.5),
          zz = a[2] + (b[2] - a[2]) * f;
        let vis = false;
        for (let j = -1; j <= 1 && !vis; j++)
          for (let q = -1; q <= 1 && !vis; q++) {
            const o = (y + j) * w + x + q;
            vis = x + q < 0 || y + j < 0 || x + q >= w || y + j >= h || z[o] <= zz + eps;
          }
        if (vis) dab(x, y, lw(0.8));
      }
    }
  }
  const jump = (lim[2] - lim[0]) * 0.03;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const o = y * w + x;
      if (z[o] === -Infinity) continue;
      for (const q of [o - 1, o + 1, o - w, o + w])
        if (z[q] < z[o] - jump || own[q] !== own[o]) {
          dab(x, y, lw(z[q] === -Infinity ? 1.3 : 0.9));
          break;
        }
    }
  const ik = rgb(C.ink);
  for (let o = 0; o < ink.length; o++)
    if (ink[o]) {
      px[4 * o] = ik[0];
      px[4 * o + 1] = ik[1];
      px[4 * o + 2] = ik[2];
      px[4 * o + 3] = 255;
    }
  // kosmetický závit (nemodelovaný): modré šroubovice po viditelné straně dříku, jako v CADu
  const rf = rgb(C.ref);
  for (const { threads = [] } of items)
    for (const t of threads)
      for (let a = 0; a < (t.length / t.pitch) * 2 * Math.PI; a += 0.004) {
        const zt = t.position[2] + (a / (2 * Math.PI)) * t.pitch;
        const q = S(pr(turn([t.position[0] + (t.d / 2) * Math.cos(a), t.position[1] + (t.d / 2) * Math.sin(a), zt])));
        const x = Math.round(q[0]),
          y = Math.round(q[1]),
          o = y * w + x;
        if (!(z[o] <= q[2] + eps * 0.5) || ink[o]) continue;
        for (let j = -2; j <= 2; j++)
          for (let i = -2; i <= 2; i++) {
            const e = o + j * w + i;
            if (i * i + j * j <= 5 && !ink[e] && z[e] > -Infinity) {
              px[4 * e] = rf[0];
              px[4 * e + 1] = rf[1];
              px[4 * e + 2] = rf[2];
            }
          }
      }
  const layer = (f) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${W} ${H}" stroke-linejoin="round" stroke-linecap="round">${f(at, C)}</svg>`);
  const parts = [];
  if (under) parts.push({ input: layer(under) });
  if (bodies.length) parts.push({ input: px, raw: { width: w, height: h, channels: 4 } });
  if (over) parts.push({ input: layer(over) });
  const full = await sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(parts)
    .png()
    .toBuffer();
  return sharp(full).resize(W, H, { kernel: "lanczos3" }).webp({ quality: 80, alphaQuality: 85, effort: 6 });
}

/** šířka obrysu v bodech obrázku (stejná u všech) */
let LINE = 4.5;
const font = ((b) => opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)))(fs.readFileSync(path.join(WEB, "public/fonts/Roboto-Bold.ttf")));
const text = (t, x, y, size, fill) => `<path d="${font.getPath(t, x, y, size).toPathData(2)}" fill="${fill}"/>`;
const pt = (...l) => l.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
const ln = (a, b, col, w, dash = "") => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${col}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
const poly = (l, fill, ink, w = LINE) => `<polygon points="${pt(...l)}" fill="${fill}" stroke="${ink}" stroke-width="${w}"/>`;
const rect = (x, y, w, h, r, fill, ink, sw = LINE) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${ink}" stroke-width="${sw}"/>`;
const pathS = (d, fill, ink = "none", w = LINE) => `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${w}"/>`;
/** plná šipka a → b */
const arrow = (a, b, w, hw, hl, fill, ink) => {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
    n = [-t[1], t[0]];
  const q = (l, o) => [a[0] + t[0] * l + n[0] * o, a[1] + t[1] * l + n[1] * o];
  return poly([q(0, -w / 2), q(L - hl, -w / 2), q(L - hl, -hw / 2), q(L, 0), q(L - hl, hw / 2), q(L - hl, w / 2), q(0, w / 2)], fill, ink);
};
const pencil = (x, y, k, C) =>
  `<g transform="translate(${x} ${y}) rotate(-45) scale(${k})">${poly(
    [
      [0, 0],
      [20, -11],
      [20, 11],
    ],
    "#FFE3B8",
    C.ink,
  )}${rect(20, -11, 70, 22, 0, C.amber, C.ink)}${rect(90, -11, 14, 22, 0, C.paper2, C.ink)}${rect(104, -11, 16, 22, 5, C.cut, C.ink)}${poly(
    [
      [0, 0],
      [8, -4.4],
      [8, 4.4],
    ],
    C.ink,
    C.ink,
    1,
  )}</g>`;
const cursor = (x, y, k, fill, ink) =>
  `<g transform="translate(${x} ${y}) scale(${k})">${poly(
    [
      [0, 0],
      [0, 44],
      [11, 34],
      [19, 52],
      [28, 48],
      [20, 31],
      [35, 30],
    ],
    fill,
    ink,
    LINE / k,
  )}</g>`;

/** kreslené ilustrace a scény s tělesy; velikost hlavních 640 × 440, vedlejších 176 × 144 */
function scenes(B) {
  const BIG = { W: 640, H: 440 },
    S = { W: 176, H: 144 };
  return {
    part: {
      ...BIG,
      bodies: B.part,
      fit: [40, 92, 600, 428],
      over: (at, C) => {
        const o = at([0, 0, 50]);
        return arrow([o[0], o[1] + 6], [o[0], 12], 20, 52, 38, C.add, C.ink);
      },
    },
    asm: {
      ...BIG,
      bodies: B.asm,
      turn: "x",
      fit: [16, 10, 624, 430],
      under: (at, C) =>
        [
          [-34, 0],
          [34, 0],
        ]
          .map(([x, y]) => ln(at([x, y, 10]), at([x, y, 160]), C.ref, 5, "13 10"))
          .join(""),
    },
    drawing: {
      ...BIG,
      bodies: B.bracket,
      fit: [336, 196, 632, 432],
      under: (at, C) => {
        const G = C.ink,
          d = C.ref;
        return (
          rect(28, 14, 470, 352, 10, C.paper, G, 4.5) +
          rect(50, 36, 426, 308, 0, "none", G, 2.4) +
          // nárys, bokorys, půdorys konzoly
          pathS("M92 84h32v82h92v32H92Z", C.paper2, G) +
          rect(286, 84, 96, 114, 0, C.paper2, G) +
          rect(92, 246, 124, 66, 0, C.paper2, G) +
          pathS("M124 246v66", "none", G, 2.6) +
          `<circle cx="170" cy="279" r="16" fill="${C.cut}" stroke="${G}" stroke-width="${LINE}"/>` +
          ln([170, 252], [170, 306], G, 1.8, "9 5") +
          ln([142, 279], [204, 279], G, 1.8, "9 5") +
          ln([286, 166], [382, 166], G, 2.6) +
          // kóty
          ln([92, 206], [92, 232], d, 2.6) +
          ln([216, 206], [216, 232], d, 2.6) +
          ln([92, 224], [216, 224], d, 3) +
          poly(
            [
              [92, 224],
              [106, 218],
              [106, 230],
            ],
            d,
            d,
            1,
          ) +
          poly(
            [
              [216, 224],
              [202, 218],
              [202, 230],
            ],
            d,
            d,
            1,
          ) +
          ln([278, 60], [390, 60], d, 3) +
          ln([286, 52], [286, 78], d, 2.6) +
          ln([382, 52], [382, 78], d, 2.6) +
          poly(
            [
              [286, 60],
              [300, 54],
              [300, 66],
            ],
            d,
            d,
            1,
          ) +
          poly(
            [
              [382, 60],
              [368, 54],
              [368, 66],
            ],
            d,
            d,
            1,
          )
        );
      },
    },
    draft: {
      ...BIG,
      over: (at, C) => {
        const L = "#F1F4F7",
          b = "#78AEFF",
          g = "#5FE08A";
        const grid = [];
        for (let x = 110; x < 600; x += 46) grid.push(ln([x, 66], [x, 372], "#3E3A3C", 1.6));
        for (let y = 98; y < 370; y += 46) grid.push(ln([42, y], [598, y], "#3E3A3C", 1.6));
        const grip = (x, y) => rect(x - 8, y - 8, 16, 16, 0, "#3F7FF0", L, 2.4);
        return (
          rect(40, 14, 560, 412, 16, "#272425", C.ink, 4.5) +
          pathS("M40 60V30a16 16 0 0 1 16-16h528a16 16 0 0 1 16 16v30Z", C.cut, C.ink) +
          [66, 92, 118].map((x) => `<circle cx="${x}" cy="37" r="7.5" fill="#fff"/>`).join("") +
          grid.join("") +
          pathS("M150 330V200a70 70 0 0 1 70-70h130l110 82v118Z", "none", g, 7) +
          `<circle cx="232" cy="212" r="38" fill="none" stroke="${L}" stroke-width="6"/>` +
          ln([176, 212], [288, 212], "#FF8A80", 3, "16 7 4 7") +
          ln([232, 156], [232, 268], "#FF8A80", 3, "16 7 4 7") +
          ln([150, 356], [460, 356], b, 3.4) +
          ln([150, 340], [150, 366], b, 3) +
          ln([460, 340], [460, 366], b, 3) +
          poly(
            [
              [150, 356],
              [168, 349],
              [168, 363],
            ],
            b,
            b,
            1,
          ) +
          poly(
            [
              [460, 356],
              [442, 349],
              [442, 363],
            ],
            b,
            b,
            1,
          ) +
          grip(150, 330) +
          grip(460, 330) +
          grip(460, 212) +
          grip(350, 130) +
          pathS("M40 382h560v28a16 16 0 0 1-16 16H56a16 16 0 0 1-16-16Z", "#141213", C.ink) +
          text(">_", 62, 412, 24, g) +
          rect(98, 394, 150, 20, 4, "#3E3A3C", "none", 0) +
          pencil(464, 208, 1.35, C)
        );
      },
    },
    open: {
      ...BIG,
      bodies: B.cube,
      fit: [212, 14, 420, 236],
      under: (at, C) =>
        pathS("M70 150V96a18 18 0 0 1 18-18h130l34 38h300a18 18 0 0 1 18 18v240H70Z", C.amberD, C.ink, 4.5) +
        `<g transform="rotate(-9 150 170)">${rect(100, 52, 122, 190, 8, C.paper, C.ink)}${text("DXF", 121, 100, 42, C.ref)}</g><g transform="rotate(9 480 170)">${rect(404, 52, 130, 190, 8, C.paper, C.ink)}${text("STEP", 416, 100, 44, C.ref)}</g>`,
      over: (at, C) =>
        pathS("M44 196h552a14 14 0 0 1 13.6 17.4L562 414a18 18 0 0 1-17.5 13.8H95.500a18 18 0 0 1-17.500-13.800L30.400 213.400A14 14 0 0 1 44 196Z", C.amber, C.ink, 4.5) +
        pathS("M54 214h530", "none", C.amberL, 9) +
        arrow([320, 392], [320, 246], 34, 88, 62, C.add, C.ink),
    },

    gears: { ...S, bodies: B.gears, fit: [4, 4, 172, 140] },
    library: { ...S, bodies: B.library, fit: [24, 4, 152, 140] },
    palette: {
      ...S,
      bodies: B.cube,
      fit: [44, 28, 104, 92],
      under: (at, C) => ln([112, 98], [152, 134], C.ink, 21) + ln([113, 99], [151, 133], C.cut, 14) + `<circle cx="74" cy="62" r="54" fill="${C.glass}" stroke="${C.ink}" stroke-width="6"/>`,
    },
    agent: {
      ...S,
      bodies: B.cube,
      fit: [96, 50, 166, 132],
      under: (at, C) =>
        rect(6, 8, 146, 112, 11, "#272425", C.ink) +
        pathS("M6 32V19A11 11 0 0 1 17 8h124a11 11 0 0 1 11 11v13Z", C.paper2, C.ink) +
        [20, 32, 44].map((x, i) => `<circle cx="${x}" cy="20" r="4.500" fill="${[C.cut, C.amber, C.add][i]}"/>`).join("") +
        pathS("M24 54l18 15-18 15", "none", "#5FE08A", 7) +
        ln([52, 87], [80, 87], "#5FE08A", 7),
    },
    assist: {
      ...S,
      bodies: B.cube,
      fit: [44, 18, 116, 88],
      under: (at, C) =>
        pathS("M22 6h118a14 14 0 0 1 14 14v68a14 14 0 0 1-14 14H64L36 126v-24H22A14 14 0 0 1 8 88V20A14 14 0 0 1 22 6Z", C.paper, C.ink, 4),
      over: (at, C) =>
        pathS("M112 92h46a11 11 0 0 1 11 11v16a11 11 0 0 1-11 11h-2v12l-15-12h-29a11 11 0 0 1-11-11v-16a11 11 0 0 1 11-11Z", C.ref, C.ink, 4) +
        [119, 135, 151].map((x) => `<circle cx="${x}" cy="111" r="4.6" fill="#fff"/>`).join(""),
    },
    settings: {
      ...S,
      over: (at, C) =>
        [
          [30, 116, C.ref],
          [72, 50, C.cut],
          [114, 92, C.add],
        ]
          .map(
            ([y, x, c]) =>
              rect(14, y - 6, 148, 12, 6, C.paper2, C.ink) + pathS(`M20 ${y}H${x}`, "none", c, 6) + `<circle cx="${x}" cy="${y}" r="15" fill="${c}" stroke="${C.ink}" stroke-width="${LINE}"/>`,
          )
          .join(""),
    },
    docs: {
      ...S,
      over: (at, C) =>
        pathS("M88 34C70 18 38 14 10 20v98c28-6 60-2 78 12 18-14 50-18 78-12V20c-28-6-60-2-78 14Z", C.refP ? C.ref : C.ref, C.ink, 4) +
        pathS("M88 30C72 16 44 12 20 16v90c24-4 52 0 68 14Z", C.paper, C.ink) +
        pathS("M88 30c16-14 44-18 68-14v90c-24-4-52 0-68 14Z", C.paper, C.ink) +
        [36, 54, 72].map((y) => pathS(`M32 ${y}c16-1 30 1 44 7`, "none", C.ink, 4)).join("") +
        pathS("M106 46h36v40h-36Z", C.add, C.ink) +
        `<circle cx="124" cy="66" r="9" fill="${C.cut}" stroke="${C.ink}" stroke-width="${LINE}"/>`,
    },
    pdf: {
      ...S,
      over: (at, C) =>
        pathS("M40 6h66l34 34v90a8 8 0 0 1-8 8H40a8 8 0 0 1-8-8V14a8 8 0 0 1 8-8Z", C.paper, C.ink) +
        pathS("M106 6v34h34Z", C.paper2, C.ink) +
        rect(16, 56, 108, 44, 7, C.cut, C.ink) +
        text("PDF", 35, 89.5, 32, "#fff") +
        ln([50, 36], [88, 36], C.ink, 5) +
        arrow([146, 74], [146, 138], 13, 36, 24, C.add, C.ink),
    },
    live: {
      ...S,
      bodies: B.cube,
      fit: [50, 8, 126, 96],
      over: (at, C) => `<g transform="translate(176 0) scale(-1 1)">${cursor(18, 74, 1.25, "#3F7FF0", C.ink)}</g>` + cursor(18, 74, 1.25, C.cut, C.ink),
    },
    share: {
      ...S,
      over: (at, C) => {
        const k = 10,
          o = [23, 7],
          M = [],
          q =
            "1111111010111/1000001000101/1011101010111/1011101001001/1011101011010/1000001000110/1111111010101/0000000011001/1101011101011/0110100010110/1011011101001/0100100110110/1101011011011".split(
              "/",
            );
        q.forEach((r, y) => [...r].forEach((c, x) => c === "1" && M.push(`<rect x="${o[0] + x * k}" y="${o[1] + y * k}" width="${k + 0.4}" height="${k + 0.4}" fill="#272425"/>`)));
        return (
          rect(o[0] - 9, o[1] - 5, 148, 140, 10, "#fff", C.ink) +
          M.join("") +
          `<g transform="translate(118 82)">${rect(0, 0, 54, 54, 12, C.add, C.ink)}${pathS("M14 28l10 11 17-22", "none", "#fff", 7)}</g>`
        );
      },
    },
    recent: {
      ...S,
      W: 220,
      H: 160,
      over: (at, C) =>
        rect(12, 8, 170, 110, 10, C.paper, C.ink) +
        rect(24, 20, 146, 86, 3, C.glass, C.ink) +
        rect(78, 118, 38, 18, 0, C.paper2, C.ink) +
        rect(52, 134, 90, 14, 5, C.paper2, C.ink) +
        pathS("M158 52l46 15v34c0 24-19 40-46 52-27-12-46-28-46-52V67Z", C.add, C.ink, 4) +
        rect(136, 96, 44, 34, 5, "#fff", C.ink) +
        pathS("M145 96V86a13 13 0 0 1 26 0v10", "none", C.ink, 6),
    },
    keys: {
      ...S,
      over: (at, C) =>
        [
          [8, "Ctrl", 20, 34],
          [98, "K", 122, 44],
        ]
          .map(([x, t, tx, sz]) => rect(x, 42, 70, 70, 13, C.paper2, C.ink) + rect(x, 32, 70, 66, 13, C.paper, C.ink) + text(t, t === "K" ? tx - 4 : x + 5, 76, sz === 34 ? 30 : 42, C.ink))
          .join(""),
    },
    mouse: {
      ...S,
      over: (at, C) =>
        rect(50, 8, 76, 126, 38, C.paper, C.ink, 4) +
        pathS("M88 8a38 38 0 0 1 38 38v16H88Z", C.cut, C.ink, 4) +
        pathS("M50 62h76M88 8v54", "none", C.ink, 4) +
        rect(80, 26, 16, 28, 8, C.paper2, C.ink),
    },
    fx: { ...S, over: (at, C) => rect(6, 38, 164, 68, 11, C.paper, C.ink, 4) + text("=d1*2", 20, 87, 45, C.ref) + ln([152, 54], [152, 90], C.cut, 5) },
    sheet: {
      ...S,
      over: (at, C) =>
        rect(12, 14, 152, 116, 6, C.paper, C.ink, 4) +
        pathS("M32 34h18v28h32v18H32Z", C.paper2, C.ink) +
        rect(108, 34, 34, 46, 0, C.paper2, C.ink) +
        ln([32, 98], [82, 98], C.ref, 4) +
        ln([32, 90], [32, 106], C.ref, 4) +
        ln([82, 90], [82, 106], C.ref, 4) +
        rect(104, 96, 60, 34, 0, C.cut, C.ink),
    },
  };
}

const K = await load("start-examples.ts");
await K.initKernel(WEB);
const only = process.argv.slice(2); // jen vybrané obrázky
// motor a motorka (w28motor/start-samples.ts) jsou snímky z 3D prohlížečky, tenhle skript je neumí vyrobit → nechat
if (!only.length) for (const f of fs.existsSync(OUT) ? fs.readdirSync(OUT) : []) if (!/^ex-motor/.test(f)) fs.rmSync(path.join(OUT, f));
fs.mkdirSync(OUT, { recursive: true });
const all = scenes(K.sceneMeshes());
const small = Object.fromEntries((await K.exampleMeshes()).map((m) => [m.id, m]));
const sum = [0, 0];
for (const [id, sc] of Object.entries(all)) {
  if (only.length && !only.includes(id)) continue;
  for (const [i, C] of [LIGHT_PAL, DARK_PAL].entries()) {
    const f = path.join(OUT, `${id}${i ? "-t" : ""}.webp`);
    await (await render(sc, C)).toFile(f);
    sum[i] += fs.statSync(f).size / 1024;
    if (!i) console.log(`${id}.webp  ${(fs.statSync(f).size / 1024).toFixed(1)} kB`);
  }
}
// ukázky (velké ze souborů .mnu, malé z jádra): skutečné barvy dílů, první (postupový nástroj) přes celou šířku
for (const [n, ex] of K.EXAMPLES.entries()) {
  const id = `ex-${ex.id}`;
  if (only.length && !only.includes(id)) continue;
  const o = POHLEDY[ex.id], items = ex.file ? scena((await K.fileExample(WEB, ex.file)).items, o) : [{ ...small[ex.id], color: o.barva ?? small[ex.id].color, matrix: o.matice }];
  for (const [i, C] of [LIGHT_PAL, DARK_PAL].entries()) {
    const f = path.join(OUT, `${id}${i ? "-t" : ""}.webp`);
    await (await renderExample(items, { ...o, w: n ? 480 : 900, h: n ? 320 : 600, ink: i ? "#0E1114" : C.ink, gain: i ? 1.12 : 1 })).webp({ quality: n ? 78 : 43, alphaQuality: 85, effort: 6 }).toFile(f);
    sum[i] += fs.statSync(f).size / 1024;
    if (!i) console.log(`${id}.webp  ${(fs.statSync(f).size / 1024).toFixed(1)} kB`);
  }
}
console.log(`světlá sada ${sum[0].toFixed(1)} kB, tmavá ${sum[1].toFixed(1)} kB → ${OUT}`);
process.exit(0);
