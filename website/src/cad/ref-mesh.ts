/**
 * A5 (vlna 24, kolo 4): referenční síť. Velký síťový model (STL, OBJ, 3MF, glTF, PLY, OFF – při otevření převedený na binární
 * STL) se dřív celý převáděl na B-rep: sešití plošek, sloučení rovinných ploch a oprava tělesa trvaly u stovek tisíc
 * trojúhelníků minuty. Prvek Import s `ref: true` se nepřevádí – síť se zobrazí a měří přímo nad trojúhelníky:
 * rozměry (obálka), plocha, objem (jen u uzavřené sítě) a vzdálenost dvou bodů na síti (přichycení k vrcholu trojúhelníku).
 * Modelovat na síti nejde (není to těleso) – „Převést na těleso“ (`ref` vypnout) spustí dosavadní převod.
 * Bez jádra (čistý výpočet) – sdílí jádro (stavba), aplikace (měření) i testy.
 */
import { tr } from "./i18n";
import { dataBytes } from "./blobs";
import { parseSTL } from "./formats/mesh-io";
import type { Feature, MeshData, Vec3 } from "./types";

type ImportF = Extract<Feature, { type: "import" }>;

/** index plochy trojúhelníků referenční sítě ve skupinách sítě výsledku (−1 = bez plochy, −2 = referenční síť) */
export const REF_FACE = -2;
/** od kolika trojúhelníků se síťový model otevírá jako referenční síť (stejná mez jako „model je velký“ při importu) */
export const REF_MESH_MIN = 60_000;

export type RefMesh = {
  /** vrcholy po trojúhelnících (bez sdílení – ostré hrany plošek), normály plošek */
  vertices: Float32Array;
  normals: Float32Array;
  triangles: number;
  /** různé vrcholy (po sloučení shodných souřadnic) */
  points: number;
  bbox: [Vec3, Vec3];
  area: number;
  /** objem jen u uzavřené sítě (každá hrana ve dvou trojúhelnících), jinak null */
  volume: number | null;
  closed: boolean;
  /** hrany, které nejsou ve dvou trojúhelnících (díry, přesahy) */
  openEdges: number;
  ms: number;
};

const cache = new Map<string, RefMesh>();

/** Referenční síť prvku Import (mezipaměť podle dat – přestavba dokumentu síť znovu nečte). */
export function refMeshOf(f: ImportF): RefMesh {
  if (f.format !== "stl") throw new Error(tr("Referenční síť: formát {0} není síť – vypněte „Referenční síť“ (převod na těleso).", String(f.format).toUpperCase()));
  const hit = cache.get(f.data);
  if (hit) return hit;
  const t0 = Date.now();
  const m = parseSTL(dataBytes(f.data, f.fileName));
  const rm = refMeshFrom(m.positions, m.indices, t0);
  if (cache.size > 8) cache.delete(cache.keys().next().value as string);
  cache.set(f.data, rm);
  return rm;
}

/**
 * Síť z pozic a indexů: vrcholy po trojúhelnících s normálou plošky, obálka, plocha, uzavřenost (sloučení shodných vrcholů
 * a počty hran v otevřené adresaci – bez řetězců, i 400 tis. trojúhelníků pod sekundu) a objem uzavřené sítě.
 */
export function refMeshFrom(pos: Float32Array, idx: Uint32Array, t0 = Date.now()): RefMesh {
  const n = Math.floor(idx.length / 3);
  const vertices = new Float32Array(n * 9);
  const normals = new Float32Array(n * 9);
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  let area = 0;
  let vol = 0;
  for (let t = 0; t < n; t++) {
    const a = idx[t * 3] * 3;
    const b = idx[t * 3 + 1] * 3;
    const c = idx[t * 3 + 2] * 3;
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
    const bx = pos[b], by = pos[b + 1], bz = pos[b + 2];
    const cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    area += l / 2;
    vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    const o = t * 9;
    vertices[o] = ax; vertices[o + 1] = ay; vertices[o + 2] = az;
    vertices[o + 3] = bx; vertices[o + 4] = by; vertices[o + 5] = bz;
    vertices[o + 6] = cx; vertices[o + 7] = cy; vertices[o + 8] = cz;
    const k = l > 0 ? 1 / l : 0;
    for (let j = 0; j < 3; j++) {
      normals[o + j * 3] = nx * k;
      normals[o + j * 3 + 1] = ny * k;
      normals[o + j * 3 + 2] = nz * k;
    }
    for (const [x, y, z] of [[ax, ay, az], [bx, by, bz], [cx, cy, cz]]) {
      if (x < lo[0]) lo[0] = x;
      if (y < lo[1]) lo[1] = y;
      if (z < lo[2]) lo[2] = z;
      if (x > hi[0]) hi[0] = x;
      if (y > hi[1]) hi[1] = y;
      if (z > hi[2]) hi[2] = z;
    }
  }
  // sloučení shodných vrcholů (bitově stejné float32) a počty hran
  const bits = new Uint32Array(vertices.buffer, vertices.byteOffset, vertices.length);
  let size = 1;
  while (size < n * 3 * 2) size <<= 1;
  const slot = new Int32Array(size).fill(-1);
  const vid = new Uint32Array(n * 3);
  let points = 0;
  const firstOf = new Uint32Array(n * 3);
  for (let i = 0; i < n * 3; i++) {
    const x = bits[i * 3], y = bits[i * 3 + 1], z = bits[i * 3 + 2];
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    for (;;) {
      const s = slot[h];
      if (s < 0) {
        slot[h] = points;
        firstOf[points] = i;
        vid[i] = points++;
        break;
      }
      const j = firstOf[s];
      if (bits[j * 3] === x && bits[j * 3 + 1] === y && bits[j * 3 + 2] === z) {
        vid[i] = s;
        break;
      }
      h = (h + 1) & (size - 1);
    }
  }
  let esize = 1;
  while (esize < n * 3 * 2) esize <<= 1;
  const ea = new Int32Array(esize).fill(-1);
  const eb = new Int32Array(esize);
  const ec = new Uint16Array(esize);
  for (let t = 0; t < n; t++)
    for (let e = 0; e < 3; e++) {
      const p = vid[t * 3 + e];
      const q = vid[t * 3 + ((e + 1) % 3)];
      if (p === q) continue;
      const a = p < q ? p : q;
      const b = p < q ? q : p;
      let h = (Math.imul(a, 2654435761) ^ Math.imul(b, 40503)) & (esize - 1);
      for (;;) {
        if (ea[h] < 0) {
          ea[h] = a;
          eb[h] = b;
          ec[h] = 1;
          break;
        }
        if (ea[h] === a && eb[h] === b) {
          if (ec[h] < 65535) ec[h]++;
          break;
        }
        h = (h + 1) & (esize - 1);
      }
    }
  let openEdges = 0;
  for (let h = 0; h < esize; h++) if (ea[h] >= 0 && ec[h] !== 2) openEdges++;
  const closed = n > 0 && openEdges === 0;
  if (!n) return { vertices, normals, triangles: 0, points: 0, bbox: [[0, 0, 0], [0, 0, 0]], area: 0, volume: null, closed: false, openEdges: 0, ms: Date.now() - t0 };
  return { vertices, normals, triangles: n, points, bbox: [lo, hi], area, volume: closed ? Math.abs(vol) : null, closed, openEdges, ms: Date.now() - t0 };
}

const nf = (v: number, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString("cs-CZ", { maximumFractionDigits: d }).replace(/ /g, " ");

/** Text výsledku prvku (strom, `stav`, protokol): počet trojúhelníků, rozměry, objem / otevřená síť, čas. */
export function refMeshInfo(rm: RefMesh): string {
  const size = rm.bbox[1].map((v, i) => nf(v - rm.bbox[0][i])).join(" × ");
  const vol = rm.volume !== null ? tr("objem ≈ {0} cm³", nf(rm.volume / 1000, 2)) : tr("síť není uzavřená ({0} hran bez páru) – objem se neurčí", rm.openEdges);
  return tr("referenční síť {0} trojúhelníků · {1} mm · plocha ≈ {2} cm² · {3} · {4} ms (bez převodu na těleso)", rm.triangles.toLocaleString("cs-CZ").replace(/ /g, " "), size, nf(rm.area / 100, 1), vol, rm.ms);
}

/** Síť výsledku z referenčních sítí (a sítě tělesa, je-li): trojúhelníky sítí jako skupina plochy REF_FACE (měření bodů). */
export function withRefMeshes(mesh: MeshData | null, refs: RefMesh[]): MeshData {
  const base = mesh ?? { vertices: new Float32Array(0), normals: new Float32Array(0), triangles: new Uint32Array(0), faceGroups: new Int32Array(0), lines: new Float32Array(0), edgeGroups: new Int32Array(0) };
  const nv = base.vertices.length + refs.reduce((s, r) => s + r.vertices.length, 0);
  const vertices = new Float32Array(nv);
  const normals = new Float32Array(nv);
  vertices.set(base.vertices);
  normals.set(base.normals);
  const nt = base.triangles.length + refs.reduce((s, r) => s + r.triangles * 3, 0);
  const triangles = new Uint32Array(nt);
  triangles.set(base.triangles);
  const groups = Array.from(base.faceGroups);
  let vo = base.vertices.length;
  let to = base.triangles.length;
  for (const r of refs) {
    vertices.set(r.vertices, vo);
    normals.set(r.normals, vo);
    const first = vo / 3;
    for (let i = 0; i < r.triangles * 3; i++) triangles[to + i] = first + i;
    groups.push(to, r.triangles * 3, REF_FACE);
    vo += r.vertices.length;
    to += r.triangles * 3;
  }
  return { vertices, normals, triangles, faceGroups: Int32Array.from(groups), lines: base.lines, edgeGroups: base.edgeGroups, ...(mesh?.open || refs.some((r) => r.volume === null) ? { open: true } : {}) };
}

/** Prvky Import s referenční sítí, které se postavily (ne potlačené, bez chyby). */
export function refImports(features: Feature[], status: { id: string; ok: boolean; suppressed?: boolean }[]): ImportF[] {
  const ok = new Set(status.filter((s) => s.ok && !s.suppressed).map((s) => s.id));
  return features.filter((f): f is ImportF => f.type === "import" && !!f.ref && ok.has(f.id));
}

/**
 * Měření nad referenční sítí (bez jádra): 1 bod = souřadnice, 2 body = vzdálenost a složky. Bod kliknutí se přichytí
 * k nejbližšímu vrcholu trojúhelníku, je-li blíž než čtvrtina nejkratší hrany trojúhelníku (jinak bod na plošce).
 */
export function snapToTriangle(hit: Vec3, tri: [Vec3, Vec3, Vec3]): { p: Vec3; vertex: boolean } {
  const d = tri.map((v) => Math.hypot(v[0] - hit[0], v[1] - hit[1], v[2] - hit[2]));
  const k = d[0] <= d[1] && d[0] <= d[2] ? 0 : d[1] <= d[2] ? 1 : 2;
  const edge = Math.min(...[0, 1, 2].map((i) => Math.hypot(...([0, 1, 2].map((c) => tri[i][c] - tri[(i + 1) % 3][c]) as Vec3))));
  return d[k] <= 0.25 * edge ? { p: [...tri[k]] as Vec3, vertex: true } : { p: [...hit] as Vec3, vertex: false };
}

export type RefMeasure = { rows: [string, string][]; distance?: number; p1: Vec3; p2?: Vec3; /** popisek vzdálenosti u úsečky */ label?: string };
export function refMeasure(p1: Vec3, p2?: Vec3): RefMeasure {
  const pt = (p: Vec3) => p.map((v) => nf(v, 3)).join("; ");
  if (!p2) return { rows: [[tr("Bod na síti"), `[${pt(p1)}]`]], p1 };
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2];
  const dist = Math.hypot(dx, dy, dz);
  return {
    rows: [
      [tr("Vzdálenost (síť)"), `${nf(dist, 3)} mm`],
      ["ΔX / ΔY / ΔZ", `${nf(dx, 3)} / ${nf(dy, 3)} / ${nf(dz, 3)} mm`],
      [tr("Body"), `[${pt(p1)}] ↔ [${pt(p2)}]`],
      [tr("Pozn."), tr("referenční síť – měřeno nad trojúhelníky (přesnost podle sítě)")],
    ],
    distance: dist,
    p1,
    p2,
    label: `${nf(dist, 3)} mm`,
  };
}
