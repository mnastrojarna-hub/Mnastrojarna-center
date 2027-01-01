/**
 * LT28-08 – vírová mříž (podkovové víry) pro všechny nosné plochy draku najednou. Každý panel nese vázaný vír ve čtvrtině své
 * hloubky a podmínku obtékání ve třech čtvrtinách; volné víry jdou rovně dozadu. Prohnutí, kroucení a výchylky mění jen
 * směr normály. Stlačitelnost podle Prandtla a Glauerta (x/β). Postup: Katz, Plotkin: Low-Speed Aerodynamics, kap. 12;
 * indukovaný odpor v rovině daleko za letounem (Trefftz).
 *
 * Osy jako v modelu: x dozadu, y doprava, z nahoru; tady v metrech. Ustálený vztlakový odhad bez tloušťky a tření.
 */
import { at, camberSlope } from "./foil";
import { cutAt, RAD, spanOf, stations, type Craft, type Ctrl, type Surf, type SurfKind, type V3 } from "./craft";
import { hingeOf, pieces } from "./solids";

export type Strip = { surf: SurfKind; side: 1 | -1; /** střed čtvrtinové čáry [m] */ c4: V3; /** náběžná hrana uprostřed */ le: V3; chord: number; ds: number; y: number; z: number; n0: V3; a2: [number, number]; b2: [number, number]; cosL: number; from: number; to: number; ctrl?: string; /** přes trup: nosná část bez skutečné plochy */ inner: boolean };
type Panel = { a: V3; b: V3; /** odtoková hrana za koncem a, b */ ta: number; tb: number; cp: V3; n: V3; /** rohy na horní straně plochy, pro obrázek */ quad: [V3, V3, V3, V3]; area: number; strip: number; hinge?: { id: string; axis: V3; sign: number; at: V3 } };
export type Lattice = { strips: Strip[]; panels: Panel[]; ref: V3; S: number; b: number; c: number };
export type Flow = { /** ° */ alpha: number; beta: number; /** bezrozměrné rychlosti pb/2V, qc/2V, rb/2V */ p: number; q: number; r: number; /** výchylky ° podle názvu */ defl: Record<string, number> };
/** součinitele; CD je jen indukovaný odpor; momenty k vztažnému bodu: Cl pravé křídlo dolů +, Cm příď nahoru +, Cn příď doprava + */
export type Coef = { CL: number; CD: number; CY: number; Cl: number; Cm: number; Cn: number };
export type Loads = Coef & { gamma: Float64Array; /** síla na pás / q [m²] */ strip: V3[]; /** moment těchto sil ke čtvrtinovému bodu pásu / q [m³] */ torque: V3[]; cl: number[]; bySurf: Record<string, { CL: number; CY: number }> };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** otočení vektoru kolem jednotkové osy */
const spin = (v: V3, k: V3, t: number): V3 => {
  const [c, s, d, x] = [Math.cos(t), Math.sin(t), dot(k, v), cross(k, v)];
  return [0, 1, 2].map((i) => v[i] * c + x[i] * s + k[i] * d * (1 - c)) as V3;
};

/** `half` = pásů na polovinu rozpětí křídla, `nc` = panelů po hloubce */
export function lattice(c: Craft, ref: V3, size: { S: number; b: number; c: number }, half = 20, nc = 8): Lattice {
  const strips: Strip[] = [];
  const panels: Panel[] = [];
  for (const f of c.surfs) {
    const sts = stations(c, f);
    const L = spanOf(f);
    const fin = f.kind === "vtail";
    const inner = fin ? 0 : f.at[1];
    const H = L + inner;
    const n = Math.max(6, Math.round(f.kind === "wing" ? half : half * 0.6));
    // zhuštění ke konci plochy; kosinus přes celé rozpětí, u svislé plochy k oběma koncům
    const toTheta = (h: number) => (fin ? Math.acos(1 - (2 * h) / H) : Math.asin(Math.min(1, h / H)));
    const toH = (t: number) => (fin ? (H * (1 - Math.cos(t))) / 2 : H * Math.sin(t));
    const step = (fin ? Math.PI : Math.PI / 2) / n;
    const spans: { h0: number; h1: number; seg: number; ctrl?: Ctrl; inner: boolean }[] = [];
    if (inner > 1) spans.push({ h0: 0, h1: inner, seg: 0, inner: true });
    for (const p of pieces(c, f)) spans.push({ h0: inner + p.s0, h1: inner + p.s1, seg: p.seg, ctrl: p.ctrl, inner: false });
    for (const side of fin ? ([1] as const) : ([1, -1] as const))
      for (const w of spans) {
        const [t0, t1] = [toTheta(w.h0), toTheta(w.h1)];
        const k = Math.max(w.inner ? 1 : 2, Math.round((t1 - t0) / step));
        for (let i = 0; i < k; i++) {
          const [h0, h1] = [i ? toH(t0 + ((t1 - t0) * i) / k) : w.h0, i < k - 1 ? toH(t0 + ((t1 - t0) * (i + 1)) / k) : w.h1];
          // podmínka obtékání uprostřed úhlového dílku: u kosinového dělení je tak síť přesnější než v polovině pásu
          const hm = toH(t0 + ((t1 - t0) * (i + 0.5)) / k);
          addStrip(c, f, sts, side, h0, h1, hm, inner, w, nc, strips, panels);
        }
      }
  }
  return { strips, panels, ref: ref.map((v) => v / 1000) as V3, S: size.S / 1e6, b: size.b / 1000, c: size.c / 1000 };
}

function addStrip(c: Craft, f: Surf, sts: ReturnType<typeof stations>, side: 1 | -1, h0: number, h1: number, hm: number, inner: number, w: { seg: number; ctrl?: Ctrl; inner: boolean }, nc: number, strips: Strip[], panels: Panel[]): void {
  const fin = f.kind === "vtail";
  const sec = (h: number) => {
    const q = cutAt(sts, w.inner ? 0 : h - inner, w.inner ? 0 : w.seg);
    const le: V3 = w.inner ? [q.le[0], h, q.le[2]] : [...q.le];
    return { le: [le[0] / 1000, (side * le[1]) / 1000, le[2] / 1000] as V3, chord: q.chord / 1000, ends: [q.a, q.b] as const, w: (q.t * q.b.chord) / q.chord, t: q.t };
  };
  const [e0, e1, mid] = [sec(h0), sec(h1), sec(hm)];
  const pt = (e: typeof e0, x: number): V3 => [e.le[0] + x * e.chord, e.le[1], e.le[2]];
  /** výška střední plochy nad rovinou náběžné hrany (prohnutí a kroucení) [m] */
  const lift = (e: typeof e0, x: number) => {
    const [a, b] = e.ends.map((q) => (q.chord / 1000) * ((at(q.foil.up, x) + at(q.foil.lo, x)) / 2 - x * Math.tan(q.twist * RAD)));
    return a * (1 - e.t) + b * e.t;
  };
  const skin = (e: typeof e0, x: number): V3 => {
    const [a, b] = e.ends.map((q) => (q.chord / 1000) * (at(q.foil.up, x) - x * Math.tan(q.twist * RAD)));
    const up = a * (1 - e.t) + b * e.t + 0.004 * e.chord;
    return pt(e, x).map((v, i) => v + n0[i] * up) as V3;
  };
  const dy = e1.le[1] - e0.le[1];
  const dz = e1.le[2] - e0.le[2];
  const ds = Math.hypot(dy, dz);
  const n0: V3 = fin ? [0, 1, 0] : [0, (-side * dz) / ds, (side * dy) / ds];
  // vázaný vír vede tak, aby kladná cirkulace dávala sílu ve směru n0
  const flip = dot(cross([1, 0, 0], sub(e1.le, e0.le)), n0) < 0;
  const [A, B] = flip ? [e1, e0] : [e0, e1];
  const x = w.ctrl;
  const cut = x ? 1 - x.depth / 100 : 1;
  const aft = x ? Math.max(2, Math.round(nc * (1 - cut))) : 0;
  const fore = Math.max(2, nc - aft);
  const marks = [...Array.from({ length: fore }, (_, i) => (cut * i) / fore), ...Array.from({ length: aft }, (_, i) => cut + ((1 - cut) * i) / aft), 1];
  let hinge: Panel["hinge"];
  if (x) {
    const { a: h, dir: d } = hingeOf(c, x);
    const axis = unit([d[0], side * d[1], d[2]]);
    const grow = cross(axis, n0)[0] >= 0 ? 1 : -1;
    // křidélko: kladná výchylka = pravé nahoru, levé dolů
    hinge = { id: x.id, at: [h[0] / 1000, (side * h[1]) / 1000, h[2] / 1000], axis, sign: grow * (x.kind === "aileron" ? -side : 1) };
  }
  const id = strips.length;
  const from = panels.length;
  for (let i = 0; i < marks.length - 1; i++) {
    const [x0, x1] = [marks[i], marks[i + 1]];
    const bound = x0 + 0.25 * (x1 - x0);
    const ctrl = x0 + 0.75 * (x1 - x0);
    // mezi řezy je plocha přímková, sklon se proto prokládá v poměru délek tětiv, ne jen vzdálenosti
    const [ta, tb] = mid.ends.map((e) => e.twist * RAD - Math.atan(camberSlope(e.foil, ctrl)));
    const tilt = ta * (1 - mid.w) + tb * mid.w;
    // normála střední plochy i se sklonem napříč: u šípového křídla ho dává už prohnutí a kroucení a ve vybočení se projeví
    const [ct, st] = [Math.cos(tilt), Math.sin(tilt)];
    const rise = lift(e1, ctrl) - lift(e0, ctrl);
    const span = sub(pt(e1, ctrl), pt(e0, ctrl)).map((v, i) => v + n0[i] * rise) as V3;
    const nn = unit(cross(span, [ct, -st * n0[1], -st * n0[2]]));
    panels.push({
      a: pt(A, bound), b: pt(B, bound), ta: pt(A, 1)[0], tb: pt(B, 1)[0], cp: pt(mid, ctrl), strip: id, area: (x1 - x0) * mid.chord * ds,
      n: dot(nn, n0) < 0 ? [-nn[0], -nn[1], -nn[2]] : nn,
      quad: [skin(e0, x0), skin(e1, x0), skin(e1, x1), skin(e0, x1)],
      ...(x && x0 >= cut - 1e-9 ? { hinge } : {}),
    });
  }
  const c40 = pt(e0, 0.25);
  const c41 = pt(e1, 0.25);
  strips.push({
    surf: f.kind, side, c4: pt(mid, 0.25), le: mid.le, chord: mid.chord, ds, y: mid.le[1], z: mid.le[2], n0, from, to: panels.length, inner: w.inner,
    a2: [A.le[1], A.le[2]], b2: [B.le[1], B.le[2]], cosL: ds / Math.hypot(c41[0] - c40[0], ds), ...(x ? { ctrl: x.id } : {}),
  });
}

/** rychlost od podkovového víru jednotkové cirkulace; `core` = poloměr jádra u vlivu na jinou plochu */
function horseshoe(p: V3, A: V3, B: V3, beta: number, core: number, o: Float64Array): void {
  const ax = (p[0] - A[0]) / beta, ay = p[1] - A[1], az = p[2] - A[2];
  const bx = (p[0] - B[0]) / beta, by = p[1] - B[1], bz = p[2] - B[2];
  const la = Math.sqrt(ax * ax + ay * ay + az * az + core), lb = Math.sqrt(bx * bx + by * by + bz * bz + core);
  let u = 0, v = 0, w = 0;
  const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
  const den = la * lb + ax * bx + ay * by + az * bz;
  // bod na vlastním vázaném víru: jeho přímý příspěvek je nula
  if (cx * cx + cy * cy + cz * cz > 1e-18 * la * la * lb * lb && den > 1e-14) {
    const k = (1 / la + 1 / lb) / den;
    u += cx * k;
    v += cy * k;
    w += cz * k;
  }
  const da = la * (la - ax), db = lb * (lb - bx);
  if (da > 1e-16) {
    v += az / da;
    w -= ay / da;
  }
  if (db > 1e-16) {
    v -= bz / db;
    w += by / db;
  }
  o[0] = u / (4 * Math.PI * beta);
  o[1] = v / (4 * Math.PI);
  o[2] = w / (4 * Math.PI);
}

export class Vlm {
  readonly n: number;
  private lu: Float64Array;
  private piv: Int32Array;
  /** rychlosti ve středech vázaných vírů od jednotkových cirkulací */
  private U: Float64Array;
  private V: Float64Array;
  private W: Float64Array;
  private mid: V3[];
  private leg: V3[];
  constructor(readonly L: Lattice, readonly mach: number) {
    const P = L.panels;
    const n = (this.n = P.length);
    const beta = Math.sqrt(1 - mach * mach);
    const A = new Float64Array(n * n);
    [this.U, this.V, this.W] = [new Float64Array(n * n), new Float64Array(n * n), new Float64Array(n * n)];
    this.mid = P.map((p) => [0, 1, 2].map((i) => (p.a[i] + p.b[i]) / 2) as V3);
    this.leg = P.map((p) => sub(p.b, p.a));
    const o = new Float64Array(3);
    const S = L.strips;
    for (let i = 0; i < n; i++) {
      const own = S[P[i].strip].surf;
      for (let j = 0; j < n; j++) {
        const sj = S[P[j].strip];
        const core = sj.surf === own ? 0 : (0.25 * sj.ds) ** 2;
        horseshoe(P[i].cp, P[j].a, P[j].b, beta, core, o);
        A[i * n + j] = o[0] * P[i].n[0] + o[1] * P[i].n[1] + o[2] * P[i].n[2];
        horseshoe(this.mid[i], P[j].a, P[j].b, beta, core, o);
        this.U[i * n + j] = o[0];
        this.V[i * n + j] = o[1];
        this.W[i * n + j] = o[2];
      }
    }
    this.lu = A;
    this.piv = factor(A, n);
  }

  solve(f: Flow): Loads {
    const { L, n } = this;
    const [ca, sa, cb, sb] = [Math.cos(f.alpha * RAD), Math.sin(f.alpha * RAD), Math.cos(f.beta * RAD), Math.sin(f.beta * RAD)];
    const wind: V3 = [ca * cb, -sb, sa * cb];
    // otáčení letounu v osách modelu (x dozadu, z nahoru); vzduch se vůči letounu pohybuje opačně
    const om: V3 = [(-2 * f.p) / L.b, (2 * f.q) / L.c, (-2 * f.r) / L.b];
    const air = (p: V3): V3 => {
      const t = cross(om, sub(p, L.ref));
      return [wind[0] - t[0], wind[1] - t[1], wind[2] - t[2]];
    };
    const g = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const p = L.panels[i];
      const d = p.hinge ? (f.defl[p.hinge.id] ?? 0) * p.hinge.sign * RAD : 0;
      g[i] = -dot(air(p.cp), d ? spin(p.n, p.hinge!.axis, d) : p.n);
    }
    back(this.lu, this.piv, n, g);
    const strip: V3[] = L.strips.map(() => [0, 0, 0]);
    const torque: V3[] = L.strips.map(() => [0, 0, 0]);
    const F: V3 = [0, 0, 0];
    const M: V3 = [0, 0, 0];
    const add = (id: number, p: V3, q: V3): void => {
      const m = cross(sub(p, L.ref), q);
      const mt = cross(sub(p, L.strips[id].c4), q);
      for (let t = 0; t < 3; t++) {
        F[t] += q[t];
        M[t] += m[t];
        strip[id][t] += q[t];
        torque[id][t] += mt[t];
      }
    };
    for (let i = 0; i < n; i++) {
      const v = air(this.mid[i]);
      for (let j = 0, k = i * n; j < n; j++, k++) {
        v[0] += this.U[k] * g[j];
        v[1] += this.V[k] * g[j];
        v[2] += this.W[k] * g[j];
      }
      // síla na vázaný vír dělená dynamickým tlakem: 2·Γ·(v × l)
      const P = L.panels[i];
      add(P.strip, this.mid[i], cross(v, this.leg[i]).map((t) => 2 * g[i] * t) as V3);
      // část volných vírů ležící na ploše: nese sílu, jen když vzduch jde napříč (vybočení, klonění, zatáčení)
      for (const [e, te, k] of [[P.a, P.ta, -1], [P.b, P.tb, 1]] as [V3, number, number][]) {
        const at: V3 = [(e[0] + te) / 2, e[1], e[2]];
        const u = air(at);
        const l = 2 * g[i] * k * (te - e[0]);
        add(P.strip, at, [0, u[2] * l, -u[1] * l]);
      }
    }
    const lift = (q: V3) => q[2] * ca - q[0] * sa;
    const gs = L.strips.map((s) => {
      let t = 0;
      for (let i = s.from; i < s.to; i++) t += g[i];
      return t;
    });
    // indukovaný odpor: svislá rychlost daleko za letounem v rovině kolmé na volné víry
    let di = 0;
    L.strips.forEach((s, i) => {
      let w = 0;
      L.strips.forEach((t, j) => {
        for (const [[y, z], k] of [[t.a2, -gs[j]], [t.b2, gs[j]]] as [[number, number], number][]) {
          const [ry, rz] = [s.y - y, s.z - z];
          const r2 = ry * ry + rz * rz + (t.surf === s.surf ? 0 : (0.25 * t.ds) ** 2);
          w += ((k / (2 * Math.PI * r2)) * (-rz * s.n0[1] + ry * s.n0[2]));
        }
      });
      di -= gs[i] * w * s.ds;
    });
    const bySurf: Loads["bySurf"] = {};
    L.strips.forEach((s, i) => {
      const r = (bySurf[s.surf] ??= { CL: 0, CY: 0 });
      r.CL += lift(strip[i]) / L.S;
      r.CY += strip[i][1] / L.S;
    });
    return {
      CL: lift(F) / L.S, CD: di / L.S, CY: F[1] / L.S, Cl: -M[0] / (L.S * L.b), Cm: M[1] / (L.S * L.c), Cn: -M[2] / (L.S * L.b),
      gamma: g, strip, torque, cl: L.strips.map((s, i) => dot(strip[i], s.n0) / (s.chord * s.ds)), bySurf,
    };
  }
  /** rohy panelu i s výchylkou [m] */
  corners(i: number, defl: Record<string, number>): V3[] {
    const { quad, hinge: h } = this.L.panels[i];
    const d = h ? (defl[h.id] ?? 0) * h.sign * RAD : 0;
    return d ? quad.map((p) => spin(sub(p, h!.at), h!.axis, d).map((v, k) => v + h!.at[k]) as V3) : quad;
  }
  /** rozdíl tlakových součinitelů na panelech (spodní − horní strana) */
  dcp(r: Loads): Float64Array {
    return Float64Array.from(this.L.panels, (p, i) => (2 * r.gamma[i] * this.L.strips[p.strip].ds) / p.area);
  }
}

/** rozklad LU s výběrem řádku, na místě */
function factor(A: Float64Array, n: number): Int32Array {
  const piv = new Int32Array(n);
  for (let k = 0; k < n; k++) {
    let m = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(A[i * n + k]) > Math.abs(A[m * n + k])) m = i;
    piv[k] = m;
    if (m !== k) {
      const t = A.slice(k * n, k * n + n);
      A.copyWithin(k * n, m * n, m * n + n);
      A.set(t, m * n);
    }
    const d = A[k * n + k];
    if (Math.abs(d) < 1e-14) throw new Error("vlm: singular");
    const top = A.subarray(k * n, k * n + n);
    for (let i = k + 1; i < n; i++) {
      const row = A.subarray(i * n, i * n + n);
      const f = (row[k] /= d);
      if (f) for (let j = k + 1; j < n; j++) row[j] -= f * top[j];
    }
  }
  return piv;
}
function back(A: Float64Array, piv: Int32Array, n: number, x: Float64Array): void {
  for (let k = 0; k < n; k++) {
    const m = piv[k];
    if (m !== k) [x[k], x[m]] = [x[m], x[k]];
  }
  for (let i = 1; i < n; i++) {
    let t = x[i];
    for (let j = 0; j < i; j++) t -= A[i * n + j] * x[j];
    x[i] = t;
  }
  for (let i = n - 1; i >= 0; i--) {
    let t = x[i];
    for (let j = i + 1; j < n; j++) t -= A[i * n + j] * x[j];
    x[i] = t / A[i * n + i];
  }
}
