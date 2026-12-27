/**
 * Vykreslování velké sestavy po dávkách (vlna 25, kolo 17f – „otáčení velké sestavy se seká, celý MNCAD zamrzá“).
 *
 * Dřív měla každá komponenta vlastní síť a vlastní čáry hran s vlastním materiálem: sestava 422 komponent = 844 draw callů
 * a při každé přestavbě (výběr dílu, další dávka dílů při načítání, krok pohybové studie) se všechny materiály zahodily
 * a shadery se znovu překládaly. Teď se tělesa kreslí přes `THREE.BatchedMesh` (jedna síť za každý druh materiálu –
 * neprůhledná / průhledná tělesa, hrany; barva a průhlednost po komponentách v textuře) a opakované díly (šrouby, matice)
 * sdílejí jednu kopii geometrie. Materiály dávek žijí po celou dobu 3D okna.
 *
 * Komponenty v sestavě dál mají své objekty (síť + čáry) – kvůli výběru (raycast), zvýraznění, gizmu a čelům řezu, jen se
 * nekreslí (vrstva `PROXY_LAYER`, kterou kamera nevidí). Komponenta, která se má kreslit zvlášť (vybraná – vlastní
 * vyzáření, právě tažená gizmem), se „vyjme“: její instance v dávce se skryje a objekt se přesune do vykreslované vrstvy.
 *
 * Vlna 26 (A3, A4): co se v daném snímku kreslí, určuje `prepare()` před každým snímkem (volá ho `scene.onBeforeRender`):
 * ořez pohledem, úroveň podrobnosti podle velikosti na obrazovce (plná síť / hrubší síť / obálka / nic – draw-levels.ts) a
 * seznam pro kartu se plní jedním průchodem číselných polí. three.js dřív u 30 000 výskytů počítal matice a řadil objekty
 * 57 ms na snímek. Obálky drobných dílů kreslí jedna `InstancedMesh`.
 */
import * as THREE from "three";
import { BAKE_MAX_V, bakedShader, SlotBake, type BakePart } from "./w27velke/asm-bake";
import { BOX, FULL, HIDDEN, levelsOf, LOD, REST, type DrawLevel } from "@/cad/w26vykon/draw-levels";

/** vrstva objektů komponent, které zastupuje dávka (raycast je vidí, kamera ne) */
export const PROXY_LAYER = 1;
/** od kolika komponent se sestava kreslí po dávkách (menší sestavy beze změny – každá komponenta zvlášť) */
export const BATCH_MIN = 8;

export type BatchFaceKind = "opaque" | "transparent";
/** jedna komponenta pro dávku */
export type BatchItem = {
  id: string;
  /** sdílená geometrie dílu (stejný objekt = stejná kopie v dávce) */
  geo: THREE.BufferGeometry;
  edges: THREE.BufferGeometry | null;
  /** hrubší síť téhož dílu (A4 – mesh-lod.ts), když existuje */
  lod?: THREE.BufferGeometry | null;
  matrix: THREE.Matrix4;
  /** barva tělesa (u skrytých hran bílá); null = tělesa se nekreslí (drátový model) */
  faceColor: THREE.Color | null;
  faceAlpha: number;
  /** barva a průhlednost hran; null = bez hran */
  edgeColor: THREE.Color | null;
  edgeAlpha: number;
  /** objekty komponenty v `asmGroup`, které dávka zastupuje */
  faceProxy: THREE.Object3D | null;
  edgeProxy: THREE.Object3D | null;
};
export type BatchStyle = { display: string; clipping: THREE.Plane[] };

/** která podoba pole už je v paměti karty */
const uploaded = new WeakMap<THREE.BufferAttribute, number>();
const attrsOf = (g: THREE.BufferGeometry) => [...Object.values(g.attributes), g.getIndex()].filter((a): a is THREE.BufferAttribute => !!a);
type Slot = { bm: THREE.BatchedMesh; geoIds: Map<THREE.BufferGeometry, number>; capV: number; capI: number; capN: number; /** pole vrcholů má už jen karta (`compact`) */ sealed?: boolean; /** geometrie dávky (bm.geometry může být předpočítaná) */ base: THREE.BufferGeometry; /** díly v pořadí instancí a jejich předpočítaná podoba */ parts: BakePart[]; bake?: SlotBake };

const isIndexed = (g: THREE.BufferGeometry) => !!g.getIndex();
const vCount = (g: THREE.BufferGeometry) => g.getAttribute("position")?.count ?? 0;
const iCount = (g: THREE.BufferGeometry) => g.getIndex()?.count ?? 0;
const v4 = new THREE.Vector4();
/** nad tolik výskytů se neprůhledná tělesa neřadí zepředu dozadu (řazení by stálo víc než ušetřené překreslení) */
const SORT_MAX = 2000;
/** jak dlouho se sestava nesmí změnit, než se začnou předpočítávat vrcholy */
const BAKE_WAIT_MS = 400;

/**
 * Dávka se dělí po tolika vrcholech (vlna 26, A6): plná část se už nemění, takže při načítání velké sestavy se s každou
 * skupinou dílů kopíruje a posílá do karty nejvýš jedna rozdělaná část, ne celá sestava (3 000 dílů: stovky MB pokaždé).
 */
export const SHARD_V = 600_000;

/** vnitřní pole `THREE.BatchedMesh` (r186), která plní `prepare` místo `onBeforeRender` */
type BmInternals = {
  _instanceInfo: { active: boolean; visible: boolean }[];
  _availableInstanceIds: number[];
  _geometryInfo: { start: number; count: number }[];
  _multiDrawStarts: Int32Array;
  _multiDrawCounts: Int32Array;
  _multiDrawCount: number;
  _multiDrawBytesPerElement: number;
  _indirectTexture: THREE.DataTexture;
  _visibilityChanged: boolean;
};
const inner = (bm: THREE.BatchedMesh) => bm as unknown as BmInternals;
/** instance dílu v dávce: dávka, číslo instance a rozsah plné / hrubší geometrie v bajtech */
type Ref = { bm: THREE.BatchedMesh; id: number; start: number; count: number; lStart: number; lCount: number; /** pořadí v dávce */ k: number };

const pv = new THREE.Matrix4();
const frustum = new THREE.Frustum();
const planes = new Float64Array(24);
const eye = new THREE.Vector3();
const fwd = new THREE.Vector3();

/** chvíle klidu hlavního vlákna mezi snímky (nejdéle půl sekundy) */
const idle = () =>
  new Promise<void>((r) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => r(), { timeout: 500 });
    else setTimeout(r, 50);
  });

/** Dávky sestavy jednoho 3D okna. */
export class AsmBatcher {
  readonly group = new THREE.Group();
  private slots = new Map<string, Slot>();
  private mats = new Map<string, THREE.Material>();
  /** druh dávky → geometrie → číslo části */
  private shards = new Map<string, Map<THREE.BufferGeometry, number>>();
  /** proxy objekt → (dávka, instance) */
  private inst = new Map<THREE.Object3D, { bm: THREE.BatchedMesh; id: number }>();
  /** díly ve scéně: obalové koule ve světě, hrubší síť, úroveň posledního snímku */
  private n = 0;
  private c = new Float32Array(0);
  private r = new Float32Array(0);
  private hasLod = new Uint8Array(0);
  private lv = new Uint8Array(0);
  private faceRef: (Ref | null)[] = [];
  private edgeRef: (Ref | null)[] = [];
  private opaque = new Uint8Array(0);
  /** kvádry obálek (matice po 16) a barvy (po 3) – kopírují se do `boxes` jen u dílů kreslených obálkou */
  private boxMat = new Float32Array(0);
  private boxCol = new Float32Array(0);
  private boxes: THREE.InstancedMesh | null = null;
  /** trojúhelníky všech výskytů v plné síti (velikost sestavy pro volbu kvality) */
  triangles = 0;
  /** počet kusů ve scéně */
  get size(): number {
    return this.n;
  }
  /** požadovaná podrobnost (3D okno ji mění podle pohybu kamery) */
  quality: DrawLevel = REST;
  /** co kreslil poslední snímek: díly plnou sítí / hrubší sítí / obálkou / mimo pohled a trojúhelníky */
  drawn = { full: 0, lod: 0, box: 0, hidden: 0, triangles: 0 };
  stats = { instances: 0, geometries: 0, vertices: 0 };

  constructor() {
    this.group.name = "asm-batch";
    this.group.matrixAutoUpdate = false;
  }

  /** materiál dávky (žije po celou dobu okna – shader se nepřekládá při každé přestavbě) */
  private mat(key: string, style: BatchStyle): THREE.Material {
    let m = this.mats.get(key);
    if (!m) {
      if (key.startsWith("edges")) m = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true });
      else if (key.startsWith("hidden")) m = new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      else m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.4, roughness: 0.45, envMapIntensity: 0.9, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      if (key.endsWith(":t")) {
        m.transparent = true;
        m.depthWrite = false;
      }
      if (key.includes(":b")) bakedShader(m);
      this.mats.set(key, m);
    }
    // řez: stejná rovina (objekt `clip` okna) – změna jen při zapnutí / vypnutí řezu
    const had = (m.clippingPlanes ?? []).length;
    if (had !== style.clipping.length) {
      m.clippingPlanes = style.clipping.length ? style.clipping : null;
      m.needsUpdate = true;
    }
    return m;
  }

  /** dávka pro daný druh; při nedostatku místa se založí znovu s rezervou (načítání po dávkách dílů) */
  private slot(key: string, mat: THREE.Material, lines: boolean, geos: THREE.BufferGeometry[], instances: number): Slot {
    let s = this.slots.get(key);
    const needV = geos.reduce((a, g) => a + vCount(g), 0);
    const needI = geos.reduce((a, g) => a + iCount(g), 0);
    const fits = s && s.capV >= needV && s.capI >= needI && s.capN >= instances && (s.bm.material === mat);
    if (s && fits) {
      // geometrie, které už nejsou potřeba, uvolní místo jen při nové stavbě (odstraní se při další nedostatečné kapacitě)
      const want = new Set(geos);
      let missingV = 0;
      let missingI = 0;
      for (const g of geos) if (!s.geoIds.has(g)) (missingV += vCount(g)), (missingI += iCount(g));
      const free = s.sealed ? !missingV : s.bm.unusedVertexCount >= missingV && s.bm.unusedIndexCount >= missingI;
      if (free) {
        this.clearInstances(s.bm);
        for (const [g, gid] of s.geoIds)
          if (!want.has(g)) {
            s.bm.deleteGeometry(gid);
            s.geoIds.delete(g);
          }
        return s;
      }
    }
    if (s) this.drop(key);
    // rezerva: při načítání po dávkách se jinak celá dávka zakládá a posílá do karty znovu s každými pár díly
    const grow = lines ? 1.8 : Math.max(1.1, Math.min(1.8, SHARD_V / Math.max(1, needV)));
    const capV = Math.max(4096, Math.ceil(needV * grow));
    const capI = lines ? 0 : Math.max(8192, Math.ceil(needI * grow));
    const capN = Math.max(16, Math.ceil(instances * 1.4));
    const bm = new THREE.BatchedMesh(capN, capV, lines ? undefined : capI, mat);
    bm.name = `asm-batch-${key}`;
    bm.frustumCulled = false; // ořez po instancích (perObjectFrustumCulled); obálka celé dávky se mění s každou instancí
    bm.matrixAutoUpdate = false;
    bm.onBeforeRender = () => undefined; // seznam pro kartu plní `prepare` (ořez, podrobnost, řazení)
    if (lines) {
      // čáry: BatchedMesh nakreslený jako LINES (renderer volí režim podle isLine/isLineSegments, multi-draw podle isBatchedMesh)
      const o = bm as unknown as { isMesh: boolean; isLine: boolean; isLineSegments: boolean };
      o.isMesh = false;
      o.isLine = true;
      o.isLineSegments = true;
    }
    if (key.startsWith("faces:o")) bm.renderOrder = 0;
    s = { bm, geoIds: new Map(), capV, capI, capN, base: bm.geometry, parts: [] };
    this.slots.set(key, s);
    this.group.add(bm);
    return s;
  }

  /** všechny instance pryč najednou (three.js u každé nové instance řadí celý seznam volných čísel – u 30 000 výskytů sekundy) */
  private clearInstances(bm: THREE.BatchedMesh) {
    inner(bm)._instanceInfo.length = 0;
    inner(bm)._availableInstanceIds.length = 0;
  }

  private drop(key: string) {
    const s = this.slots.get(key);
    if (!s) return;
    this.unbake(s);
    s.bake?.dispose();
    this.group.remove(s.bm);
    s.bm.dispose();
    s.base.dispose();
    this.slots.delete(key);
  }

  // ── předpočítané vrcholy (w27velke/asm-bake.ts) ──
  /** kreslit z předpočítaných vrcholů (jen bez grafické karty) */
  bakeOn = false;
  private bakeAt = 0;
  private style: BatchStyle = { display: "", clipping: [] };
  /** zpět na geometrii dávky – jen s ní umí `BatchedMesh` přidávat a mazat díly */
  private unbake(s: Slot) {
    if (s.bm.geometry === s.base) return;
    s.bm.geometry = s.base;
    s.bm.material = this.mats.get(this.matKey(s.bm.name.slice(10), false))!;
  }
  private matKey(slot: string, baked: boolean): string {
    const b = baked ? ":b" : "";
    return slot.startsWith("edges") ? `edges${b}` : `${this.style.display === "hiddenLine" ? "hidden" : "std"}${b}${slot.startsWith("faces:t") ? ":t" : ""}`;
  }
  /** sestava se chvíli nemění a předpočítání ještě není hotové */
  get bakePending(): boolean {
    return this.bakeAt > 0;
  }
  /** kousek předpočítání (nejdéle `ms`); true = hotovo, překreslit */
  bakeStep(now: number, ms: number): boolean {
    if (!this.bakeAt || now < this.bakeAt) return false;
    const slots = [...this.slots].filter(([, s]) => s.parts.length);
    if (slots.reduce((n, [, s]) => n + SlotBake.vertices(s.parts), 0) > BAKE_MAX_V) {
      this.bakeAt = 0;
      return false;
    }
    for (const [key, s] of slots) {
      if (s.bake?.geo) continue;
      s.bake ??= new SlotBake(s.parts, key.startsWith("edges"), key.startsWith("faces:t"));
      s.bake.step(ms);
      return false; // další kousek v příštím snímku
    }
    this.bakeAt = 0;
    return slots.length > 0;
  }

  /**
   * Nová podoba sestavy: instance všech dávek se založí znovu (rychlé – geometrie zůstává), proxy objekty komponent se
   * přesunou do nekreslené vrstvy. Volá se po každé přestavbě sestavy v 3D okně.
   */
  update(items: BatchItem[], style: BatchStyle) {
    this.changedAt = performance.now();
    for (const s of this.slots.values()) {
      this.unbake(s);
      s.parts = [];
    }
    this.style = style;
    this.bakeAt = 0;
    this.inst.clear();
    const n = (this.n = items.length);
    this.c = new Float32Array(n * 3);
    this.r = new Float32Array(n);
    this.hasLod = new Uint8Array(n);
    this.lv = new Uint8Array(n);
    this.opaque = new Uint8Array(n);
    this.faceRef = new Array<Ref | null>(n).fill(null);
    this.edgeRef = new Array<Ref | null>(n).fill(null);
    this.boxMat = new Float32Array(n * 16);
    this.boxCol = new Float32Array(n * 3);
    const kinds: Record<string, number[]> = { "faces:o": [], "faces:t": [], edges: [] };
    const sp = new THREE.Sphere();
    const m = new THREE.Matrix4();
    const size = new THREE.Vector3();
    const mid = new THREE.Vector3();
    this.triangles = 0;
    for (let i = 0; i < n; i++) {
      const it = items[i];
      if (it.faceColor && it.faceProxy && vCount(it.geo) && isIndexed(it.geo)) kinds[it.faceAlpha < 1 ? "faces:t" : "faces:o"].push(i);
      if (it.edgeColor && it.edgeProxy && it.edges && vCount(it.edges) >= 2 && !isIndexed(it.edges)) kinds.edges.push(i);
      const g = vCount(it.geo) ? it.geo : it.edges;
      if (!g || !vCount(g)) continue;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (!g.boundingBox) g.computeBoundingBox();
      sp.copy(g.boundingSphere!).applyMatrix4(it.matrix);
      this.c[i * 3] = sp.center.x;
      this.c[i * 3 + 1] = sp.center.y;
      this.c[i * 3 + 2] = sp.center.z;
      this.r[i] = sp.radius;
      this.triangles += iCount(it.geo) / 3;
      g.boundingBox!.getSize(size).max(mid.setScalar(1e-3));
      g.boundingBox!.getCenter(mid);
      m.makeScale(size.x, size.y, size.z).setPosition(mid).premultiply(it.matrix).toArray(this.boxMat, i * 16);
      it.faceColor?.toArray(this.boxCol, i * 3);
      this.opaque[i] = it.faceColor && it.faceAlpha >= 1 ? 1 : 0;
    }
    const hidden = style.display === "hiddenLine";
    let vertices = 0;
    let geometries = 0;
    let instances = 0;
    for (const [key, list] of Object.entries(kinds).flatMap(([kind, l]) => this.split(kind, l, items))) {
      const lines = key.startsWith("edges");
      const mat = this.mat(this.matKey(key, false), style);
      const geos = [...new Set(list.map((i) => (lines ? items[i].edges! : items[i].geo)))];
      const lods = lines ? [] : [...new Set(list.flatMap((i) => (items[i].lod ? [items[i].lod!] : [])))];
      const s = this.slot(key, mat, lines, [...geos, ...lods], list.length);
      const bm = s.bm;
      this.clearInstances(bm);
      for (const g of [...geos, ...lods]) if (!s.geoIds.has(g)) s.geoIds.set(g, bm.addGeometry(g));
      for (const a of attrsOf(bm.geometry)) if (!s.sealed) a.onUpload(() => void uploaded.set(a, a.version));
      const info = inner(bm)._geometryInfo;
      const bytes = lines ? 1 : bm.geometry.getIndex()!.array.BYTES_PER_ELEMENT;
      for (const i of list) {
        const it = items[i];
        const gid = s.geoIds.get(lines ? it.edges! : it.geo)!;
        const lid = !lines && it.lod ? s.geoIds.get(it.lod)! : gid;
        const id = bm.addInstance(gid);
        bm.setMatrixAt(id, it.matrix);
        const c = lines ? it.edgeColor! : it.faceColor!;
        bm.setColorAt(id, v4.set(c.r, c.g, c.b, lines ? it.edgeAlpha : it.faceAlpha));
        s.parts.push({ geo: lines ? it.edges! : it.geo, lod: lines ? null : (it.lod ?? null), matrix: it.matrix, id });
        const proxy = lines ? it.edgeProxy! : it.faceProxy!;
        proxy.layers.set(PROXY_LAYER);
        this.inst.set(proxy, { bm, id });
        (lines ? this.edgeRef : this.faceRef)[i] = { bm, id, start: info[gid].start * bytes, count: info[gid].count, lStart: info[lid].start * bytes, lCount: info[lid].count, k: s.parts.length - 1 };
        if (!lines && lid !== gid) this.hasLod[i] = 1;
      }
      if (s.bake && !s.bake.matches(s.parts)) {
        s.bake.dispose();
        s.bake = undefined;
      }
      if (this.bakeOn) {
        this.mat(this.matKey(key, true), style);
        if (!s.bake?.geo) this.bakeAt = this.changedAt + BAKE_WAIT_MS;
      }
      vertices += geos.reduce((a, g) => a + vCount(g), 0);
      geometries += geos.length;
      instances += list.length;
    }
    // obalová koule celé sestavy pro řazení vykreslování – three.js by ji jinak počítal přes všechny instance
    const all = this.bounds();
    for (const s of this.slots.values()) s.bm.boundingSphere = all.clone();
    this.boxMaterial = kinds["faces:o"].length ? this.mat(hidden ? "hidden:box" : "std:box", style) : null;
    this.stats = { instances, geometries, vertices };
  }
  /** čas poslední přestavby; 0 = pole už jsou puštěná */
  changedAt = 0;
  /**
   * Pustí z paměti stránky pole vrcholů dávek: po nakreslení je má karta a stránka by je držela podruhé (velká sestava: stovky
   * MB). Volá se až po snímku, který nastal po poslední přestavbě. Přibude-li díl, jeho část dávky se založí znovu z dílů.
   */
  compact(): number {
    this.changedAt = 0;
    let n = 0;
    for (const s of this.slots.values()) {
      const attrs = attrsOf(s.base);
      // jen pole, která karta opravdu má celá (ještě nenakreslená dávka si je nechá)
      if (s.sealed || !attrs.every((a) => uploaded.get(a) === a.version)) continue;
      s.sealed = true;
      for (const a of attrs) {
        n += a.array.byteLength;
        a.array = new (a.array.constructor as Float32ArrayConstructor)(0);
      }
    }
    return n;
  }
  /** rozdělí komponenty jednoho druhu do částí dávky podle geometrie dílu; geometrie zůstává v části, kde už je */
  private split(kind: string, list: number[], items: BatchItem[]): [string, number[]][] {
    const lines = kind === "edges";
    const before = this.shards.get(kind) ?? new Map<THREE.BufferGeometry, number>();
    const now = new Map<THREE.BufferGeometry, number>();
    const size: number[] = [];
    const weight = (i: number) => (lines ? vCount(items[i].edges!) : vCount(items[i].geo) + (items[i].lod ? vCount(items[i].lod!) : 0));
    const fresh: number[] = [];
    for (const i of list) {
      const g = lines ? items[i].edges! : items[i].geo;
      if (now.has(g)) continue;
      const k = before.get(g);
      if (k === undefined) {
        fresh.push(i);
        continue;
      }
      now.set(g, k);
      size[k] = (size[k] ?? 0) + weight(i);
    }
    let k = Math.max(0, size.length - 1);
    for (const i of fresh) {
      const g = lines ? items[i].edges! : items[i].geo;
      if (now.has(g)) continue;
      const w = weight(i);
      if ((size[k] ?? 0) && size[k]! + w > SHARD_V) k++;
      now.set(g, k);
      size[k] = (size[k] ?? 0) + w;
    }
    this.shards.set(kind, now);
    const out = new Map<string, number[]>();
    for (const i of list) {
      const key = `${kind}#${now.get(lines ? items[i].edges! : items[i].geo)}`;
      const l = out.get(key);
      if (l) l.push(i);
      else out.set(key, [i]);
    }
    for (const key of [...this.slots.keys()]) if (key.startsWith(`${kind}#`) && !out.has(key)) this.drop(key);
    return [...out];
  }
  private boxMaterial: THREE.Material | null = null;
  private all = new THREE.Sphere();
  private bounds(): THREE.Sphere {
    const b = new THREE.Box3();
    const p = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      if (!(this.r[i] > 0)) continue;
      p.fromArray(this.c, i * 3);
      b.expandByPoint(p.addScalar(this.r[i]));
      b.expandByPoint(p.addScalar(-2 * this.r[i]));
    }
    this.all = b.isEmpty() ? new THREE.Sphere(new THREE.Vector3(), 0) : b.getBoundingSphere(new THREE.Sphere());
    return this.all;
  }

  /**
   * Přeloží shadery dávek předem na pozadí (KHR_parallel_shader_compile) – jinak je první snímek otevřené sestavy čekal
   * synchronně (na pomalé kartě stovky ms). Volá se jednou po startu 3D okna; materiály dávek pak žijí dál.
   *
   * Vlna 27: přeložený program nestačí – strojový kód pro kartu ovladač dodělá až při prvním KRESLENÍ s ním. Každý druh se proto
   * ještě jednou nakreslí mimo záběr (`view` = kamera okna, null = okno už není), v klidu a po jednom na snímek. Dřív to všechno
   * padlo do prvních snímků otevírané sestavy (4 × 60–175 ms). Když už se sestava kreslí, nemá to smysl a nic se nedělá.
   */
  async warmup(renderer: THREE.WebGLRenderer, camera: THREE.Camera, scene: THREE.Scene, view?: () => THREE.Camera | null): Promise<void> {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.deleteAttribute("uv");
    const e = new THREE.BufferGeometry();
    e.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    const it: BatchItem = { id: "w", geo: g, edges: e, matrix: new THREE.Matrix4(), faceColor: new THREE.Color(1, 1, 1), faceAlpha: 1, edgeColor: new THREE.Color(0, 0, 0), edgeAlpha: 1, faceProxy: new THREE.Object3D(), edgeProxy: new THREE.Object3D() };
    const tmp = new AsmBatcher();
    tmp.mats = this.mats; // stejné materiály jako skutečné dávky
    tmp.update([it], { display: "shadedEdges", clipping: [] });
    tmp.boxMesh();
    // díl kreslený zvlášť (malá sestava, první načtené díly, vybraný díl): stejná nastavení jako materiály ve viewport.tsx
    const solo = (this.solos ??= [
      new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.4, roughness: 0.45, envMapIntensity: 0.9, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true }),
    ]);
    tmp.group.add(new THREE.Mesh(g, solo[0]), new THREE.LineSegments(e, solo[1]));
    try {
      await renderer.compileAsync(tmp.group, camera, scene);
      if (!view) return;
      const at = new THREE.Vector3();
      const x = new THREE.Vector3();
      const passes = this.bakeOn ? [false, true] : [false];
      for (const [o, baked] of passes.flatMap((b) => tmp.group.children.map((k) => [k, b] as const))) {
        if (baked && !(o as THREE.BatchedMesh).isBatchedMesh) continue;
        tmp.drawAll(baked);
        await idle();
        const cam = view();
        if (!cam || this.slots.size) return;
        for (const k of tmp.group.children) k.visible = k === o;
        o.frustumCulled = false;
        // daleko stranou a za kamerou: karta kreslí, na obrazovce se nezmění ani bod
        cam.updateMatrixWorld();
        at.setFromMatrixPosition(cam.matrixWorld).addScaledVector(x.setFromMatrixColumn(cam.matrixWorld, 0), 1e6).addScaledVector(x.setFromMatrixColumn(cam.matrixWorld, 2), 1e6);
        tmp.group.matrix.makeTranslation(at.x, at.y, at.z);
        tmp.group.matrixWorldNeedsUpdate = true;
        scene.add(tmp.group);
        try {
          renderer.render(scene, cam);
        } finally {
          scene.remove(tmp.group);
        }
      }
    } finally {
      tmp.clear();
      g.dispose();
      e.dispose();
    }
  }

  /** všechny instance do seznamu pro kartu bez ořezu pohledem (jen `warmup` – jinak ho plní `prepare`) */
  private drawAll(baked: boolean): void {
    for (const [key, s] of this.slots) {
      if (baked && s.bm.geometry === s.base) {
        s.bake = new SlotBake(s.parts, key.startsWith("edges"), false);
        s.bake.step(1000);
        s.bm.geometry = s.bake.geo!;
        s.bm.material = this.mat(this.matKey(key, true), this.style);
      }
      const bi = inner(s.bm);
      const lines = key.startsWith("edges");
      const bytes = baked ? 4 : lines ? 1 : s.base.getIndex()!.array.BYTES_PER_ELEMENT;
      bi._multiDrawStarts[0] = 0;
      bi._multiDrawCounts[0] = bi._geometryInfo[0].count;
      (bi._indirectTexture.image.data as unknown as Uint32Array)[0] = 0;
      bi._indirectTexture.needsUpdate = true;
      bi._multiDrawCount = 1;
      bi._multiDrawBytesPerElement = bytes;
      bi._visibilityChanged = false;
    }
    if (this.boxes) {
      this.boxes.setMatrixAt(0, new THREE.Matrix4());
      this.boxes.count = 1;
    }
  }

  /** drží přeložené shadery dílů kreslených zvlášť po celou dobu okna */
  private solos: THREE.Material[] | null = null;

  /** jedna `InstancedMesh` jednotkových kvádrů pro díly kreslené obálkou; vzniká až při první potřebě, jen roste */
  private boxMesh(): THREE.InstancedMesh | null {
    const mat = this.boxMaterial;
    if (!mat) return null;
    if (!this.boxes || this.boxes.instanceMatrix.count < this.n) {
      this.dropBoxes();
      const g = new THREE.BoxGeometry(1, 1, 1);
      const b = new THREE.InstancedMesh(g, mat, Math.ceil(this.n * 1.2));
      b.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(b.instanceMatrix.count * 3), 3);
      b.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      b.instanceColor.setUsage(THREE.DynamicDrawUsage);
      b.name = "asm-batch-boxes";
      b.frustumCulled = false;
      b.matrixAutoUpdate = false;
      b.count = 0;
      this.boxes = b;
      this.group.add(b);
    }
    this.boxes.material = mat;
    this.boxes.boundingSphere = this.all.clone();
    return this.boxes;
  }
  private dropBoxes() {
    if (!this.boxes) return;
    this.group.remove(this.boxes);
    this.boxes.geometry.dispose();
    this.boxes.dispose();
    this.boxes = null;
  }

  /**
   * Před každým snímkem: které díly a jak podrobně (`quality`) se nakreslí touto kamerou do okna výšky `heightPx`.
   */
  prepare(camera: THREE.Camera, heightPx: number): void {
    const n = this.n;
    if (!n || !this.slots.size) return;
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv, camera.coordinateSystem, (camera as THREE.PerspectiveCamera).reversedDepth);
    for (let k = 0; k < 6; k++) {
      const p = frustum.planes[k];
      planes[k * 4] = p.normal.x;
      planes[k * 4 + 1] = p.normal.y;
      planes[k * 4 + 2] = p.normal.z;
      planes[k * 4 + 3] = p.constant;
    }
    const persp = !!(camera as THREE.PerspectiveCamera).isPerspectiveCamera;
    eye.setFromMatrixPosition(camera.matrixWorld);
    // pixely na jednotku: perspektiva ve vzdálenosti 1, rovnoběžné promítání kdekoli
    const k = (Math.abs(camera.projectionMatrix.elements[5]) * heightPx) / 2;
    const q = this.quality;
    const { c, r, lv } = this;
    levelsOf(n, c, r, this.hasLod, { planes, eye: [eye.x, eye.y, eye.z], k, persp }, q, lv);
    const d = (this.drawn = { full: 0, lod: 0, box: 0, hidden: 0, triangles: 0 });
    fwd.set(0, 0, -1).transformDirection(camera.matrixWorld);
    const depth = (i: number) => c[i * 3] * fwd.x + c[i * 3 + 1] * fwd.y + c[i * 3 + 2] * fwd.z;
    const boxList: number[] = [];
    for (const [key, s] of this.slots) {
      const bi = inner(s.bm);
      const lines = key.startsWith("edges");
      const refs = lines ? this.edgeRef : this.faceRef;
      // předpočítané vrcholy, až jsou hotové u všech dávek – obraz se přepne naráz
      const bake = this.bakeOn && !this.bakeAt ? s.bake : undefined;
      if (!bake?.geo) this.unbake(s);
      else if (s.bm.geometry !== bake.geo) {
        s.bm.geometry = bake.geo;
        s.bm.material = this.mats.get(this.matKey(key, true))!;
      }
      const order: number[] = [];
      for (let i = 0; i < n; i++) {
        const ref = refs[i];
        if (!ref || ref.bm !== s.bm) continue;
        const l = lv[i];
        const shown = bi._instanceInfo[ref.id].visible;
        if (!lines) {
          if (l === HIDDEN) d.hidden++;
          else if (!shown) continue;
          else if (l === BOX && this.opaque[i]) {
            d.box++;
            boxList.push(i);
            continue;
          } else if (l === FULL || !this.hasLod[i]) d.full++;
          else d.lod++;
        }
        // hrany jen u dílů kreslených plnou sítí (u malých dílů by čáry splynuly v tmavou skvrnu a stojí nejvíc)
        if (l === HIDDEN || !shown || (lines && l !== FULL)) continue;
        order.push(i);
      }
      if (key.startsWith("faces:t")) order.sort((a, b) => depth(b) - depth(a));
      else if (!lines && order.length <= SORT_MAX) order.sort((a, b) => depth(a) - depth(b));
      const ind = bi._indirectTexture.image.data as unknown as Uint32Array;
      for (let j = 0; j < order.length; j++) {
        const i = order[j];
        const ref = refs[i]!;
        const low = !lines && lv[i] !== FULL && this.hasLod[i];
        const b = bake?.geo ? bake.range : null;
        bi._multiDrawStarts[j] = b ? (low ? b.lStart : b.start)[ref.k] : low ? ref.lStart : ref.start;
        bi._multiDrawCounts[j] = b ? (low ? b.lCount : b.count)[ref.k] : low ? ref.lCount : ref.count;
        ind[j] = ref.id;
        if (!lines) d.triangles += (low ? ref.lCount : ref.count) / 3;
      }
      bi._multiDrawCount = order.length;
      bi._multiDrawBytesPerElement = bake?.geo ? 4 : lines ? 1 : s.base.getIndex()!.array.BYTES_PER_ELEMENT;
      bi._visibilityChanged = false;
      bi._indirectTexture.needsUpdate = true;
    }
    if (boxList.length || this.boxes) {
      const b = this.boxMesh();
      if (b) {
        const mt = b.instanceMatrix.array as Float32Array;
        const cl = b.instanceColor!.array as Float32Array;
        for (let j = 0; j < boxList.length; j++) {
          const i = boxList[j];
          mt.set(this.boxMat.subarray(i * 16, i * 16 + 16), j * 16);
          cl.set(this.boxCol.subarray(i * 3, i * 3 + 3), j * 3);
        }
        b.count = boxList.length;
        b.visible = boxList.length > 0;
        if (boxList.length) {
          for (const [at, k2] of [[b.instanceMatrix, 16], [b.instanceColor!, 3]] as const) {
            at.clearUpdateRanges();
            at.addUpdateRange(0, boxList.length * k2);
            at.needsUpdate = true;
          }
        }
        d.triangles += boxList.length * 12;
      } else if (this.boxes) this.boxes.visible = false;
    }
  }

  /** je objekt komponenty zastoupen dávkou? */
  has(o: THREE.Object3D) {
    return this.inst.has(o);
  }

  /**
   * Komponenta se kreslí zvlášť (`solo` – vlastní materiál s vyzářením, tažení gizmem) nebo zase v dávce.
   * Vrací true, když se něco změnilo.
   */
  solo(o: THREE.Object3D, on: boolean): boolean {
    const r = this.inst.get(o);
    if (!r) return false;
    const was = o.layers.isEnabled(0);
    if (was === on) return false;
    o.layers.set(on ? 0 : PROXY_LAYER);
    r.bm.setVisibleAt(r.id, !on);
    return true;
  }

  /** zrušení všech dávek (sestava zavřena / malá sestava) – materiály zůstávají pro další použití */
  clear() {
    for (const k of [...this.slots.keys()]) this.drop(k);
    this.shards.clear();
    this.dropBoxes();
    this.inst.clear();
    this.n = 0;
    this.triangles = 0;
    this.drawn = { full: 0, lod: 0, box: 0, hidden: 0, triangles: 0 };
    this.stats = { instances: 0, geometries: 0, vertices: 0 };
  }

  dispose() {
    this.clear();
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
    for (const m of this.solos ?? []) m.dispose();
    this.solos = null;
  }
}
