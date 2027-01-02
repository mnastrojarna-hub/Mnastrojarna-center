/**
 * ZV28-07: obrázek listu výkresu bez prohlížeče (CLI, `mcad mcp`) – čáry, výplně a texty do PNG. Agent tak vidí totéž místo,
 * které mu hláška popsala; v okně se místo označí přímo na listu (components/cad/w28vazba/mista-lista.tsx).
 */
import { LAYER_STYLE, type DrawingResult } from "../drawing";
import { hostFont } from "../host-assets";
import { encodePng } from "../title-logo";
import type { Vec2 } from "../types";
import type { SheetPlace } from "./mista-listu";

type RGB = readonly [number, number, number];
const RED: RGB = [224, 57, 48];
const HEX = (c: string | undefined, d: RGB): RGB => {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c ?? "");
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : d;
};
/** čárkovaná čára: lomená čára rozdělená na viditelné úseky (délky v mm, sudé čárka, liché mezera) */
function dashes(pts: readonly Vec2[], dash: string): Vec2[][] {
  const d = dash.split(" ").map(Number);
  const out: Vec2[][] = [];
  let [k, left] = [0, d[0]];
  let cur: Vec2[] = [pts[0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let s = 0;
    while (l - s > left) {
      s += left;
      const p: Vec2 = [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l];
      if (k % 2 === 0) out.push([...cur, p]);
      cur = [p];
      k = (k + 1) % d.length;
      left = d[k];
    }
    left -= l - s;
    if (k % 2 === 0) cur.push(b);
  }
  if (k % 2 === 0 && cur.length > 1) out.push(cur);
  return out;
}

class Canvas {
  readonly rgba: Uint8Array;
  /** `k` = bodů na mm, `ox`, `oy` = levý horní roh výřezu listu [mm] */
  constructor(readonly w: number, readonly h: number, readonly k: number, readonly ox = 0, readonly oy = 0) {
    this.rgba = new Uint8Array(w * h * 4).fill(255);
  }
  private put(x: number, y: number, c: RGB, a: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = 4 * (y * this.w + x);
    for (let j = 0; j < 3; j++) this.rgba[i + j] = Math.round(this.rgba[i + j] * (1 - a) + c[j] * a);
  }
  /** úsečka s vyhlazením: krytí podle vzdálenosti bodu od osy */
  seg(a: Vec2, b: Vec2, mm: number, c: RGB): void {
    const [ax, ay, bx, by] = [(a[0] - this.ox) * this.k, (a[1] - this.oy) * this.k, (b[0] - this.ox) * this.k, (b[1] - this.oy) * this.k];
    const r = Math.max(0.6, (mm * this.k) / 2);
    const [dx, dy] = [bx - ax, by - ay];
    const l2 = dx * dx + dy * dy;
    // po řádcích jen pás kolem čáry – dlouhá šikmá čára neprochází celý obdélník
    if (Math.max(ax, bx) < -r || Math.min(ax, bx) > this.w + r) return;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by) - r - 1)); y <= Math.min(this.h - 1, Math.max(ay, by) + r + 1); y++) {
      let [x0, x1] = [Math.min(ax, bx), Math.max(ax, bx)];
      if (Math.abs(dy) > 1e-6) {
        const at = (q: number) => ax + (dx * Math.max(0, Math.min(1, (q - ay) / dy)));
        const pad = (r + 1) * (1 + Math.abs(dx / dy));
        [x0, x1] = [Math.max(x0, Math.min(at(y - r - 1), at(y + r + 2)) - pad), Math.min(x1, Math.max(at(y - r - 1), at(y + r + 2)) + pad)];
      }
      for (let x = Math.max(0, Math.floor(x0 - r - 1)); x <= Math.min(this.w - 1, x1 + r + 1); x++) {
        const t = l2 ? Math.max(0, Math.min(1, ((x + 0.5 - ax) * dx + (y + 0.5 - ay) * dy) / l2)) : 0;
        this.put(x, y, c, Math.min(1, r + 0.5 - Math.hypot(x + 0.5 - ax - t * dx, y + 0.5 - ay - t * dy)));
      }
    }
  }
  line(pts: readonly Vec2[], mm: number, c: RGB): void {
    for (let i = 0; i + 1 < pts.length; i++) this.seg(pts[i], pts[i + 1], mm, c);
  }
  /** výplň smyček (nenulové ovinutí) se čtyřmi podřádky */
  fill(loops: readonly Vec2[][], c: RGB): void {
    const e = loops.flatMap((l) => l.map(([x, y]): Vec2 => [x - this.ox, y - this.oy]).map((p, i, q) => [p, q[(i + 1) % q.length]] as const)).filter(([a, b]) => a[1] !== b[1]);
    if (!e.length) return;
    let [lo, hi] = [Infinity, -Infinity];
    for (const [a, b] of e) [lo, hi] = [Math.min(lo, a[1], b[1]), Math.max(hi, a[1], b[1])];
    const S = 4;
    for (let y = Math.max(0, Math.floor(lo * this.k)); y <= Math.min(this.h - 1, hi * this.k); y++) {
      const cov = new Map<number, number>();
      for (let s = 0; s < S; s++) {
        const q = (y + (s + 0.5) / S) / this.k;
        const xs = e.flatMap(([a, b]) => (a[1] <= q !== b[1] <= q ? [{ x: (a[0] + ((q - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) * this.k, d: a[1] < b[1] ? 1 : -1 }] : [])).sort((p, r) => p.x - r.x);
        let w = 0;
        xs.forEach((p, i) => {
          w += p.d;
          const n = xs[i + 1];
          if (!w || !n) return;
          for (let x = Math.max(0, Math.floor(p.x)); x < Math.min(this.w, n.x); x++) cov.set(x, (cov.get(x) ?? 0) + Math.max(0, Math.min(x + 1, n.x) - Math.max(x, p.x)) / S);
        });
      }
      for (const [x, a] of cov) this.put(x, y, c, Math.min(1, a));
    }
  }
}

type Cmd = { type: string; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number };
type Font = { getPath: (s: string, x: number, y: number, size: number) => { commands: Cmd[] }; getAdvanceWidth: (s: string, size: number) => number };
/** obrysy písmen jako lomené smyčky */
function outline(cmds: readonly Cmd[]): Vec2[][] {
  const out: Vec2[][] = [];
  let cur: Vec2[] = [];
  for (const c of cmds) {
    if (c.type === "M") out.push((cur = [[c.x!, c.y!]]));
    else if (c.type === "L") cur.push([c.x!, c.y!]);
    else if (c.type === "Q" || c.type === "C") {
      const a = cur[cur.length - 1];
      const [p1, p2, p3]: Vec2[] = c.type === "C" ? [[c.x1!, c.y1!], [c.x2!, c.y2!], [c.x!, c.y!]] : [[a[0] + (2 / 3) * (c.x1! - a[0]), a[1] + (2 / 3) * (c.y1! - a[1])], [c.x! + (2 / 3) * (c.x1! - c.x!), c.y! + (2 / 3) * (c.y1! - c.y!)], [c.x!, c.y!]];
      for (let i = 1; i <= 4; i++) {
        const t = i / 4;
        const q = 1 - t;
        cur.push([0, 1].map((j) => q * q * q * a[j] + 3 * q * q * t * p1[j] + 3 * q * t * t * p2[j] + t * t * t * p3[j]) as Vec2);
      }
    }
  }
  return out;
}

let fonts: Promise<[Font, Font] | null> | null = null;
/** písma listu přes čtečku písem jádra; bez písma od hostitele se texty vynechají */
const loadFonts = () =>
  (fonts ??= (async () => {
    const [reg, bold] = [hostFont("Roboto-Regular.ttf"), hostFont("Roboto-Bold.ttf")];
    if (!reg || !bold) return null;
    const { loadFont } = await import("replicad");
    return [(await loadFont(await reg, "mcad-list", true)) as unknown as Font, (await loadFont(await bold, "mcad-list-b", true)) as unknown as Font] as [Font, Font];
  })());

type Sheet = Pick<DrawingResult, "sheet" | "polys" | "texts">;
type Mark = Pick<SheetPlace, "x" | "y" | "box">;
function draw(c: Canvas, res: Sheet, places: readonly Mark[], f: [Font, Font] | null): void {
  for (const p of res.polys) {
    if (p.img || !p.pts.length) continue;
    const st = LAYER_STYLE[p.layer];
    if (p.fill) c.fill([p.pts], HEX(p.color, [17, 17, 17]));
    else for (const l of st.dash && p.width == null ? dashes(p.pts, st.dash) : [p.pts]) c.line(l, p.width ?? st.w, [17, 17, 17]);
  }
  const text = (s: string, x: number, y: number, size: number, o: { bold?: boolean; anchor?: string; rotate?: number; c: RGB }) => {
    if (!f || !s) return;
    const font = f[o.bold ? 1 : 0];
    const w = o.anchor === "middle" ? font.getAdvanceWidth(s, size) / 2 : o.anchor === "end" ? font.getAdvanceWidth(s, size) : 0;
    const r = ((o.rotate ?? 0) * Math.PI) / 180;
    const [cos, sin] = [Math.cos(r), Math.sin(r)];
    c.fill(outline(font.getPath(s, -w, 0, size).commands).map((l) => l.map(([a, b]): Vec2 => [x + a * cos - b * sin, y + a * sin + b * cos])), o.c);
  };
  for (const t of res.texts) text(t.s, t.x, t.y, t.size, { bold: t.bold, anchor: t.anchor, rotate: t.rotate, c: t.brand ? RED : HEX(t.color, [17, 17, 17]) });
  places.forEach((p, i) => {
    const r = Math.max(5, Math.min(40, Math.hypot(p.box[2] - p.box[0], p.box[3] - p.box[1]) / 2 + 2));
    c.line(Array.from({ length: 49 }, (_, q): Vec2 => [p.x + r * Math.cos((q * Math.PI) / 24), p.y + r * Math.sin((q * Math.PI) / 24)]), 0.9, RED);
    text(String(i + 1), p.x + r * 0.75 + 0.8, p.y - r * 0.75, 5, { bold: true, c: RED });
  });
}

/** výřez kolem prvního místa [mm] */
const CROP = 110;
/** PNG listu s kroužky a čísly míst; `width` = šířka listu v bodech. Vpravo je zvětšené první místo – na velkém listu je kóta malá. */
export async function sheetPng(res: Sheet, places: readonly Mark[], width = 1600): Promise<Uint8Array> {
  const f = await loadFonts();
  const k = width / res.sheet.w;
  const h = Math.round(res.sheet.h * k);
  const list = new Canvas(width, h, k);
  draw(list, res, places, f);
  if (!places.length) return encodePng({ w: width, h, rgba: list.rgba as never });
  const w2 = 800;
  const k2 = w2 / CROP;
  const near = new Canvas(w2, h, k2, places[0].x - CROP / 2, places[0].y - h / k2 / 2);
  draw(near, res, places, f);
  const W = width + w2;
  const rgba = new Uint8Array(W * h * 4);
  for (let y = 0; y < h; y++) {
    rgba.set(list.rgba.subarray(4 * y * width, 4 * (y + 1) * width), 4 * y * W);
    rgba.set(near.rgba.subarray(4 * y * w2, 4 * (y + 1) * w2), 4 * (y * W + width));
    for (let x = 0; x < 3; x++) rgba.set([150, 150, 150, 255], 4 * (y * W + width + x));
  }
  return encodePng({ w: W, h, rgba: rgba as never });
}
