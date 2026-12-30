/**
 * Legenda dílu bez výkresu (BD28-09) – jeden list A4: dva obrázky s barvami a čísly ploch, význam barev, údaje ploch a tabulka děr.
 * Čistý výpočet listu ze sítě a ploch; soubor zapisuje package.ts.
 */
import type { FaceLite } from "../agent";
import type { DrawingResult } from "../drawing";
import { basisOf, fitCamera, hexToRgb, softRender, VIEW_ANGLES, type RGB, type SoftAngles, type SoftItem } from "../soft-render";
import { encodePng } from "../title-logo";
import { textWidth } from "../title-block";
import { isBlindHole } from "../hole-spec";
import { tr } from "../i18n";
import type { CadDoc, MeshData, Vec3 } from "../types";
import { nFaces, tableTitle } from "./legend";
import { mbdColors, legendOf } from "./paint";
import { tableOf } from "./sig";
import { holeFaces, sameCylinder, threadText } from "./spec";
import { rowLabel } from "./table";
import { placeTags, tagsOf } from "./tags";

type Page = Pick<DrawingResult, "sheet" | "polys" | "texts">;
const W = 210;
const H = 297;
const M = 12;
const num = (v: number, k = 100) => String(Math.round(v * k) / k).replace(".", ",").replace(/^-0$/, "0");
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export type HoleLine = { faces: number[]; n: number; what: string; depth: string; at: Vec3[] };

type Bore = { faces: number[]; r: number; o: Vec3; d: Vec3; h: [number, number]; hole?: HoleOf };
type HoleOf = ReturnType<typeof holeFaces> extends Map<number, infer H> ? H : never;

/** celé válcové stěny děr (ne zaoblení rohů a konce drážek) sloučené podle rozměru, závitu a hloubky; zahloubení patří ke své díře */
export function holeLines(doc: CadDoc, faces: readonly FaceLite[]): HoleLine[] {
  const holes = holeFaces(doc, faces);
  const seen = new Set<number>();
  const bores: Bore[] = [];
  for (const f of faces) {
    const c = f.cyl;
    if (!c || c.cone || !c.inner || seen.has(f.index)) continue;
    const l = sameCylinder(faces, f.index);
    l.forEach((k) => seen.add(k));
    const boxes = l.flatMap((k) => faces.find((x) => x.index === k)?.box ?? []);
    const len = c.h[1] - c.h[0];
    const round = boxes.length > 0 && [0, 1, 2].every((i) => {
      const want = 2 * c.r * Math.sqrt(Math.max(0, 1 - c.d[i] ** 2)) + len * Math.abs(c.d[i]);
      const got = Math.max(...boxes.map((b) => b[i])) - Math.min(...boxes.map((b) => b[i]));
      return got > want * 0.98 - 0.01;
    });
    if (round) bores.push({ faces: l, r: c.r, o: c.o, d: c.d, h: c.h, ...(holes.get(f.index) ? { hole: holes.get(f.index)! } : {}) });
  }
  const at = (b: Bore, t: number): Vec3 => [b.o[0] + b.d[0] * t, b.o[1] + b.d[1] * t, b.o[2] + b.d[2] * t];
  const near = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.01;
  // širší válec, který na díru přímo navazuje, je její zahloubení
  const sink = new Map<Bore, { b: Bore; mouth: Vec3 }>();
  const used = new Set<Bore>();
  for (const b of bores) for (const w of bores) {
    if (w.r <= b.r + 1e-3 || used.has(w) || sink.has(b)) continue;
    for (const i of [0, 1]) for (const k of [0, 1]) if (!sink.has(b) && near(at(b, b.h[i]), at(w, w.h[k]))) {
      sink.set(b, { b: w, mouth: at(w, w.h[1 - k]) });
      used.add(w);
    }
  }
  const out = new Map<string, HoleLine>();
  for (const b of bores) {
    if (used.has(b)) continue;
    const h = b.hole;
    const s = sink.get(b);
    const len = b.h[1] - b.h[0];
    const what = (h?.kind === "tapped" ? `${threadText(h)} (Ø${num(2 * b.r)})` : `Ø${num(2 * b.r, 1000)}`) + (s ? tr(", zahloubení Ø{0} × {1}", num(2 * s.b.r), num(s.b.h[1] - s.b.h[0])) : "");
    const depth = h && !isBlindHole(h) ? tr("skrz") : num(len + (s ? s.b.h[1] - s.b.h[0] : 0));
    // ústí: konec osy výš ve směru +, stejný pro všechny díry téhož směru
    const up = b.d[0] + b.d[1] * 1.01 + b.d[2] * 1.02 >= 0;
    const key = `${what}|${depth}`;
    const e = out.get(key) ?? { faces: [], n: 0, what, depth, at: [] };
    e.faces.push(...b.faces, ...(s?.b.faces ?? []));
    e.n++;
    e.at.push(s?.mouth ?? at(b, b.h[up ? 1 : 0]));
    out.set(key, e);
  }
  return [...out.values()].sort((a, b) => b.n - a.n || a.what.localeCompare(b.what));
}

const png = async (w: number, h: number, rgba: Uint8Array) => {
  const b = await encodePng({ w, h, rgba });
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:image/png;base64,${btoa(s)}`;
};

const BACK: RGB = [255, 255, 255];
/** díl otočený spodkem nahoru (kolem X) – spodek je pak osvětlený stejně jako vršek */
const turned = (m: MeshData): MeshData => {
  const t = (a: Float32Array) => a.map((v, i) => (i % 3 ? -v : v));
  return { ...m, vertices: t(m.vertices), normals: t(m.normals), lines: t(m.lines) };
};
/** obrázek dílu a místa na něm, kde je plocha opravdu vidět (střed viditelných trojúhelníků) */
function picture(mesh: MeshData, colors: Record<number, string>, view: SoftAngles, w: number, h: number) {
  const item: SoftItem = { vertices: mesh.vertices, triangles: mesh.triangles, normals: mesh.normals, lines: mesh.lines, faceGroups: mesh.faceGroups, faceColors: Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, hexToRgb(v)])), color: [205, 210, 216] };
  const cam = fitCamera([item], basisOf(view), w, h, 0.68);
  const pic = softRender({ width: w, height: h, items: [item], camera: cam, edgeColor: [39, 36, 37], edgeWidth: 2, background: BACK });
  const spots = new Map<number, { x: number; y: number }>();
  const V = mesh.vertices;
  const eps = 2.5 / cam.scale;
  for (let g = 0; g + 2 < mesh.faceGroups.length; g += 3) {
    const seen: [number, number][] = [];
    for (let k = mesh.faceGroups[g]; k < mesh.faceGroups[g] + mesh.faceGroups[g + 1]; k += 3) {
      const tri = [0, 1, 2].map((q) => { const p = 3 * mesh.triangles[k + q]; return [V[p] - cam.center[0], V[p + 1] - cam.center[1], V[p + 2] - cam.center[2]] as Vec3; });
      // střed a tři body blíž vrcholům: velké trojúhelníky desky mají střed často v díře
      for (const [a, b, c] of [[1 / 3, 1 / 3, 1 / 3], [0.7, 0.15, 0.15], [0.15, 0.7, 0.15], [0.15, 0.15, 0.7]]) {
        const p: Vec3 = [0, 1, 2].map((i) => a * tri[0][i] + b * tri[1][i] + c * tri[2][i]) as Vec3;
        const x = w / 2 + dot(p, cam.right) * cam.scale;
        const y = h / 2 - dot(p, cam.up) * cam.scale;
        const at = Math.round(y) * w + Math.round(x);
        if (x >= 0 && y >= 0 && x < w && y < h && Math.abs(pic.depth[at] - dot(p, cam.dir)) < eps) seen.push([x, y]);
      }
    }
    if (!seen.length) continue;
    const [mx, my] = [0, 1].map((i) => seen.reduce((s, p) => s + p[i], 0) / seen.length);
    const [x, y] = seen.reduce((a, b) => (Math.hypot(b[0] - mx, b[1] - my) < Math.hypot(a[0] - mx, a[1] - my) ? b : a));
    spots.set(mesh.faceGroups[g + 2], { x, y });
  }
  return { data: pic.data, spots };
}

/** text zkrácený na šířku (výpustka místo přetečení do dalšího sloupce) */
function fit(s: string, size: number, w: number, bold = false): string {
  if (textWidth(s, size, bold) <= w) return s;
  let k = s.length;
  while (k > 1 && textWidth(`${s.slice(0, k)}…`, size, bold) > w) k--;
  return `${s.slice(0, k)}…`;
}

export type Leaflet = { pages: Page[]; /** pozice, které nejsou vidět ani na jednom obrázku */ unseen: number[]; items: number; holes: number };

/** list(y) legendy; údaje, které se na první stranu nevejdou, pokračují na další */
export async function leaflet(doc: CadDoc, faces: readonly FaceLite[], mesh: MeshData, stepName: string): Promise<Leaflet> {
  const pages: Page[] = [];
  let y = 0;
  const cur = () => pages[pages.length - 1];
  const text = (s: string, x: number, yy: number, size = 3, o: { bold?: boolean; anchor?: "middle" | "end" } = {}) => cur().texts.push({ s, x, y: yy, size, ...o });
  const line = (a: [number, number], b: [number, number], width = 0.2) => cur().polys.push({ pts: [a, b], layer: "frame", width });
  const image = (src: string, x: number, yy: number, w: number, h: number) => cur().polys.push({ pts: [[x, yy], [x + w, yy], [x + w, yy + h], [x, yy + h], [x, yy]], layer: "frame", img: { x, y: yy, w, h, src } });
  const box = (x: number, yy: number, w: number, h: number, width = 0.15) => cur().polys.push({ pts: [[x, yy], [x + w, yy], [x + w, yy + h], [x, yy + h], [x, yy]], layer: "frame", width });
  const start = () => {
    pages.push({ sheet: { w: W, h: H } as Page["sheet"], polys: [], texts: [] });
    text(fit(doc.name, 6, W - 2 * M - 70, true), M, 18, 6, { bold: true });
    text(tr("Legenda modelu bez výkresu"), W - M, 15, 3.2, { anchor: "end" });
    text(tr("strana {0}", pages.length), W - M, 19.5, 2.8, { anchor: "end" });
    line([M, 22], [W - M, 22], 0.5);
    y = 28;
  };
  const need = (h: number) => {
    if (y + h > H - 20) start();
  };
  const swatches = new Map<string, string>();
  const swatch = async (c: string) => {
    const k = c.toLowerCase();
    if (!swatches.has(k)) swatches.set(k, await png(1, 1, new Uint8Array([...hexToRgb(c), 255])));
    return swatches.get(k)!;
  };
  const head = (s: string) => {
    need(16);
    text(s, M, y + 3, 3.6, { bold: true });
    y += 6;
  };

  start();
  const general = [doc.mbd?.general?.tol, doc.mbd?.general?.ra].filter(Boolean).join(", ");
  const rows: [string, string][] = [
    [tr("Model"), stepName],
    ...(doc.props?.number ? [[tr("Číslo dílu"), doc.props.number] as [string, string]] : []),
    ...(doc.props?.revision ? [[tr("Revize"), doc.props.revision] as [string, string]] : []),
    [tr("Materiál"), doc.materialName ?? doc.material ?? "—"],
    [tr("Plochy bez údaje"), general || "—"],
  ];
  for (const [k, v] of rows) {
    text(k, M, y + 2, 3);
    text(fit(v, 3.2, W - 2 * M - 40, true), M + 38, y + 2, 3.2, { bold: true });
    y += 5;
  }

  // obrázky: 10 bodů na milimetr
  const S = 10;
  const [pw, ph] = [92, 78];
  const colors = mbdColors(doc) ?? {};
  const tags = tagsOf(doc, faces);
  const pics = [picture(mesh, colors, VIEW_ANGLES.iso, pw * S, ph * S), picture(turned(mesh), colors, VIEW_ANGLES.iso, pw * S, ph * S)];
  const used = new Set<number>();
  y += 1;
  for (let v = 0; v < 2; v++) {
    const x0 = v ? W - M - pw : M;
    const at = tags.flatMap((t, i) => {
      if (used.has(i)) return [];
      const f = t.faces.find((k) => pics[v].spots.has(k));
      if (f === undefined) return [];
      const p = pics[v].spots.get(f)!;
      return [{ id: String(i), x: p.x, y: p.y, w: 6 * S, h: 6 * S }];
    });
    // číslo je kolečko v okraji obrázku; vedle sebe se nepřekrývají
    const placed = placeTags(at, { w: pw * S, h: ph * S }, [], 10);
    const pixels = pics[v].data;
    for (const p of placed) {
      const [cx, cy, r] = [p.lx + p.w / 2, p.ly + p.h / 2, 2.7 * S];
      for (let yy = Math.ceil(cy - r); yy <= cy + r; yy++) for (let xx = Math.ceil(cx - r); xx <= cx + r; xx++) {
        if ((xx - cx) ** 2 + (yy - cy) ** 2 <= r * r && xx >= 0 && yy >= 0 && xx < pw * S && yy < ph * S) pixels.fill(255, 4 * (yy * pw * S + xx), 4 * (yy * pw * S + xx) + 4);
      }
    }
    image(await png(pw * S, ph * S, new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.length)), x0, y, pw, ph);
    box(x0, y, pw, ph);
    for (const p of placed) {
      used.add(Number(p.id));
      const [px, py] = [x0 + p.x / S, y + p.y / S];
      const [cx, cy] = [x0 + (p.lx + p.w / 2) / S, y + (p.ly + p.h / 2) / S];
      const l = Math.hypot(px - cx, py - cy) || 1;
      line([cx + ((px - cx) / l) * 2.7, cy + ((py - cy) / l) * 2.7], [px, py], 0.25);
      const ring = (r: number) => Array.from({ length: 25 }, (_, k) => [cx + r * Math.cos((k * Math.PI) / 12), cy + r * Math.sin((k * Math.PI) / 12)] as [number, number]);
      cur().polys.push({ pts: ring(2.7), layer: "frame", width: 0.3 }, { pts: [[px - 0.45, py - 0.45], [px + 0.45, py - 0.45], [px + 0.45, py + 0.45], [px - 0.45, py + 0.45]], layer: "frame", fill: true });
      text(String(Number(p.id) + 1), cx, cy + 1.1, 3, { anchor: "middle", bold: true });
    }
  }
  text(tr("shora"), M + 1.5, y + ph - 1.5, 2.6);
  text(tr("zespodu (díl otočený)"), W - M - pw + 1.5, y + ph - 1.5, 2.6);
  y += ph + 5;

  const legend = legendOf(doc).filter((r) => r.faces.length);
  if (legend.length) {
    head(tr("Co znamenají barvy"));
    let x = M;
    for (const r of legend) {
      const s = `${rowLabel(r)} (${nFaces(r.faces.length)})`;
      const w = 8 + textWidth(s, 3) + 6;
      if (x > M && x + w > W - M) {
        x = M;
        y += 6;
        need(6);
      }
      image(await swatch(r.color), x, y, 5, 3.6);
      box(x, y, 5, 3.6);
      text(fit(s, 3, W - 2 * M - 8), x + 6.5, y + 2.9, 3);
      x += w;
    }
    y += 7;
    text(tableTitle(tableOf(doc)), M, y, 2.5);
    y += 4;
  }

  if (tags.length) {
    head(tr("Údaje u ploch"));
    for (let i = 0; i < tags.length; i++) {
      const t = tags[i];
      need(5.4);
      text(String(i + 1), M + 3, y + 2.8, 3, { bold: true, anchor: "middle" });
      if (t.color) image(await swatch(t.color), M + 8, y, 5, 3.6);
      box(M + 8, y, 5, 3.6);
      text(fit(t.lines.join(" · "), 3.1, 120), M + 16, y + 2.9, 3.1);
      text(fit(t.faces.map((k) => `F${k + 1}`).join(", "), 2.6, 42), W - M, y + 2.8, 2.6, { anchor: "end" });
      y += 5;
      line([M, y - 0.4], [W - M, y - 0.4], 0.1);
    }
    y += 4;
  }

  const holes = holeLines(doc, faces);
  if (holes.length) {
    head(tr("Díry a závity"));
    const col = [M, M + 14, M + 78, M + 98];
    [tr("počet"), tr("rozměr"), tr("hloubka"), tr("poloha X; Y; Z")].forEach((s, i) => text(s, col[i], y + 2, 2.5));
    y += 3.4;
    line([M, y], [W - M, y], 0.2);
    for (const h of holes) {
      const at = h.at.map((p) => p.map((v) => num(v)).join("; "));
      // polohy po dvou až třech na řádek podle délky
      const wrap: string[] = [];
      for (const s of at) {
        const last = wrap[wrap.length - 1];
        if (last !== undefined && textWidth(`${last}   |   ${s}`, 2.7) < W - M - col[3]) wrap[wrap.length - 1] = `${last}   |   ${s}`;
        else wrap.push(s);
      }
      for (let i = 0; i < wrap.length; i++) {
        need(4.6);
        if (!i) {
          text(`${h.n}×`, col[0], y + 3.4, 3, { bold: true });
          text(fit(h.what, 3, col[2] - col[1] - 2), col[1], y + 3.4, 3);
          text(h.depth, col[2], y + 3.4, 3);
        }
        text(wrap[i], col[3], y + 3.4, 2.7);
        y += 4.3;
      }
      line([M, y + 0.6], [W - M, y + 0.6], 0.1);
      y += 0.8;
    }
  }
  for (const p of pages) {
    p.polys.push({ pts: [[M, H - 14], [W - M, H - 14]], layer: "frame", width: 0.2 });
    p.texts.push({ s: tr("Rozměry platí z modelu {0}. Tento list je přehled tolerancí, ne výrobní výkres.", fit(stepName, 2.7, 70)), x: M, y: H - 10, size: 2.7 });
  }
  return { pages, unseen: tags.map((_, i) => i + 1).filter((i) => !used.has(i - 1)), items: tags.length, holes: holes.reduce((s, h) => s + h.n, 0) };
}
