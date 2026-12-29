/**
 * Kreslení velké sestavy procesorem bez WebGL (vlna 27, P0 „otáčení na počítači bez grafické karty“).
 *
 * Když prohlížeč kartu nepoužívá, počítá WebGL emulátor (SwiftShader): každý vrchol i bod prochází obecným shaderem a hotový obraz
 * se ještě kopíruje zpět. Tenhle rasterizér umí jen to, co sestava potřebuje – plochy s jednou barvou dílu a stínováním z normál,
 * hrany, řez, průhlednost – a je proto mnohem rychlejší. Obraz se dělí na vodorovné pruhy, každý kreslí jiné vlákno (raster.worker.ts).
 *
 * - Jas se počítá ve vrcholech, barva se bere z tabulky (barva dílu × jas), takže bod obrazu stojí jedno porovnání a dva zápisy.
 * - Díly jdou zepředu dozadu; díl celý schovaný za už nakresleným se přeskočí (hrubá mapa hloubek po 8 × 8 bodech). Vynechá se jen to,
 *   co vidět není, takže nic nechybí.
 * - Hloubka je 1/w (v rovnoběžném promítání −z): v obraze je lineární a větší = blíž.
 *
 * Bez závislostí na prohlížeči i three.js.
 */

export type CpuMesh = {
  pos: Float32Array;
  nrm: Float32Array | Int8Array;
  idx: Uint32Array;
  /** díl s barvami ploch: barvy (lineární RGB 0–1) a pořadí barvy každého trojúhelníku; nahrazují barvu dílu */
  paint?: { colors: [number, number, number][]; of: Uint16Array } | null;
};
export type CpuGeo = CpuMesh & { lines: Float32Array | null; lod: CpuMesh | null };
export type CpuItem = {
  geo: number;
  /** matice 4 × 4 po sloupcích */
  m: ArrayLike<number>;
  /** koule dílu ve světě */
  s: [number, number, number, number];
  /** barva plochy (lineární RGB 0–1), null = bez ploch (drátový model) */
  c: [number, number, number] | null;
  a: number;
  /** přičtené vyzáření (vybraný, zvýrazněný díl) */
  em?: [number, number, number];
  /** barva hran (lineární), null = bez hran */
  e: [number, number, number] | null;
  ea: number;
  /** vidět i z rubu */
  open?: boolean;
  /** barva čela řezu (lineární) */
  cap?: [number, number, number];
  /** bez stínování (skryté hrany) */
  flat?: boolean;
};
/** pomocná grafika ve světě: čáry (dvojice bodů) nebo trojúhelníky jedné barvy */
export type CpuExtra = { kind: "lines" | "tris"; p: Float32Array; c: [number, number, number]; a: number; depth: boolean };
export type CpuView = {
  w: number;
  h: number;
  /** projekce × pohled (po sloupcích) */
  vp: ArrayLike<number>;
  eye: [number, number, number];
  /** směr pohledu ve světě */
  fwd: [number, number, number];
  persp: boolean;
  /** pixely na jednotku ve vzdálenosti 1 (rovnoběžně kdekoli) */
  k: number;
  near: number;
  /** směr ke světlu, které nese kamera (jednotkový) */
  light: [number, number, number];
  /** poloměr dílu v bodech: pod `lod` hrubší síť, pod `edge` bez hran, pod `cull` se nekreslí */
  lod: number;
  edge: number;
  cull: number;
  /** rovina řezu n·p + d ≥ 0 zůstává */
  clip?: [number, number, number, number] | null;
  /** posun vzorku uvnitř bodu (vyhlazení) */
  jx?: number;
  jy?: number;
};
export type CpuStats = { parts: number; hidden: number; tris: number; lines: number };

const RAMP = 256;
const aces = (r: number, g: number, b: number): [number, number, number] => {
  // stejné mapování tónů jako three.js (ACESFilmic, expozice 1,05)
  const x = 1.05 / 0.6;
  [r, g, b] = [r * x, g * x, b * x];
  const m = [0.59719 * r + 0.35458 * g + 0.04823 * b, 0.076 * r + 0.90834 * g + 0.01566 * b, 0.0284 * r + 0.13383 * g + 0.83777 * b].map((v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081));
  return [1.60475 * m[0] - 0.53108 * m[1] - 0.07367 * m[2], -0.10208 * m[0] + 1.10813 * m[1] - 0.00605 * m[2], -0.00327 * m[0] - 0.07276 * m[1] + 1.07602 * m[2]];
};
const srgb = (v: number) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255));
const pack = (r: number, g: number, b: number) => ((255 << 24) | (srgb(b) << 16) | (srgb(g) << 8) | srgb(r)) >>> 0;

/** největší jas v tabulce; osvětlení viz `LIGHT` */
const MAX_I = 2.8;
/**
 * Osvětlení okna (viewport.tsx: prostředí místnosti, obloha, světlo na kameře) nahrazené součtem: stálá část, sklon normály vzhůru a do
 * stran, světlo z kamery. Koeficienty = nejmenší čtverce proti kouli kreslené přes WebGL (6 barev × 8 pohledů, průměrná odchylka 14/255;
 * zbytek jsou odlesky oken místnosti, které tenhle model nemá).
 */
export const LIGHT = { base: 1.44, up: 0.56, y: 0.635, key: 0.103, color: 0.8, spec: 0.02 };

function ramp(c: [number, number, number], em: [number, number, number] | undefined, flat: boolean | undefined): Uint32Array {
  const out = new Uint32Array(RAMP);
  for (let i = 0; i < RAMP; i++) {
    if (flat) {
      out[i] = pack(c[0], c[1], c[2]);
      continue;
    }
    const v = (i / (RAMP - 1)) * MAX_I;
    const f = (x: number, e: number) => v * (x * LIGHT.color + LIGHT.spec) + e;
    out[i] = pack(...aces(f(c[0], em?.[0] ?? 0), f(c[1], em?.[1] ?? 0), f(c[2], em?.[2] ?? 0)));
  }
  return out;
}

type Buf = { sx: Float64Array; sy: Float64Array; sd: Float64Array; si: Float64Array; cw: Float64Array };
const TILE = 3; // 8 × 8 bodů

/** Kreslí pruh řádků `y0`–`y1` obrazu `w` × `h`. */
export class CpuRaster {
  geos = new Map<number, CpuGeo>();
  items: CpuItem[] = [];
  extras: CpuExtra[] = [];
  private ramps = new Map<string, Uint32Array>();
  private z: Float32Array = new Float32Array(0);
  private px: Uint32Array = new Uint32Array(0);
  private tile = new Float32Array(0);
  private tw = 0;
  private th = 0;
  private b: Buf = { sx: new Float64Array(0), sy: new Float64Array(0), sd: new Float64Array(0), si: new Float64Array(0), cw: new Float64Array(0) };
  private depth = new Float64Array(0);
  private size = new Float64Array(0);
  private box = new Int32Array(0);
  private drawn = new Uint8Array(0);
  private readonly o = new Float64Array(12);
  private w = 0;
  private h = 0;
  private y0 = 0;
  private y1 = 0;
  stats: CpuStats = { parts: 0, hidden: 0, tris: 0, lines: 0 };

  private rampOf(it: CpuItem, cap = false, own?: [number, number, number]): Uint32Array {
    const c = cap ? it.cap! : (own ?? it.c!);
    const key = `${c.join()}|${cap ? "" : (it.em?.join() ?? "")}|${cap || it.flat ? 1 : 0}`;
    let r = this.ramps.get(key);
    if (!r) {
      if (this.ramps.size > 2000) this.ramps.clear();
      this.ramps.set(key, (r = cap ? new Uint32Array(RAMP).fill(pack(...c)) : ramp(c, it.em, it.flat)));
    }
    return r;
  }

  render(v: CpuView, y0: number, y1: number, out: Uint32Array): void {
    const { w, h } = v;
    const rows = y1 - y0;
    this.w = w;
    this.h = h;
    this.y0 = y0;
    this.y1 = y1;
    this.px = out;
    if (this.z.length !== w * rows) this.z = new Float32Array(w * rows);
    this.z.fill(v.persp ? 0 : -Infinity);
    out.fill(0);
    this.tw = (w + 7) >> TILE;
    this.th = (rows + 7) >> TILE;
    if (this.tile.length !== this.tw * this.th) this.tile = new Float32Array(this.tw * this.th);
    this.tile.fill(v.persp ? 0 : -Infinity);
    const st = (this.stats = { parts: 0, hidden: 0, tris: 0, lines: 0 });

    const vp = v.vp;
    const { items } = this;
    // ── co je v pruhu, zepředu dozadu ──
    const order: number[] = [];
    const n = items.length;
    if (this.size.length < n) {
      this.depth = new Float64Array(n * 2);
      this.size = new Float64Array(n * 2);
      this.box = new Int32Array(n * 8);
      this.drawn = new Uint8Array(n * 2);
    }
    const { depth, size, box, drawn } = this;
    drawn.fill(0);
    const cl = v.clip;
    for (let i = 0; i < n; i++) {
      const it = items[i];
      const [x, y, z, r] = it.s;
      if (cl && cl[0] * x + cl[1] * y + cl[2] * z + cl[3] < -r) continue;
      const dv = (x - v.eye[0]) * v.fwd[0] + (y - v.eye[1]) * v.fwd[1] + (z - v.eye[2]) * v.fwd[2];
      let px: number;
      if (v.persp) {
        if (dv < -r) continue;
        const near = Math.max(dv - r, v.near);
        px = (r / Math.max(dv, v.near, r)) * v.k;
        if (px < v.cull) continue;
        if (dv <= r * 1.5 + v.near) {
          box.set([0, y0, w - 1, y1 - 1], i * 4); // kamera skoro v dílu – bez odhadu
          depth[i] = 1 / near;
          size[i] = Infinity;
          order.push(i);
          continue;
        }
        depth[i] = 1 / near;
      } else {
        px = r * v.k;
        if (px < v.cull) continue;
        depth[i] = -(dv - r);
      }
      const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
      const sx = (((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / cw) * 0.5 + 0.5) * w;
      const sy = (0.5 - ((vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / cw) * 0.5) * h;
      // koule v perspektivě se na kraji protáhne; dělení vzdáleností bližšího okraje je horní mez
      const e = (v.persp ? (r / (dv - r)) * v.k * 1.15 : px) + 1;
      const [bx0, by0, bx1, by1] = [Math.floor(sx - e), Math.floor(sy - e), Math.ceil(sx + e), Math.ceil(sy + e)];
      if (bx1 < 0 || bx0 >= w || by1 < y0 || by0 >= y1) continue;
      box.set([Math.max(0, bx0), Math.max(y0, by0), Math.min(w - 1, bx1), Math.min(y1 - 1, by1)], i * 4);
      size[i] = px;
      order.push(i);
    }
    order.sort((a, b) => depth[b] - depth[a]);
    // ── neprůhledné plochy ──
    const solid = order.filter((i) => items[i].c && items[i].a >= 1);
    let tris = 0;
    let next = 2000;
    for (const i of solid) {
      if (tris > next) {
        this.coarse();
        next = tris * 1.6 + 2000;
      }
      if (this.covered(box, i, depth[i])) {
        st.hidden++;
        continue;
      }
      drawn[i] = 1;
      st.parts++;
      tris += this.solidItem(items[i], v, size[i]);
    }
    st.tris = tris;
    // ── hrany ──
    const wire = order.filter((i) => items[i].e && (size[i] >= v.edge || !items[i].c));
    if (wire.length) {
      this.coarse();
      for (const i of wire) if ((!items[i].c || items[i].a < 1 || drawn[i]) && !this.covered(box, i, depth[i])) this.edges(items[i], v);
    }
    // ── průhledné odzadu dopředu ──
    for (let j = order.length - 1; j >= 0; j--) {
      const it = items[order[j]];
      if (!it.c || it.a >= 1 || this.covered(box, order[j], depth[order[j]])) continue;
      st.parts++;
      this.solidItem(it, v, size[order[j]]);
    }
    for (const x of this.extras) this.extra(x, v);
  }

  /** nejvzdálenější hloubka v každém čtverci 8 × 8 */
  private coarse() {
    const { z, tile, tw, th, w } = this;
    const rows = this.y1 - this.y0;
    for (let ty = 0; ty < th; ty++) {
      const ye = Math.min(rows, (ty + 1) << TILE);
      for (let tx = 0; tx < tw; tx++) {
        const xs = tx << TILE;
        const xe = Math.min(w, xs + 8);
        let m = Infinity;
        for (let y = ty << TILE; y < ye; y++) {
          for (let o = y * w + xs, e = y * w + xe; o < e; o++) if (z[o] < m) m = z[o];
          if (m === 0 || m === -Infinity) break;
        }
        tile[ty * tw + tx] = m;
      }
    }
  }
  private covered(box: Int32Array, i: number, d: number): boolean {
    const { tile, tw, y0 } = this;
    const [tx0, tx1] = [box[i * 4] >> TILE, box[i * 4 + 2] >> TILE];
    const [ty0, ty1] = [(box[i * 4 + 1] - y0) >> TILE, (box[i * 4 + 3] - y0) >> TILE];
    if ((tx1 - tx0) * (ty1 - ty0) > 2000) return false;
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) if (tile[y * tw + x] < d) return false;
    return true;
  }

  private room(n: number) {
    if (this.b.sx.length >= n) return;
    const m = Math.ceil(n * 1.5);
    this.b = { sx: new Float64Array(m), sy: new Float64Array(m), sd: new Float64Array(m), si: new Float64Array(m), cw: new Float64Array(m) };
  }

  /** matice dílu × pohled, rovnou na body obrazu: x·w', y·w', w' (po řádcích) */
  private mat(it: CpuItem, v: CpuView): Float64Array {
    const { vp } = v;
    const { m } = it;
    const { o } = this;
    for (let c = 0; c < 4; c++) {
      const a0 = m[c * 4];
      const a1 = m[c * 4 + 1];
      const a2 = m[c * 4 + 2];
      const a3 = m[c * 4 + 3];
      const x = vp[0] * a0 + vp[4] * a1 + vp[8] * a2 + vp[12] * a3;
      const y = vp[1] * a0 + vp[5] * a1 + vp[9] * a2 + vp[13] * a3;
      const q = vp[3] * a0 + vp[7] * a1 + vp[11] * a2 + vp[15] * a3;
      const jx = v.jx ?? 0;
      const jy = v.jy ?? 0;
      o[c] = (x * 0.5 + q * 0.5) * v.w + q * jx;
      o[4 + c] = (q * 0.5 - y * 0.5) * v.h + q * jy;
      o[8 + c] = v.persp ? q : -(v.fwd[0] * a0 + v.fwd[1] * a1 + v.fwd[2] * a2 + (c === 3 ? -(v.fwd[0] * v.eye[0] + v.fwd[1] * v.eye[1] + v.fwd[2] * v.eye[2]) : 0));
    }
    return o;
  }

  private solidItem(it: CpuItem, v: CpuView, size: number): number {
    const g = this.geos.get(it.geo);
    if (!g) return 0;
    const mesh = g.lod && size < v.lod ? g.lod : g;
    const { pos, nrm, idx } = mesh;
    const nv = pos.length / 3;
    this.room(nv);
    const { sx, sy, sd, si } = this.b;
    const o = this.mat(it, v);
    const m = it.m;
    // světla v souřadnicích dílu: jas ve vrcholu = pár násobení; normály jsou jednotkové, měřítko dílu se vydělí
    const q = 1 / (Math.hypot(m[0], m[1], m[2]) || 1);
    const ns = nrm instanceof Int8Array ? q / 127 : q;
    const L = v.light;
    const kx = (m[0] * L[0] + m[1] * L[1] + m[2] * L[2]) * ns;
    const ky = (m[4] * L[0] + m[5] * L[1] + m[6] * L[2]) * ns;
    const kz = (m[8] * L[0] + m[9] * L[1] + m[10] * L[2]) * ns;
    const S = (RAMP - 1) / MAX_I;
    const ux = (m[2] * LIGHT.up + m[1] * LIGHT.y) * ns * S;
    const uy = (m[6] * LIGHT.up + m[5] * LIGHT.y) * ns * S;
    const uz = (m[10] * LIGHT.up + m[9] * LIGHT.y) * ns * S;
    const base = LIGHT.base * S;
    const kk = LIGHT.key * S;
    const two = !!it.open;
    const persp = v.persp;
    // díl protnutý přední rovinou kamery nebo řezem: trojúhelníky se ořezávají jednotlivě
    const [cx, cy, cz, cr] = it.s;
    const cl = v.clip && v.clip[0] * cx + v.clip[1] * cy + v.clip[2] * cz + v.clip[3] < cr ? v.clip : null;
    let clip = !!cl;
    for (let i = 0, p = 0; i < nv; i++, p += 3) {
      const x = pos[p];
      const y = pos[p + 1];
      const z = pos[p + 2];
      const c = o[8] * x + o[9] * y + o[10] * z + o[11];
      const nx = nrm[p];
      const ny = nrm[p + 1];
      const nz = nrm[p + 2];
      let kd = nx * kx + ny * ky + nz * kz;
      if (kd < 0) kd = two ? -kd : 0;
      const l = base + kk * kd + nx * ux + ny * uy + nz * uz;
      si[i] = l < 0 ? 0 : l > 254 ? 254 : l;
      if (persp) {
        if (c < v.near) clip = true;
        const t = 1 / c;
        sx[i] = (o[0] * x + o[1] * y + o[2] * z + o[3]) * t;
        sy[i] = (o[4] * x + o[5] * y + o[6] * z + o[7]) * t;
        sd[i] = t;
      } else {
        sx[i] = o[0] * x + o[1] * y + o[2] * z + o[3];
        sy[i] = o[4] * x + o[5] * y + o[6] * z + o[7];
        sd[i] = c;
      }
    }
    const ramps = mesh.paint ? mesh.paint.colors.map((c) => this.rampOf(it, false, c)) : [this.rampOf(it)];
    const of = mesh.paint?.of;
    // zrcadlený díl má opačný smysl trojúhelníků; v obraze jde osa y dolů, přední strana má tedy plochu zápornou
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
    const sgn = det < 0 ? 1 : -1;
    if (clip) {
      this.clipped(it, v, mesh, o, cl, ramps, sgn);
      return idx.length / 3;
    }
    const [ya, yb] = [this.y0, this.y1];
    const W = this.w;
    const blend = it.a < 1 ? it.a : 0;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t];
      const b = idx[t + 1];
      const c = idx[t + 2];
      const ay = sy[a];
      const by = sy[b];
      const cyy = sy[c];
      if ((ay < ya && by < ya && cyy < ya) || (ay > yb && by > yb && cyy > yb)) continue;
      const ax = sx[a];
      const area = (sx[b] - ax) * (cyy - ay) - (sx[c] - ax) * (by - ay);
      if (!two && area * sgn <= 0) continue;
      if (area === 0 || (ax < 0 && sx[b] < 0 && sx[c] < 0) || (ax > W && sx[b] > W && sx[c] > W)) continue;
      this.tri(ax, ay, sd[a], si[a], sx[b], by, sd[b], si[b], sx[c], cyy, sd[c], si[c], area, ramps[of ? of[t / 3] : 0], blend);
    }
    return idx.length / 3;
  }

  /** trojúhelník se stínováním a hloubkou; `blend` > 0 = přes to, co už je nakreslené, bez zápisu hloubky */
  private tri(ax: number, ay: number, ad: number, ai: number, bx: number, by: number, bd: number, bi: number, cx: number, cy: number, cd: number, ci: number, area: number, rmp: Uint32Array, blend: number) {
    const q = 1 / area;
    const d1 = bd - ad;
    const d2 = cd - ad;
    const x1 = bx - ax;
    const x2 = cx - ax;
    const y1 = by - ay;
    const y2 = cy - ay;
    const ddx = (d1 * y2 - d2 * y1) * q;
    const ddy = (d2 * x1 - d1 * x2) * q;
    // jako polygonOffset v 3D okně: šikmá plocha ustoupí o změnu hloubky na jeden bod, takže hrana na ní nemizí a zakrytá neprosvítá
    ad -= Math.max(ddx < 0 ? -ddx : ddx, ddy < 0 ? -ddy : ddy);
    const i1 = bi - ai;
    const i2 = ci - ai;
    const idx = (i1 * y2 - i2 * y1) * q;
    const idy = (i2 * x1 - i1 * x2) * q;
    // vrcholy shora dolů
    let tx = ax;
    let ty = ay;
    let mx = bx;
    let my = by;
    let lx = cx;
    let ly = cy;
    let s: number;
    if (my < ty) (s = tx), (tx = mx), (mx = s), (s = ty), (ty = my), (my = s);
    if (ly < ty) (s = tx), (tx = lx), (lx = s), (s = ty), (ty = ly), (ly = s);
    if (ly < my) (s = mx), (mx = lx), (lx = s), (s = my), (my = ly), (ly = s);
    let y = Math.ceil(ty - 0.5);
    let ye = Math.ceil(ly - 0.5);
    if (y < this.y0) y = this.y0;
    if (ye > this.y1) ye = this.y1;
    if (y >= ye) return;
    const { z, px } = this;
    const W = this.w;
    const long = (lx - tx) / (ly - ty);
    const up = my > ty ? (mx - tx) / (my - ty) : 0;
    const dn = ly > my ? (lx - mx) / (ly - my) : 0;
    for (; y < ye; y++) {
      const yc = y + 0.5;
      const xa = tx + (yc - ty) * long;
      const xb = yc < my ? tx + (yc - ty) * up : mx + (yc - my) * dn;
      let x0 = Math.ceil((xa < xb ? xa : xb) - 0.5);
      let x9 = Math.ceil((xa < xb ? xb : xa) - 0.5);
      if (x0 < 0) x0 = 0;
      if (x9 > W) x9 = W;
      if (x0 >= x9) continue;
      const dx = x0 + 0.5 - ax;
      const dy = yc - ay;
      let d = ad + dx * ddx + dy * ddy;
      let i = ai + dx * idx + dy * idy;
      const row = (y - this.y0) * W;
      if (blend) {
        for (let o = row + x0, e = row + x9; o < e; o++, d += ddx, i += idx) if (d > z[o]) px[o] = mix(px[o], rmp[i & 255], blend);
      } else {
        for (let o = row + x0, e = row + x9; o < e; o++, d += ddx, i += idx)
          if (d > z[o]) {
            z[o] = d;
            px[o] = rmp[i & 255];
          }
      }
    }
  }

  /** ořez přední rovinou kamery a rovinou řezu; rub ve viděném řezu dá barvu čela v rovině řezu (plný díl vypadá uříznutý, ne dutý) */
  private clipped(it: CpuItem, v: CpuView, mesh: CpuMesh, o: Float64Array, cl: CpuView["clip"] | null, ramps: Uint32Array[], sgn: number) {
    const { pos, idx } = mesh;
    const { si } = this.b;
    const { m } = it;
    const cap = cl && it.cap && !it.open && it.a >= 1 ? this.rampOf(it, true) : null;
    // rovina řezu v souřadnicích dílu
    const pl = cl ? [cl[0] * m[0] + cl[1] * m[1] + cl[2] * m[2], cl[0] * m[4] + cl[1] * m[5] + cl[2] * m[6], cl[0] * m[8] + cl[1] * m[9] + cl[2] * m[10], cl[0] * m[12] + cl[1] * m[13] + cl[2] * m[14] + cl[3]] : null;
    const depth = cap ? planeDepth(cl!, v) : null;
    let P: number[][] = [];
    let N: number[][] = [];
    const cut = (f: (p: number[]) => number) => {
      N = [];
      for (let k = 0; k < P.length; k++) {
        const p = P[k];
        const r = P[(k + 1) % P.length];
        const fp = f(p);
        const fr = f(r);
        if (fp >= 0) N.push(p);
        if (fp >= 0 !== fr >= 0) {
          const t = fp / (fp - fr);
          N.push(p.map((x, j) => x + (r[j] - x) * t));
        }
      }
      P = N;
    };
    const blend = it.a < 1 ? it.a : 0;
    const of = mesh.paint?.of;
    for (let t = 0; t < idx.length; t += 3) {
      const rmp = ramps[of ? of[t / 3] : 0];
      P = [0, 1, 2].map((j) => {
        const i = idx[t + j];
        return [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], si[i]];
      });
      if (pl) cut((p) => pl[0] * p[0] + pl[1] * p[1] + pl[2] * p[2] + pl[3]);
      if (v.persp && P.length) cut((p) => o[8] * p[0] + o[9] * p[1] + o[10] * p[2] + o[11] - v.near);
      if (P.length < 3) continue;
      const S = P.map((p) => {
        const c = o[8] * p[0] + o[9] * p[1] + o[10] * p[2] + o[11];
        const q = v.persp ? 1 / c : 1;
        return [(o[0] * p[0] + o[1] * p[1] + o[2] * p[2] + o[3]) * q, (o[4] * p[0] + o[5] * p[1] + o[6] * p[2] + o[7]) * q, v.persp ? q : c, p[3]];
      });
      for (let k = 1; k + 1 < S.length; k++) {
        const [a, b, c] = [S[0], S[k], S[k + 1]];
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
        if (!area) continue;
        const front = area * sgn > 0;
        if (!front && cap && depth) {
          const d = (p: number[]) => depth[0] * p[0] + depth[1] * p[1] + depth[2];
          this.tri(a[0], a[1], d(a), 0, b[0], b[1], d(b), 0, c[0], c[1], d(c), 0, area, cap, 0);
        } else if (front || it.open) this.tri(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3], c[0], c[1], c[2], c[3], area, rmp, blend);
      }
    }
  }

  private edges(it: CpuItem, v: CpuView) {
    const p = this.geos.get(it.geo)?.lines;
    if (!p?.length) return;
    this.lines(p, this.mat(it, v), v, pack(...it.e!), it.ea, true, it.m);
  }

  /** úsečky po dvojicích bodů; `o` z `mat` */
  private lines(p: Float32Array, o: Float64Array, v: CpuView, color: number, alpha: number, test: boolean, m: ArrayLike<number> | null) {
    const persp = v.persp;
    const cl = v.clip;
    const [Y0, Y1] = [this.y0, this.y1];
    const W = this.w;
    const { z, px } = this;
    const pt = (i: number): [number, number, number, number] => {
      const [x, y, zz] = [p[i], p[i + 1], p[i + 2]];
      const c = o[8] * x + o[9] * y + o[10] * zz + o[11];
      const s = cl && m ? cl[0] * (m[0] * x + m[4] * y + m[8] * zz + m[12]) + cl[1] * (m[1] * x + m[5] * y + m[9] * zz + m[13]) + cl[2] * (m[2] * x + m[6] * y + m[10] * zz + m[14]) + cl[3] : 1;
      return [o[0] * x + o[1] * y + o[2] * zz + o[3], o[4] * x + o[5] * y + o[6] * zz + o[7], c, s];
    };
    let last: [number, number, number, number] | null = null;
    for (let i = 0; i + 5 < p.length; i += 6) {
      // lomená čára: začátek další úsečky je konec minulé
      let a = last && p[i] === p[i - 3] && p[i + 1] === p[i - 2] && p[i + 2] === p[i - 1] ? last : pt(i);
      let b = (last = pt(i + 3));
      const trim = (fa: number, fb: number) => {
        if (fa < 0 && fb < 0) return false;
        if (fa < 0) a = a.map((x, j) => x + (b[j] - x) * (fa / (fa - fb))) as typeof a;
        else if (fb < 0) b = b.map((x, j) => x + (a[j] - x) * (fb / (fb - fa))) as typeof b;
        return true;
      };
      if ((a[3] < 0 || b[3] < 0) && !trim(a[3], b[3])) continue;
      if (persp && (a[2] < v.near || b[2] < v.near) && !trim(a[2] - v.near, b[2] - v.near)) continue;
      const qa = persp ? 1 / a[2] : 1;
      const qb = persp ? 1 / b[2] : 1;
      let x0 = a[0] * qa;
      let y0 = a[1] * qa;
      let x1 = b[0] * qb;
      let y1 = b[1] * qb;
      if ((y0 < Y0 && y1 < Y0) || (y0 >= Y1 && y1 >= Y1) || (x0 < 0 && x1 < 0) || (x0 >= W && x1 >= W)) continue;
      let d0 = persp ? qa : a[2];
      let d1 = persp ? qb : b[2];
      const flatLine = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
      if (flatLine ? x0 > x1 : y0 > y1) [x0, y0, d0, x1, y1, d1] = [x1, y1, d1, x0, y0, d0];
      const len = flatLine ? x1 - x0 : y1 - y0;
      const from = Math.max(flatLine ? 0 : Y0, Math.ceil((flatLine ? x0 : y0) - 0.5));
      const to = Math.min(flatLine ? W : Y1, Math.ceil((flatLine ? x1 : y1) - 0.5));
      const q = len > 1e-9 ? 1 / len : 0;
      const side = (flatLine ? y1 - y0 : x1 - x0) * q;
      const dd = (d1 - d0) * q;
      const start = from + 0.5 - (flatLine ? x0 : y0);
      let u = (flatLine ? y0 : x0) + start * side;
      // hrana leží na ploše: nepatrně blíž, ať ji plocha nepřekryje
      const bias = persp ? 1.00004 : 1;
      const add = persp ? 0 : 0.05 / v.k;
      let d = (d0 + start * dd) * bias + add;
      const ds = dd * bias;
      for (let k = from; k < to; k++, u += side, d += ds) {
        const x = flatLine ? k : Math.floor(u);
        const y = flatLine ? Math.floor(u) : k;
        if (x < 0 || x >= W || y < Y0 || y >= Y1) continue;
        const at = (y - Y0) * W + x;
        if (test && d < z[at]) continue;
        px[at] = alpha >= 1 ? color : mix(px[at], color, alpha);
      }
      this.stats.lines++;
    }
  }

  private extra(x: CpuExtra, v: CpuView) {
    const one = { m: ID } as unknown as CpuItem;
    const o = this.mat(one, v);
    const color = pack(...x.c);
    if (x.kind === "lines") return this.lines(x.p, o, x.depth ? v : { ...v, clip: null }, color, x.a, x.depth, x.depth ? ID : null);
    const rmp = new Uint32Array(RAMP).fill(color);
    const z = this.z;
    if (!x.depth) this.z = new Float32Array(z.length).fill(-Infinity);
    for (let t = 0; t + 8 < x.p.length; t += 9) {
      const S = [0, 3, 6].map((j) => {
        const [a, b, c] = [x.p[t + j], x.p[t + j + 1], x.p[t + j + 2]];
        const cw = o[8] * a + o[9] * b + o[10] * c + o[11];
        const q = v.persp ? 1 / cw : 1;
        return [(o[0] * a + o[1] * b + o[2] * c + o[3]) * q, (o[4] * a + o[5] * b + o[6] * c + o[7]) * q, v.persp ? q * 1.0004 : cw + 0.3 / v.k, cw];
      });
      if (v.persp && S.some((s) => s[3] < v.near)) continue;
      const [a, b, c] = S;
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (area) this.tri(a[0], a[1], a[2], 0, b[0], b[1], b[2], 0, c[0], c[1], c[2], 0, area, rmp, x.a >= 1 ? 0.999 : x.a);
    }
    this.z = z;
  }
}
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** přes prázdné místo se barva jen zprůhlední, přes nakreslené se míchá */
function mix(under: number, over: number, a: number): number {
  const ua = under >>> 24;
  if (!ua) return ((Math.round(a * 255) << 24) | (over & 0xffffff)) >>> 0;
  const k = (a * 256) | 0;
  const j = 256 - k;
  const rb = (((over & 0xff00ff) * k + (under & 0xff00ff) * j) >>> 8) & 0xff00ff;
  const g = (((over & 0xff00) * k + (under & 0xff00) * j) >>> 8) & 0xff00;
  const al = ua === 255 ? 255 : Math.min(255, Math.round(ua + (255 - ua) * a));
  return ((al << 24) | rb | g) >>> 0;
}

/** hloubka roviny řezu v bodě obrazu: d = A·x + B·y + C (1/w i −z jsou v obraze lineární) */
function planeDepth(cl: NonNullable<CpuView["clip"]>, v: CpuView): [number, number, number] | null {
  // tři body roviny promítnuté do obrazu
  const n = cl;
  const t: [number, number, number] = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = cross(n as unknown as number[], t);
  const l = Math.hypot(u[0], u[1], u[2]);
  const U = u.map((x) => x / l);
  const V = cross(n as unknown as number[], U);
  // střed: bod roviny ve směru pohledu
  const nf = n[0] * v.fwd[0] + n[1] * v.fwd[1] + n[2] * v.fwd[2];
  const ne = n[0] * v.eye[0] + n[1] * v.eye[1] + n[2] * v.eye[2] + n[3];
  if (Math.abs(nf) < 1e-6) return null;
  const s = -ne / nf;
  const c = [0, 1, 2].map((k) => v.eye[k] + v.fwd[k] * s);
  const r = Math.abs(s) * 0.05 + 1e-3;
  const vp = v.vp;
  const pr = (p: number[]) => {
    const w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
    const x = ((vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12]) / w) * 0.5 + 0.5;
    const y = 0.5 - ((vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13]) / w) * 0.5;
    const d = v.persp ? 1 / w : -(v.fwd[0] * (p[0] - v.eye[0]) + v.fwd[1] * (p[1] - v.eye[1]) + v.fwd[2] * (p[2] - v.eye[2]));
    return [x * v.w + (v.jx ?? 0), y * v.h + (v.jy ?? 0), d];
  };
  const [a, b, e] = [pr(c), pr(c.map((x, k) => x + U[k] * r)), pr(c.map((x, k) => x + V[k] * r))];
  const D = (b[0] - a[0]) * (e[1] - a[1]) - (e[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(D) < 1e-12) return null;
  const A = ((b[2] - a[2]) * (e[1] - a[1]) - (e[2] - a[2]) * (b[1] - a[1])) / D;
  const B = ((e[2] - a[2]) * (b[0] - a[0]) - (b[2] - a[2]) * (e[0] - a[0])) / D;
  return [A, B, a[2] - A * a[0] - B * a[1]];
}
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
