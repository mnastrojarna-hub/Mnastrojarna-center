/**
 * Hrubší síť dílu pro velkou sestavu (vlna 26, A4): vzdálený nebo malý díl se během otáčení kreslí zjednodušenou sítí, která
 * má zlomek trojúhelníků. Zjednodušení = shlukování vrcholů do mřížky (jeden průchod, bez knihoven); vrcholy se dělí i podle
 * směru normály, aby ostré hrany zůstaly ostré. Počítá se ve workeru jádra spolu se sítí dílu (`kernel-ops.ts` `asmParts`)
 * a ukládá se s ní do mezipaměti – hlavní vlákno s tím nemá práci. Jen pro kreslení: výběr, měření, hmotnost i kolize
 * používají vždy plnou síť.
 */
export type LodMesh = { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array };

/** pod tolika trojúhelníky se hrubší síť nedělá (nic by neušetřila) */
export const LOD_MIN_TRIS = 120;
/** kroků mřížky na nejdelší rozměr dílu */
export const LOD_GRID = 14;

/** hrubší síť, nebo null, když neušetří aspoň polovinu trojúhelníků */
export function simplifyMesh(m: LodMesh, grid = LOD_GRID): LodMesh | null {
  const nt = m.triangles.length / 3;
  const nv = m.vertices.length / 3;
  if (nt < LOD_MIN_TRIS || !nv) return null;
  const v = m.vertices;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < v.length; i++) {
    const k = i % 3;
    if (v[i] < lo[k]) lo[k] = v[i];
    if (v[i] > hi[k]) hi[k] = v[i];
  }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  if (!(size > 0)) return null;
  const cell = size / grid;
  const g = grid + 2;
  // buňka vrcholu a průměrná poloha buňky
  const cellOf = new Int32Array(nv);
  const slot = new Map<number, number>();
  const sum: number[] = [];
  for (let i = 0; i < nv; i++) {
    const a = Math.round((v[i * 3] - lo[0]) / cell);
    const b = Math.round((v[i * 3 + 1] - lo[1]) / cell);
    const c = Math.round((v[i * 3 + 2] - lo[2]) / cell);
    const key = (a * g + b) * g + c;
    let s = slot.get(key);
    if (s === undefined) {
      slot.set(key, (s = sum.length / 4));
      sum.push(0, 0, 0, 0);
    }
    sum[s * 4] += v[i * 3];
    sum[s * 4 + 1] += v[i * 3 + 1];
    sum[s * 4 + 2] += v[i * 3 + 2];
    sum[s * 4 + 3]++;
    cellOf[i] = s;
  }
  const at = (s: number, k: number) => sum[s * 4 + k] / sum[s * 4 + 3];
  const out: number[] = [];
  const pos: number[] = [];
  const nor: number[] = [];
  const verts = new Map<number, number>();
  const seen = new Set<string>();
  for (let t = 0; t < nt; t++) {
    const a = cellOf[m.triangles[t * 3]];
    const b = cellOf[m.triangles[t * 3 + 1]];
    const c = cellOf[m.triangles[t * 3 + 2]];
    if (a === b || b === c || a === c) continue; // trojúhelník se smrskl
    const ux = at(b, 0) - at(a, 0), uy = at(b, 1) - at(a, 1), uz = at(b, 2) - at(a, 2);
    const wx = at(c, 0) - at(a, 0), wy = at(c, 1) - at(a, 1), wz = at(c, 2) - at(a, 2);
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const len = Math.hypot(nx, ny, nz);
    if (!(len > cell * cell * 1e-4)) continue;
    // tentýž trojúhelník z několika původních jen jednou (orientace se zachová – otočený je jiný)
    const r = a < b && a < c ? `${a},${b},${c}` : b < a && b < c ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(r)) continue;
    seen.add(r);
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const dir = ax >= ay && ax >= az ? (nx > 0 ? 0 : 1) : ay >= az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
    for (const s of [a, b, c]) {
      const key = s * 6 + dir;
      let i = verts.get(key);
      if (i === undefined) {
        verts.set(key, (i = pos.length / 3));
        pos.push(at(s, 0), at(s, 1), at(s, 2));
        nor.push(0, 0, 0);
      }
      nor[i * 3] += nx;
      nor[i * 3 + 1] += ny;
      nor[i * 3 + 2] += nz;
      out.push(i);
    }
  }
  if (!out.length || out.length / 3 > nt * 0.5) return null;
  for (let i = 0; i < nor.length; i += 3) {
    const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    nor[i] /= l;
    nor[i + 1] /= l;
    nor[i + 2] /= l;
  }
  return { vertices: new Float32Array(pos), normals: new Float32Array(nor), triangles: new Uint32Array(out) };
}
