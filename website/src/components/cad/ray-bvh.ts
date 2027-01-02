import * as THREE from "three";

/**
 * Zrychlené hledání průsečíku paprsku pro komponenty velké sestavy (najetí myší, výběr, měření).
 * three.js prochází při `raycast` každý trojúhelník / úsečku tělesa, jehož obalová koule leží na paprsku –
 * u sestavy s miliony trojúhelníků to při každém pohybu myši znamenalo stovky ms. Tady si každá sdílená
 * geometrie (jednou, líně při prvním dotazu) postaví hierarchii obalových kvádrů (BVH) a paprsek testuje
 * jen primitiva v kvádrech, kterými prochází. Výsledky mají přesně stejný tvar jako u `Mesh.raycast` /
 * `LineSegments.raycast` (vzdálenost, bod, face, faceIndex, barycoord, normal, index), takže zbytek
 * pohledu (výběr ploch, přichytávání, měření) se nemění.
 */

/** pod tímto počtem primitiv je obyčejný průchod three.js stejně rychlý a BVH se nestaví */
export const BVH_MIN = 512;
const LEAF = 8;

export type Bvh = {
  /** [minX, minY, minZ, maxX, maxY, maxZ] na uzel */
  box: Float32Array;
  /** list: počátek v `prims` (≥ 0) a počet; vnitřní uzel: -1 a index pravého potomka (levý je hned za rodičem) */
  start: Int32Array;
  count: Int32Array;
  /** pořadová čísla primitiv (trojúhelník / úsečka) seřazená podle listů */
  prims: Uint32Array;
  nodes: number;
};

/** vrcholy primitiva `p` (3 pro trojúhelník, 2 pro úsečku) */
function vert(index: THREE.BufferAttribute | null, p: number, k: number, per: number): number {
  const i = p * per + k;
  return index ? index.getX(i) : i;
}

/** po tolika primitivech stavba po kouscích předá slovo (zlomek milisekundy práce) */
const CHUNK = 8192;

/** postaví BVH nad trojúhelníky (per = 3) nebo úsečkami (per = 2) geometrie */
export function buildBvh(geo: THREE.BufferGeometry, per: 2 | 3): Bvh | null {
  const g = bvhSteps(geo, per);
  for (;;) {
    const s = g.next();
    if (s.done) return s.value;
  }
}

/** totéž po kouscích: mezi nimi může okno kreslit a reagovat (w28rychlost – předem v klidu, ne až pod kurzorem) */
function* bvhSteps(geo: THREE.BufferGeometry, per: 2 | 3): Generator<void, Bvh | null> {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (!pos) return null;
  const index = geo.index as THREE.BufferAttribute | null;
  const total = Math.floor((index ? index.count : pos.count) / per);
  if (total <= 0) return null;
  // přímo z pole: čtení přes `getX` stálo u velkého dílu většinu stavby
  const flat = !(pos as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && pos.itemSize === 3 && !pos.normalized ? pos.array : null;
  const ids = index && !index.normalized && index.itemSize === 1 ? index.array : null;
  const pb = new Float32Array(total * 6);
  const cen = new Float32Array(total * 3);
  for (let p = 0; p < total; p++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < per; k++) {
      const v = ids ? ids[p * per + k] : vert(index, p, k, per);
      const x = flat ? flat[v * 3] : pos.getX(v), y = flat ? flat[v * 3 + 1] : pos.getY(v), z = flat ? flat[v * 3 + 2] : pos.getZ(v);
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (z < z0) z0 = z;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
      if (z > z1) z1 = z;
    }
    const q = p * 6;
    pb[q] = x0;
    pb[q + 1] = y0;
    pb[q + 2] = z0;
    pb[q + 3] = x1;
    pb[q + 4] = y1;
    pb[q + 5] = z1;
    cen[p * 3] = (x0 + x1) / 2;
    cen[p * 3 + 1] = (y0 + y1) / 2;
    cen[p * 3 + 2] = (z0 + z1) / 2;
    if ((p & (CHUNK - 1)) === CHUNK - 1) yield;
  }
  const prims = new Uint32Array(total);
  for (let p = 0; p < total; p++) prims[p] = p;
  let cap = 2 * Math.ceil(total / (LEAF / 2)) + 1;
  let box = new Float32Array(cap * 6);
  let start = new Int32Array(cap);
  let count = new Int32Array(cap);
  let nodes = 0;
  // iterativně (hluboké stromy by u rekurze mohly přetéct zásobník)
  const stack: [number, number, number][] = [];
  const root = nodes++;
  stack.push([root, 0, total]);
  let work = 0;
  while (stack.length) {
    const [n, lo, hi] = stack.pop()!;
    if ((work += hi - lo) > CHUNK) {
      work = 0;
      yield;
    }
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    let cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity;
    for (let i = lo; i < hi; i++) {
      const p = prims[i] * 6;
      if (pb[p] < x0) x0 = pb[p];
      if (pb[p + 1] < y0) y0 = pb[p + 1];
      if (pb[p + 2] < z0) z0 = pb[p + 2];
      if (pb[p + 3] > x1) x1 = pb[p + 3];
      if (pb[p + 4] > y1) y1 = pb[p + 4];
      if (pb[p + 5] > z1) z1 = pb[p + 5];
      const c = prims[i] * 3;
      if (cen[c] < cx0) cx0 = cen[c];
      if (cen[c + 1] < cy0) cy0 = cen[c + 1];
      if (cen[c + 2] < cz0) cz0 = cen[c + 2];
      if (cen[c] > cx1) cx1 = cen[c];
      if (cen[c + 1] > cy1) cy1 = cen[c + 1];
      if (cen[c + 2] > cz1) cz1 = cen[c + 2];
    }
    box.set([x0, y0, z0, x1, y1, z1], n * 6);
    const ex = cx1 - cx0, ey = cy1 - cy0, ez = cz1 - cz0;
    const axis = ex >= ey && ex >= ez ? 0 : ey >= ez ? 1 : 2;
    const ext = axis === 0 ? ex : axis === 1 ? ey : ez;
    if (hi - lo <= LEAF || !(ext > 0)) {
      start[n] = lo;
      count[n] = hi - lo;
      continue;
    }
    // rozdělení podle středu delší osy těžišť (rychlé, bez řazení)
    const mid = (axis === 0 ? cx0 : axis === 1 ? cy0 : cz0) + ext / 2;
    let i = lo, j = hi - 1;
    while (i <= j) {
      if (cen[prims[i] * 3 + axis] < mid) i++;
      else {
        const t = prims[i];
        prims[i] = prims[j];
        prims[j] = t;
        j--;
      }
    }
    if (i === lo || i === hi) i = (lo + hi) >> 1;
    if (nodes + 2 > cap) {
      cap *= 2;
      const nb = new Float32Array(cap * 6);
      nb.set(box);
      box = nb;
      const ns = new Int32Array(cap);
      ns.set(start);
      start = ns;
      const nc = new Int32Array(cap);
      nc.set(count);
      count = nc;
    }
    const left = nodes++;
    const right = nodes++;
    // levý potomek je vždy `right - 1`
    start[n] = -1;
    count[n] = right;
    stack.push([right, i, hi], [left, lo, i]);
  }
  return { box: box.slice(0, nodes * 6), start: start.slice(0, nodes), count: count.slice(0, nodes), prims, nodes };
}

/** primitiva v listech, jejichž kvádr (rozšířený o `pad`) protíná paprsek – v libovolném pořadí */
export function bvhCandidates(b: Bvh, ray: THREE.Ray, pad: number, out: number[]): void {
  const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z;
  const ix = 1 / ray.direction.x, iy = 1 / ray.direction.y, iz = 1 / ray.direction.z;
  const stack = [0];
  const bx = b.box;
  while (stack.length) {
    const n = stack.pop()!;
    const o = n * 6;
    // slab test (záporná / nekonečná převrácená hodnota směru funguje díky min/max)
    let t1 = (bx[o] - pad - ox) * ix, t2 = (bx[o + 3] + pad - ox) * ix;
    let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2);
    t1 = (bx[o + 1] - pad - oy) * iy;
    t2 = (bx[o + 4] + pad - oy) * iy;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
    t1 = (bx[o + 2] - pad - oz) * iz;
    t2 = (bx[o + 5] + pad - oz) * iz;
    tmin = Math.max(tmin, Math.min(t1, t2));
    tmax = Math.min(tmax, Math.max(t1, t2));
    // NaN (0 · ∞ u paprsku přesně v rovině stěny) se nesmí zahodit – projde jako zásah
    if (tmax < 0 || tmin > tmax) continue;
    if (b.start[n] >= 0) {
      for (let i = b.start[n], e = i + b.count[n]; i < e; i++) out.push(b.prims[i]);
    } else {
      stack.push(b.count[n] - 1, b.count[n]);
    }
  }
}

type Kept = { tri?: Bvh | null; seg?: Bvh | null; /** rozdělaná stavba */ job?: { k: "tri" | "seg"; g: Generator<void, Bvh | null> } };
const cache = new WeakMap<THREE.BufferGeometry, Kept>();

/** BVH geometrie (líně postavená a uložená u geometrie; po jejím zahození ji uvolní GC) */
export function bvhOf(geo: THREE.BufferGeometry, per: 2 | 3): Bvh | null {
  let c = cache.get(geo);
  if (!c) cache.set(geo, (c = {}));
  const k = per === 3 ? "tri" : "seg";
  // rozdělaná stavba se dokončí, nezačíná se znovu
  if (c[k] === undefined && c.job?.k === k) while (!step(c));
  if (c[k] === undefined) c[k] = buildBvh(geo, per);
  return c[k] ?? null;
}
/** nad tolik primitiv se kvůli jednomu dotazu hierarchie nestaví naráz – stavba je mnohem dražší než jeden průchod všech */
const LATER = 20_000;
/** na tyhle geometrie se někdo ptal a hierarchie ještě není: okno je postaví v klidu první */
const wanted: { geo: THREE.BufferGeometry; per: 2 | 3; n: number }[] = [];
/** okna, která hierarchie staví v klidu; bez nich se staví hned */
let warmers = 0;
/** hierarchie velké geometrie není hotová a okno ji postaví v klidu → tenhle dotaz projde všechno */
function later(geo: THREE.BufferGeometry, per: 2 | 3, n: number): boolean {
  if (!warmers || n < LATER || cache.get(geo)?.[per === 3 ? "tri" : "seg"] !== undefined) return false;
  if (!wanted.some((w) => w.geo === geo && w.per === per)) wanted.push({ geo, per, n });
  return true;
}
/** jeden kousek rozdělané stavby; true = hotovo */
function step(c: Kept): boolean {
  const { k, g } = c.job!;
  const s = g.next();
  if (!s.done) return false;
  c[k] = s.value;
  c.job = undefined;
  return true;
}

/**
 * Stavba předem v klidu po otevření (VE28-02): první najetí myší nebo klepnutí na velký díl dřív čekalo, až se mu hierarchie
 * postaví celá (na mobilu čtvrt vteřiny). Největší díly napřed; `max` = strop primitiv (malé zařízení šetří paměť).
 */
export class BvhWarm {
  private queue: { geo: THREE.BufferGeometry; per: 2 | 3; n: number }[] = [];
  constructor() {
    warmers++;
  }
  dispose(): void {
    warmers--;
    this.queue = [];
  }
  /** nový seznam objektů sestavy; geometrie sdílené víc kusy se berou jednou */
  plan(objects: readonly THREE.Object3D[], max = Infinity): void {
    const seen = new Set<THREE.BufferGeometry>();
    const list: BvhWarm["queue"] = [];
    for (const o of objects) {
      const geo = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (!geo || seen.has(geo)) continue;
      seen.add(geo);
      const per = (o as THREE.LineSegments).isLineSegments ? 2 : 3;
      const n = Math.floor((geo.index?.count ?? geo.getAttribute("position")?.count ?? 0) / per);
      if (n >= BVH_MIN && fullRange(geo) && cache.get(geo)?.[per === 3 ? "tri" : "seg"] === undefined) list.push({ geo, per, n });
    }
    list.sort((a, b) => a.n - b.n); // bere se od konce
    let sum = 0;
    this.queue = [];
    for (let i = list.length - 1; i >= 0; i--) if (sum + list[i].n <= max) this.queue.unshift(list[i]), (sum += list[i].n);
  }
  get pending(): boolean {
    return this.queue.length > 0 || wanted.length > 0;
  }
  /** pracuje nejvýš `ms` milisekund */
  run(ms: number): void {
    const end = performance.now() + ms;
    while (this.pending) {
      const from = wanted.length ? wanted : this.queue;
      const { geo, per } = from[from.length - 1];
      const k = per === 3 ? "tri" : "seg";
      let c = cache.get(geo);
      if (!c) cache.set(geo, (c = {}));
      if (c[k] === undefined) {
        if (c.job && c.job.k !== k) while (!step(c));
        c.job ??= { k, g: bvhSteps(geo, per) };
        while (!step(c)) if (performance.now() >= end) return;
      }
      from.pop();
      if (performance.now() >= end) return;
    }
  }
}

function fullRange(geo: THREE.BufferGeometry): boolean {
  return geo.drawRange.start === 0 && geo.drawRange.count === Infinity;
}

type Group = { start: number; count: number; materialIndex?: number };
/** skupiny seřazené podle začátku bez překryvu (jinak null → původní cesta three.js) */
function sortedGroups(geo: THREE.BufferGeometry): Group[] | null {
  const gs = [...geo.groups].sort((a, b) => a.start - b.start);
  for (let i = 1; i < gs.length; i++) if (gs[i].start < gs[i - 1].start + gs[i - 1].count) return null;
  return gs.length ? gs : null;
}
function groupOf(gs: Group[], j: number): Group | null {
  let lo = 0, hi = gs.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (j < gs[m].start) hi = m - 1;
    else if (j >= gs[m].start + gs[m].count) lo = m + 1;
    else return gs[m];
  }
  return null;
}

const _inv = new THREE.Matrix4();
const _ray = new THREE.Ray();
const _sphere = new THREE.Sphere();
const _hitAt = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _p = new THREE.Vector3();
const _pw = new THREE.Vector3();
const _onRay = new THREE.Vector3();
const _onSeg = new THREE.Vector3();
const _cand: number[] = [];

/** náhrada `Mesh.raycast` s BVH – stejné výsledky (i pro pole materiálů se skupinami) */
function meshRaycast(this: THREE.Mesh, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]): void {
  const geo = this.geometry;
  const mat = this.material as THREE.Material | THREE.Material[] | undefined;
  if (mat === undefined) return;
  const pos = geo.getAttribute("position") as THREE.BufferAttribute | undefined;
  const index = geo.index as THREE.BufferAttribute | null;
  const prims = pos ? Math.floor((index ? index.count : pos.count) / 3) : 0;
  const groups = Array.isArray(mat) ? sortedGroups(geo) : null;
  if ((Array.isArray(mat) && !groups) || !pos || prims < BVH_MIN || !fullRange(geo) || geo.morphAttributes.position) {
    THREE.Mesh.prototype.raycast.call(this, raycaster, intersects);
    return;
  }
  if (geo.boundingSphere === null) geo.computeBoundingSphere();
  _sphere.copy(geo.boundingSphere!).applyMatrix4(this.matrixWorld);
  _ray.copy(raycaster.ray).recast(raycaster.near);
  if (!_sphere.containsPoint(_ray.origin)) {
    if (_ray.intersectSphere(_sphere, _hitAt) === null) return;
    if (_ray.origin.distanceToSquared(_hitAt) > (raycaster.far - raycaster.near) ** 2) return;
  }
  _inv.copy(this.matrixWorld).invert();
  _ray.copy(raycaster.ray).applyMatrix4(_inv);
  if (geo.boundingBox !== null && !_ray.intersectsBox(geo.boundingBox)) return;
  if (later(geo, 3, prims)) return void THREE.Mesh.prototype.raycast.call(this, raycaster, intersects);
  const bvh = bvhOf(geo, 3);
  if (!bvh) return;
  _cand.length = 0;
  bvhCandidates(bvh, _ray, 0, _cand);
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined;
  const uv1 = geo.getAttribute("uv1") as THREE.BufferAttribute | undefined;
  const normal = geo.getAttribute("normal") as THREE.BufferAttribute | undefined;
  for (const t of _cand) {
    const ia = vert(index, t, 0, 3), ib = vert(index, t, 1, 3), ic = vert(index, t, 2, 3);
    _a.fromBufferAttribute(pos, ia);
    _b.fromBufferAttribute(pos, ib);
    _c.fromBufferAttribute(pos, ic);
    let m: THREE.Material;
    let mi = 0;
    if (groups) {
      // pole materiálů: jako three – trojúhelník mimo skupiny se netestuje, strana podle materiálu skupiny
      const g = groupOf(groups, t * 3);
      const gm = g ? (mat as THREE.Material[])[g.materialIndex ?? 0] : undefined;
      if (!g || !gm) continue;
      m = gm;
      mi = g.materialIndex ?? 0;
    } else m = mat as THREE.Material;
    const hit = m.side === THREE.BackSide ? _ray.intersectTriangle(_c, _b, _a, true, _p) : _ray.intersectTriangle(_a, _b, _c, m.side === THREE.FrontSide, _p);
    if (hit === null) continue;
    _pw.copy(_p).applyMatrix4(this.matrixWorld);
    const distance = raycaster.ray.origin.distanceTo(_pw);
    if (distance < raycaster.near || distance > raycaster.far) continue;
    const barycoord = new THREE.Vector3();
    THREE.Triangle.getBarycoord(_p, _a, _b, _c, barycoord);
    const r: THREE.Intersection = { distance, point: _pw.clone(), object: this };
    if (uv) r.uv = THREE.Triangle.getInterpolatedAttribute(uv, ia, ib, ic, barycoord, new THREE.Vector2()) as THREE.Vector2;
    if (uv1) r.uv1 = THREE.Triangle.getInterpolatedAttribute(uv1, ia, ib, ic, barycoord, new THREE.Vector2()) as THREE.Vector2;
    if (normal) {
      const nrm = THREE.Triangle.getInterpolatedAttribute(normal, ia, ib, ic, barycoord, new THREE.Vector3()) as THREE.Vector3;
      if (nrm.dot(_ray.direction) > 0) nrm.multiplyScalar(-1);
      r.normal = nrm;
    }
    const face: THREE.Face = { a: ia, b: ib, c: ic, normal: new THREE.Vector3(), materialIndex: mi };
    THREE.Triangle.getNormal(_a, _b, _c, face.normal);
    r.face = face;
    r.faceIndex = t;
    r.barycoord = barycoord;
    intersects.push(r);
  }
}

/** náhrada `LineSegments.raycast` s BVH – stejné výsledky */
function segRaycast(this: THREE.LineSegments, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]): void {
  const geo = this.geometry;
  const pos = geo.getAttribute("position") as THREE.BufferAttribute | undefined;
  const index = geo.index as THREE.BufferAttribute | null;
  const prims = pos ? Math.floor((index ? index.count : pos.count) / 2) : 0;
  if (!pos || prims < BVH_MIN || !fullRange(geo)) {
    THREE.LineSegments.prototype.raycast.call(this, raycaster, intersects);
    return;
  }
  const threshold = raycaster.params.Line?.threshold ?? 1;
  if (geo.boundingSphere === null) geo.computeBoundingSphere();
  _sphere.copy(geo.boundingSphere!).applyMatrix4(this.matrixWorld);
  _sphere.radius += threshold;
  if (!raycaster.ray.intersectsSphere(_sphere)) return;
  _inv.copy(this.matrixWorld).invert();
  _ray.copy(raycaster.ray).applyMatrix4(_inv);
  const local = threshold / ((this.scale.x + this.scale.y + this.scale.z) / 3);
  const localSq = local * local;
  if (later(geo, 2, prims)) return void THREE.LineSegments.prototype.raycast.call(this, raycaster, intersects);
  const bvh = bvhOf(geo, 2);
  if (!bvh) return;
  _cand.length = 0;
  bvhCandidates(bvh, _ray, local, _cand);
  for (const sgm of _cand) {
    const ia = vert(index, sgm, 0, 2), ib = vert(index, sgm, 1, 2);
    _a.fromBufferAttribute(pos, ia);
    _b.fromBufferAttribute(pos, ib);
    if (_ray.distanceSqToSegment(_a, _b, _onRay, _onSeg) > localSq) continue;
    _onRay.applyMatrix4(this.matrixWorld);
    const distance = raycaster.ray.origin.distanceTo(_onRay);
    if (distance < raycaster.near || distance > raycaster.far) continue;
    intersects.push({ distance, point: _onSeg.clone().applyMatrix4(this.matrixWorld), index: sgm * 2, face: null, faceIndex: null, barycoord: null, object: this } as THREE.Intersection);
  }
}

/** přepne objekt (Mesh / LineSegments) na hledání průsečíku přes BVH sdílené geometrie */
export function enableBvhRaycast(o: THREE.Object3D): void {
  if ((o as THREE.LineSegments).isLineSegments) o.raycast = segRaycast as THREE.Object3D["raycast"];
  else if ((o as THREE.Mesh).isMesh) o.raycast = meshRaycast as THREE.Object3D["raycast"];
}
