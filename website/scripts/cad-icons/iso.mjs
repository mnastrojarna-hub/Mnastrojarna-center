/**
 * UI26-01: malý izometrický kreslič ikon MNCADu (vlastní tvorba, bez knihoven). Scéna = seznam primitiv s rolí
 * (base = základ, add = přidaný materiál, cut = odebraný, ref = reference, ink = popis, paper = papír) a osvětlením plochy;
 * vzhled dodává až styl (styles.mjs). Jedna mřížka 48 × 48, jeden úhel pohledu (2 : 1), světlo zleva shora.
 */
export const f = (n) => String(Math.round(n * 100) / 100);
const K = 0.5522847498;
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];

export function scene(oy, h = 1.1, ox = 24) {
  const out = [];
  const P = (x, y, z) => [ox + (x - y), oy + (x + y) / 2 - z * h];
  const D = (v) => [v[0] - v[1], (v[0] + v[1]) / 2 - v[2] * h]; // směr
  const pts = (l) => "M" + l.map((p) => p.map(f).join(" ")).join("L") + "Z";
  const fill = (role, shade, d) => out.push({ k: "fill", role, shade, d });
  const stroke = (role, d, w, o = {}) => out.push({ k: "stroke", role, d, w, ...o });
  /** oblouk kružnice (střed c, osy u, v, poloměr r) od úhlu a do b jako kubiky */
  const arcPts = (c, u, v, r, a, b) => {
    const C = P(...c), U = D(u), V = D(v);
    const at = (t) => [C[0] + r * (Math.cos(t) * U[0] + Math.sin(t) * V[0]), C[1] + r * (Math.cos(t) * U[1] + Math.sin(t) * V[1])];
    const dt = (t) => [r * (-Math.sin(t) * U[0] + Math.cos(t) * V[0]), r * (-Math.sin(t) * U[1] + Math.cos(t) * V[1])];
    const n = Math.max(1, Math.ceil(Math.abs(b - a) / (Math.PI / 2) - 1e-9));
    const s = (b - a) / n, k = (4 / 3) * Math.tan(s / 4);
    let d = "";
    for (let i = 0; i < n; i++) {
      const p = at(a + i * s), q = at(a + (i + 1) * s), dp = dt(a + i * s), dq = dt(a + (i + 1) * s);
      d += `C${f(p[0] + k * dp[0])} ${f(p[1] + k * dp[1])} ${f(q[0] - k * dq[0])} ${f(q[1] - k * dq[1])} ${f(q[0])} ${f(q[1])}`;
    }
    return { start: at(a), end: at(b), d };
  };
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const disc = (c, u, v, r) => { const a = arcPts(c, u, v, r, 0, 2 * Math.PI); return `M${a.start.map(f).join(" ")}${a.d}Z`; };
  const s = {
    out, P, pts, fill, stroke, arcPts, disc, X, Y, Z,
    face: (role, shade, l) => fill(role, shade, pts(l.map((p) => P(...p)))),
    box(role, x0, y0, z0, x1, y1, z1) {
      s.face(role, "left", [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]);
      s.face(role, "right", [[x1, y1, z0], [x1, y0, z0], [x1, y0, z1], [x1, y1, z1]]);
      s.face(role, "top", [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    },
    /** válec s libovolnou osou w (u, v = rovina podstavy); vidět je konec b */
    cyl(role, a, b, u, v, r, capShade = "top") {
      const U = D(u), V = D(v), W = [P(...b)[0] - P(...a)[0], P(...b)[1] - P(...a)[1]];
      let t = Math.atan2(cross(V, W), cross(U, W));
      // strana dál od konce b (viditelný oblouk vzdálené podstavy)
      const mid = t + Math.PI / 2, m = [Math.cos(mid) * U[0] + Math.sin(mid) * V[0], Math.cos(mid) * U[1] + Math.sin(mid) * V[1]];
      if (m[0] * W[0] + m[1] * W[1] > 0) t += Math.PI;
      const lo = arcPts(a, u, v, r, t, t + Math.PI), hi = arcPts(b, u, v, r, t + Math.PI, t);
      fill(role, "curve", `M${lo.start.map(f).join(" ")}${lo.d}L${hi.start.map(f).join(" ")}${hi.d}Z`);
      fill(role, capShade, disc(b, u, v, r));
    },
    cylZ: (role, x, y, z0, z1, r) => s.cyl(role, [x, y, z0], [x, y, z1], X, Y, r),
    /** díra ve vodorovné ploše: stěna díry (barva operace) a tmavé dno */
    holeZ(role, x, y, z, r, depth) {
      const top = disc([x, y, z], X, Y, r);
      fill(role, "wall", top);
      out.push({ k: "fill", role, shade: "deep", d: disc([x, y, z - depth], X, Y, r), clip: top });
    },
    line: (role, a, b, w, o) => stroke(role, `M${P(...a).map(f).join(" ")}L${P(...b).map(f).join(" ")}`, w, o),
    l2: (role, a, b, w, o) => stroke(role, `M${a.map(f).join(" ")}L${b.map(f).join(" ")}`, w, o),
    /** plná šipka ve 2D z a do b (tloušťka w, hlava hw × hl) */
    arrow(role, a, b, w, hw, hl, shade = "flat") {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-t[1], t[0]];
      const q = (l, o) => [a[0] + t[0] * l + n[0] * o, a[1] + t[1] * l + n[1] * o];
      fill(role, shade, pts([q(0, -w / 2), q(L - hl, -w / 2), q(L - hl, -hw / 2), q(L, 0), q(L - hl, hw / 2), q(L - hl, w / 2), q(0, w / 2)]));
    },
    head(role, tip, from, hw, hl) {
      const L = Math.hypot(tip[0] - from[0], tip[1] - from[1]), t = [(tip[0] - from[0]) / L, (tip[1] - from[1]) / L], n = [-t[1], t[0]];
      const b = [tip[0] - t[0] * hl, tip[1] - t[1] * hl];
      fill(role, "flat", pts([tip, [b[0] + (n[0] * hw) / 2, b[1] + (n[1] * hw) / 2], [b[0] - (n[0] * hw) / 2, b[1] - (n[1] * hw) / 2]]));
    },
    dot: (role, p, r) => fill(role, "flat", `M${f(p[0] - r)} ${f(p[1])}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`),
    rect: (role, shade, x, y, w, hh, r = 0) => fill(role, shade, r ? `M${f(x + r)} ${f(y)}h${f(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${f(hh - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${f(2 * r - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${f(2 * r - hh)}a${r} ${r} 0 0 1 ${r} ${-r}Z` : `M${f(x)} ${f(y)}h${f(w)}v${f(hh)}h${f(-w)}Z`),
  };
  return s;
}
