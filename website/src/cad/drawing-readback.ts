/**
 * Zpětné čtení exportu výkresu (vlna 24, R19 – „kontrola hotového výstupu, ne hlášky“): soubor PDF / DXF / DWG / SVG
 * (i ZIP s listy) se přečte zpátky na čáry, plošky a texty v souřadnicích listu (mm, počátek vlevo nahoře, osa Y dolů –
 * stejně jako `DrawingResult`). Porovnání s listem dělá cad/drawing-outcheck.ts.
 *
 * Čtečky jsou vlastní a nezávislé na zapisovačích (nesdílejí s nimi kód): PDF = objekty, FlateDecode, obsah stránky
 * (cesty m/l/c/re/h, S/f/B, texty BT/Tf/Td/Tm/Tj/TJ s tabulkou ToUnicode a šířkami znaků /W), DXF = skupinové kódy oddílu
 * ENTITIES (LINE, POLYLINE/VERTEX, LWPOLYLINE, SOLID, TEXT, MTEXT, ARC, CIRCLE), DWG = knihovna acad-ts (čtečka), SVG =
 * prvky polygon / polyline / line / path / text / image. Oblouky a křivky se rozloží na úsečky (tětiva do 0,01 mm), takže
 * kontrola nezávisí na tom, zda zapisovač oblouk píše analyticky, nebo lomenou čarou.
 *
 * Čistý modul bez jádra a bez DOM (prohlížeč, CLI i testy): inflate přes `DecompressionStream`.
 */
import { inlineDimBlocks } from "./drawing-dxf-dims";
import type { Vec2 } from "./types";

/** text ze souboru: `x`, `y` = bod kotvy `anchor` (PDF: začátek a změřená šířka `w`), velikost písma [mm], otočení [°, po směru hodin] */
export type RbText = { s: string; x: number; y: number; size: number; rot: number; anchor: "start" | "middle" | "end"; w?: number; layer?: string };
/** stránka / list ze souboru: rozměr [mm], tažené čáry (lomené čáry), vyplněné plošky (mnohoúhelníky), texty, obrázky */
export type RbPage = { w: number; h: number; lines: Vec2[][]; fills: Vec2[][]; texts: RbText[]; images: number };

const MM = 25.4 / 72;

/** oblouk (střed, poloměr, úhly v radiánech, kladně proti směru hodin v souřadnicích souboru) → body s tětivou do `tol` */
function arcPts(c: Vec2, r: number, a0: number, a1: number, tol = 0.01): Vec2[] {
  let da = a1 - a0;
  if (da <= 0) da += 2 * Math.PI;
  const step = r > tol ? 2 * Math.acos(Math.max(-1, Math.min(1, 1 - tol / r))) : Math.PI / 4;
  const n = Math.max(2, Math.min(720, Math.ceil(da / Math.max(step, 1e-3))));
  const out: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + (da * i) / n;
    out.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
  }
  return out;
}

/** kubická Bézierova křivka → body (bez počátečního) */
function bezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2): Vec2[] {
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) + Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
  const n = Math.max(4, Math.min(64, Math.ceil(len / 0.5)));
  const out: Vec2[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}

/** \U+XXXX (DXF / DWG starších verzí) a kódy AutoCADu %%c %%d %%p → znaky */
export const cadText = (s: string): string =>
  s
    .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/%%[cC]/g, "Ø")
    .replace(/%%[dD]/g, "°")
    .replace(/%%[pP]/g, "±");

/* ───────────────────────── SVG ───────────────────────── */

const attr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : undefined;
};
const unescapeXml = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
const ptsOf = (s: string | undefined): Vec2[] => {
  const n = (s ?? "").trim().split(/[\s,]+/).filter(Boolean).map(Number);
  const out: Vec2[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1]]);
  return out;
};

/** cesta SVG (M L H V C Q A Z, absolutní i relativní) → lomené čáry */
function svgPath(d: string): Vec2[][] {
  const tok = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const out: Vec2[][] = [];
  let cur: Vec2[] = [];
  let p: Vec2 = [0, 0];
  let start: Vec2 = [0, 0];
  let cmd = "";
  let i = 0;
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const at = (x: number, y: number): Vec2 => (rel ? [p[0] + x, p[1] + y] : [x, y]);
    if (C === "Z") {
      if (cur.length) cur.push([start[0], start[1]]);
      p = start;
      if (cur.length > 1) out.push(cur);
      cur = [];
      continue;
    }
    if (i >= tok.length || /[a-zA-Z]/.test(tok[i])) {
      i++;
      continue;
    }
    if (C === "M") {
      if (cur.length > 1) out.push(cur);
      p = at(num(), num());
      start = p;
      cur = [p];
      cmd = rel ? "l" : "L";
    } else if (C === "L") {
      p = at(num(), num());
      cur.push(p);
    } else if (C === "H") {
      const x = num();
      p = [rel ? p[0] + x : x, p[1]];
      cur.push(p);
    } else if (C === "V") {
      const y = num();
      p = [p[0], rel ? p[1] + y : y];
      cur.push(p);
    } else if (C === "C") {
      const a = at(num(), num());
      const b = at(num(), num());
      const e = at(num(), num());
      cur.push(...bezier(p, a, b, e));
      p = e;
    } else if (C === "Q") {
      const a = at(num(), num());
      const e = at(num(), num());
      cur.push(...bezier(p, [p[0] + (2 / 3) * (a[0] - p[0]), p[1] + (2 / 3) * (a[1] - p[1])], [e[0] + (2 / 3) * (a[0] - e[0]), e[1] + (2 / 3) * (a[1] - e[1])], e));
      p = e;
    } else if (C === "A") {
      const rx = num();
      num(); // ry (kruhový oblouk)
      num(); // natočení
      const large = num();
      const sweep = num();
      const e = at(num(), num());
      // střed kruhového oblouku z koncových bodů (SVG 1.1, F.6.5 pro rx = ry)
      const mx = (p[0] + e[0]) / 2;
      const my = (p[1] + e[1]) / 2;
      const dx = (e[0] - p[0]) / 2;
      const dy = (e[1] - p[1]) / 2;
      const d2 = dx * dx + dy * dy;
      const r = Math.max(rx, Math.sqrt(d2));
      const k = Math.sqrt(Math.max(0, r * r - d2) / Math.max(d2, 1e-12)) * (large === sweep ? -1 : 1);
      const c: Vec2 = [mx - k * dy, my + k * dx];
      const a0 = Math.atan2(p[1] - c[1], p[0] - c[0]);
      const a1 = Math.atan2(e[1] - c[1], e[0] - c[0]);
      // sweep = 1: kladný úhel v souřadnicích SVG (y dolů)
      const pts = sweep ? arcPts(c, r, a0, a1) : arcPts(c, r, a1, a0).reverse();
      cur.push(...pts.slice(1));
      p = e;
    } else i++;
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

export function readSvgPage(svg: string): RbPage {
  const vb = /viewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)\s*"/.exec(svg);
  const W = vb ? Number(vb[3]) : 0;
  const H = vb ? Number(vb[4]) : 0;
  const page: RbPage = { w: W, h: H, lines: [], fills: [], texts: [], images: 0 };
  const filled = (tag: string) => {
    const f = attr(tag, "fill");
    return f !== undefined && f !== "none";
  };
  for (const m of svg.matchAll(/<(polygon|polyline|line|path|rect|image)\b[^>]*>/g)) {
    const tag = m[0];
    const kind = m[1];
    if (kind === "image") {
      page.images++;
      continue;
    }
    if (kind === "rect") {
      const x = Number(attr(tag, "x") ?? 0);
      const y = Number(attr(tag, "y") ?? 0);
      const w = Number(attr(tag, "width") ?? 0);
      const h = Number(attr(tag, "height") ?? 0);
      if (Math.abs(w - W) < 1e-6 && Math.abs(h - H) < 1e-6 && !x && !y) continue; // bílé pozadí listu
      const r: Vec2[] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
      (filled(tag) ? page.fills : page.lines).push(r);
      continue;
    }
    if (kind === "line") {
      page.lines.push([[Number(attr(tag, "x1") ?? 0), Number(attr(tag, "y1") ?? 0)], [Number(attr(tag, "x2") ?? 0), Number(attr(tag, "y2") ?? 0)]]);
      continue;
    }
    const polys = kind === "path" ? svgPath(attr(tag, "d") ?? "") : [ptsOf(attr(tag, "points"))];
    const fill = kind === "polygon" ? attr(tag, "fill") !== "none" : filled(tag);
    const stroke = attr(tag, "stroke");
    for (const pl of polys) {
      if (pl.length < 2) continue;
      if (fill) page.fills.push(pl);
      if (!fill || (stroke && stroke !== "none")) page.lines.push(pl);
    }
  }
  for (const m of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const tag = ` ${m[1]}`;
    const s = unescapeXml(m[2].replace(/<[^>]*>/g, ""));
    const rot = /rotate\(\s*([-\d.eE]+)/.exec(attr(tag, "transform") ?? "");
    const a = attr(tag, "text-anchor");
    page.texts.push({ s, x: Number(attr(tag, "x") ?? 0), y: Number(attr(tag, "y") ?? 0), size: Number(attr(tag, "font-size") ?? 3.5), rot: rot ? Number(rot[1]) : 0, anchor: a === "middle" ? "middle" : a === "end" ? "end" : "start" });
  }
  return page;
}

/* ───────────────────────── DXF ───────────────────────── */

/** DXF (R12 i novější, ASCII) → list; `H` = výška listu [mm] (DXF má počátek vlevo dole – osa Y se obrací). */
export function readDxfPage(dxf: string, sheet: { w: number; h: number }): RbPage {
  const H = sheet.h;
  const page: RbPage = { w: sheet.w, h: sheet.h, lines: [], fills: [], texts: [], images: 0 };
  const L = inlineDimBlocks(dxf).split(/\r?\n/); // kóty DIMENSION → geometrie jejich bloků (TXT-08)
  const pairs: [number, string][] = [];
  for (let i = 0; i + 1 < L.length; i += 2) pairs.push([parseInt(L[i].trim(), 10), L[i + 1]]);
  // oddíl ENTITIES
  let k = pairs.findIndex((p, i) => p[0] === 2 && p[1].trim() === "ENTITIES" && pairs[i - 1]?.[0] === 0 && pairs[i - 1][1].trim() === "SECTION");
  if (k < 0) return page;
  k++;
  type Ent = { type: string; g: Map<number, string[]> };
  const ents: Ent[] = [];
  let cur: Ent | null = null;
  for (; k < pairs.length; k++) {
    const [c, v] = pairs[k];
    if (c === 0) {
      if (v.trim() === "ENDSEC") break;
      cur = { type: v.trim(), g: new Map() };
      ents.push(cur);
      continue;
    }
    if (!cur) continue;
    const l = cur.g.get(c);
    if (l) l.push(v);
    else cur.g.set(c, [v]);
  }
  const num = (e: Ent, c: number, d = 0, i = 0) => {
    const v = e.g.get(c)?.[i];
    return v === undefined ? d : Number(v);
  };
  const P = (x: number, y: number): Vec2 => [x, H - y];
  for (let i = 0; i < ents.length; i++) {
    const e = ents[i];
    const layer = e.g.get(8)?.[0]?.trim();
    switch (e.type) {
      case "LINE":
        page.lines.push([P(num(e, 10), num(e, 20)), P(num(e, 11), num(e, 21))]);
        break;
      case "POLYLINE": {
        const pts: Vec2[] = [];
        let j = i + 1;
        for (; j < ents.length && ents[j].type === "VERTEX"; j++) pts.push(P(num(ents[j], 10), num(ents[j], 20)));
        if (num(e, 70) & 1 && pts.length > 2) pts.push(pts[0]);
        if (pts.length > 1) page.lines.push(pts);
        i = j; // SEQEND
        break;
      }
      case "LWPOLYLINE": {
        const xs = e.g.get(10) ?? [];
        const ys = e.g.get(20) ?? [];
        const pts: Vec2[] = xs.map((x, n) => P(Number(x), Number(ys[n] ?? 0)));
        if (num(e, 70) & 1 && pts.length > 2) pts.push(pts[0]);
        if (pts.length > 1) page.lines.push(pts);
        break;
      }
      case "SOLID":
      case "TRACE": {
        const c = [P(num(e, 10), num(e, 20)), P(num(e, 11), num(e, 21)), P(num(e, 13, num(e, 12)), num(e, 23, num(e, 22))), P(num(e, 12), num(e, 22))];
        // pořadí rohů SOLID je 1-2-4-3; opakovaný roh (trojúhelník) jen jednou
        const poly = c.filter((q, n) => n === 0 || Math.hypot(q[0] - c[n - 1][0], q[1] - c[n - 1][1]) > 1e-9);
        if (poly.length > 2 && Math.hypot(poly[0][0] - poly[poly.length - 1][0], poly[0][1] - poly[poly.length - 1][1]) < 1e-9) poly.pop();
        page.fills.push(poly);
        break;
      }
      case "ARC":
      case "CIRCLE": {
        const c: Vec2 = [num(e, 10), num(e, 20)];
        const r = num(e, 40);
        const pts = e.type === "CIRCLE" ? arcPts(c, r, 0, 2 * Math.PI) : arcPts(c, r, (num(e, 50) * Math.PI) / 180, (num(e, 51) * Math.PI) / 180);
        page.lines.push(pts.map(([x, y]) => P(x, y)));
        break;
      }
      case "TEXT": {
        const h72 = num(e, 72);
        const v73 = num(e, 73);
        const aligned = (h72 || v73) && e.g.has(11);
        const x = aligned ? num(e, 11) : num(e, 10);
        const y = aligned ? num(e, 21) : num(e, 20);
        const anchor = h72 === 1 || h72 === 4 ? "middle" : h72 === 2 ? "end" : "start";
        page.texts.push({ s: cadText(e.g.get(1)?.[0] ?? ""), ...pt(P(x, y)), size: num(e, 40, 2.5) / 0.72, rot: -num(e, 50), anchor, ...(layer ? { layer } : {}) });
        break;
      }
      case "MTEXT": {
        const raw = [...(e.g.get(3) ?? []), ...(e.g.get(1) ?? [])].join("");
        const s = cadText(raw.replace(/\\P/g, " ").replace(/\\[A-Za-z][^;]*;/g, "").replace(/[{}]/g, ""));
        const at = num(e, 71, 1);
        const anchor = at % 3 === 2 ? "middle" : at % 3 === 0 ? "end" : "start";
        page.texts.push({ s, ...pt(P(num(e, 10), num(e, 20))), size: num(e, 40, 2.5) / 0.72, rot: -num(e, 50), anchor, ...(layer ? { layer } : {}) });
        break;
      }
      default:
        break;
    }
  }
  return page;
}
const pt = (p: Vec2) => ({ x: p[0], y: p[1] });

/* ───────────────────────── DWG ───────────────────────── */

type XYZ = { x: number; y: number; z?: number };
type DwgEnt = {
  objectName: string;
  layer?: { name?: string };
  startPoint?: XYZ;
  endPoint?: XYZ;
  vertices?: { location: XYZ }[];
  isClosed?: boolean;
  firstCorner?: XYZ;
  secondCorner?: XYZ;
  thirdCorner?: XYZ;
  fourthCorner?: XYZ;
  value?: string;
  insertPoint?: XYZ;
  alignmentPoint?: XYZ;
  horizontalAlignment?: number;
  attachmentPoint?: number;
  height?: number;
  rotation?: number;
  center?: XYZ;
  radius?: number;
  startAngle?: number;
  endAngle?: number;
};

/** DWG (acad-ts – čtečka) → list; `H` = výška listu [mm] (osa Y se obrací). */
export async function readDwgPage(bytes: Uint8Array, sheet: { w: number; h: number }): Promise<RbPage> {
  const { DwgReader } = await import("@node-projects/acad-ts");
  const H = sheet.h;
  const page: RbPage = { w: sheet.w, h: sheet.h, lines: [], fills: [], texts: [], images: 0 };
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const doc = DwgReader.readFromStream(buf);
  const P = (q: XYZ | undefined): Vec2 => [q?.x ?? 0, H - (q?.y ?? 0)];
  for (const raw of [...(doc.entities ?? [])]) {
    const e = raw as unknown as DwgEnt;
    const layer = e.layer?.name;
    switch (e.objectName) {
      case "LINE":
        page.lines.push([P(e.startPoint), P(e.endPoint)]);
        break;
      case "LWPOLYLINE":
      case "POLYLINE":
      case "POLYLINE_2D": {
        const pts = (e.vertices ?? []).map((v) => P(v.location));
        if (e.isClosed && pts.length > 2) pts.push(pts[0]);
        if (pts.length > 1) page.lines.push(pts);
        break;
      }
      case "SOLID": {
        const c = [P(e.firstCorner), P(e.secondCorner), P(e.fourthCorner), P(e.thirdCorner)];
        const poly = c.filter((q, n) => n === 0 || Math.hypot(q[0] - c[n - 1][0], q[1] - c[n - 1][1]) > 1e-9);
        if (poly.length > 2 && Math.hypot(poly[0][0] - poly[poly.length - 1][0], poly[0][1] - poly[poly.length - 1][1]) < 1e-9) poly.pop();
        page.fills.push(poly);
        break;
      }
      case "ARC":
      case "CIRCLE": {
        const c: Vec2 = [e.center?.x ?? 0, e.center?.y ?? 0];
        const pts = e.objectName === "CIRCLE" ? arcPts(c, e.radius ?? 0, 0, 2 * Math.PI) : arcPts(c, e.radius ?? 0, e.startAngle ?? 0, e.endAngle ?? 0);
        page.lines.push(pts.map(([x, y]) => [x, H - y] as Vec2));
        break;
      }
      case "TEXT": {
        const ha = e.horizontalAlignment ?? 0;
        const at = ha ? e.alignmentPoint : e.insertPoint;
        page.texts.push({ s: cadText(e.value ?? ""), ...pt(P(at)), size: (e.height ?? 2.5) / 0.72, rot: -((e.rotation ?? 0) * 180) / Math.PI, anchor: ha === 1 || ha === 4 ? "middle" : ha === 2 ? "end" : "start", ...(layer ? { layer } : {}) });
        break;
      }
      case "MTEXT": {
        const ap = e.attachmentPoint ?? 1;
        page.texts.push({ s: cadText((e.value ?? "").replace(/\\P/g, " ").replace(/\\[A-Za-z][^;]*;/g, "").replace(/[{}]/g, "")), ...pt(P(e.insertPoint)), size: (e.height ?? 2.5) / 0.72, rot: -((e.rotation ?? 0) * 180) / Math.PI, anchor: ap % 3 === 2 ? "middle" : ap % 3 === 0 ? "end" : "start", ...(layer ? { layer } : {}) });
        break;
      }
      default:
        break;
    }
  }
  return page;
}

/* ───────────────────────── PDF ───────────────────────── */

type PVal = number | boolean | null | PName | PStr | PRef | PVal[] | PDict | POp;
type PName = { n: string };
type PStr = { b: number[] };
type PRef = { r: number };
type PDict = { d: Map<string, PVal> };
type POp = { op: string };

const isName = (v: unknown): v is PName => !!v && typeof v === "object" && "n" in v;
const isStr = (v: unknown): v is PStr => !!v && typeof v === "object" && "b" in v;
const isRef = (v: unknown): v is PRef => !!v && typeof v === "object" && "r" in v;
const isDict = (v: unknown): v is PDict => !!v && typeof v === "object" && "d" in v;
const isOp = (v: unknown): v is POp => !!v && typeof v === "object" && "op" in v;

/** lexer PDF nad řetězcem latin1 (bajt = znak) */
class PdfLex {
  i = 0;
  constructor(readonly s: string, start = 0) {
    this.i = start;
  }
  private ws() {
    const s = this.s;
    for (;;) {
      const c = s.charCodeAt(this.i);
      if (c === 37) {
        // % komentář
        while (this.i < s.length && s[this.i] !== "\n" && s[this.i] !== "\r") this.i++;
      } else if (c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 0) this.i++;
      else return;
    }
  }
  /** další hodnota (nebo operátor); undefined = konec */
  next(): PVal | undefined {
    this.ws();
    const s = this.s;
    if (this.i >= s.length) return undefined;
    const c = s[this.i];
    if (c === "<" && s[this.i + 1] === "<") {
      this.i += 2;
      const d = new Map<string, PVal>();
      for (;;) {
        this.ws();
        if (s[this.i] === ">" && s[this.i + 1] === ">") {
          this.i += 2;
          return { d };
        }
        const k = this.next();
        if (k === undefined) return { d };
        const v = this.next();
        if (isName(k) && v !== undefined) d.set(k.n, v);
      }
    }
    if (c === "[") {
      this.i++;
      const a: PVal[] = [];
      for (;;) {
        this.ws();
        if (s[this.i] === "]") {
          this.i++;
          return a;
        }
        const v = this.next();
        if (v === undefined) return a;
        a.push(v);
      }
    }
    if (c === "(") {
      this.i++;
      const b: number[] = [];
      let depth = 1;
      while (this.i < s.length) {
        const ch = s[this.i++];
        if (ch === "\\") {
          const e = s[this.i++];
          const map: Record<string, number> = { n: 10, r: 13, t: 9, b: 8, f: 12, "(": 40, ")": 41, "\\": 92 };
          if (e in map) b.push(map[e]);
          else if (/[0-7]/.test(e)) {
            let o = e;
            while (o.length < 3 && /[0-7]/.test(s[this.i])) o += s[this.i++];
            b.push(parseInt(o, 8) & 255);
          } else if (e === "\r") {
            if (s[this.i] === "\n") this.i++;
          } else if (e !== "\n") b.push(e.charCodeAt(0));
          continue;
        }
        if (ch === "(") depth++;
        if (ch === ")" && --depth === 0) break;
        b.push(ch.charCodeAt(0) & 255);
      }
      return { b };
    }
    if (c === "<") {
      const end = s.indexOf(">", this.i);
      const hex = s.slice(this.i + 1, end < 0 ? s.length : end).replace(/\s+/g, "");
      this.i = end < 0 ? s.length : end + 1;
      const b: number[] = [];
      for (let k = 0; k < hex.length; k += 2) b.push(parseInt((hex[k] + (hex[k + 1] ?? "0")), 16));
      return { b };
    }
    if (c === "/") {
      let j = this.i + 1;
      while (j < s.length && !/[\s/<>[\]()%{}]/.test(s[j])) j++;
      const n = s.slice(this.i + 1, j).replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
      this.i = j;
      return { n };
    }
    if (c === "]" || c === ">" || c === ")" || c === "{" || c === "}") {
      this.i++;
      return this.next();
    }
    let j = this.i;
    while (j < s.length && !/[\s/<>[\]()%{}]/.test(s[j])) j++;
    const w = s.slice(this.i, j);
    this.i = j;
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) {
      const v = Number(w);
      // odkaz „n g R“
      if (/^\d+$/.test(w)) {
        const save = this.i;
        const m = /^\s+(\d+)\s+R(?![A-Za-z])/.exec(s.slice(this.i, this.i + 24));
        if (m) {
          this.i += m[0].length;
          return { r: v };
        }
        this.i = save;
      }
      return v;
    }
    if (w === "true") return true;
    if (w === "false") return false;
    if (w === "null") return null;
    return { op: w };
  }
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate");
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(ds as unknown as TransformStream<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

type PObj = { v: PVal; stream?: Uint8Array };

/** objekty PDF (číslo → hodnota a data proudu) + slovník trailer */
function pdfObjects(bytes: Uint8Array): { objs: Map<number, PObj>; trailer: PDict | null; src: string } {
  let src = "";
  for (let i = 0; i < bytes.length; i += 0x8000) src += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const objs = new Map<number, PObj>();
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const lex = new PdfLex(src, m.index + m[0].length);
    const v = lex.next();
    if (v === undefined) continue;
    let k = lex.i;
    while (k < src.length && /\s/.test(src[k])) k++;
    const o: PObj = { v };
    if (src.startsWith("stream", k)) {
      let a = k + 6;
      if (src[a] === "\r") a++;
      if (src[a] === "\n") a++;
      const len = isDict(v) ? v.d.get("Length") : undefined;
      let b = typeof len === "number" && src.startsWith("endstream", skipWs(src, a + len)) ? a + len : src.indexOf("endstream", a);
      if (b < 0) b = src.length;
      if (typeof len !== "number") while (b > a && (src[b - 1] === "\n" || src[b - 1] === "\r")) b--;
      o.stream = bytes.subarray(a, b);
      re.lastIndex = b;
    }
    objs.set(Number(m[1]), o);
  }
  const t = src.lastIndexOf("trailer");
  const tv = t >= 0 ? new PdfLex(src, t + 7).next() : undefined;
  return { objs, trailer: isDict(tv) ? tv : null, src };
}
const skipWs = (s: string, i: number) => {
  while (i < s.length && /\s/.test(s[i])) i++;
  return i;
};

/** tabulka ToUnicode (bfchar, bfrange) → kód → text */
function parseCMap(text: string): { map: Map<number, string>; bytes: number } {
  const map = new Map<number, string>();
  const hexStr = (h: string) => {
    let out = "";
    for (let i = 0; i + 3 < h.length; i += 4) out += String.fromCharCode(parseInt(h.slice(i, i + 4), 16));
    return h.length === 2 ? String.fromCharCode(parseInt(h, 16)) : out;
  };
  let bytes = 2;
  const cs = /begincodespacerange\s*<([0-9a-fA-F]+)>/.exec(text);
  if (cs) bytes = Math.max(1, cs[1].length / 2);
  for (const blk of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) map.set(parseInt(m[1], 16), hexStr(m[2]));
  for (const blk of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]+>|\[[^\]]*\])/g)) {
      const lo = parseInt(m[1], 16);
      const hi = parseInt(m[2], 16);
      if (m[3].startsWith("[")) {
        const list = [...m[3].matchAll(/<([0-9a-fA-F]+)>/g)].map((x) => hexStr(x[1]));
        for (let c = lo; c <= hi && c - lo < list.length; c++) map.set(c, list[c - lo]);
      } else {
        const base = m[3].slice(1, -1);
        const head = base.slice(0, -4);
        const last = parseInt(base.slice(-4), 16);
        for (let c = lo; c <= hi && c - lo < 65536; c++) map.set(c, hexStr(head + (last + c - lo).toString(16).padStart(4, "0")));
      }
    }
  }
  return { map, bytes };
}

type Font = { decode: (b: number[]) => { s: string; w: number } };
type Mat = [number, number, number, number, number, number];
const mul = (m: Mat, n: Mat): Mat => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const ap = (m: Mat, x: number, y: number): Vec2 => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const ID: Mat = [1, 0, 0, 1, 0, 0];

/** Stránky PDF (vlastní čtečka – viz záhlaví) v souřadnicích listu: mm, osa Y dolů. */
export async function readPdfPages(bytes: Uint8Array): Promise<RbPage[]> {
  const { objs, trailer } = pdfObjects(bytes);
  const get = (v: PVal | undefined): PVal | undefined => {
    let x = v;
    for (let n = 0; n < 8 && isRef(x); n++) x = objs.get(x.r)?.v;
    return x;
  };
  const dict = (v: PVal | undefined): Map<string, PVal> | null => {
    const x = get(v);
    return isDict(x) ? x.d : null;
  };
  const streamOf = async (v: PVal | undefined): Promise<Uint8Array | null> => {
    const o = isRef(v) ? objs.get(v.r) : null;
    if (!o?.stream) return null;
    const f = isDict(o.v) ? get(o.v.d.get("Filter")) : undefined;
    const filters = Array.isArray(f) ? f.map(get) : f !== undefined ? [f] : [];
    let data = o.stream;
    for (const x of filters) if (isName(x) && x.n === "FlateDecode") data = await inflate(data);
    return data;
  };
  const latin = (u: Uint8Array) => {
    let s = "";
    for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return s;
  };
  // stránky v pořadí: Root → Pages → Kids (zděděné MediaBox / Resources)
  const pages: { d: Map<string, PVal>; media: number[]; res: Map<string, PVal> | null }[] = [];
  const walk = (v: PVal | undefined, inh: { media?: number[]; res?: Map<string, PVal> | null }, depth: number) => {
    const d = dict(v);
    if (!d || depth > 32) return;
    const mb = get(d.get("MediaBox"));
    const media = Array.isArray(mb) ? (mb.map(get) as number[]) : inh.media;
    const res = d.has("Resources") ? dict(d.get("Resources")) : inh.res;
    const type = get(d.get("Type"));
    if (isName(type) && type.n === "Page") {
      pages.push({ d, media: media ?? [0, 0, 595.28, 841.89], res: res ?? null });
      return;
    }
    const kids = get(d.get("Kids"));
    if (Array.isArray(kids)) for (const k of kids) walk(k, { media, res }, depth + 1);
  };
  const root = dict(trailer?.d.get("Root"));
  if (root) walk(root.get("Pages"), {}, 0);
  if (!pages.length) {
    // bez trailer (poškozený konec): stránky v pořadí objektů
    for (const [, o] of [...objs].sort((a, b) => a[0] - b[0])) {
      const t = isDict(o.v) ? get(o.v.d.get("Type")) : undefined;
      if (isDict(o.v) && isName(t) && t.n === "Page") walk(o.v, {}, 0);
    }
  }
  const fontCache = new Map<string, Font>();
  const fontOf = async (res: Map<string, PVal> | null, name: string): Promise<Font> => {
    const fd = dict(res?.get("Font"));
    const ref = fd?.get(name);
    const key = isRef(ref) ? `r${ref.r}` : name;
    const hit = fontCache.get(key);
    if (hit) return hit;
    const f = dict(ref);
    let cmap: { map: Map<number, string>; bytes: number } | null = null;
    const tu = f?.get("ToUnicode");
    if (tu) {
      const data = await streamOf(tu);
      if (data) cmap = parseCMap(latin(data));
    }
    const sub = get(f?.get("Subtype"));
    const type0 = isName(sub) && sub.n === "Type0";
    const widths = new Map<number, number>();
    let dw = type0 ? 1000 : 0;
    if (type0) {
      const desc = get(f?.get("DescendantFonts"));
      const cid = dict(Array.isArray(desc) ? desc[0] : undefined);
      const dwv = get(cid?.get("DW"));
      if (typeof dwv === "number") dw = dwv;
      const W = get(cid?.get("W"));
      if (Array.isArray(W)) {
        for (let i = 0; i < W.length; ) {
          const a = get(W[i]) as number;
          const b = get(W[i + 1]);
          if (Array.isArray(b)) {
            b.forEach((w, n) => widths.set(a + n, get(w) as number));
            i += 2;
          } else {
            const w = get(W[i + 2]) as number;
            for (let c = a; c <= (b as number); c++) widths.set(c, w);
            i += 3;
          }
        }
      }
    } else {
      const fc = get(f?.get("FirstChar"));
      const ws = get(f?.get("Widths"));
      if (typeof fc === "number" && Array.isArray(ws)) ws.forEach((w, n) => widths.set(fc + n, get(w) as number));
    }
    const nb = type0 ? 2 : 1;
    const font: Font = {
      decode: (b) => {
        let s = "";
        let w = 0;
        for (let i = 0; i + nb - 1 < b.length; i += nb) {
          const code = nb === 2 ? (b[i] << 8) | b[i + 1] : b[i];
          s += cmap?.map.get(code) ?? (nb === 1 ? String.fromCharCode(code) : "");
          w += widths.get(code) ?? dw;
        }
        return { s, w: w / 1000 };
      },
    };
    fontCache.set(key, font);
    return font;
  };

  const out: RbPage[] = [];
  for (const pg of pages) {
    const [x0, y0, x1, y1] = pg.media;
    const Hpt = y1 - y0;
    const page: RbPage = { w: (x1 - x0) * MM, h: Hpt * MM, lines: [], fills: [], texts: [], images: 0 };
    const toMm = (p: Vec2): Vec2 => [(p[0] - x0) * MM, (y1 - p[1]) * MM];
    const cv = get(pg.d.get("Contents"));
    const parts = Array.isArray(pg.d.get("Contents")) ? (pg.d.get("Contents") as PVal[]) : Array.isArray(cv) ? cv : [pg.d.get("Contents")];
    let content = "";
    for (const p of parts) {
      const data = await streamOf(p);
      if (data) content += latin(data) + "\n";
    }
    // stav grafiky a textu
    let ctm: Mat = ID;
    const stack: Mat[] = [];
    let path: Vec2[][] = [];
    let cur = null as Vec2[] | null;
    let cp: Vec2 = [0, 0];
    let start: Vec2 = [0, 0];
    let tm: Mat = ID;
    let tlm: Mat = ID;
    let font: Font | null = null;
    let fs = 1;
    let tl = 0;
    let tc = 0;
    const ops: PVal[] = [];
    const lex = new PdfLex(content);
    const N = (k: number) => Number(ops[ops.length - k]);
    const newSub = (p: Vec2) => {
      cur = [p];
      path.push(cur);
      cp = p;
      start = p;
    };
    const paint = (stroke: boolean, fill: boolean) => {
      for (const sp of path) {
        if (sp.length < 2) continue;
        const pts = sp.map((q) => toMm(ap(ctm, q[0], q[1])));
        if (fill) page.fills.push(pts);
        if (stroke) page.lines.push(pts);
      }
      path = [];
      cur = null;
    };
    const show = async (b: number[]) => {
      if (!font) return;
      const { s, w } = font.decode(b);
      const m = mul(tm, ctm);
      const o = ap(m, 0, 0);
      const ex = ap(m, 1, 0);
      const ey = ap(m, 0, 1);
      const scaleX = Math.hypot(ex[0] - o[0], ex[1] - o[1]);
      const scaleY = Math.hypot(ey[0] - o[0], ey[1] - o[1]);
      const adv = w * fs + tc * s.length;
      const O = toMm(o);
      if (s.trim()) page.texts.push({ s, x: O[0], y: O[1], size: fs * scaleY * MM, rot: (Math.atan2(-(ex[1] - o[1]), ex[0] - o[0]) * 180) / Math.PI, anchor: "start", w: adv * scaleX * MM });
      tm = mul([1, 0, 0, 1, adv, 0], tm);
    };
    for (;;) {
      const v = lex.next();
      if (v === undefined) break;
      if (!isOp(v)) {
        ops.push(v);
        continue;
      }
      const op = v.op;
      switch (op) {
        case "q":
          stack.push(ctm);
          break;
        case "Q":
          ctm = stack.pop() ?? ID;
          break;
        case "cm":
          ctm = mul([N(6), N(5), N(4), N(3), N(2), N(1)], ctm);
          break;
        case "m":
          newSub([N(2), N(1)]);
          break;
        case "l":
          if (!cur) newSub(cp);
          cp = [N(2), N(1)];
          cur!.push(cp);
          break;
        case "c": {
          if (!cur) newSub(cp);
          const e: Vec2 = [N(2), N(1)];
          cur!.push(...bezier(cp, [N(6), N(5)], [N(4), N(3)], e));
          cp = e;
          break;
        }
        case "v": {
          if (!cur) newSub(cp);
          const e: Vec2 = [N(2), N(1)];
          cur!.push(...bezier(cp, cp, [N(4), N(3)], e));
          cp = e;
          break;
        }
        case "y": {
          if (!cur) newSub(cp);
          const e: Vec2 = [N(2), N(1)];
          cur!.push(...bezier(cp, [N(4), N(3)], e, e));
          cp = e;
          break;
        }
        case "h":
          if (cur && cur.length) {
            cur.push([start[0], start[1]]);
            cp = start;
          }
          break;
        case "re": {
          const [x, y, w, h] = [N(4), N(3), N(2), N(1)];
          newSub([x, y]);
          cur!.push([x + w, y], [x + w, y + h], [x, y + h], [x, y]);
          break;
        }
        case "S":
          paint(true, false);
          break;
        case "s":
          if (cur && cur.length) cur.push([start[0], start[1]]);
          paint(true, false);
          break;
        case "f":
        case "F":
        case "f*":
          paint(false, true);
          break;
        case "B":
        case "B*":
        case "b":
        case "b*":
          paint(true, true);
          break;
        case "n":
          path = [];
          cur = null;
          break;
        case "Do":
          page.images++;
          break;
        case "BT":
          tm = ID;
          tlm = ID;
          break;
        case "Tf": {
          const nm = ops[ops.length - 2];
          fs = N(1);
          font = isName(nm) ? await fontOf(pg.res, nm.n) : null;
          break;
        }
        case "TL":
          tl = N(1);
          break;
        case "Tc":
          tc = N(1);
          break;
        case "Td":
          tlm = mul([1, 0, 0, 1, N(2), N(1)], tlm);
          tm = tlm;
          break;
        case "TD":
          tl = -N(1);
          tlm = mul([1, 0, 0, 1, N(2), N(1)], tlm);
          tm = tlm;
          break;
        case "Tm":
          tlm = [N(6), N(5), N(4), N(3), N(2), N(1)];
          tm = tlm;
          break;
        case "T*":
          tlm = mul([1, 0, 0, 1, 0, -tl], tlm);
          tm = tlm;
          break;
        case "Tj": {
          const st = ops[ops.length - 1];
          if (isStr(st)) await show(st.b);
          break;
        }
        case "'":
        case '"': {
          tlm = mul([1, 0, 0, 1, 0, -tl], tlm);
          tm = tlm;
          const st = ops[ops.length - 1];
          if (isStr(st)) await show(st.b);
          break;
        }
        case "TJ": {
          const arr = ops[ops.length - 1];
          if (!Array.isArray(arr) || !font) break;
          // pole řetězců a posunů → jeden text (posuny se započtou do šířky)
          const m0 = tm;
          let s = "";
          let adv = 0;
          for (const x of arr) {
            if (isStr(x)) {
              const d = font.decode(x.b);
              s += d.s;
              adv += d.w * fs + tc * d.s.length;
            } else if (typeof x === "number") adv -= (x / 1000) * fs;
          }
          const m = mul(m0, ctm);
          const o = ap(m, 0, 0);
          const ex = ap(m, 1, 0);
          const ey = ap(m, 0, 1);
          const O = toMm(o);
          if (s.trim()) page.texts.push({ s, x: O[0], y: O[1], size: fs * Math.hypot(ey[0] - o[0], ey[1] - o[1]) * MM, rot: (Math.atan2(-(ex[1] - o[1]), ex[0] - o[0]) * 180) / Math.PI, anchor: "start", w: adv * Math.hypot(ex[0] - o[0], ex[1] - o[1]) * MM });
          tm = mul([1, 0, 0, 1, adv, 0], tm);
          break;
        }
        default:
          break;
      }
      ops.length = 0;
    }
    out.push(page);
  }
  return out;
}

/* ───────────────────────── soubor → listy ───────────────────────── */

export type ReadFormat = "pdf" | "dxf" | "dwg" | "svg";

/**
 * Soubor exportu → listy. `sheets` = rozměry listů (DXF / DWG rozměr listu nenesou); ZIP (víc listů DXF / DWG / SVG)
 * se rozbalí a soubory se čtou v pořadí archivu.
 */
export async function readDrawingFile(format: ReadFormat, bytes: Uint8Array, sheets: { w: number; h: number }[]): Promise<RbPage[]> {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;
  if (isZip) {
    const { readZip } = await import("./formats/zip");
    const entries = readZip(bytes).filter((e) => e.name.toLowerCase().endsWith(`.${format}`));
    const out: RbPage[] = [];
    for (const [i, e] of entries.entries()) out.push(...(await readDrawingFile(format, await e.read(), [sheets[i] ?? sheets[sheets.length - 1]])));
    return out;
  }
  const sheet = sheets[0] ?? { w: 0, h: 0 };
  switch (format) {
    case "pdf":
      return readPdfPages(bytes);
    case "svg":
      return [readSvgPage(new TextDecoder().decode(bytes))];
    case "dxf":
      return [readDxfPage(new TextDecoder().decode(bytes), sheet)];
    case "dwg":
      return [await readDwgPage(bytes, sheet)];
  }
}
