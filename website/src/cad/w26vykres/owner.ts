/**
 * Vlna 26 (N22-08): která součást sestavy je v pohledu vidět na daném místě – mapa viditelnosti z trojúhelníkové sítě těles
 * (hloubková paměť). Kotva pozice pak leží na skutečně viditelné ploše dílu a odkaz se vyhýbá cizím dílům; obálky součástí
 * to neuměly (čep v pouzdru v desce, natočené díly, díl schovaný za jiným). V řezu na místě pohledu se část před rovinou
 * řezu vynechá; součásti, které se podélně neřežou (uncut.ts), zůstávají celé.
 */
import type * as r from "replicad";
import type { BalloonItem, Cam } from "../drawing";
import type { Vec2, Vec3 } from "../types";
import { meshOf, occsOf } from "../w27velky/parts";
import { plainMesh } from "../w28rychlost/plain-mesh";
import { short, taped } from "../w27ukazky/tape";
import { componentOf } from "./uncut";

type Mesh = { item: number; v: Float32Array; t: Uint32Array };
export type OwnerMap = {
  /** pořadí položky (index v `items`), −1 = nic, −2 = součást bez pozice */
  at: (q: Vec2) => number;
  /** nejhlubší body viditelných ploch položky (souřadnice pohledu) s odstupem od okraje [mm modelu], od největšího */
  spots: (item: number) => { p: Vec2; d: number }[];
  /** viditelná plocha položky [mm² modelu] */
  area: (item: number) => number;
};
export type OwnerCut = { /** hloubka roviny řezu ve směru pohledu */ depth: number; /** zůstane těleso (podle pořadí) celé? */ keep: (solid: number) => boolean; sig: string };

const N = 420;
/** nad tuto složitost se mapa nepočítá (velká sestava) – rozmístění pak jede po obálkách */
const MAX_TRIS = 3_000_000;
const MAX_FACES = 60_000;

let meshMemo = new WeakMap<object, { sig: string; meshes: Mesh[] | null }>();
const mapMemo = new WeakMap<object, Map<string, OwnerMap>>();
/** pustí sítě výskytů (VE28-10); mapy pohledů zůstávají */
export const dropOwnerMeshes = (): void => void (meshMemo = new WeakMap());
const dot = (a: Vec3, x: number, y: number, z: number) => a[0] * x + a[1] * y + a[2] * z;

function meshesOf(shape: r.Shape3D, items: readonly BalloonItem[], sig: string): Mesh[] | null {
  const hit = meshMemo.get(shape);
  if (hit?.sig === sig) return hit.meshes;
  // velká sestava: síť dílu je hotová jednou, výskyty ji jen přenesou (vlna 27)
  const big = occsOf(shape)?.map((o): Mesh => {
    const m = meshOf(o.part);
    const v = new Float32Array(m.v.length);
    for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) v[i + k] = o.R[3 * k] * m.v[i] + o.R[3 * k + 1] * m.v[i + 1] + o.R[3 * k + 2] * m.v[i + 2] + o.t[k];
    const c = componentOf(o.box, items);
    return { item: c ? items.indexOf(c as BalloonItem) : -2, v, t: m.t };
  });
  if (big) {
    meshMemo.set(shape, { sig, meshes: big });
    return big;
  }
  let out: Mesh[] | null = [];
  try {
    const solids = (shape as unknown as { solids: r.Shape3D[] }).solids ?? [];
    let faces = 0;
    let tris = 0;
    for (const s of solids) {
      faces += s.faces.length;
      if (faces > MAX_FACES) {
        out = null;
        break;
      }
      const box = s.boundingBox.bounds as [Vec3, Vec3];
      const size = Math.hypot(box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]);
      const c = componentOf(box, items);
      const m = plainMesh(s, Math.max(0.05, size / 400), 0.35);
      tris += m.triangles.length / 3;
      if (tris > MAX_TRIS) {
        out = null;
        break;
      }
      out.push({ item: c ? items.indexOf(c as BalloonItem) : -2, v: m.vertices, t: m.triangles });
    }
  } catch {
    out = null; // bez sítě: rozmístění po obálkách jako dřív
  }
  meshMemo.set(shape, { sig, meshes: out });
  return out;
}

/** Mapa viditelnosti pohledu; null = nejde spočítat (příliš velká sestava, chyba sítě). `box` = rozsah pohledu (x0, y0, w, h). */
export function ownerMap(shape: r.Shape3D, items: readonly BalloonItem[], cam: Cam, box: { x0: number; y0: number; w: number; h: number }, cut?: OwnerCut): OwnerMap | null {
  if (!(box.w > 0 && box.h > 0) || !items.length) return null;
  const sig = items.map((i) => `${i.pos}:${i.name}:${i.bbox.flat().map((x) => Math.round(x * 100)).join(",")}`).join("|");
  const key = JSON.stringify([sig, cam, box, cut?.depth, cut?.sig]);
  let memo = mapMemo.get(shape);
  if (!memo) mapMemo.set(shape, (memo = new Map()));
  const done = memo.get(key);
  if (done) return done;
  // záznam ukázky: klíč bez obálek (přesnost sítě), mřížka vlastníků po úsecích stejných bodů
  const view = [cam.d, cam.x, [box.x0, box.y0, box.w, box.h]].map((l) => l.map((x) => (Math.abs(x) < 5e-5 ? 0 : x).toFixed(4)).join()).join("|");
  const rle = taped(shape, `owner|${view}|${cut ? cut.depth.toFixed(4) : ""}|${short(items.map((i) => i.pos).join())}`, () => {
    const meshes = meshesOf(shape, items, sig);
    return meshes?.length ? packGrid(gridOf(meshes, cam, box, cut)) : null;
  });
  if (!rle) return null;
  const map = ownersIn(unpackGrid(rle), box);
  if (memo.size > 24) memo.clear();
  memo.set(key, map);
  return map;
}

/** čistá část bez jádra (testy): síť těles → mapa */
export const rasterize = (meshes: readonly Mesh[], cam: Cam, box: { x0: number; y0: number; w: number; h: number }, cut?: OwnerCut): OwnerMap => ownersIn(gridOf(meshes, cam, box, cut), box);

type Grid = { own: Int16Array; /** v řezu: 1 = přeříznutý materiál (šrafovaná plocha), 0 = plocha za rovinou řezu */ mat?: Uint8Array; nx: number; ny: number; step: number };
/** příznak přeříznutého materiálu v zabaleném záznamu (přičte se k číslu položky) */
const CUT_FLAG = 100_000;
type GridRle = { nx: number; ny: number; step: number; /** hodnota, počet, … */ runs: number[] };
function packGrid(g: Grid): GridRle {
  const runs: number[] = [];
  const val = (i: number) => g.own[i] + (g.own[i] >= 0 && g.mat?.[i] ? CUT_FLAG : 0);
  for (let i = 0, j = 0; i < g.own.length; i = j) {
    const v = val(i);
    while (j < g.own.length && val(j) === v) j++;
    runs.push(v, j - i);
  }
  return { nx: g.nx, ny: g.ny, step: g.step, runs };
}
function unpackGrid(r: GridRle): Grid {
  const own = new Int16Array(r.nx * r.ny);
  let mat: Uint8Array | undefined;
  for (let k = 0, at = 0; k < r.runs.length; k += 2) {
    const cut = r.runs[k] >= CUT_FLAG;
    const from = at;
    at += r.runs[k + 1];
    own.fill(cut ? r.runs[k] - CUT_FLAG : r.runs[k], from, at);
    if (cut) (mat ??= new Uint8Array(r.nx * r.ny)).fill(1, from, at);
  }
  return { own, ...(mat ? { mat } : {}), nx: r.nx, ny: r.ny, step: r.step };
}

function gridOf(meshes: readonly Mesh[], cam: Cam, box: { x0: number; y0: number; w: number; h: number }, cut?: OwnerCut): Grid {
  const step = Math.max(box.w, box.h) / N;
  const nx = Math.max(1, Math.ceil(box.w / step));
  const ny = Math.max(1, Math.ceil(box.h / step));
  const own = new Int16Array(nx * ny).fill(-1);
  const mat = cut ? new Uint8Array(nx * ny) : undefined;
  const depth = new Float32Array(nx * ny).fill(-Infinity);
  const up: Vec3 = [cam.d[1] * cam.x[2] - cam.d[2] * cam.x[1], cam.d[2] * cam.x[0] - cam.d[0] * cam.x[2], cam.d[0] * cam.x[1] - cam.d[1] * cam.x[0]];
  const eps = 1e-3 * Math.max(box.w, box.h);
  meshes.forEach((m, si) => {
    const lim = cut && !cut.keep(si) ? cut.depth + eps * 0.01 : Infinity;
    const n = m.v.length / 3;
    const P = new Float64Array(n * 3);
    let far = Infinity;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = [m.v[3 * i], m.v[3 * i + 1], m.v[3 * i + 2]];
      P[3 * i] = (dot(cam.x, x, y, z) - box.x0) / step;
      P[3 * i + 1] = (-dot(up, x, y, z) - box.y0) / step;
      P[3 * i + 2] = dot(cam.d, x, y, z);
      far = Math.min(far, P[3 * i + 2]);
    }
    // součást, která se neřeže, ale celá leží před rovinou řezu, se nekreslí – nesmí ani dostat pozici (kulička ložiska)
    if (cut && far >= cut.depth) return;
    for (let k = 0; k < m.t.length; k += 3) {
      const [a, b, c] = [3 * m.t[k], 3 * m.t[k + 1], 3 * m.t[k + 2]];
      const [ax, ay, bx, by, cx, cy] = [P[a], P[a + 1], P[b], P[b + 1], P[c], P[c + 1]];
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-12) continue;
      if (P[a + 2] > lim && P[b + 2] > lim && P[c + 2] > lim) continue;
      const [x0, x1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx) - 0.5))];
      const [y0, y1] = [Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), Math.min(ny - 1, Math.floor(Math.max(ay, by, cy) - 0.5))];
      // odvrácená stěna tělesa = za ní je jeho materiál (řez plný): při stejné hloubce má přednost před stěnou sousedního dílu
      const back = area > 0 ? eps : 0;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const [px, py] = [x + 0.5, y + 0.5];
          const u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
          const v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
          if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
          const z = u * P[a + 2] + v * P[b + 2] + (1 - u - v) * P[c + 2];
          if (z > lim) continue;
          const i = y * nx + x;
          if (z + back > depth[i]) {
            depth[i] = z + back;
            own[i] = m.item;
            if (mat) mat[i] = back && lim !== Infinity ? 1 : 0;
          }
        }
    }
  });
  return { own, ...(mat ? { mat } : {}), nx, ny, step };
}

function ownersIn({ own, mat, nx, ny, step }: Grid, box: { x0: number; y0: number; w: number; h: number }): OwnerMap {
  const count = new Map<number, number>();
  for (const o of own) count.set(o, (count.get(o) ?? 0) + 1);
  /** vzdálenost od okraje viditelné plochy (dvouprůchodová, v bodech mřížky) */
  const edges = new Map<Int16Array, Float32Array>();
  const edge = (own: Int16Array) => {
    const had = edges.get(own);
    if (had) return had;
    const d = new Float32Array(nx * ny);
    const g = (x: number, y: number, o: number) => (x < 0 || y < 0 || x >= nx || y >= ny || own[y * nx + x] !== o ? 0 : d[y * nx + x]);
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) d[y * nx + x] = Math.min(g(x - 1, y, own[y * nx + x]) + 1, g(x, y - 1, own[y * nx + x]) + 1, g(x - 1, y - 1, own[y * nx + x]) + 1.414, g(x + 1, y - 1, own[y * nx + x]) + 1.414);
    for (let y = ny - 1; y >= 0; y--)
      for (let x = nx - 1; x >= 0; x--) {
        const i = y * nx + x;
        const o = own[i];
        d[i] = Math.min(d[i], g(x + 1, y, o) + 1, g(x, y + 1, o) + 1, g(x + 1, y + 1, o) + 1.414, g(x - 1, y + 1, o) + 1.414);
      }
    edges.set(own, d);
    return d;
  };
  /** jen přeříznutý materiál (v řezu míří pozice do šrafované plochy, ne do dutiny za ní) */
  let solid: Int16Array | null = null;
  const solidOwn = () => (solid ??= own.map((o, i) => (mat![i] ? o : -1)));
  const pick = (own: Int16Array, item: number, min: number) => {
    const out: { p: Vec2; d: number }[] = [];
    const px: number[] = [];
    for (let i = 0; i < own.length; i++) if (own[i] === item) px.push(i);
    if (!px.length) return out;
    const d = edge(own);
    px.sort((a, b) => d[b] - d[a] || a - b);
    if (d[px[0]] < min) return out;
    // rozestup kandidátů podle velikosti plochy, ať pokryjí i protažený díl
    const gap = Math.max(4, Math.sqrt(px.length) / 2.5);
    for (const i of px) {
      const [x, y] = [i % nx, Math.floor(i / nx)];
      if (out.length && d[i] < 0.35 * (out[0].d / step)) break;
      if (out.some((q) => Math.hypot((q.p[0] - box.x0) / step - x - 0.5, (q.p[1] - box.y0) / step - y - 0.5) < gap)) continue;
      out.push({ p: [box.x0 + (x + 0.5) * step, box.y0 + (y + 0.5) * step], d: d[i] * step });
      if (out.length >= 14) break;
    }
    return out;
  };
  const memo = new Map<number, { p: Vec2; d: number }[]>();
  return {
    at: (q) => {
      const x = Math.floor((q[0] - box.x0) / step);
      const y = Math.floor((q[1] - box.y0) / step);
      return x < 0 || y < 0 || x >= nx || y >= ny ? -1 : own[y * nx + x];
    },
    area: (i) => (count.get(i) ?? 0) * step * step,
    spots: (item) => {
      const old = memo.get(item);
      if (old) return old;
      // tečka odkazu se musí do stěny vejít (aspoň 3 body mřížky do hloubky); tenčí stěna zůstává na celé viditelné ploše
      const inCut = mat && count.get(item) ? pick(solidOwn(), item, 3) : [];
      const out = inCut.length ? inCut : count.get(item) ? pick(own, item, 0) : [];
      memo.set(item, out);
      return out;
    },
  };
}
