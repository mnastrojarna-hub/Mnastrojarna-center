/** Zprávy mezi 3D oknem a kreslicími vlákny (raster.ts) a úsporný zápis dílů sestavy do jednoho pole. */
import { CpuRaster, type CpuExtra, type CpuGeo, type CpuItem, type CpuStats, type CpuView } from "./raster";

/** čísel na díl: matice 16, koule 4, barva 3 (−1 = bez ploch), krytí, vyzáření 3, hrany 3 (−1 = bez hran), krytí hran, čelo řezu 3 (−1 = není), příznaky */
export const ROW = 35;
export const F_OPEN = 1;
export const F_FLAT = 2;

export type CpuAsk =
  | { t: "geo"; id: number; geo: CpuGeo }
  | { t: "drop"; ids: number[] }
  | { t: "items"; rows: Float32Array; geo: Int32Array }
  | { t: "extras"; list: CpuExtra[] }
  /** `of` vzorků na bod, tohle je `at`-tý; obraz přijde až po posledním */
  | { t: "view"; n: number; v: CpuView; y0: number; y1: number; at: number; of: number; buf?: ArrayBuffer };
export type CpuDone = { n: number; at: number; y0: number; y1: number; ms: number; buf?: ArrayBuffer; stats: CpuStats };

export function readItems(rows: Float32Array, geo: Int32Array): CpuItem[] {
  return Array.from(geo, (g, i) => {
    const o = i * ROW;
    const v3 = (k: number): [number, number, number] => [rows[o + k], rows[o + k + 1], rows[o + k + 2]];
    const f = rows[o + 34];
    return {
      geo: g,
      m: rows.subarray(o, o + 16),
      s: [rows[o + 16], rows[o + 17], rows[o + 18], rows[o + 19]],
      c: rows[o + 20] < 0 ? null : v3(20),
      a: rows[o + 23],
      ...(rows[o + 24] || rows[o + 25] || rows[o + 26] ? { em: v3(24) } : {}),
      e: rows[o + 27] < 0 ? null : v3(27),
      ea: rows[o + 30],
      ...(rows[o + 31] < 0 ? {} : { cap: v3(31) }),
      open: !!(f & F_OPEN),
      flat: !!(f & F_FLAT),
    };
  });
}

/** Obsluha jednoho vlákna: pruh obrazu, vyhlazení průměrem několika posunutých snímků. */
export class CpuServer {
  readonly r = new CpuRaster();
  private sum: Uint16Array | null = null;
  private one = new Uint32Array(0);
  handle(a: CpuAsk): CpuDone | null {
    const { r } = this;
    if (a.t === "geo") r.geos.set(a.id, a.geo);
    else if (a.t === "drop") for (const id of a.ids) r.geos.delete(id);
    else if (a.t === "items") r.items = readItems(a.rows, a.geo);
    else if (a.t === "extras") r.extras = a.list;
    else return this.view(a);
    return null;
  }
  private view(a: CpuAsk & { t: "view" }): CpuDone {
    const t = performance.now();
    const n = a.v.w * (a.y1 - a.y0);
    const done = (buf?: ArrayBuffer): CpuDone => ({ n: a.n, at: a.at, y0: a.y0, y1: a.y1, ms: performance.now() - t, stats: this.r.stats, ...(buf ? { buf } : {}) });
    const fresh = () => new Uint32Array(a.buf && a.buf.byteLength === n * 4 ? a.buf : new ArrayBuffer(n * 4));
    if (a.of <= 1) {
      const out = fresh();
      this.r.render(a.v, a.y0, a.y1, out);
      return done(out.buffer as ArrayBuffer);
    }
    if (this.one.length !== n) this.one = new Uint32Array(n);
    if (!a.at || this.sum?.length !== n * 4) this.sum = new Uint16Array(n * 4);
    const { one, sum } = this;
    this.r.render(a.v, a.y0, a.y1, one);
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const p = one[i];
      const al = p >>> 24;
      if (!al) continue;
      if (al === 255) {
        sum[o] += p & 255;
        sum[o + 1] += (p >>> 8) & 255;
        sum[o + 2] += (p >>> 16) & 255;
        sum[o + 3] += 255;
      } else {
        const k = al / 255;
        sum[o] += (p & 255) * k;
        sum[o + 1] += ((p >>> 8) & 255) * k;
        sum[o + 2] += ((p >>> 16) & 255) * k;
        sum[o + 3] += al;
      }
    }
    if (a.at < a.of - 1) return done();
    const out = fresh();
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const al = sum[o + 3];
      if (!al) {
        out[i] = 0;
        continue;
      }
      const k = 255 / al;
      out[i] = ((Math.round(al / a.of) << 24) | (Math.min(255, Math.round(sum[o + 2] * k)) << 16) | (Math.min(255, Math.round(sum[o + 1] * k)) << 8) | Math.min(255, Math.round(sum[o] * k))) >>> 0;
    }
    return done(out.buffer as ArrayBuffer);
  }
}

/** Rozdělení řádků mezi vlákna podle toho, jak dlouho minule trvaly (`cuts` = hranice 0…h). */
export function balance(cuts: number[], ms: number[], h: number): number[] {
  const n = ms.length;
  if (cuts.length !== n + 1 || cuts[n] !== h) return Array.from({ length: n + 1 }, (_, i) => Math.round((i * h) / n));
  const total = ms.reduce((s, x) => s + x, 0);
  if (!(total > 0)) return cuts;
  const out = [0];
  let k = 0;
  let acc = 0;
  for (let i = 1; i < n; i++) {
    const want = (total * i) / n;
    while (k < n - 1 && acc + ms[k] < want) acc += ms[k++];
    const y = cuts[k] + ((want - acc) / Math.max(1e-6, ms[k])) * (cuts[k + 1] - cuts[k]);
    // napůl k cíli, ať hranice nekmitá; pruh má aspoň 8 řádků
    out.push(Math.round(Math.min(h - 8 * (n - i), Math.max(out[i - 1] + 8, (cuts[i] + y) / 2))));
  }
  return [...out, h];
}

/** Podrobnost v pohybu, od nejlepší. Hrany větších dílů zůstávají vždy: stojí zlomek ploch a bez nich splynou díly stejné barvy.
 * Poslední dva stupně zmenšují i rozlišení (`scale`) – až když nic jiného nestačí. */
export const CPU_LEVELS: readonly { lod: number; edge: number; cull: number; scale: number }[] = [
  { lod: 40, edge: 4, cull: 0.5, scale: 1 },
  { lod: 80, edge: 8, cull: 0.8, scale: 1 },
  { lod: 200, edge: 12, cull: 1.2, scale: 1 },
  { lod: 1e9, edge: 14, cull: 2, scale: 1 },
  { lod: 1e9, edge: 14, cull: 2, scale: 0.8 },
  { lod: 1e9, edge: 18, cull: 2.5, scale: 0.6 },
];
/** Volí stupeň tak, aby snímek pohybu trval nejvýš `slow` ms; zpět k lepšímu obrazu jen s rezervou. */
export class CpuTuner {
  level = 1;
  private slow: number;
  private last: number[] = [];
  /** první snímky kreslí ještě nepřeložený kód, několikrát pomaleji */
  private warm = 12;
  private good = 0;
  /** stupeň, který už se ukázal jako pomalý, znovu nezkoušet (obraz by přeskakoval) */
  private floor = 0;
  constructor(slow = 26) {
    this.slow = slow;
  }
  reset() {
    this.level = 1;
    this.good = this.floor = 0;
    this.last = [];
  }
  /** pohyb skončil: příště se smí zkusit o stupeň lepší obraz (počítač mezitím mohl zesílit – dopočítal, co měl na pozadí) */
  rest() {
    this.last = [];
    this.good = 0;
    if (this.floor > 1) this.floor = Math.max(1, Math.min(this.floor, this.level) - 1), (this.level = this.floor);
  }
  frame(ms: number) {
    if (this.warm > 0) return void this.warm--;
    this.last.push(ms);
    if (this.last.length < 6) return;
    // nejrychlejší ze šesti: pomalý snímek je i ten, kterému procesor vzal jiný program
    const best = Math.min(...this.last);
    this.last = [];
    if (best > this.slow) {
      this.good = 0;
      if (this.level >= CPU_LEVELS.length - 1) return;
      this.floor = this.level + 1;
      this.level = Math.min(CPU_LEVELS.length - 1, this.level + (best > this.slow * 2.5 ? 2 : 1));
    } else if (best < this.slow * 0.45 && this.level > this.floor && ++this.good >= 2) {
      this.good = 0;
      this.level--;
    }
  }
}
