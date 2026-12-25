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
 */
import * as THREE from "three";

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

type Slot = { bm: THREE.BatchedMesh; geoIds: Map<THREE.BufferGeometry, number>; capV: number; capI: number; capN: number };

const isIndexed = (g: THREE.BufferGeometry) => !!g.getIndex();
const vCount = (g: THREE.BufferGeometry) => g.getAttribute("position")?.count ?? 0;
const iCount = (g: THREE.BufferGeometry) => g.getIndex()?.count ?? 0;
const v4 = new THREE.Vector4();

/** Dávky sestavy jednoho 3D okna. */
export class AsmBatcher {
  readonly group = new THREE.Group();
  private slots = new Map<string, Slot>();
  private mats = new Map<string, THREE.Material>();
  /** proxy objekt → (dávka, instance) */
  private inst = new Map<THREE.Object3D, { bm: THREE.BatchedMesh; id: number }>();
  /** hrany se během pohybu kamery dočasně nekreslí (velmi velké sestavy) */
  private edgesHidden = false;
  /** obálky instancí těles ve světě (pro dočasné skrytí drobných dílů během pohybu kamery) */
  private spheres: { bm: THREE.BatchedMesh; id: number; proxy: THREE.Object3D; c: THREE.Vector3; r: number }[] = [];
  /** instance skryté jako drobné během pohybu */
  private culled = new Set<number>();
  /** práh v px, se kterým se naposledy skrývalo (0 = nic skryto) */
  cullPx = 0;
  stats = { instances: 0, geometries: 0, vertices: 0 };

  constructor() {
    this.group.name = "asm-batch";
    this.group.matrixAutoUpdate = false;
  }

  /** materiál dávky (žije po celou dobu okna – shader se nepřekládá při každé přestavbě) */
  private mat(key: string, style: BatchStyle): THREE.Material {
    let m = this.mats.get(key);
    if (!m) {
      if (key === "edges") m = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true });
      else if (key.startsWith("hidden")) m = new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      else m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.4, roughness: 0.45, envMapIntensity: 0.9, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
      if (key.endsWith(":t")) {
        m.transparent = true;
        m.depthWrite = false;
      }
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
      const free = s.bm.unusedVertexCount >= missingV && s.bm.unusedIndexCount >= missingI;
      if (free) {
        for (const [g, gid] of s.geoIds)
          if (!want.has(g)) {
            s.bm.deleteGeometry(gid);
            s.geoIds.delete(g);
          }
        return s;
      }
    }
    if (s) this.drop(key);
    const capV = Math.max(1024, Math.ceil(needV * 1.4));
    const capI = lines ? 0 : Math.max(2048, Math.ceil(needI * 1.4));
    const capN = Math.max(16, Math.ceil(instances * 1.4));
    const bm = new THREE.BatchedMesh(capN, capV, lines ? undefined : capI, mat);
    bm.name = `asm-batch-${key}`;
    bm.frustumCulled = false; // ořez po instancích (perObjectFrustumCulled); obálka celé dávky se mění s každou instancí
    bm.matrixAutoUpdate = false;
    if (lines) {
      // čáry: BatchedMesh nakreslený jako LINES (renderer volí režim podle isLine/isLineSegments, multi-draw podle isBatchedMesh)
      const o = bm as unknown as { isMesh: boolean; isLine: boolean; isLineSegments: boolean };
      o.isMesh = false;
      o.isLine = true;
      o.isLineSegments = true;
      bm.sortObjects = false;
    }
    if (key === "faces:o") bm.renderOrder = 0;
    s = { bm, geoIds: new Map(), capV, capI, capN };
    this.slots.set(key, s);
    this.group.add(bm);
    return s;
  }

  private drop(key: string) {
    const s = this.slots.get(key);
    if (!s) return;
    this.group.remove(s.bm);
    s.bm.dispose();
    s.bm.geometry.dispose();
    this.slots.delete(key);
  }

  /**
   * Nová podoba sestavy: instance všech dávek se založí znovu (rychlé – geometrie zůstává), proxy objekty komponent se
   * přesunou do nekreslené vrstvy. Volá se po každé přestavbě sestavy v 3D okně.
   */
  update(items: BatchItem[], style: BatchStyle) {
    this.inst.clear();
    this.spheres = [];
    this.culled.clear();
    this.cullPx = 0;
    const kinds: Record<string, BatchItem[]> = { "faces:o": [], "faces:t": [], edges: [] };
    for (const it of items) {
      if (it.faceColor && it.faceProxy && vCount(it.geo) && isIndexed(it.geo)) kinds[it.faceAlpha < 1 ? "faces:t" : "faces:o"].push(it);
      if (it.edgeColor && it.edgeProxy && it.edges && vCount(it.edges) >= 2 && !isIndexed(it.edges)) kinds.edges.push(it);
    }
    const hidden = style.display === "hiddenLine";
    let vertices = 0;
    let geometries = 0;
    let instances = 0;
    for (const [key, list] of Object.entries(kinds)) {
      if (!list.length) {
        this.drop(key);
        continue;
      }
      const lines = key === "edges";
      const mat = this.mat(lines ? "edges" : `${hidden ? "hidden" : "std"}${key === "faces:t" ? ":t" : ""}`, style);
      const geos = [...new Set(list.map((it) => (lines ? it.edges! : it.geo)))];
      const s = this.slot(key, mat, lines, geos, list.length);
      const bm = s.bm;
      // všechny dosavadní instance pryč (id se znovu použijí)
      const info = (bm as unknown as { _instanceInfo: { active: boolean }[] })._instanceInfo;
      for (let i = 0; i < info.length; i++) if (info[i].active) bm.deleteInstance(i);
      for (const g of geos)
        if (!s.geoIds.has(g)) {
          s.geoIds.set(g, bm.addGeometry(g));
        }
      for (const it of list) {
        const g = lines ? it.edges! : it.geo;
        const id = bm.addInstance(s.geoIds.get(g)!);
        bm.setMatrixAt(id, it.matrix);
        const c = lines ? it.edgeColor! : it.faceColor!;
        bm.setColorAt(id, v4.set(c.r, c.g, c.b, lines ? it.edgeAlpha : it.faceAlpha));
        const proxy = lines ? it.edgeProxy! : it.faceProxy!;
        proxy.layers.set(PROXY_LAYER);
        this.inst.set(proxy, { bm, id });
        if (!lines) {
          if (!g.boundingSphere) g.computeBoundingSphere();
          const sp = g.boundingSphere!.clone().applyMatrix4(it.matrix);
          this.spheres.push({ bm, id, proxy, c: sp.center, r: sp.radius });
        }
      }
      if (lines) bm.visible = !this.edgesHidden;
      vertices += geos.reduce((a, g) => a + vCount(g), 0);
      geometries += geos.length;
      instances += list.length;
    }
    this.stats = { instances, geometries, vertices };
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

  /** hrany během pohybu kamery (velmi velké sestavy): false = dočasně nekreslit */
  showEdges(on: boolean): boolean {
    const hide = !on;
    if (hide === this.edgesHidden) return false;
    this.edgesHidden = hide;
    const s = this.slots.get("edges");
    if (s) s.bm.visible = on;
    return !!s;
  }

  /**
   * Velmi velká sestava a pomalé snímky i bez hran: během pohybu kamery se dočasně nekreslí tělesa, která na obrazovce
   * mají poloměr menší než `minPx` (šrouby, podložky… v celkovém pohledu) – po zastavení kamery `uncull()` vše vrátí.
   * Vrací počet skrytých instancí.
   */
  cullSmall(camera: THREE.Camera, heightPx: number, minPx: number): number {
    const persp = (camera as THREE.PerspectiveCamera).isPerspectiveCamera ? (camera as THREE.PerspectiveCamera) : null;
    const ortho = (camera as THREE.OrthographicCamera).isOrthographicCamera ? (camera as THREE.OrthographicCamera) : null;
    if (!persp && !ortho) return this.culled.size;
    const k = persp ? heightPx / 2 / Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2) : (heightPx * ortho!.zoom) / (ortho!.top - ortho!.bottom);
    const eye = camera.getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < this.spheres.length; i++) {
      const sp = this.spheres[i];
      if (sp.proxy.layers.isEnabled(0)) continue; // vyjmutá (vybraná / tažená) komponenta – vždy vidět
      const d = persp ? Math.max(1e-6, sp.c.distanceTo(eye) - sp.r) : 1;
      const px = (sp.r / d) * k;
      const small = px < minPx && !(persp && sp.c.distanceTo(eye) <= sp.r);
      if (small !== this.culled.has(i)) {
        sp.bm.setVisibleAt(sp.id, !small);
        if (small) this.culled.add(i);
        else this.culled.delete(i);
      }
    }
    this.cullPx = this.culled.size ? minPx : 0;
    return this.culled.size;
  }

  /** zpět všechna dočasně skrytá drobná tělesa; true = něco se změnilo */
  uncull(): boolean {
    if (!this.culled.size) return false;
    for (const i of this.culled) {
      const sp = this.spheres[i];
      if (!sp.proxy.layers.isEnabled(0)) sp.bm.setVisibleAt(sp.id, true);
    }
    this.culled.clear();
    this.cullPx = 0;
    return true;
  }

  /** počet čar hran v dávce (odhad zátěže pro pohyb) */
  edgeVertices(): number {
    const s = this.slots.get("edges");
    if (!s) return 0;
    let n = 0;
    for (const g of s.geoIds.keys()) n += vCount(g);
    return n;
  }

  /** zrušení všech dávek (sestava zavřena / malá sestava) – materiály zůstávají pro další použití */
  clear() {
    for (const k of [...this.slots.keys()]) this.drop(k);
    this.inst.clear();
    this.stats = { instances: 0, geometries: 0, vertices: 0 };
  }

  dispose() {
    this.clear();
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
  }
}
