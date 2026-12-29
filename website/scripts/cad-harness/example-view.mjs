// Vlna 27 (UK27): barevný obrázek ukázkového modelu z předpočítaných sítí (soubor ukázky .mnu) – úvodní obrazovka i návod.
// Tělesa mají barvu podle své funkce, hrany kreslí rozdíl hloubky a normály. Průhledné pozadí.
import sharp from "sharp";

const D2R = Math.PI / 180;
/**
 * @param items [{ mesh: {vertices, triangles}, color: "#rrggbb", matrix, cut }] – matrix = světová matice po sloupcích, cut = [osa, mez, znaménko]: odřízne část kvádrem
 *   threads = kosmetické závity [{ p, ax, r, len, pitch }] v souřadnicích dílu – na válci se nakreslí jako chody
 * @param o w, h výstup v bodech; az, el směr pohledu; zoom, target výřez; ink barva hran, light 0/1 tmavá sada
 */
export async function renderExample(items, { w = 480, h = 320, az = -35, el = 28, zoom = 1, target = null, ink = "#272425", ss = 3, gain = 1, bg = null, line = 1 } = {}) {
  const A = az * D2R, E = el * D2R;
  const R = [Math.cos(A), Math.sin(A), 0], F = [-Math.sin(A) * Math.cos(E), Math.cos(A) * Math.cos(E), -Math.sin(E)], U = [-Math.sin(A) * Math.sin(E), Math.cos(A) * Math.sin(E), Math.cos(E)];
  const d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const lim = [Infinity, -Infinity, Infinity, -Infinity];
  const T = items.map((it) => {
    const X = it.matrix ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], v = it.mesh.vertices, q = new Float32Array(v.length);
    for (let i = 0; i < v.length; i += 3) {
      for (let k = 0; k < 3; k++) q[i + k] = X[k] * v[i] + X[4 + k] * v[i + 1] + X[8 + k] * v[i + 2] + X[12 + k];
      const g = [q[i], q[i + 1], q[i + 2]];
      if (it.cut?.some(([o, m, s]) => (g[o] - m) * s > 0)) continue;
      const a = d3(R, g), b = d3(U, g);
      lim[0] = Math.min(lim[0], a); lim[1] = Math.max(lim[1], a); lim[2] = Math.min(lim[2], b); lim[3] = Math.max(lim[3], b);
    }
    const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
    // barva ploch (svarový kov, ručně obarvená plocha): trojúhelník → barva podle skupin ploch
    const tc = it.faceColors ? new Map() : null, fg = it.mesh.faceGroups;
    if (tc) for (let i = 0; i + 2 < fg.length; i += 3) if (it.faceColors[fg[i + 2]]) for (let j = fg[i]; j < fg[i] + fg[i + 1]; j += 3) tc.set(j, rgb(it.faceColors[fg[i + 2]]));
    return { q, lv: v, t: it.mesh.triangles, base: rgb(it.color), tc, cut: it.cut, threads: it.threads ?? [] };
  });
  const W = w * ss, H = h * ss, k = Math.min((W * 0.96) / (lim[1] - lim[0]), (H * 0.96) / (lim[3] - lim[2])) * zoom;
  const cu = target ? d3(R, target) : (lim[0] + lim[1]) / 2, cv = target ? d3(U, target) : (lim[2] + lim[3]) / 2;
  const zb = new Float32Array(W * H).fill(Infinity), nb = new Float32Array(W * H * 3), cb = new Uint8Array(W * H * 3), ib = new Int32Array(W * H).fill(-1);
  const lv = [0, 1, 2].map((i) => R[i] * -0.35 + U[i] * 0.8 - F[i] * 0.55), ll = Math.hypot(...lv), L = lv.map((x) => x / ll);
  T.forEach(({ q, lv, t, base, tc, cut, threads }, id) => {
    const st = cut ? new Int8Array(W * H) : null; // rubů − líců za řezem: kladné = paprsek vstupuje řezem do plného materiálu
    for (let i = 0; i < t.length; i += 3) {
      const c = tc?.get(i) ?? base;
      const g = [0, 1, 2].map((j) => [q[3 * t[i + j]], q[3 * t[i + j] + 1], q[3 * t[i + j] + 2]]);
      const a = [0, 1, 2].map((x) => g[1][x] - g[0][x]), b = [0, 1, 2].map((x) => g[2][x] - g[0][x]);
      let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const l = Math.hypot(...n) || 1;
      n = n.map((x) => x / l);
      const back = d3(F, n) > 0;
      if (back) n = n.map((x) => -x);
      const [p, r, s] = g.map((x) => [(d3(R, x) - cu) * k + W / 2, H / 2 - (d3(U, x) - cv) * k, d3(F, x)]);
      const den = (r[1] - s[1]) * (p[0] - s[0]) + (s[0] - r[0]) * (p[1] - s[1]);
      if (Math.abs(den) < 1e-9) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(p[0], r[0], s[0]))), x1 = Math.min(W - 1, Math.floor(Math.max(p[0], r[0], s[0])));
      const y0 = Math.max(0, Math.ceil(Math.min(p[1], r[1], s[1]))), y1 = Math.min(H - 1, Math.floor(Math.max(p[1], r[1], s[1])));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = ((r[1] - s[1]) * (x - s[0]) + (s[0] - r[0]) * (y - s[1])) / den, v = ((s[1] - p[1]) * (x - s[0]) + (p[0] - s[0]) * (y - s[1])) / den, m = 1 - u - v;
          if (u < -1e-6 || v < -1e-6 || m < -1e-6) continue;
          const z = u * p[2] + v * r[2] + m * s[2], o = y * W + x;
          if (cut?.some(([ax, lm, sg]) => (u * g[0][ax] + v * g[1][ax] + m * g[2][ax] - lm) * sg > 0)) continue;
          if (st) st[o] += back ? 1 : -1;
          if (z >= zb[o]) continue;
          zb[o] = z;
          nb.set(n, o * 3);
          let cc = c;
          for (const h of threads) {
            const w = [0, 1, 2].map((j) => u * lv[3 * t[i] + j] + v * lv[3 * t[i + 1] + j] + m * lv[3 * t[i + 2] + j] - h.p[j]);
            const along = w[h.ax], [e, f] = [(h.ax + 1) % 3, (h.ax + 2) % 3].map((j) => w[j]);
            if (along < 0 || along > h.len || Math.abs(Math.hypot(e, f) - h.r) > 0.05 * h.r) continue;
            const ph = (along / h.pitch + Math.atan2(f, e) / (2 * Math.PI) + 10) % 1;
            cc = c.map((x) => x * (0.62 + 0.42 * Math.abs(2 * ph - 1)));
          }
          cb.set(cc, o * 3);
          ib[o] = id;
        }
    }
    // plocha řezu (jeden řez rovinou kolmou k ose, koukáme na ni z odříznuté strany)
    if (st && cut.length === 1 && F[cut[0][0]] * cut[0][2] < 0) {
      const [ax, lm, sg] = cut[0], nn = [0, 1, 2].map((j) => (j === ax ? sg : 0));
      for (let o = 0; o < st.length; o++) {
        if (st[o] <= 0) continue;
        const a = ((o % W) - W / 2) / k + cu, b = (H / 2 - Math.floor(o / W)) / k + cv;
        const z = (lm - a * R[ax] - b * U[ax]) / F[ax];
        if (z >= zb[o]) continue;
        zb[o] = z;
        nb.set(nn, o * 3);
        cb.set(base, o * 3);
        ib[o] = id;
      }
    }
  });
  const I = [1, 3, 5].map((j) => parseInt(ink.slice(j, j + 2), 16)), px = Buffer.alloc(W * H * 4), edge = new Float32Array(W * H);
  for (let y = 0; y < H - 1; y++)
    for (let x = 0; x < W - 1; x++) {
      const o = y * W + x;
      for (const o2 of [o + 1, o + W]) {
        let e = 0;
        if (ib[o] !== ib[o2]) e = ib[o] < 0 || ib[o2] < 0 ? 1 : 0.85;
        else if (ib[o] >= 0) {
          if (nb[o * 3] * nb[o2 * 3] + nb[o * 3 + 1] * nb[o2 * 3 + 1] + nb[o * 3 + 2] * nb[o2 * 3 + 2] < 0.8 || Math.abs(zb[o] - zb[o2]) > 14 / k) e = 0.6;
        }
        if (e) for (let q = 0; q < line; q++) for (let r = 0; r < line; r++) if (y + q < H && x + r < W) edge[o + q * W + r] = Math.max(edge[o + q * W + r], e);
      }
    }
  for (let o = 0; o < W * H; o++) {
    const e = edge[o], hit = ib[o] >= 0;
    if (!hit && !e) continue;
    const s = hit ? (0.56 + 0.52 * Math.max(0, nb[o * 3] * L[0] + nb[o * 3 + 1] * L[1] + nb[o * 3 + 2] * L[2])) * gain : 0;
    for (let j = 0; j < 3; j++) px[o * 4 + j] = Math.min(255, hit ? cb[o * 3 + j] * s : I[j]) * (1 - e) + I[j] * e;
    px[o * 4 + 3] = hit ? 255 : 255 * e;
  }
  const img = sharp(px, { raw: { width: W, height: H, channels: 4 } }).resize(w, h, { kernel: "lanczos3" });
  return bg ? img.flatten({ background: bg }) : img;
}
