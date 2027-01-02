/**
 * Vykreslování velké sestavy po dávkách (vlna 25, kolo 17f – „otáčení velké sestavy se seká, celý MCAD zamrzá“).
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
import { AsmPack, type PackKind, type PackPart } from "./w27velke/asm-pack";
import { BOX, FULL, HIDDEN, levelsOf, LOD, REST, type DrawLevel } from "@/cad/w26vykon/draw-levels";

/** vrstva objektů komponent, které zastupuje dávka (raycast je vidí, kamera ne) */
export const PROXY_LAYER = 1;
/** od kolika komponent se sestava kreslí po dávkách (menší sestavy beze změny – každá komponenta zvlášť) */
export const BATCH_MIN = 8;

export type BatchFaceKind = "opaque" | "transparent";
/** jedna komponenta pro dávku */
export type BatchItem = {
  /** síť, ze které geometrie vznikla (stejná síť a poloha = stejné místo ve spojené geometrii) */
  src?: object;
  /** vybraná komponenta: ve spojené geometrii jen svítí, jinak se kreslí zvlášť svým materiálem */
  selected?: boolean;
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
type Slot = { bm: THREE.BatchedMesh; geoIds: Map<THREE.BufferGeometry, number>; capV: number; capI: number; capN: number; /** pole vrcholů má už jen karta (`compact`) */ sealed?: boolean };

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
type Ref = { bm: THREE.BatchedMesh; id: number; start: number; count: number; lStart: number; lCount: number };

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
  private inst = new Map<THREE.Object3D, { bm: THREE.BatchedMesh; id: number; /** pořadí v `update` */ i: number }>();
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
    s = { bm, geoIds: new Map(), capV, capI, capN };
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
    this.group.remove(s.bm);
    s.bm.dispose();
    this.slots.delete(key);
  }

  // ── spojená geometrie (w27velke/asm-pack.ts) ──
  /** kreslit velkou sestavu ze spojené geometrie (vypnuté, když kreslí procesor – cpu-paint.ts) */
  bakeOn = false;
  /** nejvíc vrcholů všech výskytů jednoho druhu (paměť zařízení) */
  packMaxV = BAKE_MAX_V;
  /** nejvíc rozsahů jednoho druhu na snímek (bez WEBGL_multi_draw je každý samostatné volání) */
  packRuns = 6;
  private packs = new Map<PackKind, AsmPack>();
  /** díl → místo ve spojené geometrii svého druhu, -1 = kreslí ho dávka */
  private packAt: Record<PackKind, Int32Array> = { "faces:o": new Int32Array(0), "faces:t": new Int32Array(0), edges: new Int32Array(0) };
  private items: BatchItem[] = [];
  private kinds: Record<PackKind, number[]> = { "faces:o": [], "faces:t": [], edges: [] };
  private building: { kind: PackKind; bake: SlotBake; parts: PackPart[]; left: number } | null = null;
  private todo: PackKind[] = [];
  private bakeAt = 0;
  private style: BatchStyle = { display: "", clipping: [] };
  private matKey(slot: string, baked: boolean): string {
    const b = baked ? ":b" : "";
    return slot.startsWith("edges") ? `edges${b}` : `${this.style.display === "hiddenLine" ? "hidden" : "std"}${b}${slot.startsWith("faces:t") ? ":t" : ""}`;
  }
  private partOf(kind: PackKind, i: number): PackPart {
    const it = this.items[i];
    return kind === "edges" ? { src: it.src ?? it.edges!, geo: it.edges!, lod: null, matrix: it.matrix } : { src: it.src ?? it.geo, geo: it.geo, lod: it.lod ?? null, matrix: it.matrix };
  }
  /** přiřadí díly druhu ke spojené geometrii; vrací, kolik jich v ní chybí */
  private assign(kind: PackKind): number {
    const list = this.kinds[kind];
    const at = (this.packAt[kind] = new Int32Array(this.n).fill(-1));
    const pack = this.packs.get(kind);
    if (!pack) return list.length;
    pack.bm.material = this.mat(this.matKey(kind, true), this.style);
    return pack.assign(list, (i) => this.partOf(kind, i), (i) => (kind === "edges" ? [this.items[i].edgeColor!, this.items[i].edgeAlpha] : [this.items[i].faceColor!, this.items[i].faceAlpha]), at);
  }
  /** sestava se chvíli nemění a spojená geometrie ještě není hotová */
  get bakePending(): boolean {
    return this.bakeAt > 0;
  }
  /** kousek stavby spojené geometrie (nejdéle `ms`); true = přibyla, překreslit */
  bakeStep(now: number, ms: number): boolean {
    if (!this.bakeAt || now < this.bakeAt) return false;
    if (!this.building) {
      const kind = this.todo.shift();
      if (!kind) {
        this.bakeAt = 0;
        return false;
      }
      // díly s hrubší sítí zvlášť a v nich velké napřed: podrobnost se volí podle velikosti, stejně kreslené díly pak leží vedle sebe
      const lod = (i: number) => (kind !== "edges" && this.items[i].lod ? 0 : 1);
      // nevejde-li se všechno, mají přednost díly s nejmenší sítí: je jich nejvíc a stojí nejvíc kusů; pár velkých kreslí dál dávka
      const size = new Map(this.kinds[kind].map((i) => [i, SlotBake.vertices([{ ...this.partOf(kind, i), id: 0 }])]));
      let room = this.packMaxV;
      const list = [...this.kinds[kind]].sort((a, b) => size.get(a)! - size.get(b)!).filter((i) => (room -= size.get(i)!) >= 0);
      const parts = list.sort((a, b) => lod(a) - lod(b) || this.r[b] - this.r[a]).map((i) => this.partOf(kind, i));
      this.building = { kind, parts, left: size.size - list.length, bake: new SlotBake(parts.map((p, id): BakePart => ({ ...p, id })), kind === "edges", kind === "faces:t") };
    }
    const { kind, bake, parts, left } = this.building;
    if (!bake.step(ms)) return false; // další kousek v příštím snímku
    this.building = null;
    this.packs.get(kind)?.dispose();
    const pack = new AsmPack(kind, bake, parts, this.mat(this.matKey(kind, true), this.style), left);
    pack.bm.boundingSphere = this.all.clone();
    this.packs.set(kind, pack);
    this.group.add(pack.bm);
    this.assign(kind);
    if (!this.todo.length) this.bakeAt = 0;
    return true;
  }
  /** kolik dílů smí zůstat mimo spojenou geometrii, než se vyplatí postavit ji znovu */
  private static LOOSE = 6;

  /**
   * Nová podoba sestavy: instance všech dávek se založí znovu (rychlé – geometrie zůstává), proxy objekty komponent se
   * přesunou do nekreslené vrstvy. Volá se po každé přestavbě sestavy v 3D okně.
   */
  update(items: BatchItem[], style: BatchStyle) {
    for (const _ of this.updating(items, style)) void _;
  }
  /** přestavba právě běží po kouscích: dávky se do jejího konce nesmějí kreslit ani zvýrazňovat */
  busy = false;
  /** `update` po krocích (velká sestava – w28rychlost/slice-job.ts); od prvního kroku do konce platí `busy` */
  *updating(items: BatchItem[], style: BatchStyle): Generator<void, void, void> {
    this.busy = true;
    try {
      yield* this.rebuild(items, style);
    } finally {
      this.busy = false;
    }
  }
  private *rebuild(items: BatchItem[], style: BatchStyle): Generator<void, void, void> {
    this.changedAt = performance.now();
    this.style = style;
    this.bakeAt = 0;
    this.building = null; // rozdělaná stavba je ze staré podoby
    this.items = items;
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
    const kinds: Record<PackKind, number[]> = (this.kinds = { "faces:o": [], "faces:t": [], edges: [] });
    const sp = new THREE.Sphere();
    const m = new THREE.Matrix4();
    const size = new THREE.Vector3();
    const mid = new THREE.Vector3();
    this.triangles = 0;
    for (let i = 0; i < n; i++) {
      if (i % 32 === 31) yield;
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
    const parts: [string, number[]][] = [];
    for (const [kind, l] of Object.entries(kinds)) {
      yield;
      parts.push(...this.split(kind, l, items));
    }
    for (const [key, list] of parts) {
      yield;
      const lines = key.startsWith("edges");
      const mat = this.mat(this.matKey(key, false), style);
      const geos = [...new Set(list.map((i) => (lines ? items[i].edges! : items[i].geo)))];
      const lods = lines ? [] : [...new Set(list.flatMap((i) => (items[i].lod ? [items[i].lod!] : [])))];
      const s = this.slot(key, mat, lines, [...geos, ...lods], list.length);
      const bm = s.bm;
      this.clearInstances(bm);
      yield;
      for (const g of [...geos, ...lods]) {
        if (s.geoIds.has(g)) continue;
        s.geoIds.set(g, bm.addGeometry(g));
        yield;
      }
      for (const a of attrsOf(bm.geometry)) if (!s.sealed) a.onUpload(() => void uploaded.set(a, a.version));
      const info = inner(bm)._geometryInfo;
      const bytes = lines ? 1 : bm.geometry.getIndex()!.array.BYTES_PER_ELEMENT;
      let k = 0;
      for (const i of list) {
        if (++k % 32 === 0) yield;
        const it = items[i];
        const gid = s.geoIds.get(lines ? it.edges! : it.geo)!;
        const lid = !lines && it.lod ? s.geoIds.get(it.lod)! : gid;
        const id = bm.addInstance(gid);
        bm.setMatrixAt(id, it.matrix);
        const c = lines ? it.edgeColor! : it.faceColor!;
        bm.setColorAt(id, v4.set(c.r, c.g, c.b, lines ? it.edgeAlpha : it.faceAlpha));
        const proxy = lines ? it.edgeProxy! : it.faceProxy!;
        proxy.layers.set(PROXY_LAYER);
        this.inst.set(proxy, { bm, id, i });
        (lines ? this.edgeRef : this.faceRef)[i] = { bm, id, start: info[gid].start * bytes, count: info[gid].count, lStart: info[lid].start * bytes, lCount: info[lid].count };
        if (!lines && lid !== gid) this.hasLod[i] = 1;
      }
      vertices += geos.reduce((a, g) => a + vCount(g), 0);
      geometries += geos.length;
      instances += list.length;
    }
    // obalová koule celé sestavy pro řazení vykreslování – three.js by ji jinak počítal přes všechny instance
    yield;
    const all = this.bounds();
    for (const s of this.slots.values()) s.bm.boundingSphere = all.clone();
    this.todo = [];
    for (const kind of Object.keys(kinds) as PackKind[]) {
      yield;
      const loose = this.assign(kind);
      if (this.bakeOn && loose > AsmBatcher.LOOSE + (this.packs.get(kind)?.left ?? 0)) this.todo.push(kind);
      const pack = this.packs.get(kind);
      if (pack) pack.bm.boundingSphere = all.clone();
    }
    if (this.todo.length) this.bakeAt = this.changedAt + BAKE_WAIT_MS;
    this.held.clear();
    for (let i = 0; i < n; i++) {
      if (!items[i].selected) continue;
      const [face, edge] = [items[i].faceProxy, items[i].edgeProxy];
      if (face && this.glow(face, 1) === null) this.solo(face, true);
      if (edge && this.edgeRef[i] && this.packAt.edges[i] < 0) this.solo(edge, true);
    }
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
      const attrs = attrsOf(s.bm.geometry);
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
    tmp.bakeOn = this.bakeOn;
    tmp.update(this.bakeOn ? Array.from({ length: 1 + AsmBatcher.LOOSE }, () => it) : [it], { display: "shadedEdges", clipping: [] });
    while (tmp.bakePending) tmp.bakeStep(Infinity, 1000);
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
      for (const o of [...tmp.group.children]) {
        tmp.drawAll();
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
  private drawAll(): void {
    for (const [key, s] of this.slots) {
      const bi = inner(s.bm);
      const lines = key.startsWith("edges");
      bi._multiDrawStarts[0] = 0;
      bi._multiDrawCounts[0] = bi._geometryInfo[0].count;
      (bi._indirectTexture.image.data as unknown as Uint32Array)[0] = 0;
      bi._indirectTexture.needsUpdate = true;
      bi._multiDrawCount = 1;
      bi._multiDrawBytesPerElement = lines ? 1 : s.bm.geometry.getIndex()!.array.BYTES_PER_ELEMENT;
      bi._visibilityChanged = false;
    }
    for (const p of this.packs.values()) p.draw(new Uint8Array(this.n), () => true, this.hasLod, 1, () => 0, LOD);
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
    // spojená geometrie; díly v ní dávka přeskočí. Hrany napřed: tělesa mohou dílu zvednout podrobnost kvůli spojení rozsahů.
    for (const kind of ["edges", "faces:o", "faces:t"] as const) {
      const pack = this.packs.get(kind);
      if (!pack) continue;
      const refs = kind === "edges" ? this.edgeRef : this.faceRef;
      d.triangles += pack.draw(lv, (i) => {
        const ref = refs[i];
        return !!ref && inner(ref.bm)._instanceInfo[ref.id].visible;
      }, this.hasLod, this.packRuns, depth, LOD);
      if (kind === "edges") continue;
      for (const i of pack.item) {
        const ref = i < 0 ? null : refs[i];
        if (!ref) continue;
        const l = lv[i];
        if (l === HIDDEN) d.hidden++;
        else if (!inner(ref.bm)._instanceInfo[ref.id].visible) continue;
        else if (l === BOX && this.opaque[i]) {
          d.box++;
          boxList.push(i);
        } else if (l === FULL || !this.hasLod[i]) d.full++;
        else d.lod++;
      }
    }
    for (const [key, s] of this.slots) {
      const bi = inner(s.bm);
      const lines = key.startsWith("edges");
      const refs = lines ? this.edgeRef : this.faceRef;
      const at = this.packAt[lines ? "edges" : key.startsWith("faces:t") ? "faces:t" : "faces:o"];
      const order: number[] = [];
      for (const i of this.looseOf(s.bm, refs, at)) {
        const ref = refs[i]!;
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
        bi._multiDrawStarts[j] = low ? ref.lStart : ref.start;
        bi._multiDrawCounts[j] = low ? ref.lCount : ref.count;
        ind[j] = ref.id;
        if (!lines) d.triangles += (low ? ref.lCount : ref.count) / 3;
      }
      bi._multiDrawCount = order.length;
      bi._multiDrawBytesPerElement = lines ? 1 : s.bm.geometry.getIndex()!.array.BYTES_PER_ELEMENT;
      bi._visibilityChanged = false;
      s.bm.visible = order.length > 0;
      if (order.length) bi._indirectTexture.needsUpdate = true;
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

  private loose = new WeakMap<THREE.BatchedMesh, { refs: (Ref | null)[]; at: Int32Array; list: number[] }>();
  /** díly, které kreslí dávka `bm` sama (spojené už jsou nakreslené); seznam platí, dokud se nezmění sestava nebo spojená geometrie */
  private looseOf(bm: THREE.BatchedMesh, refs: (Ref | null)[], at: Int32Array): number[] {
    const kept = this.loose.get(bm);
    if (kept && kept.refs === refs && kept.at === at) return kept.list;
    const list: number[] = [];
    for (let i = 0; i < refs.length; i++) if (refs[i]?.bm === bm && !(at[i] >= 0)) list.push(i);
    this.loose.set(bm, { refs, at, list });
    return list;
  }

  /** je objekt komponenty zastoupen dávkou? */
  has(o: THREE.Object3D) {
    return this.inst.has(o);
  }

  /**
   * Komponenta se kreslí zvlášť (`solo` – vlastní materiál s vyzářením, tažení gizmem) nebo zase v dávce.
   * Vrací true, když se něco změnilo.
   */
  solo(o: THREE.Object3D, on: boolean, hold = false): boolean {
    const r = this.inst.get(o);
    if (!r) return false;
    if (hold) this.held.add(o);
    const was = o.layers.isEnabled(0);
    if (was === on) return false;
    o.layers.set(on ? 0 : PROXY_LAYER);
    r.bm.setVisibleAt(r.id, !on);
    return true;
  }

  /** díly, které okno samo hýbe (tažení gizmem): zůstávají zvlášť do příští podoby sestavy */
  private held = new Set<THREE.Object3D>();
  /**
   * Zvýraznění těles komponenty přímo ve spojené geometrii (0 = žádné, 1 = vybraná, 2 = pod myší) – vybraná podsestava o stovkách
   * dílů nepřidá ani jeden kus. Vrací, jestli se něco změnilo; null = díl ve spojené geometrii není, musí se kreslit zvlášť.
   */
  glow(o: THREE.Object3D, g: 0 | 1 | 2): boolean | null {
    const r = this.inst.get(o);
    if (!r || this.held.has(o)) return null;
    for (const kind of ["faces:o", "faces:t"] as const) {
      const k = this.packAt[kind][r.i] ?? -1;
      if (k < 0) continue;
      const back = this.solo(o, false);
      return this.packs.get(kind)!.glow(k, g) || back;
    }
    return null;
  }

  /** zrušení všech dávek (sestava zavřena / malá sestava) – materiály zůstávají pro další použití */
  clear() {
    for (const k of [...this.slots.keys()]) this.drop(k);
    this.shards.clear();
    this.dropBoxes();
    for (const p of this.packs.values()) p.dispose();
    this.packs.clear();
    this.building = null;
    this.items = [];
    this.kinds = { "faces:o": [], "faces:t": [], edges: [] };
    this.bakeAt = 0;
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
