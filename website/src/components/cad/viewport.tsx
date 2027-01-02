"use client";

import { tr } from "@/cad/i18n";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { probeWebGL, type RenderFailure } from "@/cad/diagnostics";
import { perfMark } from "@/cad/perf-log";
import { noteFrame } from "@/cad/render-stats";
import { wholeSeen } from "./w28mobil/whole-view";
import { tipSpot } from "@/cad/w27okna/tip-place";
import * as THREE from "three";
import { setBounds } from "./w28pamet-bounds";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { toWorld } from "@/cad/defaults";
import { sectionKey, sectionPlane, type SectionState } from "@/cad/section-plane";
import { entityPath } from "@/cad/sketch";
import type { Feature, MeshData, Vec3 } from "@/cad/types";
import { withSketches } from "./w28profil/in-view";
import { fitDistance, fitView } from "@/cad/w26gui/fit-distance"; // přizpůsobení i na displeji na výšku
import { entityCandidates, findOnScreen, type ProbeHit, type ProbeQuery } from "@/cad/screen-probe"; // testovací háček screenOf (bod 20, kolo 7)
import { SNAP_LABEL, sameSel, selKey, type MeasureGfx, type SelFilter, type SelItem } from "./selection";
import { CandCycle, candTip, isDense, mergeCands, type PickCand } from "./pick-cands";
import { drawSurfOverlay } from "./viewport-surf-overlay";
import type { SurfOverlay } from "./surf-overlay";
import type { GapGfx } from "@/cad/clearance-report";
import { softView, usePublishPickProps, useSoftViewActive } from "./soft-bridge";
import type { BoxRect } from "@/cad/box-select";
import { attachBoxDrag } from "./box-drag-3d";
import { boxPreviewText, boxSpecFor, buildBoxScene, mouseButtons, queryBox, type BoxMode, type BoxResolve, type BoxSceneOf, type DragAction, type LeftDrag } from "./box-pick-3d";
import { bodyOpacity, capModule, capStyles } from "@/cad/section-cap";
import { capMeshes, capOutline, fatEdgeOverlay, hideUncut, isCapObject, isCapStencil, updateCapOutline, type CapPool } from "./section-cap-gl";
import { getListHint, subscribeListHint } from "./list-hint";
import { REF_FACE, snapToTriangle } from "@/cad/ref-mesh";
import { AsmBatcher, BATCH_MIN, PROXY_LAYER, type BatchItem } from "./asm-batch";
import { CamInertia, JUMP_MS } from "./w27velke/cam-inertia";
import { ASYNC_PARTS, AsyncPaint } from "./w27velke/async-paint";
import { CpuPaint, cpuView } from "./w27velke/cpu-paint";
import type { Overlay } from "./w28tunel/flow-layer";
import { LoadTuner, MotionTuner } from "@/cad/w26vykon/draw-levels";
import { PickIndex } from "./w26vykon-pick";
import { lightEdges, lightMesh } from "./w28rychlost/proxy";
import { SkipProxies } from "./w28rychlost/skip-proxies";
import { SliceJob, type Work } from "./w28rychlost/slice-job";
import { BvhWarm, enableBvhRaycast } from "./ray-bvh";
import { sideOf } from "@/cad/w27okna/cube";
import { cubeCam, setCamUp } from "./w27okna/cube-cam";
import { ViewCube, type ViewCubeHandle } from "./w27okna/view-cube";
import { quiet } from "@/cad/w28hlaseni/quiet";

/** A5 (w24r4): bod kliknutí na referenční síť přichycený k vrcholu zasaženého trojúhelníku (měření nad trojúhelníky) */
function refMeshPoint(h: THREE.Intersection): Vec3 {
  const pt: Vec3 = [h.point.x, h.point.y, h.point.z];
  const geo = (h.object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
  const pos = geo?.getAttribute("position");
  if (!pos || !h.face) return pt;
  const v = (i: number): Vec3 => {
    const w = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(h.object.matrixWorld);
    return [w.x, w.y, w.z];
  };
  return snapToTriangle(pt, [v(h.face.a), v(h.face.b), v(h.face.c)]).p;
}

/**
 * Režim výběru: „select“ = obecný výběr entit podle filtru; ostatní režimy slouží formulářům prvků
 * (výběr hran pro zaoblení, ploch pro skořepinu, plochy pro skicu).
 */
export type PickMode = "none" | "select" | "edges" | "faces" | "face-plane" | "measure" | "component" | "asmFace";
export type ViewName = "iso" | "front" | "top" | "right" | "back" | "bottom" | "left";
export type DisplayMode = "shadedEdges" | "shaded" | "wireframe" | "hiddenLine" | "xray";
/** analýza ploch: zebra pruhy (návaznost ploch) – přebije běžný materiál tělesa */
export type SurfaceAnalysis = "none" | "zebra";
/** Schéma myši: ZW3D (pravé otáčí, prostřední posouvá), SolidWorks (prostřední otáčí, Ctrl+prostřední posouvá), jednoduché (levé otáčí). */
export type MouseScheme = "zw3d" | "solidworks" | "simple";
/** Řez: osová rovina (X / Y / Z + poloha) nebo obecná rovina (normála + bod + posun) – viz `@/cad/section-plane`. */
export type Section = SectionState | null;
export type Datum = { id: string; name: string; origin: Vec3; normal: Vec3; xDir: Vec3; size: number };
/** Pomocná osa / bod / souřadný systém k vykreslení (vyřešené jádrem). */
export type DatumGfx = { kind: "axis"; origin: Vec3; dir: Vec3; length: number } | { kind: "point"; p: Vec3 } | { kind: "csys"; origin: Vec3; x: Vec3; y: Vec3; z: Vec3; size: number };
/** Komponenta sestavy k vykreslení: síť dílu (sdílená podle `key`) + matice umístění (po sloupcích). */
export type AsmView = {
  /** jedinečné id listu (u podsestav cesta „a/b“) */
  id: string;
  /** komponenta nejvyšší úrovně (pro výběr podsestavy) */
  topId?: string;
  key: string;
  mesh: MeshData;
  vertices?: Float32Array;
  matrix: number[];
  color: string;
  /** barvy jednotlivých ploch odlišné od `color` */
  faceColors?: Record<number, string>;
  selected?: boolean;
  dim?: boolean;
  clash?: boolean;
  opacity?: number;
  /** vlna 22: false = komponenta nemá objem (jen plochy) – v řezu bez čela; jinak čelo řezu (`@/cad/section-cap`) */
  solid?: boolean;
};
/** Průhledné pomocné těleso jen k zobrazení (referenční model, rozdílová oblast při porovnání) – nejde vybrat; `xray` = kreslí se i skrz model. */
export type Ghost = { key: string; vertices: Float32Array; normals?: Float32Array | null; triangles: Uint32Array; color: string; opacity: number; xray?: boolean };
/** Gizmo pro přesun/otočení (TransformControls). `matrix` = výchozí poloha úchopu (po sloupcích). */
export type Gizmo = { id: string; matrix: number[]; mode: "translate" | "rotate"; targets: string[] } | null;

/** popisek entity na obrazovce */
export type Hint = { id: string; kind: "face" | "edge" | "vertex"; index: number; x: number; y: number; p: Vec3; title: string };
const axisName = (n: THREE.Vector3): string => (Math.abs(n.x) > 0.95 ? (n.x > 0 ? "+X" : "-X") : Math.abs(n.y) > 0.95 ? (n.y > 0 ? "+Y" : "-Y") : Math.abs(n.z) > 0.95 ? (n.z > 0 ? "+Z" : "-Z") : "");
export type ViewportHandle = {
  /**
   * testovací háček (vlna 22 kolo 7, bod 20 – cad/screen-probe.ts): souřadnice klienta, kde klik myší vybere plochu / hranu /
   * vrchol komponenty (ověřeno týmž výběrem jako klik); null = entita není vidět. Výběr sám nemění.
   */
  screenOf?: (q: ProbeQuery) => ProbeHit | null;
  /** bod modelu v okně prohlížeče i mimo viditelnou část (čáry náčrtu přes okraj); null = za kamerou */
  project?: (p: Vec3) => { x: number; y: number } | null;
  hintList: () => Omit<Hint, "p">[];
  clickHint: (id: string, additive?: boolean) => boolean;
  setView: (v: ViewName) => void;
  fit: () => void;
  /** `cheap` = jen když je hotový obraz po ruce (náhled do nedávných); bez grafické karty se kvůli němu nekreslí znovu */
  snapshot: (cheap?: boolean) => string | null;
  bounds: () => { center: Vec3; radius: number };
  /** přiblíží pohled na kouli (střed, poloměr) při zachování směru pohledu */
  focus: (center: Vec3, radius: number) => void;
  /** stav kamery a jeho obnovení – snímek pro agenta (window.mcad.screenshot) vrátí dočasný pohled zpět */
  camera?: () => unknown;
  setCamera?: (c: unknown) => void;
  /** výběr oknem / křížením v obdélníku (CSS px 3D okna) podle filtru výběru – bez změny výběru; null = v tomto režimu nejde */
  boxPick?: (rect: BoxRect, crossing: boolean) => SelItem[] | null;
  /** vlna 22 (body 13–14): vykreslí scénu hned a vrátí plátna k sejmutí snímku videa (WebGL; softwarový náhled + překryv) */
  frame?: () => HTMLCanvasElement[] | null;
  /** kamera nezávislá na způsobu kreslení (uložené pohledy pohybové studie): směr od cíle ke kameře, cíl, viditelná výška [mm] */
  viewState?: () => NeutralCam | null;
  setViewState?: (c: NeutralCam) => void;
  /** „Změřit výkon“: otočí pohled o `rad` stejnou cestou jako tažení myší (kvalita v pohybu, setrvačnost); null = puštění tlačítka */
  dragOrbit?: (rad: number | null) => void;
  /** čím se kreslí a jak velké je plátno */
  drawInfo?: () => { mode: "threads" | "webgl"; renderer: string; w: number; h: number };
  /** testovací háček: souřadnice klienta světového bodu (jen WebGL; null = mimo okno) */
  screenOfPoint?: (p: Vec3) => { x: number; y: number } | null;
  /** živý odkaz (L3): výběr kolegů – jejich vybrané plochy, hrany, vrcholy a komponenty jejich barvou (vlastní vrstva pohledu) */
  setPeerSel?: (list: PeerSel[]) => void;
};
/** kamera pohledu nezávislá na WebGL / softwarovém náhledu a na perspektivě (cad/motion-views.ts) */
export type NeutralCam = { dir: Vec3; target: Vec3; height: number };
/** výběr jednoho kolegy v živé relaci: barva (0xRRGGBB) a entity jeho výběru */
export type PeerSel = { id: string; color: number; items: SelItem[] };

type Props = {
  mesh: MeshData | null;
  /** selhání 3D okna (WebGL nedostupné, kontext ztracen) – aplikace zobrazí chybovou obrazovku místo pádu */
  onRenderError?: (f: RenderFailure) => void;
  /** popisky entit (F1 plocha, E2 hrana, V3 vrchol) na viditelných místech – výběr myší bez trefování (AI agenti, automatizace) */
  hints?: boolean;
  /** topologické vrcholy tělesa dílu (x,y,z…) */
  vertices?: Float32Array | null;
  sketches: Extract<Feature, { type: "sketch" }>[];
  datums?: Datum[];
  datumGfx?: DatumGfx[];
  pickMode: PickMode;
  selFilter?: SelFilter;
  /** uchopování bodů na hranách (začátek, konec, střed, střed kružnice) – měření a výběr bodu do odkazu */
  snapPoints?: boolean;
  selection?: SelItem[];
  /** živý odkaz (L3): co je právě zvýrazněné jako vybrané (výběr + plochy / hrany formuláře prvku) – posílá se kolegům */
  onShownSel?: (items: SelItem[]) => void;
  selectedEdges: number[];
  selectedFaces: number[];
  onPickEdge?: (i: number) => void;
  onPickFace?: (i: number, point?: [number, number, number]) => void;
  /** obecný výběr (režim „select“) */
  onPick?: (item: SelItem | null, additive: boolean) => void;
  /** výběr oknem / křížením (tažení levým tlačítkem, box-drag-3d.ts); bez něj se oknem nevybírá */
  onPickMany?: (items: SelItem[], mode: BoxMode) => void;
  /** levé tlačítko táhne: výběr oknem (výchozí) | otáčení (okno jen z prázdného místa) */
  leftDrag?: LeftDrag;
  /** počítadlo u obdélníku: co se po uvolnění opravdu vybere (filtr Prvek → prvky místo ploch) */
  boxResolve?: BoxResolve;
  onContext?: (x: number, y: number, item: SelItem | null) => void;
  onCursor?: (p: Vec3 | null) => void;
  /** vlna 28 (SI28-13): bod barevné mapy pod kurzorem nebo pod klepnutím a jeho místo na obrazovce */
  onProbe?: (p: Vec3 | null, x: number, y: number) => void;
  measure?: MeasureGfx | null;
  /** úsečka nejbližších bodů sledované vůle pohybové studie v zobrazeném kroku (vlna 22, bod 6) */
  gap?: GapGfx | null;
  assembly?: AsmView[];
  faceColors?: Record<number, string>;
  /** barvy vrcholů (RGB po trojicích, délka = vertices.length) – např. analýza úkosů; přebije barvy ploch */
  vertexColors?: Float32Array | null;
  /** průhledná pomocná tělesa (porovnání s referenčním modelem) */
  ghosts?: Ghost[] | null;
  /** vlna 28 (SI28-13): vrstva navíc (proudnice, řez rychlostí) – vloží se do scény a vrátí úklid */
  overlay?: Overlay | null;
  /** QA3-U44: klik na průhledné těleso (reference porovnání) – bod na jeho síti, u vrcholu trojúhelníku do 12 px uchopený vrchol */
  onGhostPick?: (p: Vec3, key: string) => void;
  /** zebra pruhy pro kontrolu hladkosti/návaznosti ploch */
  surface?: SurfaceAnalysis;
  bodyOpacity?: number;
  bodyHidden?: boolean;
  gizmo?: Gizmo;
  /** změna polohy gizma: delta = matice (po sloupcích) vůči výchozí poloze; final = konec tažení */
  onGizmo?: (delta: number[], final: boolean) => void;
  display?: DisplayMode;
  ortho?: boolean;
  section?: Section;
  bodyColor?: string;
  mouse?: MouseScheme;
  showGrid?: boolean;
  /** Nastavení → Vzhled / Myš: osový kříž vlevo dole, přiblížení ke kurzoru, obrácený směr kolečka (SETV-018, B49) */
  showTriad?: boolean;
  /** tmavé pozadí okna (UI26-04): drátový model a čáry skic světle, aby na něm byly vidět */
  darkBg?: boolean;
  /** odlehčené zobrazení (vlna 27): v pohybu jen velké díly sestavy */
  lightMotion?: boolean;
  /** sestava se načítá (díly přibývají po dávkách) */
  loading?: boolean;
  /** snímek pohybu: doba od minulého a z toho kreslení [ms] */
  onMotionFrame?: (dt: number, draw: number) => void;
  /** Nastavení → Zobrazení: navigační krychle (ViewCube) vpravo nahoře – vypnutá se nekreslí (QA-3 SETV-017, vlna 24 r3) */
  showViewCube?: boolean;
  /** síla hran z Nastavení → Zobrazení (2 = „Silné“, SETV-014) */
  edgeWidth?: 1 | 2;
  zoomToCursor?: boolean;
  invertZoom?: boolean;
  /** plochy třídy A: hrany obarvené podle návaznosti, hřebeny křivosti, řídicí body CV (surf-overlay.ts) */
  surfOverlay?: SurfOverlay | null;
  /** U2 (vlna 24, K11): název komponenty pro popisek kandidáta pod kurzorem („Plocha F3 · Deska“) */
  compName?: (compId: string) => string | undefined;
};
export type ViewportProps = Props;

const HOVER = new THREE.Color(0xf59e0b);
const SEL = new THREE.Color(0xe03930);
const HOVER_HEX = 0xf59e0b;
const SEL_HEX = 0xe03930;

type GeoInfo = { geo: THREE.BufferGeometry; edges: THREE.BufferGeometry; /** hrubší síť pro kreslení (A4) */ lod: THREE.BufferGeometry | null; faceOf: Int32Array; edgeOf: Int32Array; mesh: MeshData };
type SnapCand = { item: SelItem; p: THREE.Vector3 };

/** od tolika komponent se sestava přestavuje po kouscích (VE28-02) */
const SLICE_MIN = 1200;
const corner = new THREE.Vector3();
/** od tolika dílů se kliknutý díl zvýrazní dřív, než program překreslí okolí */
const EARLY_PARTS = 200;
type St = {
  /** právě kliknutý výběr (null = nic) dřív, než ho zpracuje program; undefined = platí `selection` */
  clicked?: SelItem | null;
  /** hotový obraz z vláken procesoru, když platí pro současný pohled i scénu; null = kreslí WebGL nebo ještě není */
  cpuShot: () => string | null;
  /** kreslí teď vlákna procesoru (WebGL by okno zdrželo na vteřiny)? */
  cpuOnly: () => boolean;
  lightUp: () => void;
  /** jednou po dalším ukázaném snímku */
  onPaint: (() => void) | null;
  /** velkou sestavu kreslí vlákna, ne WebGL (w27velke/cpu-paint.ts) */
  cpuOn: () => boolean;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  persp: THREE.PerspectiveCamera;
  orthoCam: THREE.OrthographicCamera;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  key: THREE.DirectionalLight;
  controls: OrbitControls;
  /** dojezd pohledu po puštění myši */
  inertia: CamInertia;
  /** jak dlouho trval poslední snímek pohybu nebo obraz kreslený stranou [ms] */
  frameMs: number;
  tc: TransformControls;
  proxy: THREE.Object3D;
  gizmoStart: THREE.Matrix4;
  dragStarts: Map<THREE.Object3D, THREE.Matrix4>;
  model: THREE.Group;
  overlay: THREE.Group;
  hilite: THREE.Group;
  sketchGroup: THREE.Group;
  asmGroup: THREE.Group;
  asmGeo: Map<string, GeoInfo>;
  partGeo?: GeoInfo;
  mesh?: THREE.Mesh;
  cap?: THREE.Mesh;
  edges?: THREE.LineSegments;
  edgeHi?: THREE.LineSegments;
  listHi?: THREE.LineSegments;
  grid: THREE.Group;
  hoverFace: number;
  hoverEdge: number;
  hoverItem: SelItem | null;
  /** kandidáti uchopení na naposledy přejeté hraně (začátek, konec, střed, střed kružnice) */
  snapCands: SnapCand[];
  snapGroup: THREE.Group;
  radius: number;
  center: THREE.Vector3;
  clip: THREE.Plane;
  render: () => void;
  /** dávky velké sestavy (asm-batch.ts) */
  batch: AsmBatcher;
  /** předvýběr komponent pod kurzorem (velká sestava) */
  pick: PickIndex<AsmView>;
  /** plynulost otáčení: stupeň podrobnosti a rozlišení */
  tuner: MotionTuner;
  /** materiály zástupných objektů sdílené komponentami stejného vzhledu (nekreslí se) */
  sharedMats: THREE.Material[];
  /** materiály předchozí podoby sestavy – uvolní se až po vykreslení nové (program shaderu se tak nepřekládá znovu) */
  oldMats: THREE.Material[];
  /** přestavba velké sestavy po kouscích (VE28-02); do výměny platí a kreslí se dosavadní scéna */
  job: SliceJob;
  /** geometrie připravené pro příští podobu sestavy */
  geoNext: Map<string, GeoInfo>;
  /** díly, kterým `drawHilite` naposledy změnil vzhled */
  lit: Set<THREE.Mesh>;
  /** kamera se právě pohybuje (najetí myší tehdy nevybírá – zbytečný raycast) */
  movingAt: number;
};

const edgeOfFrom = (m: MeshData) => {
  const edgeOf = new Int32Array(m.lines.length / 6).fill(-1);
  for (let i = 0; i < m.edgeGroups.length; i += 3) for (let k = m.edgeGroups[i] / 2; k < (m.edgeGroups[i] + m.edgeGroups[i + 1]) / 2; k++) edgeOf[k] = m.edgeGroups[i + 2];
  return edgeOf;
};
const faceOfFrom = (m: MeshData) => {
  const faceOf = new Int32Array(m.triangles.length / 3).fill(-1);
  for (let i = 0; i < m.faceGroups.length; i += 3) for (let t = m.faceGroups[i] / 3; t < (m.faceGroups[i] + m.faceGroups[i + 1]) / 3; t++) faceOf[t] = m.faceGroups[i + 2];
  return faceOf;
};
/** nová síť čeká na první vykreslení (měření nahrání do WebGL – perf-log) */
let uploadMark: { t0: number; tris: number; kind: string } | null = null;
/** posunul se model mimo dosavadní pohled (nový model jinde, stejně velký)? → přizpůsobit pohled */
const movedAway = (c: THREE.Vector3, r: number, prevC: THREE.Vector3, prevR: number) => c.distanceTo(prevC) > Math.max(r, prevR) * 0.5;
/**
 * Úchop gizma pod ukazatelem při stisku. TransformControls nastavuje `axis` až najetím (pointermove), dotyk ani myš
 * stisknutá bez pohybu nad nově zobrazeným gizmem žádné najetí nemají – osu zjistí paprsek teď (stejně jako sám gizmo
 * při stisku, `pointerHover` v NDC souřadnicích).
 */
function gizmoAxisAt(s: Pick<St, "tc" | "renderer">, e: PointerEvent): boolean {
  const tc = s.tc;
  if (!tc.object || !tc.enabled) return false;
  if (!tc.dragging) {
    const r = s.renderer.domElement.getBoundingClientRect();
    const ndc = { x: ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1, y: -((e.clientY - r.top) / Math.max(1, r.height)) * 2 + 1, button: e.button };
    (tc as unknown as { pointerHover: (p: typeof ndc) => void }).pointerHover(ndc);
  }
  return !!tc.axis;
}

/** geometrie připravené předem (`warmGeo`) – 3D okno si je při vykreslení jen vezme */
const warm = new WeakMap<MeshData, GeoInfo>();
/** Připraví geometrii dílu dřív, než ho sestava zobrazí (načítání po malých kouscích – vlna 26, A6). */
export function warmGeo(m: MeshData): void {
  if (warm.has(m)) return;
  const g = makeGeo(m);
  g.geo.computeBoundingBox();
  warm.set(m, g);
}
/** geometrie dílu; připravená předem se použije jen jednou (3D okno ji pak vlastní a uvolňuje) */
function geoInfo(m: MeshData): GeoInfo {
  const g = warm.get(m);
  if (g) warm.delete(m);
  return g ?? makeGeo(m);
}
function makeGeo(m: MeshData): GeoInfo {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(m.vertices, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(m.normals, 3));
  geo.setIndex(new THREE.BufferAttribute(m.triangles, 1));
  const faceOf = faceOfFrom(m);
  for (let i = 0; i < m.faceGroups.length; i += 3) {
    geo.addGroup(m.faceGroups[i], m.faceGroups[i + 1], 0);
    (geo.groups[geo.groups.length - 1] as THREE.GeometryGroup & { face: number }).face = m.faceGroups[i + 2];
  }
  geo.userData.faceOf = faceOf;
  setBounds(geo, m.vertices);
  let lod: THREE.BufferGeometry | null = null;
  if (m.lod) {
    lod = new THREE.BufferGeometry();
    lod.setAttribute("position", new THREE.BufferAttribute(m.lod.vertices, 3));
    lod.setAttribute("normal", new THREE.BufferAttribute(m.lod.normals, 3));
    lod.setIndex(new THREE.BufferAttribute(m.lod.triangles, 1));
  }
  const edges = new THREE.BufferGeometry();
  edges.setAttribute("position", new THREE.BufferAttribute(m.lines, 3));
  const edgeOf = edgeOfFrom(m);
  edges.userData.edgeOf = edgeOf;
  return { geo, edges, lod, faceOf, edgeOf, mesh: m };
}

/** díl sestavy s barevnými plochami: tatáž geometrie (sdílené body i trojúhelníky), navíc barvy bodů podle ploch */
function facePaintGeo(g: GeoInfo, base: string, faces: Record<number, string>): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", g.geo.getAttribute("position"));
  geo.setAttribute("normal", g.geo.getAttribute("normal"));
  geo.setIndex(g.geo.getIndex());
  geo.userData.faceOf = g.faceOf;
  geo.boundingSphere = g.geo.boundingSphere;
  const m = g.mesh;
  const rgb = new Float32Array(m.vertices.length);
  const col = new THREE.Color(base);
  for (let i = 0; i < rgb.length; i += 3) col.toArray(rgb, i);
  for (let i = 0; i < m.faceGroups.length; i += 3) {
    const own = faces[m.faceGroups[i + 2]];
    if (!own) continue;
    col.set(own);
    for (let t = m.faceGroups[i]; t < m.faceGroups[i] + m.faceGroups[i + 1]; t++) col.toArray(rgb, m.triangles[t] * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  return geo;
}

/**
 * 3D okno CAD: Z nahoru (strojírenská konvence), PBR materiál, výběr ploch/hran/bodů/těles/komponent raycastem
 * s filtrem výběru, ViewCube, osový kříž, styly zobrazení, řez rovinou, kóty měření a gizmo přesunu.
 */
export const Viewport = forwardRef<ViewportHandle, Props>(function Viewport(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const cubeRef = useRef<ViewCubeHandle>(null);
  const cubeNav = useMemo(() => cubeCam(() => S.current, () => updateOrthoRef.current()), []); // pohledová kostka (w27okna)
  /** přechod kostky; trvá-li snímek dlouho, udělal by dva trhané kroky a dojel pozdě – pohled skočí rovnou na cíl */
  const cubeGo = (apply: () => void) => (S.current && S.current.frameMs > JUMP_MS / 2 ? apply() : cubeNav.fly(apply));
  const updateOrthoRef = useRef<() => void>(() => {});
  updateOrthoRef.current = updateOrthoFrustum;
  const triadRef = useRef<SVGSVGElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const gapLabelRef = useRef<HTMLDivElement>(null);
  /** U2 (vlna 24, K11): popisek kandidáta u kurzoru a rámeček lupy (kreslí se přímo do DOM, bez překreslení Reactu) */
  const tipRef = useRef<HTMLDivElement>(null);
  const loupeRef = useRef<HTMLDivElement>(null);
  const candCleanup = useRef<() => void>(() => undefined);
  const S = useRef<St | null>(null);
  const boxApi = useRef<ViewportHandle["boxPick"]>(undefined);
  const propsRef = useRef(props);
  /** výběr v bodě klienta podle filtru – tentýž `pickSel` jako klik (testovací háček `screenOf`) */
  const probePick = useRef<((x: number, y: number, f: SelFilter) => SelItem | null) | null>(null);
  propsRef.current = props;
  /** drátový model na tmavém pozadí: světlé hrany */
  const wireLight = props.display === "wireframe" && !!props.darkBg;
  /** bez WebGL kreslí model softwarový náhled (viewport-soft.tsx) a přebírá pohledy, přizpůsobení i snímek */
  const softOn = useSoftViewActive();
  // … i výběr kliknutím: dostane tytéž vlastnosti (režim, filtr, výběr, události výběru)
  usePublishPickProps(props);

  // načteno: díly, které se kvůli pomalému kreslení neukázaly, se dokreslí
  useEffect(() => {
    if (!props.loading) S.current?.render();
  }, [props.loading]);
  useEffect(() => {
    const s = S.current;
    if (!s || s.tuner.light === !!props.lightMotion) return;
    s.tuner.light = !!props.lightMotion;
    s.tuner.reset(s.batch.triangles);
  }, [props.lightMotion]);

  // ---------- popisky entit (F1 / E2 / V3) ----------
  const [hintList, setHintList] = useState<Hint[]>([]);
  const hintsRef = useRef<Hint[]>([]);
  hintsRef.current = hintList;
  const hintsTick = useRef<() => void>(() => undefined);
  const computeHints = useCallback(() => {
    const s = S.current;
    const el = host.current;
    const m = propsRef.current.mesh;
    if (!s || !el || !propsRef.current.hints) {
      setHintList((l) => (l.length ? [] : l));
      return;
    }
    const w = el.clientWidth;
    const h = el.clientHeight;
    const cam = s.camera;
    const out: Hint[] = [];
    const ray = new THREE.Raycaster();
    const targets: THREE.Object3D[] = s.mesh ? [s.mesh] : [];
    const radius = s.radius || 100;
    const tol = Math.max(0.05, radius * 0.01);
    const visible = (p: THREE.Vector3, t: number) => {
      if (!targets.length) return true;
      const ndc = p.clone().project(cam);
      ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), cam);
      const hit = ray.intersectObjects(targets, false)[0];
      // zakrývá jen to, co je PŘED bodem: paprsek mířený přesně na okraj plochy ji může minout a zasáhnout až plochu za ní
      return !hit || hit.distance >= ray.ray.origin.distanceTo(p) - t;
    };
    const toScreen = (p: THREE.Vector3): [number, number, number] => {
      const v = p.clone().project(cam);
      return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h, v.z];
    };
    const inside = (x: number, y: number, z: number) => z <= 1 && x >= 4 && y >= 4 && x <= w - 4 && y <= h - 4;
    const camDir = cam.getWorldDirection(new THREE.Vector3());
    if (m) {
      const V = m.vertices;
      const N = m.normals;
      const T = m.triangles;
      for (let g = 0; g + 2 < m.faceGroups.length && out.length < 300; g += 3) {
        const start = m.faceGroups[g];
        const count = m.faceGroups[g + 1];
        const fi = m.faceGroups[g + 2];
        if (count < 3) continue;
        let cx = 0, cy = 0, cz = 0, nx = 0, ny = 0, nz = 0, n = 0;
        const cents: Vec3[] = [];
        for (let i = start; i + 2 < start + count; i += 3) {
          const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3;
          const tc: Vec3 = [(V[a] + V[b] + V[c]) / 3, (V[a + 1] + V[b + 1] + V[c + 1]) / 3, (V[a + 2] + V[b + 2] + V[c + 2]) / 3];
          cents.push(tc);
          cx += tc[0]; cy += tc[1]; cz += tc[2];
          nx += N[a]; ny += N[a + 1]; nz += N[a + 2];
          n++;
        }
        cx /= n; cy /= n; cz /= n;
        let best = cents[0];
        let bd = Infinity;
        for (const c of cents) {
          const d = (c[0] - cx) ** 2 + (c[1] - cy) ** 2 + (c[2] - cz) ** 2;
          if (d < bd) { bd = d; best = c; }
        }
        const nl = Math.hypot(nx, ny, nz) || 1;
        const nv = new THREE.Vector3(nx / nl, ny / nl, nz / nl);
        const planar = nl / n > 0.98;
        const p = new THREE.Vector3(best[0], best[1], best[2]);
        const toCam = cam instanceof THREE.OrthographicCamera ? camDir.clone().negate() : cam.position.clone().sub(p).normalize();
        if (planar && nv.dot(toCam) < 0.03) continue; // rovinná plocha odvrácená od kamery
        if (!visible(p, tol)) continue;
        const [x, y, z] = toScreen(p);
        if (!inside(x, y, z)) continue;
        const dir = axisName(nv);
        out.push({ id: `F${fi + 1}`, kind: "face", index: fi, x, y, p: best, title: tr("Plocha {0} · {1}{2}", fi + 1, planar ? tr("rovinná") : tr("zakřivená"), dir ? tr(" · normála {0}", dir) : "") });
      }
      const L = m.lines;
      let edges = 0;
      for (let g = 0; g + 2 < m.edgeGroups.length && edges < 400; g += 3) {
        const start = m.edgeGroups[g];
        const count = m.edgeGroups[g + 1];
        const ei = m.edgeGroups[g + 2];
        const nSeg = Math.floor(count / 2);
        if (nSeg < 1) continue;
        // štítek uprostřed hrany: u úsečky střed mezi koncovými body (ne vrchol), u křivky prostřední bod
        const k = start + 2 * Math.floor(nSeg / 2);
        const p = nSeg === 1 ? new THREE.Vector3((L[start * 3] + L[(start + 1) * 3]) / 2, (L[start * 3 + 1] + L[(start + 1) * 3 + 1]) / 2, (L[start * 3 + 2] + L[(start + 1) * 3 + 2]) / 2) : new THREE.Vector3(L[k * 3], L[k * 3 + 1], L[k * 3 + 2]);
        let len = 0;
        for (let q = start; q + 1 < start + count; q += 2) len += Math.hypot(L[(q + 1) * 3] - L[q * 3], L[(q + 1) * 3 + 1] - L[q * 3 + 1], L[(q + 1) * 3 + 2] - L[q * 3 + 2]);
        if (!visible(p, tol * 2)) continue;
        const [x, y, z] = toScreen(p);
        if (!inside(x, y, z)) continue;
        let kind = tr("křivka");
        if (nSeg === 1) {
          const d = new THREE.Vector3(L[(start + 1) * 3] - L[start * 3], L[(start + 1) * 3 + 1] - L[start * 3 + 1], L[(start + 1) * 3 + 2] - L[start * 3 + 2]).normalize();
          kind = Math.abs(d.z) > 0.99 ? tr("svislá úsečka") : Math.abs(d.z) < 0.01 ? tr("vodorovná úsečka") : tr("úsečka");
        }
        out.push({ id: `E${ei + 1}`, kind: "edge", index: ei, x, y, p: [p.x, p.y, p.z], title: tr("Hrana {0} · {1} · délka ≈ {2} mm", ei + 1, kind, Math.round(len * 10) / 10) });
        edges++;
      }
    }
    const vs = propsRef.current.vertices;
    if (vs) {
      let nv = 0;
      for (let i = 0; i + 2 < vs.length && nv < 200; i += 3) {
        const p = new THREE.Vector3(vs[i], vs[i + 1], vs[i + 2]);
        if (!visible(p, tol * 2)) continue;
        const [x, y, z] = toScreen(p);
        if (!inside(x, y, z)) continue;
        out.push({ id: `V${i / 3 + 1}`, kind: "vertex", index: i / 3, x, y, p: [p.x, p.y, p.z], title: tr("Vrchol {0} · [{1}; {2}; {3}]", i / 3 + 1, Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, Math.round(p.z * 100) / 100) });
        nv++;
      }
    }
    setHintList(out);
  }, []);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    hintsTick.current = () => {
      if (t) clearTimeout(t);
      t = setTimeout(computeHints, 160);
    };
    return () => {
      if (t) clearTimeout(t);
    };
  }, [computeHints]);
  useEffect(() => {
    const t = setTimeout(computeHints, 120); // až po přestavbě sítě ve scéně
    return () => clearTimeout(t);
  }, [props.hints, props.mesh, props.vertices, computeHints]);
  useEffect(() => {
    if (!props.hints) return;
    const on = () => hintsTick.current();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [props.hints]);

  // ---------- inicializace ----------
  useEffect(() => {
    const el = host.current!;
    // dostupnost WebGL se ověří předem a selhání rendereru se zachytí – místo pádu aplikace chybová obrazovka
    const probe = probeWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      if (!probe.ok) throw new Error(probe.reason ?? tr("WebGL není dostupné"));
      // šablona (stencil) pro čela řezu sestavy – čelo jen tam, kde je rovina řezu uvnitř tělesa (section-cap-gl `capMeshes`)
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, stencil: true });
      // kolo 17f: kontrola chyb shaderů čte logy překladu synchronně (stovky ms při otevření sestavy) – jen ve vývoji
      renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    } catch (e) {
      propsRef.current.onRenderError?.({ error: e instanceof Error ? e : new Error(String(e)), probe });
      return;
    }
    const onLost = (ev: Event) => {
      ev.preventDefault();
      perfMark("ui.webgl.lost", 0);
      propsRef.current.onRenderError?.({ error: new Error(tr("WebGL kontext byl ztracen")), probe, lost: true });
    };
    renderer.domElement.addEventListener("webglcontextlost", onLost);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.localClippingEnabled = true;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    /** odlesky okolí: s kartou hned; bez ní (vteřiny softwarového WebGL při startu) až se jím opravdu kreslí model */
    const lightUp = () => {
      if (!scene.environment) scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    };
    THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
    const persp = new THREE.PerspectiveCamera(30, 1, 0.1, 1e6);
    persp.up.set(0, 0, 1);
    persp.position.set(220, -260, 180);
    const orthoCam = new THREE.OrthographicCamera(-100, 100, 100, -100, -1e6, 1e6);
    orthoCam.up.set(0, 0, 1);
    const controls = new OrbitControls(persp, renderer.domElement);
    const inertia = new CamInertia(controls);
    controls.screenSpacePanning = true;
    controls.zoomToCursor = true;
    controls.addEventListener("change", () => hintsTick.current()); // popisky entit sledují kameru

    scene.add(new THREE.HemisphereLight(0xffffff, 0xcfd6de, 0.65));
    const key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(1, -1.5, 2);
    persp.add(key);
    scene.add(persp);
    scene.add(orthoCam);

    const grid = new THREE.Group();
    scene.add(grid);
    const model = new THREE.Group();
    model.matrixAutoUpdate = false;
    scene.add(model);
    const overlay = new THREE.Group();
    scene.add(overlay);
    const hilite = new THREE.Group();
    hilite.matrixAutoUpdate = false;
    scene.add(hilite);
    const snapGroup = new THREE.Group();
    snapGroup.matrixAutoUpdate = false;
    scene.add(snapGroup);
    const sketchGroup = new THREE.Group();
    scene.add(sketchGroup);
    const asmGroup = new THREE.Group();
    scene.add(asmGroup);
    const batch = new AsmBatcher();
    scene.add(batch.group);
    // zástupné objekty dávek (až 60 000) se nehýbou: matice dostanou při stavbě scény, dál se počítají jen u kreslených zvlášť
    // `force` posílá scéna v každém snímku (její matice se přepočítává vždy) – skupina sestavy leží pevně v počátku
    const skip = new SkipProxies(asmGroup, 1 << PROXY_LAYER);
    asmGroup.updateMatrixWorld = () => skip.matrices();
    scene.onAfterRender = () => skip.restore();
    // kolo 7: obrysy čel řezu se přepočítají před každým snímkem (i snímek / video studie), jen když se rovina vůči
    // komponentě pohnula (section-cap-gl `updateCapOutline`, mezipaměť v section-contour)
    const outlineSize = new THREE.Vector2();
    scene.onBeforeRender = (r, _sc, cam) => {
      r.getSize(outlineSize);
      batch.prepare(cam, outlineSize.y);
      if (propsRef.current.section) {
        for (const o of asmGroup.children) if (o.userData.capOutline) updateCapOutline(o, outlineSize);
        if (S.current) hideUncut(asmGroup.children, S.current.clip);
      }
      for (const o of model.children) if (o.userData.fatEdges) ((o as unknown as { material: { resolution: THREE.Vector2 } }).material.resolution.copy(outlineSize));
      skip.hide();
    };

    const axes = new THREE.Group();
    const ax = (dir: THREE.Vector3, color: number) => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), dir.clone().multiplyScalar(30)]);
      axes.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 })));
    };
    ax(new THREE.Vector3(1, 0, 0), 0xe03930);
    ax(new THREE.Vector3(0, 1, 0), 0x16a34a);
    ax(new THREE.Vector3(0, 0, 1), 0x2563eb);
    axes.renderOrder = 10;
    grid.add(axes);

    // gizmo (přesun / otočení)
    const tc = new TransformControls(persp, renderer.domElement);
    tc.setTranslationSnap(1);
    tc.setRotationSnap(THREE.MathUtils.degToRad(15));
    tc.setSpace("world");
    tc.setSize(0.9);
    const proxy = new THREE.Object3D();
    scene.add(proxy);
    scene.add(tc.getHelper());

    let raf = 0;
    let dirty = true;
    /** pořadí změn: změna během rozdělaného `cpuSync` se do něj nemusela dostat celá */
    let asked = 0;
    const render = () => {
      dirty = true;
      asked++;
    };
    /** U2: lupa v hustém místě – výřez kolem kurzoru (px 3D okna) 4× zvětšený do čtverce vedle kurzoru (scissor, stejný renderer) */
    let loupeAt: { x: number; y: number } | null = null;
    const drawLoupe = (cam: THREE.PerspectiveCamera | THREE.OrthographicCamera, at: { x: number; y: number }) => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      const { lx, ly } = loupePos(at.x, at.y);
      const src = LOUPE / LOUPE_ZOOM;
      cam.setViewOffset(w, h, at.x - src / 2, at.y - src / 2, src, src);
      renderer.setScissorTest(true);
      renderer.setScissor(lx, h - ly - LOUPE, LOUPE, LOUPE);
      renderer.setViewport(lx, h - ly - LOUPE, LOUPE, LOUPE);
      renderer.render(scene, cam);
      cam.clearViewOffset();
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, w, h);
    };
    const m4 = new THREE.Matrix4();
    const v3 = new THREE.Vector3();
    // plynulý pohyb i u velké sestavy (kolo 17f, vlna 26 A4): když snímky při otáčení trvají déle než ~26 ms, kreslí se malé
    // díly hrubší sítí nebo obálkou (draw-levels.ts MotionTuner). Rozlišení zůstává vždy plné – díl je ostrý i v pohybu (DD27-01)
    let lastFrameAt = 0;
    let lastMoveAt = 0;
    let prevMoved = false;
    /** doba posledního kreslení (volání karty) */
    let drawMs = 0;
    /** kamera se hýbe (nebo ještě nestojí 300 ms) – kreslí se podle stupně plynulosti */
    let moving = false;
    const tuner = new MotionTuner();
    const loadTuner = new LoadTuner();
    /** konec posledního snímku při načítání – doba do dalšího snímku = čekání na kartu */
    let drawnAt = 0;
    /** bez grafické karty se velká sestava v klidu kreslí stranou, ať okno nečeká (w27velke/async-paint.ts) */
    const side = AsyncPaint.create(renderer, probe.software);
    /** bez grafické karty se velká sestava v pohybu a při každé změně kreslí rasterizérem ve vláknech (w27velke/cpu-paint.ts) */
    const cpu = side ? CpuPaint.create(el, renderer.domElement, probe.software) : null;
    /** obraz WebGL je starší než scéna nebo pohled; naposledy se něco změnilo v `glStaleAt` */
    let glStale = false;
    /** rozměr okna; čtení z prvku by v každém snímku vynutilo rozložení celé stránky */
    const size = { w: el.clientWidth, h: el.clientHeight };
    let cpuPosed = "";
    if (!cpu) lightUp();
    const poseOf = (c: THREE.Camera) => `${c.matrixWorld.elements.join()}|${c.projectionMatrix.elements.join()}|${size.w}x${size.h}`;
    // spojená geometrie na všech zařízeních; když kreslí vlákna procesoru, nemá co zrychlit
    batch.bakeOn = !cpu;
    const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 4;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const pickWarm = new BvhWarm();
    let warmFor = -1;
    batch.packMaxV = coarse ? (memory >= 8 ? 2_000_000 : memory >= 4 ? 1_500_000 : 800_000) : memory >= 8 ? 6_000_000 : 3_000_000;
    batch.packRuns = renderer.extensions.has("WEBGL_multi_draw") ? 6 : 3;
    let glStaleAt = 0;
    let cpuShown = 0;
    if (cpu)
      cpu.onFrame = (ms, mv) => {
        const now = performance.now();
        const st = cpu.stats;
        noteFrame(ms, { triangles: st.tris, calls: 0, lines: st.lines }, asmGroup.children.length, renderer.getPixelRatio(), mv && cpu.tuner.level > 1, { full: st.parts, lod: 0, box: 0, hidden: st.hidden, triangles: st.tris });
        el.dataset.cpuFrames = String(cpu.frames);
        el.dataset.cpuLevel = String(cpu.tuner.level);
        if (mv && cpuShown && now - cpuShown < 5000) propsRef.current.onMotionFrame?.(now - cpuShown, 0);
        cpuShown = mv ? now : 0;
        if (S.current?.onPaint) requestAnimationFrame(() => setTimeout(() => S.current?.onPaint?.())); // až je obraz na obrazovce
      };
    const cpuSync = () => {
      const s = S.current!;
      // šipky a oblouky úchopu si místo a velikost počítají až tady (jinak při kreslení WebGL) – bez toho se úchop nového dílu ukázal na starém místě
      if (tc.object) tc.getHelper().updateMatrixWorld();
      const changed = cpu!.sync(s.pick.all, (o) => s.asmGeo.get(o.userData.key as string)?.lod ?? null, [grid, sketchGroup, overlay, hilite, snapGroup, tc.getHelper()]);
      // světové matice jinak počítá až kreslení WebGL; bez nich by výběr hledal díly v počátku
      if (changed) scene.updateMatrixWorld();
      return changed;
    };
    let syncAsked = -1;
    const cpuPose = () => {
      const s = S.current!;
      const pr = renderer.getPixelRatio();
      return cpuView(s.camera, key, Math.round(size.w * pr), Math.round(size.h * pr), propsRef.current.section ? s.clip : null);
    };
    /** při načítání mezi dvěma obrazy aspoň tak dlouho volno, jak dlouho se kreslil – procesor patří počítání dílů */
    let paintHold = 0;
    /** po změně velikosti je plátno prázdné – kreslit hned */
    let paintNow = false;
    /** poslední hotový obraz stranou byl zastaralý a zahodil se */
    let dropped = false;
    const applyQuality = () => {
      const q = tuner.quality(moving, batch.triangles);
      batch.quality = !moving && propsRef.current.loading ? loadTuner.quality(q) : q;
    };
    /** tlačítko myši / prst drží otáčení – plná kvalita až po uvolnění a zastavení */
    let interacting = false;
    controls.addEventListener("start", () => {
      interacting = true;
      inertia.grab();
    });
    controls.addEventListener("end", () => {
      interacting = false;
      inertia.release(performance.now());
    });
    /** hustota bodů, pro kterou je plátno – po přetažení okna na jemnější monitor nebo přiblížení stránky (Ctrl +) by obraz zůstal hrubý */
    let dpr = window.devicePixelRatio;
    /** po obraze WebGL: uvolnit staré materiály, změřit první vykreslení */
    const drawn = (s: St, from: number) => {
      for (const mt of s.oldMats) mt.dispose();
      s.oldMats = [];
      if (uploadMark) {
        perfMark("ui.three.firstRender", performance.now() - uploadMark.t0, { renderMs: Math.round(performance.now() - from), triangles: uploadMark.tris, kind: uploadMark.kind });
        uploadMark = null;
      }
    };
    /** po každém snímku: kostka, popisky a údaje o pohledu pro zkoušky */
    const marks = (s: St) => {
      syncCube(s.camera);
      syncLabels(s.camera);
      // QA2-10 (w24r4): směr pohledu (od cíle ke kameře, zaokrouhlený) pro e2e – Zpět / Znovu kameru nemění
      el.dataset.camDir = v3.copy(s.camera.position).sub(s.controls.target).normalize().toArray().map((x) => Math.round(x * 1000) / 1000).join(",");
      el.dataset.camUp = v3.setFromMatrixColumn(s.camera.matrixWorld, 1).toArray().map((x) => Math.round(x * 100) / 100 || 0).join(",");
      // Q-X8 (w24r4): velikost záběru (vzdálenost kamery / zoom pravoúhlé) – po rozložení sestavy se pohled přizpůsobí
      el.dataset.camSpan = String(Math.round((s.camera === s.orthoCam ? s.persp.position.distanceTo(s.controls.target) / (s.orthoCam.zoom || 1) : s.camera.position.distanceTo(s.controls.target)) * 10) / 10);
    };
    const loop = () => {
      raf = requestAnimationFrame(loop);
      skip.restore(); // kreslení, které skončilo chybou
      if (dpr !== window.devicePixelRatio) resize();
      const now = performance.now();
      const moved = inertia.step(now);
      if (!propsRef.current.loading) loadTuner.reset();
      else if (drawnAt && !moving) loadTuner.frame(batch.drawn.full + batch.drawn.lod, now - drawnAt);
      drawnAt = 0;
      if (moved && side && !prevMoved && !moving && !interacting) {
        // jediný skok pohledu (přizpůsobení po otevření, volba pohledu) není otáčení – v plné kvalitě a stranou
        if (S.current) S.current.movingAt = now;
        applyQuality();
        dirty = true;
      } else if (moved) {
        const dt = now - lastFrameAt;
        lastMoveAt = now;
        if (S.current) S.current.movingAt = now;
        // doba snímku jen mezi dvěma po sobě jdoucími snímky pohybu (i pomalými – ty se mají právě zachytit)
        if (prevMoved && dt < 5000) {
          tuner.frame(dt);
          if (S.current) S.current.frameMs = dt;
          if (!cpu?.on) propsRef.current.onMotionFrame?.(dt, drawMs); // z vláken hlásí každý ukázaný snímek `cpu.onFrame`
        }
        moving = true;
        applyQuality();
      } else if (moving && !interacting && (inertia.landed || now - lastMoveAt > 300)) {
        moving = false; // kamera stojí: plná kvalita
        inertia.settle();
        cpu?.tuner.rest();
        applyQuality();
        dirty = true;
      } else if (!moving) applyQuality();
      prevMoved = moved;
      // sestava se 10 s nemění a poslední podoba je nakreslená – druhá kopie vrcholů v paměti stránky už není potřeba
      if (batch.busy) lastFrameAt = now; // dávky se právě přestavují (sestava po kouscích): snímek WebGL počká, okno ne
      else if (batch.changedAt && !moving && !dirty && now - batch.changedAt > 10_000) perfMark("ui.batch.compact", 0, { mb: Math.round(batch.compact() / 1048576) });
      // v klidu po kouscích spojit geometrii, otáčení je pak jen pár volání karty (w27velke/asm-pack.ts)
      batch.bakeOn = !cpu || cpu.dead;
      const calm = !batch.busy && !moving && !interacting && !propsRef.current.loading;
      if (calm && batch.bakePending) {
        if (batch.bakeStep(now, 8)) dirty = true;
      } else if (calm && !dirty && (asmGroup.children.length || pickWarm.pending)) {
        // hledání pod kurzorem připravit předem, ať první najetí nečeká (ray-bvh.ts)
        if (warmFor !== batch.changedAt) {
          warmFor = batch.changedAt;
          pickWarm.plan(asmGroup.children, coarse ? 600_000 : Infinity);
        }
        if (pickWarm.pending) pickWarm.run(8);
      }
      // díl = plochy + hrany; při načítání od prvního dílu, ať se kvůli pár dílům nepřipravuje WebGL
      const cpuOn = !!cpu && !cpu.dead && !!S.current && asmGroup.children.length >= (propsRef.current.loading ? 2 : 2 * ASYNC_PARTS) && !loupeAt;
      if (cpuOn && (moved || dirty) && side?.pending) side.cancel();
      const done = !!side?.ready();
      // scéna se mezitím změnila (řez, barva, výběr): zastaralý obraz neukazovat a hned kreslit nový. Podruhé za sebou už ano,
      // jinak by při stálých změnách (přejíždění myší) okno stálo; při načítání každý hotový obraz ukazuje nové díly.
      const stale = done && dirty && !dropped && !propsRef.current.loading;
      if (done) dropped = stale;
      if (stale) side!.cancel();
      const presented = done && !stale;
      if (side && presented) {
        side.present();
        if (S.current) S.current.frameMs = side.took;
        paintHold = propsRef.current.loading ? now + side.took : 0;
        // další obraz až v příštím snímku – jinak by stránka při převzetí tohohle čekala i na něj
        el.dataset.asyncFrames = String(side.frames);
      }
      // ── bez grafické karty: pohyb i změny hned z vláken, WebGL až po chvíli klidu a mimo ──
      if (cpuOn && S.current) {
        const s = S.current;
        const cam = s.camera;
        if (moved || dirty) {
          if (cam === s.orthoCam ? key.parent !== orthoCam : key.parent !== persp) cam.add(key);
          const first = !cpu.on;
          if (syncAsked < 0) syncAsked = asked;
          const synced = first || !moved || cpu.sending ? cpuSync() : false;
          if (synced === false && moved) cpu.restart();
          const changed = !!synced;
          const partial = synced === null; // velká sestava se porovnává ve více snímcích; do té doby platí předchozí podoba
          // stejný pohled i scéna (React jen překreslil okno): obraz platí
          const pose = poseOf(cam);
          if (!(partial && (first || cpu.sending)) && (changed || pose !== cpuPosed || paintNow || first)) {
            cpuPosed = pose;
            cpu.request(cpuPose, moving || interacting);
            glStale = true;
            glStaleAt = now;
          }
          if (!partial) paintNow = false;
          dirty = partial || syncAsked !== asked;
          if (!partial) syncAsked = -1;
          lastFrameAt = now;
          marks(s);
        } else if (presented) cpu.hide();
        else if (glStale && !moving && !interacting && !side!.pending && now - glStaleAt > 120) {
          // vyhladit – obraz z vláken má v klidu všechny podrobnosti. WebGL by ve starém Chrome trval vteřiny na všech jádrech a zdržel by
          // další otáčení, proto se dělá jen pro řez (šrafy čel rasterizér nemá) a po klidu tím delším, čím déle trval posledně
          const fine = cpu.refine();
          if (fine && !propsRef.current.section && !propsRef.current.loading) {
            glStale = false;
            drawn(s, performance.now());
          }
          const calm = glStale && fine && now - glStaleAt > Math.min(4000, Math.max(500, side!.took * 1.5));
          if (calm && !propsRef.current.loading && !batch.bakePending && !batch.busy && side!.begin()) {
            glStale = false;
            const t = performance.now();
            lightUp();
            renderer.render(scene, cam);
            side!.end();
            drawMs = performance.now() - t;
            drawn(s, t);
          }
        }
      } else if (cpu?.on) {
        cpu.hide();
        dirty = true;
      }
      const aside = !!side && !moving && !interacting && !paintNow && asmGroup.children.length >= 2 * ASYNC_PARTS; // díl = plochy + hrany, i vybraný (kreslí se mimo dávky)
      if (!cpuOn && !batch.busy && (moved || dirty) && !(aside && (presented || side!.pending || now < paintHold))) {
        lastFrameAt = now;
        const s = S.current;
        if (s) {
          if (s.camera === s.orthoCam && key.parent !== orthoCam) orthoCam.add(key);
          if (s.camera === s.persp && key.parent !== persp) persp.add(key);
          const tRender = performance.now();
          side?.cancel(); // rozdělaný obraz je starší než tenhle
          if (model.children.length || s.asmGroup.children.length) lightUp();
          const waiting = aside && side!.begin();
          renderer.render(scene, s.camera);
          paintNow = false;
          drawnAt = performance.now();
          drawMs = drawnAt - tRender;
          if (waiting) drawnAt = 0; // stránka nečeká, není co měřit
          noteFrame(drawMs, renderer.info.render, s.asmGroup.children.length, renderer.getPixelRatio(), moving && tuner.level > 0, s.batch.drawn);
          if (loupeAt) drawLoupe(s.camera, loupeAt);
          if (waiting) side!.end();
          drawn(s, tRender);
          if (s.onPaint) requestAnimationFrame(() => setTimeout(() => s.onPaint?.()));
          marks(s);
        }
        dirty = false;
      }
      // obraz v okně odpovídá scéně a pohled stojí (e2e: kdy je co porovnávat)
      const settled = dirty || moving || moved || interacting || side?.pending || S.current?.job.busy || batch.bakePending || (cpuOn && (glStale || !cpu!.idle)) ? "" : "1";
      if (el.dataset.settled !== settled) el.dataset.settled = settled;
      const loading = propsRef.current.loading ? "1" : "";
      if (el.dataset.loading !== loading) el.dataset.loading = loading; // díly sestavy ještě přibývají (měření otevření v e2e)
    };
    // nápověda u kurzoru se vyhne popiskům naměřených hodnot (majitel: hodnota musí být vidět)
    let tipAt = { x: 0, y: 0 };
    const putTip = () => {
      const t = tipRef.current;
      if (!t || t.style.display === "none") return;
      const o = el.getBoundingClientRect();
      const keep = [...(labelsRef.current?.children ?? [])].map((c) => c.getBoundingClientRect()).filter((r) => r.width).concat([...document.querySelectorAll("[data-viewcube], [data-visbar], [data-okno-pevne], [data-okno-panel], [data-command-window]")].map((c) => c.getBoundingClientRect()).filter((r) => r.width)).map((r) => ({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }));
      const p = tipSpot(tipAt, { w: t.offsetWidth, h: t.offsetHeight }, { w: el.clientWidth, h: el.clientHeight }, keep);
      t.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    };
    const syncLabels = (cam: THREE.Camera) => {
      const box = labelsRef.current;
      const labels = propsRef.current.measure?.labels ?? [];
      if (!box) return;
      const { w, h } = size;
      labels.forEach((l, i) => {
        const d = box.children[i] as HTMLElement | undefined;
        if (!d) return;
        v3.set(...l.pos).project(cam);
        const hidden = v3.z > 1 || v3.z < -1;
        d.style.display = hidden ? "none" : "block";
        d.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -50%)`;
      });
      if (labels.length) putTip();
      // popisek úsečky vůle (vlna 22, bod 6) uprostřed mezi nejbližšími body
      const gp = propsRef.current.gap;
      const gd = gapLabelRef.current;
      if (gp && gd) {
        v3.set((gp.p1[0] + gp.p2[0]) / 2, (gp.p1[1] + gp.p2[1]) / 2, (gp.p1[2] + gp.p2[2]) / 2).project(cam);
        gd.style.display = v3.z > 1 || v3.z < -1 ? "none" : "block";
        gd.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -140%)`;
      }
    };
    const syncCube = (cam: THREE.Camera) => {
      cam.updateMatrixWorld();
      m4.copy(cam.matrixWorldInverse);
      const e = m4.elements;
      cubeRef.current?.sync(e);
      const t = triadRef.current;
      if (t) {
        const axesDef: [number, number][] = [
          [e[0], e[1]],
          [e[4], e[5]],
          [e[8], e[9]],
        ];
        axesDef.forEach(([x, y], i) => {
          const line = t.querySelector<SVGLineElement>(`[data-ax="${i}"]`);
          const lab = t.querySelector<SVGTextElement>(`[data-lab="${i}"]`);
          line?.setAttribute("x2", String(36 + x * 26));
          line?.setAttribute("y2", String(36 - y * 26));
          lab?.setAttribute("x", String(36 + x * 32));
          lab?.setAttribute("y", String(39 - y * 32));
        });
      }
    };
    loop();
    controls.addEventListener("change", render);
    tc.addEventListener("change", render);

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      // celý díl zůstane celý i v nižším obraze nad otevřeným oknem
      const whole = (w < 640 || h < 440) && !!S.current && wholeSeen(S.current.camera, seenBox.current);
      // telefon: spodní list a pás mění výšku obrazu – model si drží velikost podle užší strany, jinak by po zavření listu přerostl přes okraje
      const keep = w < 640 && size.w > 0 && size.h > 0 && S.current ? h / Math.min(w, h) / (size.h / Math.min(size.w, size.h)) : 1;
      if (keep !== 1) {
        const { target } = controls;
        for (const c of [persp, orthoCam]) c.position.sub(target).multiplyScalar(keep).add(target);
      }
      size.w = w;
      size.h = h;
      dpr = window.devicePixelRatio;
      renderer.setPixelRatio(Math.min(dpr, 2));
      renderer.setSize(w, h);
      paintNow = true;
      persp.aspect = w / h;
      persp.updateProjectionMatrix();
      updateOrthoFrustum();
      if (whole && S.current && !wholeSeen(S.current.camera, seenBox.current)) fitKeepDir();
      render();
    };

    const clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
    tuner.light = !!propsRef.current.lightMotion;
    S.current = {
      onPaint: null,
      lightUp,
      cpuOnly: () => !!cpu?.on,
      cpuShot: () => (cpu?.on && !glStale && !dirty && !propsRef.current.section && S.current && poseOf(S.current.camera) === cpuPosed ? cpu.shot() : null),
      cpuOn: () => !!cpu?.on,
      renderer, scene, persp, orthoCam, camera: persp, key, controls, inertia, frameMs: 0, tc, proxy, gizmoStart: new THREE.Matrix4(), dragStarts: new Map(), model, overlay, hilite, sketchGroup, asmGroup,
      asmGeo: new Map(), grid, hoverFace: -1, hoverEdge: -1, hoverItem: null, snapCands: [], snapGroup, radius: 100, center: new THREE.Vector3(), clip, render,
      batch, oldMats: [], movingAt: 0, pick: new PickIndex<AsmView>(), tuner, sharedMats: [],
      job: new SliceJob(), geoNext: new Map(), lit: new Set(),
    };
    resize();
    // když velké sestavy kreslí procesor, není na co WebGL zahřívat
    const warm = cpu ? 0 : setTimeout(() => void batch.warmup(renderer, persp, scene, () => S.current?.camera ?? null).catch((bug0) => quiet(bug0, "viewport.warm", undefined)), 800);
    const ro = new ResizeObserver(() => {
      resize();
      hintsTick.current(); // štítky entit po změně velikosti 3D okna (otevření formuláře, panelů)
    });
    ro.observe(el);
    buildGrid(100);
    applyMouse();

    // ---------- gizmo: tažení ----------
    tc.addEventListener("dragging-changed", (ev) => {
      const s = S.current!;
      const dragging = (ev as unknown as { value: boolean }).value;
      controls.enabled = !dragging;
      if (dragging) {
        s.job.finish(); // táhnou se objekty platné scény, ne té, která se za chvíli vymění
        s.dragStarts.clear();
        proxy.updateMatrixWorld();
        s.gizmoStart.copy(proxy.matrixWorld);
        for (const o of movedObjects()) {
          s.dragStarts.set(o, o.matrix.clone());
          s.batch.solo(o, true, true); // tažená komponenta se kreslí zvlášť (její kopie v dávce se skryje)
        }
      } else {
        const delta = deltaMatrix();
        propsRef.current.onGizmo?.(delta.toArray(), true);
      }
    });
    tc.addEventListener("objectChange", () => {
      const s = S.current!;
      const delta = deltaMatrix();
      for (const [o, start] of s.dragStarts) {
        o.matrix.multiplyMatrices(delta, start);
        o.matrixWorldNeedsUpdate = true;
      }
      propsRef.current.onGizmo?.(delta.toArray(), false);
      s.render();
    });
    function deltaMatrix() {
      const s = S.current!;
      s.proxy.updateMatrixWorld();
      return new THREE.Matrix4().multiplyMatrices(s.proxy.matrixWorld, s.gizmoStart.clone().invert());
    }
    function movedObjects(): THREE.Object3D[] {
      const s = S.current!;
      const g = propsRef.current.gizmo;
      if (!g) return [];
      if (g.targets.includes("__body__")) return [s.model, s.hilite];
      const set = new Set(g.targets);
      return s.asmGroup.children.filter((o) => set.has(o.userData.id) || set.has(o.userData.topId));
    }

    // ---------- výběr ----------
    const ray = new THREE.Raycaster();
    ray.layers.enableAll(); // i komponenty zastoupené dávkou (vrstva PROXY_LAYER) – asm-batch.ts
    const ndc = new THREE.Vector2();
    let downAt: [number, number, number] | null = null;
    const setRay = (e: PointerEvent | MouseEvent) => {
      const s = S.current!;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, s.camera);
      ray.params.Line = { threshold: (s.radius / 140) * (s.camera === s.orthoCam ? 1 / s.orthoCam.zoom : 1) };
    };
    const clipOk = (p: THREE.Vector3) => !propsRef.current.section || S.current!.clip.distanceToPoint(p) >= -1e-6;
    const isAsm = () => !!propsRef.current.assembly?.length;
    /** díly u kurzoru (velká sestava: předvýběr podle obalových koulí); `px` = okolí v pixelech, `pad` = v mm */
    const nearComps = (px = 0, pad = 0) => {
      const s = S.current!;
      const persp = s.camera !== s.orthoCam;
      s.camera.updateMatrixWorld();
      return s.pick.near(ray.ray, persp, (Math.abs(s.camera.projectionMatrix.elements[5]) * (el.clientHeight || 600)) / 2, px, pad);
    };
    const meshTargets = (): THREE.Mesh[] => {
      const s = S.current!;
      if (isAsm() && s.pick.byId.size) return nearComps().map((o) => o.mesh).filter((o) => o.visible);
      if (isAsm()) return s.asmGroup.children.filter((o) => (o as THREE.Mesh).isMesh && o.visible && !isCapObject(o)) as THREE.Mesh[];
      return s.mesh && !propsRef.current.bodyHidden ? [s.mesh] : [];
    };
    /** neprůhledná čela řezu sestavy: nevybírají se, jen zakrývají to, co je za nimi (vlna 22) */
    const capTargets = (): THREE.Mesh[] => {
      const s = S.current!;
      if (!isAsm() || !propsRef.current.section) return [];
      return s.asmGroup.children.filter((o) => isCapObject(o) && !o.userData.capOutline && !isCapStencil(o) && o.visible && !((o as THREE.Mesh).material as THREE.Material).transparent) as THREE.Mesh[];
    };
    const edgeTargets = (): THREE.LineSegments[] => {
      const s = S.current!;
      if (isAsm() && s.pick.byId.size) return nearComps(2, ray.params.Line?.threshold ?? 0).map((o) => o.edges).filter((o) => o.visible);
      if (isAsm()) return s.asmGroup.children.filter((o) => (o as THREE.LineSegments).isLineSegments && o.visible && !isCapObject(o)) as THREE.LineSegments[];
      return s.edges && !propsRef.current.bodyHidden ? [s.edges] : [];
    };
    /** nejbližší zásah tělesa NEBO čela řezu; u čela je vzdálenost = rovina řezu (čelo leží v ní, ne na zadní stěně) */
    const hitAny = (e: PointerEvent | MouseEvent): THREE.Intersection | null => {
      setRay(e);
      const caps = capTargets();
      const h = ray.intersectObjects(caps.length ? [...meshTargets(), ...caps] : meshTargets(), false).find((x) => clipOk(x.point)) ?? null;
      if (!h || !isCapObject(h.object)) return h;
      const d = ray.ray.distanceToPlane(S.current!.clip);
      return { ...h, distance: d !== null && d < h.distance ? d : h.distance };
    };
    const hitMesh = (e: PointerEvent | MouseEvent) => {
      const h = hitAny(e);
      return h && !isCapObject(h.object) ? h : null;
    };
    const ids = (o: THREE.Object3D) => (isAsm() ? { compId: o.userData.id as string, topId: o.userData.topId as string } : {});
    const toScreen = (p: THREE.Vector3) => {
      const s = S.current!;
      const rect = renderer.domElement.getBoundingClientRect();
      const q = p.clone().project(s.camera);
      return [((q.x + 1) / 2) * rect.width + rect.left, ((1 - q.y) / 2) * rect.height + rect.top];
    };
    /** nejbližší topologický vrchol do 10 px, který není zakrytý */
    const pickVertex = (e: PointerEvent | MouseEvent, meshHit: THREE.Intersection | null): SelItem | null => {
      const s = S.current!;
      const camPos = s.camera.position;
      const maxD = meshHit ? meshHit.distance + s.radius * 0.02 : Infinity;
      let best: { d: number; item: SelItem } | null = null;
      const test = (verts: Float32Array | null | undefined, mtx: THREE.Matrix4 | null, extra: object) => {
        if (!verts) return;
        const v = new THREE.Vector3();
        for (let i = 0; i < verts.length / 3; i++) {
          v.set(verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]);
          if (mtx) v.applyMatrix4(mtx);
          if (!clipOk(v)) continue;
          if (v.distanceTo(camPos) > maxD && s.camera === s.persp) continue;
          const [sx, sy] = toScreen(v);
          const d = Math.hypot(sx - e.clientX, sy - e.clientY);
          if (d < 10 && (!best || d < best.d)) best = { d, item: { kind: "vertex", index: i, point: [v.x, v.y, v.z], ...extra } as SelItem };
        }
      };
      if (isAsm()) {
        for (const o of nearComps(12)) if (o.mesh.visible) test(o.view.vertices, o.mesh.matrix, ids(o.mesh));
      } else test(propsRef.current.vertices, null, {});
      return (best as { d: number; item: SelItem } | null)?.item ?? null;
    };
    /** lomená čára hrany ve světových souřadnicích (úseky hrany jdou v bufferu za sebou) */
    const edgePoints = (obj: THREE.LineSegments, idx: number): THREE.Vector3[] => {
      const edgeOf = obj.geometry.userData.edgeOf as Int32Array | undefined;
      const pos = obj.geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
      if (!edgeOf || !pos) return [];
      const pts: THREE.Vector3[] = [];
      for (let seg = 0; seg < edgeOf.length; seg++) {
        if (edgeOf[seg] !== idx) continue;
        if (!pts.length) pts.push(new THREE.Vector3().fromBufferAttribute(pos, seg * 2));
        pts.push(new THREE.Vector3().fromBufferAttribute(pos, seg * 2 + 1));
      }
      obj.updateMatrixWorld();
      return pts.map((p) => p.applyMatrix4(obj.matrixWorld));
    };
    /** střed kružnice třemi body (nebo null, nejsou-li body na kružnici) */
    const circleOf = (pts: THREE.Vector3[]): { c: THREE.Vector3; r: number } | null => {
      if (pts.length < 4) return null;
      const A = pts[0];
      const B = pts[Math.floor(pts.length / 3)];
      const C = pts[Math.floor((2 * pts.length) / 3)];
      const a = A.clone().sub(C);
      const b = B.clone().sub(C);
      const axb = a.clone().cross(b);
      const den = 2 * axb.lengthSq();
      if (den < 1e-12) return null;
      const num = b.clone().multiplyScalar(a.lengthSq()).sub(a.clone().multiplyScalar(b.lengthSq())).cross(axb);
      const c = C.clone().add(num.divideScalar(den));
      const r = c.distanceTo(A);
      if (!(r > 1e-6)) return null;
      const tol = r * 0.02 + 1e-6;
      return pts.every((p) => Math.abs(p.distanceTo(c) - r) <= tol) ? { c, r } : null;
    };
    /** body k uchopení na hraně: začátek, konec, střed délky, střed kružnice/oblouku */
    const snapCandidates = (obj: THREE.LineSegments, idx: number, extra: object): SnapCand[] => {
      const pts = edgePoints(obj, idx);
      if (pts.length < 2) return [];
      const mk = (at: "start" | "end" | "mid" | "center", p: THREE.Vector3): SnapCand => ({ item: { kind: "edge", index: idx, at, point: [p.x, p.y, p.z], ...extra } as SelItem, p });
      const out: SnapCand[] = [];
      const a = pts[0];
      const b = pts[pts.length - 1];
      const closed = a.distanceTo(b) < 1e-6;
      if (!closed) out.push(mk("start", a), mk("end", b));
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
      const half = cum[cum.length - 1] / 2;
      for (let i = 1; i < pts.length; i++) {
        if (cum[i] >= half) {
          const t = cum[i] - cum[i - 1] > 1e-9 ? (half - cum[i - 1]) / (cum[i] - cum[i - 1]) : 0;
          out.push(mk("mid", pts[i - 1].clone().lerp(pts[i], t)));
          break;
        }
      }
      const circ = circleOf(pts);
      if (circ) out.push(mk("center", circ.c));
      return out;
    };
    const drawSnaps = () => {
      const s = S.current!;
      for (const o of [...s.snapGroup.children]) {
        s.snapGroup.remove(o);
        (o as THREE.Mesh).geometry?.dispose();
        ((o as THREE.Mesh).material as THREE.Material | undefined)?.dispose?.();
      }
      if (propsRef.current.snapPoints) {
        const active = s.hoverItem && s.hoverItem.kind === "edge" && s.hoverItem.at ? s.hoverItem : null;
        for (const c of s.snapCands) {
          const isActive = !!active && sameSel(active, c.item);
          const at = (c.item as { at?: string }).at;
          const geo = at === "center" ? new THREE.OctahedronGeometry(s.radius / (isActive ? 70 : 110)) : new THREE.SphereGeometry(s.radius / (isActive ? 90 : 150), 12, 8);
          const dot = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: isActive ? 0xe03930 : 0x0284c7, depthTest: false, transparent: true, opacity: isActive ? 1 : 0.85 }));
          dot.position.copy(c.p);
          dot.renderOrder = 9;
          s.snapGroup.add(dot);
        }
      }
      s.render();
    };
    /** nejbližší kandidát uchopení do 12 px od kurzoru */
    const pickSnap = (e: PointerEvent | MouseEvent): SelItem | null => {
      const s = S.current!;
      if (!propsRef.current.snapPoints || !s.snapCands.length) return null;
      let best: { d: number; item: SelItem } | null = null;
      for (const c of s.snapCands) {
        if (!clipOk(c.p)) continue;
        const [sx, sy] = toScreen(c.p);
        const d = Math.hypot(sx - e.clientX, sy - e.clientY);
        if (d < 12 && (!best || d < best.d)) best = { d, item: c.item };
      }
      return best?.item ?? null;
    };
    const pickEdge = (e: PointerEvent | MouseEvent, meshHit: THREE.Intersection | null): SelItem | null => {
      const s = S.current!;
      setRay(e);
      const tol = s.radius * 0.01;
      const hit = ray.intersectObjects(edgeTargets(), false).find((h) => clipOk(h.point) && (!meshHit || h.distance <= meshHit.distance + tol));
      if (!hit || hit.index == null) return null;
      const edgeOf = (hit.object as THREE.LineSegments).geometry.userData.edgeOf as Int32Array | undefined;
      const idx = edgeOf?.[Math.floor(hit.index / 2)] ?? -1;
      if (idx < 0) return null;
      const extra = ids(hit.object);
      if (propsRef.current.snapPoints) {
        const cur = s.snapCands[0]?.item;
        if (!cur || cur.kind !== "edge" || cur.index !== idx || (cur.compId ?? "") !== ((extra as { compId?: string }).compId ?? "")) s.snapCands = snapCandidates(hit.object as THREE.LineSegments, idx, extra);
      }
      return { kind: "edge", index: idx, point: [hit.point.x, hit.point.y, hit.point.z], ...extra };
    };
    /** výběr podle filtru */
    const pickSel = (e: PointerEvent | MouseEvent, filterOverride?: SelFilter): SelItem | null => {
      const filter = filterOverride ?? propsRef.current.selFilter ?? "all";
      if (filter === "all" || filter === "vertex" || filter === "edge") {
        const snap = pickSnap(e);
        if (snap) return snap;
      }
      // čelo řezu (vlna 22) se nevybírá, ale zakrývá hrany a vrcholy za sebou (mez hloubky = rovina řezu)
      const hc = hitAny(e);
      const h = hc && !isCapObject(hc.object) ? hc : null;
      const pt = h ? ([h.point.x, h.point.y, h.point.z] as Vec3) : undefined;
      const faceIdx = h && h.faceIndex != null ? ((h.object as THREE.Mesh).geometry.userData.faceOf as Int32Array | undefined)?.[h.faceIndex] ?? -1 : -1;
      switch (filter) {
        case "vertex":
          return pickVertex(e, hc);
        case "edge":
          return pickEdge(e, hc);
        case "face":
          return h && faceIdx >= 0 ? { kind: "face", index: faceIdx, point: pt, ...ids(h.object) } : null;
        case "body":
          return h ? { kind: "body", point: pt, ...ids(h.object) } : null;
        case "component":
          return h && isAsm() ? { kind: "component", compId: h.object.userData.id, topId: h.object.userData.topId, point: pt } : h ? { kind: "body", point: pt } : null;
        case "subasm":
          return h && isAsm() ? { kind: "component", compId: h.object.userData.topId ?? h.object.userData.id, topId: h.object.userData.topId, point: pt } : h ? { kind: "body", point: pt } : null;
        case "feature":
          // plocha pod kurzorem – který prvek ji vytvořil, dohledá aplikace (cad.faceOwner); v sestavě jako Těleso
          return h && faceIdx >= 0 && !isAsm() ? { kind: "face", index: faceIdx, point: pt, ...ids(h.object) } : h ? { kind: "body", point: pt, ...ids(h.object) } : null;
        default: {
          const v = pickVertex(e, hc);
          if (v) return v;
          const ed = pickEdge(e, hc);
          if (ed) return ed;
          // A5 (w24r4): referenční síť nemá plochy – klik = bod na síti (měření)
          if (h && faceIdx === REF_FACE) return { kind: "body", point: refMeshPoint(h), ...ids(h.object) };
          return h && faceIdx >= 0 ? { kind: "face", index: faceIdx, point: pt, ...ids(h.object) } : null;
        }
      }
    };
    probePick.current = (x, y, f) => pickSel({ clientX: x, clientY: y } as MouseEvent, f);

    // ---------- U2 (vlna 24, kolo 4, K11): kandidáti pod kurzorem, popisek, Tab / Alt+kolečko, lupa ----------
    const edgeObjOf = (it: SelItem): THREE.LineSegments | undefined => {
      const s = S.current!;
      if (!isAsm()) return s.edges;
      return s.asmGroup.children.find((o) => (o as THREE.LineSegments).isLineSegments && !isCapObject(o) && o.userData.id === (it as { compId?: string }).compId) as THREE.LineSegments | undefined;
    };
    const fmtN = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
    /** popis entity pro člověka: „Hrana E5 · kružnice Ø10“, „Plocha F3 · zakrytá · Deska“ */
    const describe = (it: SelItem, front: boolean): string => {
      const cid = (it as { compId?: string }).compId;
      const cname = cid ? (propsRef.current.compName?.(cid) ?? cid) : "";
      const suffix = (it.kind === "face" || it.kind === "edge" || it.kind === "vertex") && cname ? ` · ${cname}` : "";
      const hidden = front ? "" : tr(" · zakrytá");
      switch (it.kind) {
        case "vertex":
          return tr("Vrchol V{0}", it.index + 1) + suffix;
        case "edge": {
          const base = tr("Hrana E{0}", it.index + 1);
          if (it.at) return `${base} · ${tr(SNAP_LABEL[it.at])}${suffix}`;
          const obj = edgeObjOf(it);
          const pts = obj ? edgePoints(obj, it.index) : [];
          const circ = circleOf(pts);
          let len = 0;
          for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
          const shape = circ ? (pts[0].distanceTo(pts[pts.length - 1]) < 1e-6 ? tr("kružnice Ø{0}", fmtN(circ.r * 2)) : tr("oblouk R{0}", fmtN(circ.r))) : pts.length === 2 ? tr("úsečka {0} mm", fmtN(len)) : pts.length ? tr("křivka {0} mm", fmtN(len)) : "";
          return `${base}${shape ? " · " + shape : ""}${hidden}${suffix}`;
        }
        case "face":
          return tr("Plocha F{0}", it.index + 1) + hidden + suffix;
        case "body":
          return tr("Těleso") + (cname ? ` · ${cname}` : "") + hidden;
        case "component":
          return tr("Komponenta {0}", cname || it.compId) + hidden;
        default:
          return "";
      }
    };
    const mkCand = (item: SelItem, front: boolean): PickCand => ({ item, front, desc: describe(item, front) });
    /** všechny vrcholy do 10 px (nezakryté), nejbližší první */
    const verticesNear = (e: PointerEvent | MouseEvent, meshHit: THREE.Intersection | null): SelItem[] => {
      const s = S.current!;
      const camPos = s.camera.position;
      const maxD = meshHit ? meshHit.distance + s.radius * 0.02 : Infinity;
      const out: { d: number; item: SelItem }[] = [];
      const test = (verts: Float32Array | null | undefined, mtx: THREE.Matrix4 | null, extra: object) => {
        if (!verts) return;
        const v = new THREE.Vector3();
        for (let i = 0; i < verts.length / 3; i++) {
          v.set(verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]);
          if (mtx) v.applyMatrix4(mtx);
          if (!clipOk(v)) continue;
          if (v.distanceTo(camPos) > maxD && s.camera === s.persp) continue;
          const [sx, sy] = toScreen(v);
          const d = Math.hypot(sx - e.clientX, sy - e.clientY);
          if (d < 10) out.push({ d, item: { kind: "vertex", index: i, point: [v.x, v.y, v.z], ...extra } as SelItem });
        }
      };
      if (isAsm()) {
        for (const o of meshTargets()) test(propsRef.current.assembly?.find((a) => a.id === o.userData.id)?.vertices, o.matrix, ids(o));
      } else test(propsRef.current.vertices, null, {});
      return out.sort((a, b) => a.d - b.d).map((x) => x.item);
    };
    /** všechny viditelné hrany v toleranci paprsku (různé hrany, nejbližší první) */
    const edgesNear = (e: PointerEvent | MouseEvent, meshHit: THREE.Intersection | null): SelItem[] => {
      const s = S.current!;
      setRay(e);
      const tol = s.radius * 0.01;
      const out: SelItem[] = [];
      const seen = new Set<string>();
      for (const h of ray.intersectObjects(edgeTargets(), false)) {
        if (!clipOk(h.point) || (meshHit && h.distance > meshHit.distance + tol) || h.index == null) continue;
        const idx = ((h.object as THREE.LineSegments).geometry.userData.edgeOf as Int32Array | undefined)?.[Math.floor(h.index / 2)] ?? -1;
        const extra = ids(h.object);
        const k = `${(extra as { compId?: string }).compId ?? ""}:${idx}`;
        if (idx < 0 || seen.has(k)) continue;
        seen.add(k);
        out.push({ kind: "edge", index: idx, point: [h.point.x, h.point.y, h.point.z], ...extra });
      }
      return out;
    };
    /** průsečíky paprsku i s odvrácenými plochami (zakrytá plocha za přední je z kamery odvrácená – FrontSide by ji vynechal) */
    const intersectBothSides = (objs: THREE.Mesh[]): THREE.Intersection[] => {
      const saved: [THREE.Material, THREE.Side][] = [];
      for (const o of objs) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) saved.push([m, m.side]);
      for (const [m] of saved) m.side = THREE.DoubleSide;
      try {
        return ray.intersectObjects(objs, false);
      } finally {
        for (const [m, side] of saved) m.side = side;
      }
    };
    /** kandidáti pod kurzorem podle filtru: výchozí (stejný jako klik) první, pak vrcholy, hrany a plochy / tělesa podél paprsku */
    const candidatesAt = (e: PointerEvent | MouseEvent, filterOverride?: SelFilter): PickCand[] => {
      const s = S.current!;
      const filter = filterOverride ?? propsRef.current.selFilter ?? "all";
      const first = pickSel(e, filterOverride);
      const hc = hitAny(e);
      const frontD = hc ? hc.distance : Infinity;
      const rest: PickCand[] = [];
      if (filter === "all" || filter === "vertex") for (const v of verticesNear(e, hc)) rest.push(mkCand(v, true));
      if (filter === "all" || filter === "edge") for (const ed of edgesNear(e, hc)) rest.push(mkCand(ed, true));
      if (filter !== "vertex" && filter !== "edge") {
        setRay(e);
        const tolD = Math.max(1e-6, s.radius * 1e-3);
        for (const h of intersectBothSides(meshTargets())) {
          if (!clipOk(h.point)) continue;
          const pt: Vec3 = [h.point.x, h.point.y, h.point.z];
          const vis = h.distance <= frontD + tolD;
          const fi = h.faceIndex != null ? (((h.object as THREE.Mesh).geometry.userData.faceOf as Int32Array | undefined)?.[h.faceIndex] ?? -1) : -1;
          const x = ids(h.object);
          const asm = isAsm();
          const it: SelItem | null =
            filter === "all" || filter === "face" || (filter === "feature" && !asm)
              ? fi >= 0
                ? { kind: "face", index: fi, point: pt, ...x }
                : null
              : filter === "component" && asm
                ? { kind: "component", compId: h.object.userData.id, topId: h.object.userData.topId, point: pt }
                : filter === "subasm" && asm
                  ? { kind: "component", compId: h.object.userData.topId ?? h.object.userData.id, topId: h.object.userData.topId, point: pt }
                  : { kind: "body", point: pt, ...x };
          if (it) rest.push(mkCand(it, vis));
        }
      }
      return mergeCands(first ? mkCand(first, true) : null, rest);
    };
    /** kandidáti ve starém režimu výběru hran / ploch formuláře (Zaoblení, Skořepina…) – jen hrany, nebo jen plochy dílu */
    const legacyCands = (e: PointerEvent | MouseEvent): PickCand[] => {
      const want = propsRef.current.pickMode === "edges" ? "edge" : "face";
      const { face, edge, point } = legacyPick(e as PointerEvent);
      const first: SelItem | null = want === "edge" ? (edge >= 0 ? { kind: "edge", index: edge } : null) : face >= 0 ? { kind: "face", index: face, point } : null;
      return mergeCands(first ? mkCand(first, true) : null, candidatesAt(e, want).filter((c) => c.item.kind === want && !(c.item as { compId?: string }).compId && !(c.item as { at?: string }).at));
    };
    const cyc = new CandCycle();
    /** místo, kde se přepnulo Tabem – připnutý kandidát platí, dokud se kurzor nevzdálí o víc než 6 px */
    let pinAt: [number, number] | null = null;
    let lastEv: { clientX: number; clientY: number } | null = null;
    let candTimer: ReturnType<typeof setTimeout> | null = null;
    let overCanvas = false;
    let lastTap: { x: number; y: number; t: number; key: string } | null = null;
    let tipHide: ReturnType<typeof setTimeout> | null = null;
    const LOUPE = 150;
    const LOUPE_ZOOM = 4;
    const loupePos = (x: number, y: number) => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const lx = x + 28 + LOUPE > w ? x - 28 - LOUPE : x + 28;
      const ly = y - 28 - LOUPE < 0 ? y + 28 : y - 28 - LOUPE;
      return { lx: Math.max(0, Math.min(w - LOUPE, lx)), ly: Math.max(0, Math.min(h - LOUPE, ly)) };
    };
    const localXY = (ev: { clientX: number; clientY: number }) => {
      const r = renderer.domElement.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    };
    const showTip = (ev: { clientX: number; clientY: number } | null, text: string, n: number) => {
      const t = tipRef.current;
      if (!t) return;
      if (!ev || !text) {
        t.style.display = "none";
        t.removeAttribute("data-pick-tip");
        return;
      }
      tipAt = localXY(ev);
      t.textContent = text;
      t.setAttribute("data-pick-tip", text);
      t.setAttribute("data-pick-count", String(n));
      t.style.display = "block";
      putTip();
    };
    const setLoupe = (ev: { clientX: number; clientY: number } | null) => {
      const f = loupeRef.current;
      loupeAt = ev ? localXY(ev) : null;
      if (f) {
        if (!loupeAt) {
          f.style.display = "none";
          f.removeAttribute("data-loupe");
        } else {
          const { lx, ly } = loupePos(loupeAt.x, loupeAt.y);
          f.style.display = "block";
          f.style.transform = `translate(${lx}px, ${ly}px)`;
          f.setAttribute("data-loupe", `${Math.round(loupeAt.x)},${Math.round(loupeAt.y)}`);
        }
      }
      render();
    };
    const tipText = (touch = false) => candTip(cyc.list, cyc.idx, touch);
    /** přepočet kandidátů po krátkém klidu kurzoru (výpočet všech kandidátů je dražší než výchozí výběr) */
    const refreshCands = () => {
      candTimer = null;
      const ev = lastEv;
      const p = propsRef.current;
      if (!ev || !overCanvas || p.pickMode === "none") return;
      const list = isLegacy() ? legacyCands(ev as MouseEvent) : candidatesAt(ev as MouseEvent, effFilter());
      cyc.update(list);
      showTip(ev, tipText(), list.length);
      setLoupe(isDense(list) ? ev : null);
    };
    const scheduleCands = () => {
      if (candTimer) clearTimeout(candTimer);
      candTimer = setTimeout(refreshCands, 90);
    };
    /** Tab / Shift+Tab / Alt+kolečko: další kandidát pod kurzorem (předzvýraznění + popisek) */
    const cycleCand = (dir: number): boolean => {
      if (!lastEv || !overCanvas) return false;
      if (candTimer) {
        clearTimeout(candTimer);
        refreshCands();
      }
      const c = cyc.step(dir);
      if (!c) return false;
      const s = S.current!;
      pinAt = [lastEv.clientX, lastEv.clientY];
      if (isLegacy()) {
        s.hoverFace = c.item.kind === "face" ? c.item.index : -1;
        s.hoverEdge = c.item.kind === "edge" ? c.item.index : -1;
        paint();
      } else {
        s.hoverItem = c.item;
        drawHilite();
        if (propsRef.current.snapPoints) drawSnaps();
      }
      showTip(lastEv, tipText(), cyc.list.length);
      render();
      return true;
    };
    /** připnutý kandidát (Tab) v místě události, jinak null */
    const pinnedAt = (e: { clientX: number; clientY: number }): SelItem | null => (cyc.pinned && pinAt && Math.hypot(e.clientX - pinAt[0], e.clientY - pinAt[1]) <= 6 ? cyc.pinned : null);
    const onKeyCycle = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || e.ctrlKey || e.metaKey || e.altKey || !overCanvas) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (cycleCand(e.shiftKey ? -1 : 1)) e.preventDefault();
    };
    const onWheelCycle = (e: WheelEvent) => {
      if (!e.altKey || !overCanvas || !e.deltaY) return;
      if (cycleCand(e.deltaY > 0 ? 1 : -1)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("keydown", onKeyCycle);
    el.addEventListener("wheel", onWheelCycle, { capture: true, passive: false });
    candCleanup.current = () => {
      window.removeEventListener("keydown", onKeyCycle);
      el.removeEventListener("wheel", onWheelCycle, { capture: true });
      if (candTimer) clearTimeout(candTimer);
      if (tipHide) clearTimeout(tipHide);
    };
    const legacyPick = (e: PointerEvent) => {
      const s = S.current!;
      setRay(e);
      const mode = propsRef.current.pickMode;
      let face = -1;
      let edge = -1;
      let point: [number, number, number] | undefined;
      if (mode === "edges" && s.edges) {
        const hit = ray.intersectObject(s.edges, false).find((h) => clipOk(h.point));
        if (hit && hit.index != null && s.partGeo) edge = s.partGeo.edgeOf[Math.floor(hit.index / 2)];
      }
      if ((mode === "faces" || mode === "face-plane") && s.mesh) {
        const hit = ray.intersectObject(s.mesh, false).find((h) => clipOk(h.point));
        if (hit && hit.faceIndex != null && s.partGeo) {
          face = s.partGeo.faceOf[hit.faceIndex];
          point = [hit.point.x, hit.point.y, hit.point.z];
        }
      }
      return { face, edge, point };
    };
    const isLegacy = () => ["edges", "faces", "face-plane"].includes(propsRef.current.pickMode);
    const effFilter = (): SelFilter | undefined => (propsRef.current.pickMode === "asmFace" ? "face" : undefined);
    const probeMap = (e: PointerEvent, on: boolean) => {
      if (!propsRef.current.onProbe) return;
      let h = on ? hitMesh(e) : null;
      // řez rychlostí (vrstva proudění) je před dílem i za ním – bere se bližší
      const cut = on && propsRef.current.overlay ? S.current!.scene.getObjectByName("flow-slice") : undefined;
      if (cut) {
        setRay(e);
        const c = ray.intersectObject(cut, false)[0];
        if (c && (!h || c.distance < h.distance)) h = c;
      }
      propsRef.current.onProbe(h ? [h.point.x, h.point.y, h.point.z] : null, e.clientX, e.clientY);
    };
    const onMove = (e: PointerEvent) => {
      const s = S.current!;
      if (propsRef.current.onCursor && !e.buttons) {
        const h = hitMesh(e);
        propsRef.current.onCursor(h ? [round3(h.point.x), round3(h.point.y), round3(h.point.z)] : null);
      }
      if (e.pointerType !== "touch" || e.buttons) probeMap(e, !e.buttons);
      if (e.buttons || s.tc.dragging) return;
      // nad barevnou mapou platí barvy stupnice a popisek s hodnotou – zvýraznění plochy by je přebarvilo
      if (propsRef.current.onProbe) return;
      // U2: kurzor nad 3D oknem – Tab / Alt+kolečko přepínají kandidáty; připnutý kandidát platí do 6 px od místa přepnutí
      overCanvas = true;
      lastEv = { clientX: e.clientX, clientY: e.clientY };
      if (pinAt && !pinnedAt(e)) {
        cyc.pinned = null;
        pinAt = null;
      }
      if (e.pointerType !== "touch" && propsRef.current.pickMode !== "none") {
        scheduleCands();
        if (loupeAt) setLoupe(e);
      }
      if (isLegacy()) {
        const pin = pinnedAt(e);
        const { face, edge } = pin ? { face: pin.kind === "face" ? pin.index : -1, edge: pin.kind === "edge" ? pin.index : -1 } : legacyPick(e);
        if (face !== s.hoverFace || edge !== s.hoverEdge) {
          s.hoverFace = face;
          s.hoverEdge = edge;
          renderer.domElement.style.cursor = face >= 0 || edge >= 0 ? "pointer" : "";
          paint();
        }
        return;
      }
      if (propsRef.current.pickMode === "none") return;
      if (performance.now() - s.movingAt < 120) return; // kamera se ještě pohybuje (doběh otáčení) – zvýraznění až po zastavení
      const it = pinnedAt(e) ?? pickSel(e, effFilter());
      const same = (!it && !s.hoverItem) || (it && s.hoverItem && sameSel(it, s.hoverItem));
      if (!same) {
        s.hoverItem = it;
        renderer.domElement.style.cursor = it ? "pointer" : "";
        drawHilite();
      }
      if (propsRef.current.snapPoints) drawSnaps();
      else if (s.snapGroup.children.length) {
        s.snapCands = [];
        drawSnaps();
      }
    };
    // ---------- výběr oknem / křížením: tažení levým tlačítkem, dotyk = dlouhý stisk a tažení (box-drag-3d.ts) ----------
    // dlouhý stisk prstem bez tažení = kontextová nabídka (pravé tlačítko) na dotykových zařízeních
    let boxScene: { sc: BoxSceneOf; key: string } | null = null;
    /** stav kamery a velikost plátna – scéna výběru oknem platí jen pro ně (změna pohledu během tažení = nová scéna) */
    const boxCamKey = () => {
      const s = S.current!;
      s.camera.updateMatrixWorld();
      return [...s.camera.matrixWorldInverse.elements, ...s.camera.projectionMatrix.elements, renderer.domElement.clientWidth, renderer.domElement.clientHeight].map((v) => v.toFixed(5)).join(",");
    };
    const boxSceneCur = (): BoxSceneOf => {
      const key = boxCamKey();
      if (!boxScene || boxScene.key !== key) boxScene = { sc: boxSceneNow(), key };
      return boxScene.sc;
    };
    const boxSceneNow = (): BoxSceneOf => {
      const s = S.current!;
      const p = propsRef.current;
      s.camera.updateMatrixWorld();
      const cam = { width: renderer.domElement.clientWidth, height: renderer.domElement.clientHeight, view: s.camera.matrixWorldInverse.elements, proj: s.camera.projectionMatrix.elements };
      const meshes = isAsm()
        ? meshTargets().flatMap((o) => {
            const av = p.assembly?.find((a) => a.id === o.userData.id);
            return av ? [{ mesh: av.mesh, points: av.vertices, matrix: o.matrix.elements, meta: { compId: av.id, topId: av.topId ?? av.id }, occluder: !av.dim && (av.opacity ?? 1) >= 1 }] : [];
          })
        : s.partGeo && meshTargets().length ? [{ mesh: s.partGeo.mesh, points: p.vertices, matrix: s.model.matrix.elements, meta: {} }] : [];
      const sc = buildBoxScene(cam, meshes, p.section ? { normal: [s.clip.normal.x, s.clip.normal.y, s.clip.normal.z], constant: s.clip.constant } : null, p.display);
      perfMark("ui.box.scene", sc.scene.ms, { meshes: meshes.length, triangles: sc.scene.totalTris });
      return sc;
    };
    const boxSpec = () => (propsRef.current.onPickMany ? boxSpecFor(propsRef.current.pickMode, effFilter() ?? propsRef.current.selFilter ?? "all", isAsm()) : null);
    const boxDrag = attachBoxDrag(el, () => renderer.domElement, {
      accept: (e) => {
        const s = S.current!;
        const lp = e.pointerType === "touch" && propsRef.current.pickMode !== "none";
        if (s.tc.object && gizmoAxisAt(s, e)) return { box: false, longPress: false }; // stisk na gizmu = jeho tažení
        if (!boxSpec()) return { box: false, longPress: lp };
        // volba „levé tlačítko otáčí“: okno jen z prázdného místa
        if (e.pointerType !== "touch" && propsRef.current.leftDrag === "orbit" && hitAny(e)) return { box: false, longPress: false }; // čelo řezu není prázdné místo
        return { box: true, longPress: lp };
      },
      preview: (r, crossing, mode) => {
        const spec = boxSpec();
        return spec ? boxPreviewText(queryBox(boxSceneCur(), r, crossing, spec), mode, propsRef.current.boxResolve, () => boxDrag.refresh()) : null;
      },
      finish: (r, crossing, mode) => {
        const spec = boxSpec();
        if (!spec) return;
        const t0 = performance.now();
        const items = queryBox(boxSceneCur(), r, crossing, spec);
        perfMark("ui.box.select", performance.now() - t0, { n: items.length, crossing: crossing ? 1 : 0 });
        propsRef.current.onPickMany?.(items, mode);
      },
      longPress: (e) => propsRef.current.onContext?.(e.clientX, e.clientY, pickSel(e, effFilter())),
      busy: (on) => {
        controls.enabled = !on;
        if (!on) boxScene = null;
      },
    });
    boxApi.current = (r, crossing) => {
      const p = propsRef.current;
      const spec = boxSpecFor(p.pickMode, effFilter() ?? p.selFilter ?? "all", isAsm());
      return spec ? queryBox(boxSceneNow(), r, crossing, spec) : null;
    };
    /** odložený výběr zpracovat před dalším pokynem (Delete hned po kliknutí) */
    const flushPick = () => S.current?.onPaint?.();
    window.addEventListener("keydown", flushPick, true);
    window.addEventListener("pointerdown", flushPick, true);
    const onDown = (e: PointerEvent) => {
      downAt = [e.clientX, e.clientY, e.button];
    };
    const onUp = (e: PointerEvent) => {
      const s = S.current!;
      if (boxDrag.consume(e)) {
        downAt = null; // konec výběru oknem nebo dlouhý stisk – není to klik
        return;
      }
      if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4 || e.button !== downAt[2] || s.tc.dragging) {
        downAt = null;
        return;
      }
      downAt = null;
      if (e.button === 2) {
        const it = pickSel(e, effFilter());
        propsRef.current.onContext?.(e.clientX, e.clientY, it);
        return;
      }
      if (e.button !== 0) return;
      if (e.pointerType === "touch" && propsRef.current.onProbe) {
        probeMap(e, true); // na dotyku ukáže hodnotu klepnutí; plochy se vybírají s vypnutou mapou
        return;
      }
      if (propsRef.current.onGhostPick) {
        const g = s.scene.getObjectByName("ghosts");
        if (g?.children.length) {
          setRay(e);
          const h = ray.intersectObjects(g.children, false).find((x) => clipOk(x.point));
          if (h) {
            const geo = (h.object as THREE.Mesh).geometry;
            const pos = geo.getAttribute("position");
            let best: { d: number; p: THREE.Vector3 } | null = null;
            for (const vi of h.face ? [h.face.a, h.face.b, h.face.c] : []) {
              const v = new THREE.Vector3().fromBufferAttribute(pos, vi).applyMatrix4(h.object.matrixWorld);
              const [sx, sy] = toScreen(v);
              const d = Math.hypot(sx - e.clientX, sy - e.clientY);
              if (d < 12 && (!best || d < best.d)) best = { d, p: v };
            }
            const p = best?.p ?? h.point;
            propsRef.current.onGhostPick([p.x, p.y, p.z], String(h.object.userData.ghost ?? ""));
            return;
          }
        }
      }
      // U2: na dotyku opakované klepnutí na stejné místo vybere dalšího kandidáta (popisek ukáže pořadí)
      const tapNext = (list: PickCand[]): PickCand | null => {
        if (e.pointerType !== "touch") return null;
        const now = performance.now();
        const again = !!lastTap && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) <= 12 && now - lastTap.t < 2500 && list.length > 1;
        // další za naposledy vybraným (podle entity, ne pořadí – po výběru se pořadí kandidátů může změnit)
        const prev = again ? list.findIndex((c) => selKey(c.item) === lastTap!.key) : -1;
        const idx = again ? (prev + 1) % list.length : 0;
        lastTap = list[idx] ? { x: e.clientX, y: e.clientY, t: now, key: selKey(list[idx].item) } : null;
        cyc.list = list;
        cyc.idx = idx;
        showTip(e, candTip(list, idx, true), list.length);
        if (tipHide) clearTimeout(tipHide);
        tipHide = setTimeout(() => showTip(null, "", 0), 2500);
        return again ? list[idx] : null;
      };
      if (isLegacy()) {
        const pin = pinnedAt(e);
        const tapped = e.pointerType === "touch" ? tapNext(legacyCands(e)) : null;
        const choice = tapped?.item ?? pin;
        const { face, edge, point } = choice ? { face: choice.kind === "face" ? choice.index : -1, edge: choice.kind === "edge" ? choice.index : -1, point: (choice as { point?: Vec3 }).point } : legacyPick(e);
        if (edge >= 0) propsRef.current.onPickEdge?.(edge);
        if (face >= 0) propsRef.current.onPickFace?.(face, point);
        return;
      }
      if (propsRef.current.pickMode === "none") return;
      const tapped = e.pointerType === "touch" ? tapNext(candidatesAt(e, effFilter())) : null;
      const it = tapped?.item ?? pinnedAt(e) ?? pickSel(e, effFilter());
      const add = tapped ? false : e.ctrlKey || e.shiftKey || e.metaKey;
      const pick = () => propsRef.current.onPick?.(it, add);
      const mode = propsRef.current.pickMode;
      if (add || (it && it.kind !== "component") || (mode !== "select" && mode !== "component") || asmGroup.children.length < 2 * EARLY_PARTS) return pick();
      // velká sestava: zvýraznění hned, teprve po jeho ukázání program překreslí strom, pás karet a panely (stovky ms)
      s.onPaint?.();
      s.clicked = it;
      drawHilite();
      const go = () => {
        clearTimeout(late);
        s.onPaint = null;
        pick();
        // program výběr nepřevzal (třeba ho nedovolí rozdělaný příkaz): zvýraznění nesmí zůstat viset
        setTimeout(() => {
          if (S.current !== s || s.clicked !== it) return;
          s.clicked = undefined;
          drawHilite();
        }, 1000);
      };
      const late = setTimeout(go, 200);
      s.onPaint = go;
    };
    const onCtx = (e: MouseEvent) => e.preventDefault();
    const onLeave = (e: PointerEvent) => {
      propsRef.current.onCursor?.(null);
      if (e.pointerType !== "touch") propsRef.current.onProbe?.(null, 0, 0);
      overCanvas = false;
      if (candTimer) clearTimeout(candTimer);
      candTimer = null;
      // dotyk: zvednutí prstu = opuštění okna – popisek klepnutí zmizí sám po 2,5 s (tipHide)
      if (e.pointerType !== "touch") showTip(null, "", 0);
      if (loupeAt) setLoupe(null);
      const s = S.current!;
      if (s.hoverItem) {
        s.hoverItem = null;
        drawHilite();
      }
    };
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointerleave", onLeave);
    renderer.domElement.addEventListener("contextmenu", onCtx);

    return () => {
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      ro.disconnect();
      controls.dispose();
      tc.dispose();
      boxDrag.dispose();
      boxApi.current = undefined;
      renderer.domElement.removeEventListener("pointermove", onMove);
      window.removeEventListener("keydown", flushPick, true);
      window.removeEventListener("pointerdown", flushPick, true);
      if (S.current) S.current.onPaint = null; // okno zaniká, výběr už nemá kdo převzít
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      renderer.domElement.removeEventListener("contextmenu", onCtx);
      candCleanup.current();
      scene.traverse((o) => {
        (o as THREE.Mesh).geometry?.dispose?.();
      });
      pmrem.dispose();
      clearTimeout(warm);
      S.current?.job.cancel();
      pickWarm.dispose();
      batch.dispose();
      side?.dispose();
      cpu?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      S.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function updateOrthoFrustum() {
    const s = S.current;
    if (!s) return;
    const el = host.current!;
    const aspect = el.clientWidth / Math.max(1, el.clientHeight);
    const dist = s.persp.position.distanceTo(s.controls.target);
    const h = 2 * dist * Math.tan((s.persp.fov * Math.PI) / 360);
    s.orthoCam.left = (-h * aspect) / 2;
    s.orthoCam.right = (h * aspect) / 2;
    s.orthoCam.top = h / 2;
    s.orthoCam.bottom = -h / 2;
    s.orthoCam.updateProjectionMatrix();
  }

  function applyMouse() {
    const s = S.current;
    if (!s) return;
    // schéma myši + volba „Levé tlačítko táhne“ (výběr oknem: levé tlačítko OrbitControls nepoužívá – box-pick-3d.ts)
    const b = mouseButtons(propsRef.current.mouse ?? "zw3d", propsRef.current.leftDrag);
    const NONE = -1 as unknown as THREE.MOUSE;
    const m = (a: DragAction) => (a === "orbit" ? THREE.MOUSE.ROTATE : a === "pan" ? THREE.MOUSE.PAN : NONE);
    s.controls.mouseButtons = { LEFT: m(b.left), MIDDLE: m(b.middle), RIGHT: m(b.right) };
  }
  useEffect(applyMouse, [props.mouse, props.leftDrag]);
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    s.controls.zoomToCursor = props.zoomToCursor !== false;
    s.controls.zoomSpeed = props.invertZoom ? -1 : 1; // OrbitControls: záporná rychlost obrátí směr přiblížení
  }, [props.zoomToCursor, props.invertZoom]);

  // perspektiva / pravoúhlé promítání
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    const wantOrtho = !!props.ortho;
    if (wantOrtho === (s.camera === s.orthoCam)) return;
    if (wantOrtho) {
      updateOrthoFrustum();
      s.orthoCam.position.copy(s.persp.position);
      s.orthoCam.quaternion.copy(s.persp.quaternion);
      s.orthoCam.zoom = 1;
      s.orthoCam.updateProjectionMatrix();
      s.camera = s.orthoCam;
    } else {
      const dist = s.persp.position.distanceTo(s.controls.target) / s.orthoCam.zoom;
      const dir = s.orthoCam.position.clone().sub(s.controls.target).normalize();
      s.persp.position.copy(s.controls.target).addScaledVector(dir, dist);
      s.camera = s.persp;
    }
    s.controls.object = s.camera;
    s.tc.camera = s.camera;
    s.controls.update();
    s.render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.ortho]);

  function buildGrid(radius: number) {
    const s = S.current;
    if (!s) return;
    const axes = s.grid.children.find((c) => c.type === "Group");
    s.grid.clear();
    if (axes) s.grid.add(axes);
    const step = niceStep(radius / 6);
    const size = step * 24;
    const minor = new THREE.GridHelper(size, 24 * 5, 0xb9c3cd, 0xc9d1d9);
    const major = new THREE.GridHelper(size, 24, 0x9aa6b2, 0x9aa6b2);
    for (const g of [minor, major]) {
      g.rotation.x = Math.PI / 2;
      (g.material as THREE.Material).transparent = true;
      (g.material as THREE.Material).opacity = g === minor ? 0.35 : 0.55;
      (g.material as THREE.Material).depthWrite = false;
      s.grid.add(g);
    }
  }

  /** materiály dílu: [základ, hover, výběr, …barvy ploch] */
  function materials(colors: string[]) {
    const p = propsRef.current;
    const display = p.display ?? "shadedEdges";
    const base = new THREE.Color(p.bodyColor ?? "#b9c2cc");
    const clipping = p.section && S.current ? [S.current.clip] : [];
    const opacity = p.bodyOpacity ?? 1;
    const mk = (c: THREE.Color, isBase = false) => {
      if (display === "hiddenLine") return new THREE.MeshBasicMaterial({ color: isBase ? new THREE.Color(0xffffff) : c, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: THREE.DoubleSide, clippingPlanes: clipping });
      const m = new THREE.MeshStandardMaterial({ color: c, metalness: 0.45, roughness: 0.42, envMapIntensity: 0.95, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, side: p.mesh?.open ? THREE.DoubleSide : THREE.FrontSide, clippingPlanes: clipping });
      if (display === "xray" || opacity < 1) {
        m.transparent = true;
        m.opacity = display === "xray" ? Math.min(0.28, opacity) : opacity;
        m.depthWrite = false;
        m.side = THREE.DoubleSide;
      }
      if (display === "wireframe") m.visible = false;
      return m;
    };
    return [mk(base, true), mk(HOVER), mk(SEL), ...colors.map((c) => mk(new THREE.Color(c)))];
  }

  /** skupiny materiálů dílu (výběr ve formuláři prvku, barvy ploch) a zvýraznění hran formuláře */
  function paint() {
    const s = S.current;
    if (!s?.mesh) return s?.render();
    const { selectedFaces, selectedEdges, pickMode, faceColors } = propsRef.current;
    const colorIdx = s.mesh.userData.colorIdx as Map<string, number> | undefined;
    const geo = s.mesh.geometry;
    const legacy = ["edges", "faces", "face-plane"].includes(pickMode);
    for (const g of geo.groups) {
      const fi = (g as THREE.GeometryGroup & { face: number }).face;
      const fc = faceColors?.[fi];
      const lh = getListHint();
      g.materialIndex = lh?.kind === "face" && lh.index === fi ? 1 : selectedFaces.includes(fi) ? 2 : legacy && fi === s.hoverFace && pickMode !== "edges" ? 1 : fc && colorIdx?.has(fc) ? colorIdx.get(fc)! : 0;
    }
    if (s.edgeHi) {
      s.model.remove(s.edgeHi);
      s.edgeHi.geometry.dispose();
      s.edgeHi = undefined;
    }
    const want = new Set(selectedEdges);
    if (legacy && s.hoverEdge >= 0) want.add(s.hoverEdge);
    // A6 / B07e: řádek seznamu hran / ploch pod kurzorem (list-hint.ts) – vlastní vrstva barvy „najeto“
    if (s.listHi) {
      s.model.remove(s.listHi);
      s.listHi.geometry.dispose();
      s.listHi = undefined;
    }
    const lh = getListHint();
    if (lh?.kind === "edge" && s.edges && s.partGeo) {
      const src = s.edges.geometry.getAttribute("position").array as Float32Array;
      const pts: number[] = [];
      for (let seg = 0; seg < s.partGeo.edgeOf.length; seg++) if (s.partGeo.edgeOf[seg] === lh.index) pts.push(...src.slice(seg * 6, seg * 6 + 6));
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      s.listHi = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf59e0b, depthTest: false, transparent: true }));
      s.listHi.renderOrder = 6;
      s.model.add(s.listHi);
    }
    if (want.size && s.edges && s.partGeo) {
      const src = s.edges.geometry.getAttribute("position").array as Float32Array;
      const pts: number[] = [];
      for (let seg = 0; seg < s.partGeo.edgeOf.length; seg++) if (want.has(s.partGeo.edgeOf[seg])) pts.push(...src.slice(seg * 6, seg * 6 + 6));
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      s.edgeHi = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: selectedEdges.length ? 0xe03930 : 0xf59e0b, depthTest: false, transparent: true }));
      s.edgeHi.renderOrder = 5;
      s.model.add(s.edgeHi);
    }
    s.render();
  }

  /** zvýraznění vybraných a najetých entit (překryvné vrstvy) */
  function drawHilite() {
    const s = S.current;
    if (!s || s.batch.busy) return; // rozdělaná výměna sestavy si zvýraznění obnoví na konci
    for (const o of [...s.hilite.children]) {
      s.hilite.remove(o);
      const mesh = o as THREE.Mesh;
      if (mesh.geometry && !mesh.userData.shared) mesh.geometry.dispose();
      (mesh.material as THREE.Material | undefined)?.dispose?.();
    }
    const chosen = s.clicked === undefined ? (propsRef.current.selection ?? []) : s.clicked ? [s.clicked] : [];
    const items: [SelItem, number][] = [...chosen.map((x) => [x, SEL_HEX] as [SelItem, number])];
    if (s.hoverItem && !chosen.some((x) => sameSel(x, s.hoverItem!))) items.push([s.hoverItem, HOVER_HEX]);
    const asm = !!propsRef.current.assembly?.length;
    const clipping = propsRef.current.section ? [s.clip] : [];
    // emise komponent / těles
    const emiss = new Map<string, number>();
    let bodyEm: number | null = null;
    for (const [it, col] of items) {
      if (it.kind === "component") emiss.set(it.compId, col);
      else if (it.kind === "body") {
        if (asm && it.compId) emiss.set(it.compId, col);
        else bodyEm = col;
      }
    }
    const emCol = (c: number) => (c === SEL_HEX ? 0x5a0d08 : 0x6a4500);
    if (asm) {
      // jen díly, kterých se zvýraznění týká teď nebo se týkalo naposledy (ne všech 30 000)
      const touch = new Set<THREE.Mesh>(s.lit);
      for (const id of emiss.keys()) {
        const o = s.pick.byId.get(id);
        if (o) touch.add(o.mesh);
        for (const x of s.pick.byTop.get(id) ?? []) touch.add(x.mesh);
      }
      s.lit.clear();
      for (const o of touch) {
        const mt = o.material as THREE.MeshStandardMaterial | undefined;
        if (!mt?.emissive) continue;
        if (o.userData.selected || emiss.has(o.userData.id) || emiss.has(o.userData.topId)) s.lit.add(o);
        const c = emiss.get(o.userData.id) ?? emiss.get(o.userData.topId);
        const lit = s.batch.glow(o, c === SEL_HEX || (c == null && o.userData.selected) ? 1 : c != null ? 2 : 0);
        if (lit !== null) {
          if (lit) s.render();
          continue;
        }
        if (o.userData.sharedMat) {
          // zástupný objekt dávky má materiál společný s ostatními – zvýrazněný dostane vlastní, po zhasnutí zpět společný
          const own = mt !== o.userData.sharedMat;
          if (c == null && !own && !o.layers.isEnabled(0)) continue; // beze změny (naprostá většina)
          if (c == null) {
            if (own) {
              s.oldMats.push(mt);
              (o as THREE.Mesh).material = o.userData.sharedMat as THREE.Material;
            }
          } else {
            const m2 = own ? mt : ((o.userData.sharedMat as THREE.MeshStandardMaterial).clone() as THREE.MeshStandardMaterial);
            m2.emissive.set(emCol(c));
            (o as THREE.Mesh).material = m2;
          }
          if (s.batch.solo(o, c != null)) s.render();
          continue;
        }
        mt.emissive.set(c != null ? emCol(c) : o.userData.selected ? 0x5a0d08 : 0x000000);
        // zvýrazněná komponenta se kreslí zvlášť (vlastní vyzáření), ostatní v dávce
        if (s.batch.solo(o, c != null || !!o.userData.selected)) s.render();
      }
    } else if (s.mesh) {
      for (const mt of s.mesh.material as THREE.Material[]) (mt as THREE.MeshStandardMaterial).emissive?.set(bodyEm != null ? emCol(bodyEm) : 0x000000);
    }
    // plochy, hrany, body
    const findObj = (compId?: string) => {
      if (!asm) return s.mesh ? { mesh: s.mesh, edges: s.edges ?? null, gi: s.partGeo ?? null, mtx: null as THREE.Matrix4 | null } : null;
      const m = compId ? s.pick.byId.get(compId)?.mesh : undefined;
      if (!m) return null;
      const gi = s.asmGeo.get(m.userData.key as string) ?? null;
      return { mesh: m, edges: null, gi, mtx: m.matrix };
    };
    // plochy a hrany po skupinách (síť + barva): jeden průchod sítí na skupinu – i stovky entit z výběru oknem
    const groups = new Map<string, { compId?: string; col: number; faces: Set<number>; edges: Set<number> }>();
    for (const [it, col] of items) {
      if (it.kind !== "face" && it.kind !== "edge") continue;
      const k = `${it.compId ?? ""}|${col}`;
      let g = groups.get(k);
      if (!g) groups.set(k, (g = { compId: it.compId, col, faces: new Set(), edges: new Set() }));
      (it.kind === "face" ? g.faces : g.edges).add(it.index);
    }
    for (const gr of groups.values()) {
      const col = gr.col;
      if (gr.faces.size) {
        const o = findObj(gr.compId);
        if (!o?.gi) continue;
        const idx: number[] = [];
        const tri = o.gi.mesh.triangles;
        for (let t = 0; t < o.gi.faceOf.length; t++) if (gr.faces.has(o.gi.faceOf[t])) idx.push(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]);
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", o.gi.geo.getAttribute("position"));
        g.setAttribute("normal", o.gi.geo.getAttribute("normal"));
        g.setIndex(idx);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, clippingPlanes: clipping, side: THREE.DoubleSide }));
        if (o.mtx) {
          m.matrixAutoUpdate = false;
          m.matrix.copy(o.mtx);
        }
        m.renderOrder = 6;
        s.hilite.add(m);
      }
      if (gr.edges.size) {
        const o = findObj(gr.compId);
        if (!o?.gi) continue;
        const src = o.gi.mesh.lines;
        const pts: number[] = [];
        for (let seg = 0; seg < o.gi.edgeOf.length; seg++) if (gr.edges.has(o.gi.edgeOf[seg])) for (let q = seg * 6; q < seg * 6 + 6; q++) pts.push(src[q]);
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
        const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true, clippingPlanes: clipping }));
        if (o.mtx) {
          l.matrixAutoUpdate = false;
          l.matrix.copy(o.mtx);
        }
        l.renderOrder = 7;
        s.hilite.add(l);
        // zesílení: druhá vrstva s mírným posunem není v WebGL možná → přidáme body na koncích
      }
    }
    for (const [it, col] of items) {
      if (it.kind === "vertex") {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(s.radius / 120, 16, 12), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true }));
        dot.position.set(...it.point);
        dot.renderOrder = 8;
        s.hilite.add(dot);
      }
    }
    drawPeerSel();
    s.render();
  }

  /* ── živý odkaz (L3): výběr kolegů jejich barvou – samostatná vrstva, kreslí se s každým zvýrazněním ── */
  const peerSelRef = useRef<PeerSel[]>([]);
  const peerGrp = useRef<THREE.Group | null>(null);
  const peerSelKey = useRef("[]");
  function drawPeerSel() {
    const s = S.current;
    if (!s) return;
    let grp = peerGrp.current;
    if (!grp || grp.parent !== s.scene) {
      grp = new THREE.Group();
      grp.name = "peerSel";
      grp.matrixAutoUpdate = false;
      s.scene.add(grp);
      peerGrp.current = grp;
    }
    for (const o of [...grp.children]) {
      grp.remove(o);
      const m = o as THREE.Mesh;
      if (m.geometry && !m.userData.shared) m.geometry.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    }
    grp.matrix.copy(s.hilite.matrix);
    const asm = !!propsRef.current.assembly?.length;
    const clipping = propsRef.current.section ? [s.clip] : [];
    const findObj = (compId?: string) => {
      if (!asm) return s.mesh ? { gi: s.partGeo ?? null, mtx: null as THREE.Matrix4 | null } : null;
      const m = compId ? s.pick.byId.get(compId)?.mesh : undefined;
      return m ? { gi: s.asmGeo.get(m.userData.key as string) ?? null, mtx: m.matrix } : null;
    };
    const sum: { c: string; f: number; e: number; v: number; o: number }[] = [];
    for (const ps of peerSelRef.current) {
      const col = ps.color;
      const st = { c: "#" + col.toString(16).padStart(6, "0"), f: 0, e: 0, v: 0, o: 0 };
      const byComp = new Map<string, { compId?: string; faces: Set<number>; edges: Set<number> }>();
      const box = new THREE.Box3();
      for (const it of ps.items) {
        if (it.kind === "face" || it.kind === "edge") {
          const k = it.compId ?? "";
          let g = byComp.get(k);
          if (!g) byComp.set(k, (g = { compId: it.compId, faces: new Set(), edges: new Set() }));
          (it.kind === "face" ? g.faces : g.edges).add(it.index);
        } else if (it.kind === "vertex") {
          const dot = new THREE.Mesh(new THREE.SphereGeometry(s.radius / 100, 16, 12), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.9 }));
          dot.position.set(...it.point);
          dot.renderOrder = 8;
          grp.add(dot);
          st.v++;
        } else if (it.kind === "component" || it.kind === "body") {
          // komponenta / těleso: obrys (kvádr obálky) jeho barvou
          const objs = asm ? s.asmGroup.children.filter((o) => (o as THREE.Mesh).isMesh && !isCapObject(o) && it.compId && (o.userData.id === it.compId || o.userData.topId === it.compId)) : s.mesh ? [s.mesh] : [];
          for (const o of objs) {
            o.updateWorldMatrix(true, false);
            box.expandByObject(o);
          }
        }
      }
      if (!box.isEmpty()) {
        const h = new THREE.Box3Helper(box, new THREE.Color(col));
        (h.material as THREE.LineBasicMaterial).depthTest = false;
        (h.material as THREE.LineBasicMaterial).transparent = true;
        h.renderOrder = 7;
        grp.add(h);
        st.o++;
      }
      for (const g of byComp.values()) {
        const o = findObj(g.compId);
        if (!o?.gi) continue;
        if (g.faces.size) {
          const idx: number[] = [];
          const tri = o.gi.mesh.triangles;
          for (let t = 0; t < o.gi.faceOf.length; t++) if (g.faces.has(o.gi.faceOf[t])) idx.push(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]);
          if (idx.length) {
            const geo = new THREE.BufferGeometry();
            geo.setAttribute("position", o.gi.geo.getAttribute("position"));
            geo.setAttribute("normal", o.gi.geo.getAttribute("normal"));
            geo.setIndex(idx);
            const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, clippingPlanes: clipping, side: THREE.DoubleSide }));
            if (o.mtx) {
              m.matrixAutoUpdate = false;
              m.matrix.copy(o.mtx);
            }
            m.renderOrder = 5;
            grp.add(m);
            st.f += g.faces.size;
          }
        }
        if (g.edges.size) {
          const src = o.gi.mesh.lines;
          const pts: number[] = [];
          for (let seg = 0; seg < o.gi.edgeOf.length; seg++) if (g.edges.has(o.gi.edgeOf[seg])) for (let q = seg * 6; q < seg * 6 + 6; q++) pts.push(src[q]);
          if (pts.length) {
            const geo = new THREE.BufferGeometry();
            geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
            const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: col, depthTest: false, transparent: true, clippingPlanes: clipping }));
            if (o.mtx) {
              l.matrixAutoUpdate = false;
              l.matrix.copy(o.mtx);
            }
            l.renderOrder = 7;
            grp.add(l);
            st.e += g.edges.size;
          }
        }
      }
      if (st.f || st.e || st.v || st.o) sum.push(st);
    }
    // testovací háček (e2e): co vrstva výběru kolegů právě kreslí
    if (sum.length) s.renderer.domElement.dataset.peerSel = JSON.stringify(sum);
    else delete s.renderer.domElement.dataset.peerSel;
  }

  function applyClip() {
    const s = S.current;
    if (!s) return;
    const sec = propsRef.current.section;
    if (sec) {
      // ponechá se strana, kam míří normála; osová i obecná rovina (z plochy, z vektoru) se počítá v section-plane.ts
      const pl = sectionPlane(sec);
      s.clip.set(new THREE.Vector3(...pl.normal), pl.constant);
    }
  }

  // ---------- model dílu ----------
  const firstFit = useRef(true);
  /** velikost a střed modelu při posledním zaostření – sestava se při otevírání zvětšuje po malých krocích (VE28-13) */
  const fitted = useRef({ r: 0, c: new THREE.Vector3() });
  /** obálka zobrazeného modelu (w28mobil/whole-view.ts) */
  const seenBox = useRef(new THREE.Box3());
  const fcKey = JSON.stringify(props.faceColors ?? {});
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    for (const o of [...s.model.children]) {
      s.model.remove(o);
      const g = (o as THREE.Mesh).geometry;
      if (g && g !== s.partGeo?.geo && g !== s.partGeo?.edges) g.dispose();
    }
    s.mesh = undefined;
    s.cap = undefined;
    s.edges = undefined;
    s.edgeHi = undefined;
    s.model.matrix.identity();
    s.hilite.matrix.identity();
    const m = props.mesh;
    const display = props.display ?? "shadedEdges";
    applyClip();
    if (m && m.triangles.length) {
      if (!s.partGeo || s.partGeo.mesh !== m) {
        s.partGeo?.geo.dispose();
        s.partGeo?.edges.dispose();
        s.partGeo = geoInfo(m);
        uploadMark = { t0: performance.now(), tris: m.triangles.length / 3, kind: "part" };
      }
      const gi = s.partGeo;
      const colors = [...new Set(Object.values(props.faceColors ?? {}))];
      const vc = props.vertexColors && props.vertexColors.length === m.vertices.length ? props.vertexColors : null;
      if (vc) gi.geo.setAttribute("color", new THREE.BufferAttribute(vc, 3));
      else if (gi.geo.getAttribute("color")) gi.geo.deleteAttribute("color");
      const mats = props.surface === "zebra"
        ? (() => {
            const zm = new THREE.MeshMatcapMaterial({ side: m.open ? THREE.DoubleSide : THREE.FrontSide, matcap: zebraTexture(), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, clippingPlanes: props.section ? [s.clip] : [] });
            return new Array(3 + colors.length).fill(zm) as THREE.Material[];
          })()
        : vc
        ? (() => {
            const vm = new THREE.MeshStandardMaterial({ side: m.open ? THREE.DoubleSide : THREE.FrontSide, vertexColors: true, color: 0xffffff, metalness: 0.08, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, clippingPlanes: props.section ? [s.clip] : [] });
            return new Array(3 + colors.length).fill(vm) as THREE.Material[];
          })()
        : materials(colors);
      const mesh = new THREE.Mesh(gi.geo, mats);
      mesh.userData.colorIdx = new Map(colors.map((c, i) => [c, i + 3]));
      mesh.visible = !props.bodyHidden;
      enableBvhRaycast(mesh); // velký díl: najetí myší a výběr plochy přes BVH
      s.model.add(mesh);
      s.mesh = mesh;
      if (props.section && display !== "wireframe") {
        const cap = new THREE.Mesh(gi.geo, new THREE.MeshBasicMaterial({ color: 0xe8706a, side: THREE.BackSide, clippingPlanes: [s.clip] }));
        cap.visible = !props.bodyHidden;
        s.model.add(cap);
        s.cap = cap;
      }
      const edgeColor = wireLight ? LIGHT_EDGE : display === "hiddenLine" || display === "wireframe" ? 0x1f2933 : 0x1b2430;
      const edges = new THREE.LineSegments(
        gi.edges,
        new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: display === "shaded" ? 0 : 0.9, clippingPlanes: props.section ? [s.clip] : [], depthTest: display !== "wireframe" }),
      );
      edges.visible = display !== "shaded" && !props.bodyHidden;
      enableBvhRaycast(edges);
      s.model.add(edges);
      s.edges = edges;
      if (props.edgeWidth === 2 && edges.visible) {
        // SETV-014: silné hrany – široké úsečky nad běžnými (ty zůstávají pro výběr, samy se skryjí)
        const fat = fatEdgeOverlay(gi.edges, { color: edgeColor, opacity: 0.9, px: 2.5, clipping: props.section ? [s.clip] : [], depthTest: display !== "wireframe" });
        (edges.material as THREE.LineBasicMaterial).opacity = 0;
        s.model.add(fat);
      }

      const bs = gi.geo.boundingSphere!;
      if (!gi.geo.boundingBox) gi.geo.computeBoundingBox();
      const grown = (s.renderer.domElement.clientWidth < 640 || s.renderer.domElement.clientHeight < 440) && wholeSeen(s.camera, seenBox.current) && !wholeSeen(s.camera, gi.geo.boundingBox!);
      seenBox.current.copy(gi.geo.boundingBox!);
      const changed = grown || Math.abs(bs.radius - s.radius) / s.radius > 0.6 || movedAway(bs.center, bs.radius, s.center, s.radius)
        // i proti poslednímu zaostření: skici předtím změnily `s.radius` bez pohybu kamery a první těleso zůstalo mimo obraz (MO28-02)
        || (fitted.current.r > 0 && (Math.abs(bs.radius - fitted.current.r) / fitted.current.r > 0.6 || movedAway(bs.center, bs.radius, fitted.current.c, fitted.current.r)));
      s.radius = bs.radius || 100;
      s.center.copy(bs.center);
      if (firstFit.current || changed) {
        // QA2-10: jen první zobrazení nastaví izometrii; pozdější výrazná změna modelu (Zpět / Znovu, strana ořezu) přizpůsobí
        // velikost, ale směr pohledu (Horní, Přední…) zachová
        withSketches(s, propsRef.current.sketches); // vybraná skica zůstane v záběru i vedle prvního tělesa
        const first = firstFit.current;
        firstFit.current = false;
        buildGrid(s.radius);
        if (first) fitTo("iso");
        else fitKeepDir();
      }
    }
    paint();
    drawHilite();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.mesh, props.display, props.bodyColor, !!props.section, fcKey, props.bodyOpacity, props.bodyHidden, props.vertexColors, props.surface, props.edgeWidth, wireLight]);

  useEffect(() => {
    applyClip();
    S.current?.render();
  }, [sectionKey(props.section)]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const s = S.current;
    if (!s) return;
    s.grid.visible = props.showGrid !== false;
    s.render();
  }, [props.showGrid]);

  // ---------- skici a roviny ----------
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    for (const o of [...s.sketchGroup.children]) {
      s.sketchGroup.remove(o);
      (o as THREE.Line).geometry?.dispose();
    }
    for (const sk of props.sketches) {
      for (const e of sk.entities) {
        const { pts, closed } = entityPath(e);
        if (pts.length < 2) continue;
        const w = pts.map((p) => new THREE.Vector3(...toWorld(sk.plane, p)));
        if (closed) w.push(w[0]);
        const mat = e.construction
          ? new THREE.LineDashedMaterial({ color: props.darkBg ? 0x8dbbff : 0x2563eb, dashSize: 2, gapSize: 1.5, transparent: true, opacity: 0.6, depthTest: false })
          : new THREE.LineBasicMaterial({ color: props.darkBg ? 0x8dbbff : 0x2563eb, transparent: true, opacity: 0.95, depthTest: false });
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(w), mat);
        if (e.construction) line.computeLineDistances();
        line.renderOrder = 4;
        s.sketchGroup.add(line);
      }
    }
    for (const d of props.datums ?? []) {
      const n = new THREE.Vector3(...d.normal).normalize();
      const x = new THREE.Vector3(...d.xDir).normalize();
      const y = new THREE.Vector3().crossVectors(n, x);
      const o = new THREE.Vector3(...d.origin);
      const h = d.size / 2;
      const corners = [
        [-h, -h],
        [h, -h],
        [h, h],
        [-h, h],
      ].map(([a, b]) => o.clone().addScaledVector(x, a).addScaledVector(y, b));
      const g = new THREE.BufferGeometry().setFromPoints([corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]]);
      const quad = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x7c3aed, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
      const border = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners), new THREE.LineBasicMaterial({ color: 0x7c3aed }));
      s.sketchGroup.add(quad, border);
    }
    for (const g of props.datumGfx ?? []) {
      if (g.kind === "axis") {
        const o = new THREE.Vector3(...g.origin);
        const d = new THREE.Vector3(...g.dir).normalize();
        const h = (g.length || 100) / 2;
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([o.clone().addScaledVector(d, -h), o.clone().addScaledVector(d, h)]), new THREE.LineDashedMaterial({ color: 0xea580c, dashSize: 4, gapSize: 2, depthTest: false }));
        line.computeLineDistances();
        line.renderOrder = 5;
        s.sketchGroup.add(line);
      } else if (g.kind === "point") {
        const o = new THREE.Vector3(...g.p);
        const r = Math.max(0.6, s.radius * 0.012);
        const pts: THREE.Vector3[] = [];
        for (const ax of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]) pts.push(o.clone().addScaledVector(ax, -r), o.clone().addScaledVector(ax, r));
        const cross = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xea580c, depthTest: false }));
        cross.renderOrder = 5;
        const dot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.35, 12, 8), new THREE.MeshBasicMaterial({ color: 0xea580c, depthTest: false }));
        dot.position.copy(o);
        dot.renderOrder = 5;
        s.sketchGroup.add(cross, dot);
      } else {
        const o = new THREE.Vector3(...g.origin);
        const L = g.size || 50;
        const axes: [Vec3, number][] = [
          [g.x, 0xdc2626],
          [g.y, 0x16a34a],
          [g.z, 0x2563eb],
        ];
        for (const [v, color] of axes) {
          const d = new THREE.Vector3(...v).normalize();
          const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([o, o.clone().addScaledVector(d, L)]), new THREE.LineBasicMaterial({ color, depthTest: false }));
          line.renderOrder = 5;
          const cone = new THREE.Mesh(new THREE.ConeGeometry(L * 0.04, L * 0.12, 10), new THREE.MeshBasicMaterial({ color, depthTest: false }));
          cone.position.copy(o.clone().addScaledVector(d, L));
          cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
          cone.renderOrder = 5;
          s.sketchGroup.add(line, cone);
        }
      }
    }
    if (!props.mesh && !props.assembly?.length && props.sketches.length) {
      const box = new THREE.Box3().setFromObject(s.sketchGroup);
      if (!box.isEmpty()) {
        const sp = box.getBoundingSphere(new THREE.Sphere());
        s.radius = Math.max(sp.radius, 20);
        s.center.copy(sp.center);
        // dokončená skica daleko od počátku (nebo jiné velikosti) musí být vidět (MO28-02): dřív zůstalo 3D okno prázdné
        const was = fitted.current;
        if (!was.r || Math.abs(s.radius - was.r) / was.r > 0.6 || movedAway(s.center, s.radius, was.c, was.r)) fitKeepDir();
      }
    }
    s.render();
  }, [props.sketches, props.mesh, props.datums, props.datumGfx, props.assembly, props.darkBg]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- kóty měření ----------
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    for (const o of [...s.overlay.children]) {
      s.overlay.remove(o);
      (o as THREE.Mesh).geometry?.dispose();
    }
    const g = props.measure;
    const r = s.radius / 130;
    for (const p of g?.points ?? []) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color: 0xe03930, depthTest: false }));
      dot.position.set(...p);
      dot.renderOrder = 21;
      s.overlay.add(dot);
    }
    for (const [a, b] of g?.lines ?? []) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), new THREE.LineDashedMaterial({ color: 0xe03930, dashSize: r * 3, gapSize: r * 1.5, depthTest: false }));
      line.computeLineDistances();
      line.renderOrder = 21;
      s.overlay.add(line);
    }
    // úsečka vůle pohybové studie (vlna 22, bod 6): pod limitem červená, jinak zelená; body na obou dílech
    const gp = props.gap;
    if (gp) {
      const col = gp.below ? 0xe03930 : 0x16a34a;
      for (const p of [gp.p1, gp.p2]) {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.8, 12, 8), new THREE.MeshBasicMaterial({ color: col, depthTest: false }));
        dot.position.set(...p);
        dot.renderOrder = 22;
        s.overlay.add(dot);
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...gp.p1), new THREE.Vector3(...gp.p2)]), new THREE.LineBasicMaterial({ color: col, depthTest: false }));
      line.renderOrder = 22;
      s.overlay.add(line);
    }
    s.render();
  }, [props.measure, props.gap]);

  // ---------- analýza ploch: návaznost hran, hřebeny křivosti, řídicí body ----------
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    drawSurfOverlay(s.scene, props.surfOverlay ?? null, s.radius);
    s.render();
  }, [props.surfOverlay]);

  // ---------- vrstva navíc (aerodynamický tunel): zavřením nebo výměnou se sama uklidí i s pohybem ----------
  useEffect(() => {
    const s = S.current;
    return s && props.overlay ? props.overlay(s.scene, s.render) : undefined;
  }, [props.overlay]);

  // ---------- průhledná pomocná tělesa (porovnání s referencí) ----------
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    let grp = s.scene.getObjectByName("ghosts") as THREE.Group | undefined;
    if (!grp) {
      if (!props.ghosts?.length) return;
      grp = new THREE.Group();
      grp.name = "ghosts";
      s.scene.add(grp);
    }
    for (const o of [...grp.children] as THREE.Mesh[]) {
      grp.remove(o);
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
    for (const g of props.ghosts ?? []) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(g.vertices, 3));
      geo.setIndex(new THREE.BufferAttribute(g.triangles, 1));
      if (g.normals && g.normals.length === g.vertices.length) geo.setAttribute("normal", new THREE.BufferAttribute(g.normals, 3));
      else geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: g.color, transparent: true, opacity: g.opacity, depthWrite: false, depthTest: !g.xray, side: THREE.DoubleSide, metalness: 0, roughness: 0.75 }));
      mesh.renderOrder = g.xray ? 20 : 5;
      mesh.userData.ghost = g.key;
      grp.add(mesh);
    }
    s.render();
  }, [props.ghosts]);

  useEffect(paint, [props.selectedEdges, props.selectedFaces, props.pickMode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => subscribeListHint(() => paint()), []); // eslint-disable-line react-hooks/exhaustive-deps
  const selKeyStr = (props.selection ?? []).map((x) => JSON.stringify(x)).join("|");
  useEffect(() => {
    if (S.current) S.current.clicked = undefined; // program výběr převzal
    drawHilite();
  }, [selKeyStr, props.assembly]); // eslint-disable-line react-hooks/exhaustive-deps
  // živý odkaz (L3): zvýrazněný výběr pro kolegy – výběr a plochy / hrany, které má otevřený formulář prvku
  const shownFE = `${props.selectedFaces.join(",")}|${props.selectedEdges.join(",")}`;
  useEffect(() => propsRef.current.onShownSel?.([...(propsRef.current.selection ?? []), ...propsRef.current.selectedFaces.map((index): SelItem => ({ kind: "face", index })), ...propsRef.current.selectedEdges.map((index): SelItem => ({ kind: "edge", index }))]), [selKeyStr, shownFE, !!props.onShownSel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    if (props.pickMode !== "select" && props.pickMode !== "component" && props.pickMode !== "asmFace" && props.pickMode !== "measure" && s.hoverItem) {
      s.hoverItem = null;
      drawHilite();
    }
  }, [props.pickMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- sestava ----------
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    const list = props.assembly ?? [];
    // velká sestava se staví stranou po kouscích a vymění se najednou; malá hned
    s.job.start(() => buildAsm(s, list), list.length < SLICE_MIN);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.assembly, props.display, !!props.section, wireLight]);
  function* buildAsm(s: St, list: AsmView[]): Work {
    const display = props.display ?? "shadedEdges";
    const clipping = props.section ? [s.clip] : [];
    // vlna 22 (zpráva 20. 11.): čelo řezu pro každou komponentu – barva komponenty, šrafy, stejná průhlednost jako tělo
    // kolo 7: modul šraf ze sestavy (rozteč v mm, stejný jako softwarový náhled) a obrys čela
    const caps = props.section ? capStyles(list, display, capModule(list)) : null;
    const pr = s.renderer.getPixelRatio();
    let capCount = 0;
    const capPool: CapPool = new Map();
    const useBatch = list.length >= BATCH_MIN;
    const items: BatchItem[] = [];
    const pick = PickIndex.draft<AsmView>(list.length);
    const objs: THREE.Object3D[] = [];
    const shareds: THREE.Material[] = [];
    const lit: THREE.Mesh[] = [];
    const box = new THREE.Box3();
    const mark = { t0: 0, tris: 0 };
    /** objekt nové scény: matice ve světě = matice dílu (skupina sestavy leží v počátku) */
    const put = (o: THREE.Object3D) => {
      if (o.matrixWorld !== o.matrix) o.updateMatrixWorld(true);
      o.parent = s.asmGroup;
      objs.push(o);
    };
    // komponenty stejného vzhledu sdílejí barvu i materiál zástupných objektů (30 000 výskytů = pár materiálů, ne 60 000)
    const pool = new Map<string, { col: THREE.Color; mat: THREE.Material; line: THREE.Material }>();
    const EDGE = new THREE.Color(wireLight ? LIGHT_EDGE : 0x1b2430);
    const SEL_EDGE = new THREE.Color(0xe03930);
    const WHITE = new THREE.Color(0xffffff);
    const capHex: string[] = [];
    const capHatch: string[] = [];
    const capMm: string[] = [];
    const capLine: string[] = [];
    for (const [ci, c] of list.entries()) {
      yield;
      let g = s.asmGeo.get(c.key);
      if (g?.mesh !== c.mesh) g = s.geoNext.get(c.key);
      if (g?.mesh !== c.mesh) {
        g = geoInfo(c.mesh);
        s.geoNext.set(c.key, g);
        mark.t0 ||= performance.now();
        mark.tris += c.mesh.triangles.length / 3;
      }
      const mtx = new THREE.Matrix4().fromArray(c.matrix);
      const op = bodyOpacity(c, display);
      const tinted = c.faceColors && !c.clash && display !== "hiddenLine" && display !== "wireframe" ? c.faceColors : null; // barvy ploch (MG27-10)
      const inBatch = useBatch && !c.mesh.open && !tinted; // díl s volnými plochami nebo barvami ploch má vlastní síť a materiál
      const shared = inBatch && !c.selected;
      const look = shared ? `${c.clash ? "#ff3b30" : c.color}|${op}|${c.dim ? 1 : 0}` : "";
      let hit = shared ? pool.get(look) : undefined;
      if (!hit) {
        const col = new THREE.Color(c.clash ? "#ff3b30" : c.color);
        const mat =
          display === "hiddenLine"
            ? new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, clippingPlanes: clipping })
            : new THREE.MeshStandardMaterial({ color: tinted ? 0xffffff : col, vertexColors: !!tinted, metalness: 0.4, roughness: 0.45, envMapIntensity: 0.9, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, clippingPlanes: clipping });
        if (op < 1) {
          mat.transparent = true;
          mat.opacity = op;
          mat.depthWrite = false;
        }
        if (c.mesh.open) mat.side = THREE.DoubleSide; // volná plocha je vidět i z rubu
        if (display === "wireframe") mat.visible = false;
        mat.userData = { base: c.color };
        if (c.selected && "emissive" in mat) (mat as THREE.MeshStandardMaterial).emissive.set(0x5a0d08);
        const line = new THREE.LineBasicMaterial({ color: c.selected ? 0xe03930 : EDGE, transparent: true, opacity: display === "shaded" ? 0 : c.dim ? 0.25 : c.selected ? 1 : 0.75, clippingPlanes: clipping });
        hit = { col, mat, line };
        if (shared) {
          pool.set(look, hit);
          shareds.push(mat, line);
        }
      }
      const { col, mat } = hit;
      const own = new THREE.Matrix4().copy(mtx); // gizmo ji mění, `mtx` patří dávce
      const at = { id: c.id, topId: c.topId ?? c.id, key: c.key };
      const data = { ...at, selected: c.selected, ...(tinted ? { ownGeo: true } : {}), ...(shared ? { sharedMat: mat } : {}) };
      const mesh = inBatch ? lightMesh(g.geo, mat, own, data) : new THREE.Mesh(tinted ? facePaintGeo(g, c.color, tinted) : g.geo, mat);
      const e = inBatch ? lightEdges(g.edges, hit.line, own, at) : new THREE.LineSegments(g.edges, hit.line);
      if (!inBatch)
        for (const o of [mesh, e]) {
          o.matrixAutoUpdate = false;
          o.matrix.copy(mtx);
          o.userData = o === mesh ? data : at;
          enableBvhRaycast(o); // najetí myší / výběr přes BVH sdílené geometrie (miliony trojúhelníků bez záseku)
        }
      put(mesh);
      if (c.selected) lit.push(mesh);
      if ((e.material as THREE.LineBasicMaterial).opacity === 0) e.layers.set(PROXY_LAYER); // neviditelné hrany (Stínovaný) jen pro výběr – bez draw callu
      put(e);
      const ball = PickIndex.add(pick, { mesh, edges: e, view: c });
      if (ball) box.expandByPoint(corner.copy(ball.center).addScalar(ball.radius)).expandByPoint(corner.copy(ball.center).addScalar(-ball.radius));
      if (inBatch)
        items.push({
          src: c.mesh,
          selected: c.selected,
          id: c.id,
          geo: g.geo,
          edges: g.edges,
          lod: g.lod,
          matrix: mtx,
          faceColor: display === "wireframe" ? null : display === "hiddenLine" ? WHITE : col,
          faceAlpha: op,
          edgeColor: display === "shaded" ? null : c.selected ? SEL_EDGE : EDGE,
          edgeAlpha: c.dim ? 0.25 : c.selected ? 1 : 0.75,
          faceProxy: mesh,
          edgeProxy: e,
        });
      const st = caps?.[ci];
      if (st) {
        mesh.userData.capHex = st.hex; // čelo řezu kreslené bez karty (cpu-paint.ts)
        // nese id komponenty (gizmo ho posune s tělem), ale `cap: true` ho vyřadí z výběru, najetí myší, okna a rozměru scény
        // + průchody šablony (čelo jen tam, kde je rovina řezu uvnitř tělesa – ne přes celou siluetu v šikmém pohledu)
        capMeshes(g.geo, st, s.clip, mtx, { id: c.id, topId: c.topId ?? c.id, key: c.key }, ci, pr, capPool).forEach(put);
        // obrys čela: průsečnice roviny se sítí, nepatrně před čelem (do odebrané strany), aby s ním nezápasil o hloubku
        put(capOutline(c.mesh, st, s.clip, mtx, { id: c.id, topId: c.topId ?? c.id, key: c.key }, -Math.max(1e-3, s.radius * 2e-4)));
        capCount++;
        capHex.push(st.hex);
        capHatch.push(st.hatch.hex);
        capMm.push(String(st.hatch.stepMm));
        capLine.push(st.outlineHex);
      }
    }
    shareds.push(...capPool.values());
    // výměna: od tohoto kroku se nekreslí (na obrazovce zůstává poslední obraz) a práce se už nepřeruší
    yield "hold";
    applyClip();
    if (useBatch) yield* s.batch.updating(items, { display, clipping });
    else s.batch.clear();
    const before = s.asmGroup.children;
    s.asmGroup.children = objs;
    s.oldMats.push(...s.sharedMats);
    const sharedBefore = new Set(s.oldMats);
    s.sharedMats = shareds;
    for (const o of before) {
      o.parent = null;
      const mt = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (mt && !sharedBefore.has(mt)) s.oldMats.push(mt); // uvolní se až po vykreslení nové podoby (shader se nepřekládá znovu)
      // obrys čela má vlastní geometrii (body jsou ze sdílené mezipaměti obrysů)
      if (o.userData.capOutline || o.userData.ownGeo) (o as THREE.Mesh).geometry.dispose();
    }
    const used = new Set(list.map((c) => c.key));
    const drop = (g: GeoInfo) => {
      g.geo.dispose();
      g.edges.dispose();
      g.lod?.dispose();
    };
    for (const [k, g] of s.asmGeo)
      if (!used.has(k)) {
        drop(g);
        s.asmGeo.delete(k);
      }
    for (const [k, g] of s.geoNext) {
      if (!used.has(k)) {
        drop(g);
        continue;
      }
      const old = s.asmGeo.get(k);
      if (old) drop(old);
      s.asmGeo.set(k, g);
    }
    s.geoNext.clear();
    if (mark.t0) uploadMark = { kind: "asm", t0: uploadMark?.t0 ?? mark.t0, tris: (uploadMark?.tris ?? 0) + mark.tris };
    s.pick.set(pick);
    s.lit = new Set(lit);
    if (Math.abs(s.batch.triangles - (s.asmGroup.userData.tris ?? 0)) > s.batch.triangles * 0.2 || !s.batch.triangles) {
      s.asmGroup.userData.tris = s.batch.triangles;
      s.tuner.reset(s.batch.triangles);
    }
    // stav pro e2e a diagnostiku: počet čel a jejich barvy (stejné pořadí jako komponenty)
    const hostEl = s.renderer.domElement.parentElement;
    if (hostEl) {
      if (props.section && list.length) {
        hostEl.dataset.sectionCaps = String(capCount);
        hostEl.dataset.sectionCapColors = capHex.join(",");
        hostEl.dataset.sectionCapHatch = capHatch.join(",");
        hostEl.dataset.sectionCapHatchMm = capMm.join(",");
        hostEl.dataset.sectionCapOutline = capLine.join(",");
      } else {
        delete hostEl.dataset.sectionCaps;
        delete hostEl.dataset.sectionCapColors;
        delete hostEl.dataset.sectionCapHatch;
        delete hostEl.dataset.sectionCapHatchMm;
        delete hostEl.dataset.sectionCapOutline;
      }
    }
    if (list.length) {
      const sp = box.getBoundingSphere(new THREE.Sphere());
      seenBox.current.copy(box);
      const differs = (r: number, c: THREE.Vector3) => Math.abs(sp.radius - r) / r > 0.6 || movedAway(sp.center, sp.radius * 0.8, c, r);
      // proti minulému kroku i proti poslednímu zaostření: jinak pohled zůstal na prvních dílech a velká sestava byla mimo obraz
      const changed = differs(s.radius, s.center) || (fitted.current.r > 0 && differs(fitted.current.r, fitted.current.c));
      s.radius = sp.radius * 0.8 || 100;
      s.center.copy(sp.center);
      if (firstFit.current || changed) {
        // QA2-10: jen první zobrazení nastaví izometrii; pozdější výrazná změna modelu (Zpět / Znovu, strana ořezu) přizpůsobí
        // velikost, ale směr pohledu (Horní, Přední…) zachová
        const first = firstFit.current;
        firstFit.current = false;
        buildGrid(s.radius);
        if (first) fitTo("iso");
        else fitKeepDir();
      }
    }
    drawHilite();
    s.render();
  }

  // ---------- gizmo ----------
  const gizmoKey = props.gizmo ? `${props.gizmo.id}|${props.gizmo.mode}|${props.gizmo.matrix.join(",")}` : "";
  useEffect(() => {
    const s = S.current;
    if (!s) return;
    const g = props.gizmo;
    if (!g) {
      s.tc.detach();
      s.render();
      return;
    }
    if (s.tc.dragging) return;
    const m = new THREE.Matrix4().fromArray(g.matrix);
    m.decompose(s.proxy.position, s.proxy.quaternion, s.proxy.scale);
    s.proxy.updateMatrixWorld();
    s.tc.setMode(g.mode);
    s.tc.setSpace(g.mode === "rotate" ? "local" : "world");
    s.tc.attach(s.proxy);
    s.render();
  }, [gizmoKey]); // eslint-disable-line react-hooks/exhaustive-deps

  /** vzdálenost kamery podle průmětu obálky (MO28-02); bez známé obálky (jen skici) podle opsané koule */
  function fitFrom(s: St, dir: THREE.Vector3): { dist: number; zoom: number } {
    const b = seenBox.current;
    const c = b.isEmpty() ? null : b.getCenter(new THREE.Vector3());
    if (!c || c.distanceTo(s.center) > s.radius * 0.01) return { dist: fitDistance(s.radius, s.persp.fov, s.persp.aspect), zoom: 1 };
    const h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    return fitView([h.x, h.y, h.z], [dir.x, dir.y, dir.z], [s.persp.up.x, s.persp.up.y, s.persp.up.z], s.radius, s.persp.fov, s.persp.aspect);
  }

  /** přizpůsobí model oknu beze změny směru pohledu (tlačítko Přizpůsobit; QA2-10: automatické přizpůsobení po změně modelu) */
  function fitKeepDir() {
    const s = S.current;
    if (!s) return;
    const dir = s.camera.position.clone().sub(s.controls.target).normalize();
    const { dist, zoom } = fitFrom(s, dir);
    fitted.current = { r: s.radius, c: s.center.clone() };
    s.persp.position.copy(s.center).addScaledVector(dir, dist);
    // dohled kamery patří k velikosti modelu: po prvních malých dílech ležela velká sestava celá za ním a okno zůstalo prázdné
    s.persp.near = dist / 500;
    s.persp.far = dist * 50;
    s.persp.updateProjectionMatrix();
    s.orthoCam.position.copy(s.persp.position);
    s.orthoCam.zoom = zoom;
    s.orthoCam.updateProjectionMatrix();
    s.controls.target.copy(s.center);
    updateOrthoFrustum();
    s.inertia.stop();
    s.controls.update();
    s.render();
  }

  function fitTo(v: ViewName) {
    if (softView.current) return softView.current.setView(v);
    const s = S.current;
    if (!s) return;
    const dirs: Record<ViewName, [number, number, number]> = {
      iso: [1, -1.15, 0.85],
      front: [0, -1, 0],
      back: [0, 1, 0],
      top: [0, -0.0001, 1],
      bottom: [0, 0.0001, -1],
      right: [1, 0, 0],
      left: [-1, 0, 0],
    };
    setCamUp(s); // pojmenovaný pohled ruší pootočení obrazu
    const d = new THREE.Vector3(...dirs[v]).normalize();
    const { dist, zoom } = fitFrom(s, d);
    fitted.current = { r: s.radius, c: s.center.clone() };
    s.persp.position.copy(s.center).addScaledVector(d, dist);
    s.persp.near = dist / 500;
    s.persp.far = dist * 50;
    s.persp.updateProjectionMatrix();
    perfMark("ui.fit", 0, { radius: Math.round(s.radius), x: Math.round(s.center.x), y: Math.round(s.center.y), z: Math.round(s.center.z) });
    s.orthoCam.position.copy(s.persp.position);
    s.orthoCam.zoom = zoom;
    s.controls.target.copy(s.center);
    updateOrthoFrustum();
    s.inertia.stop();
    s.controls.update();
    s.render();
  }

  useImperativeHandle(ref, () => ({
    setView: fitTo,
    setPeerSel: (l: PeerSel[]) => {
      // volá se často (při každé změně prchavé vrstvy) – kreslí se jen změna nebo nová scéna
      const k = JSON.stringify(l);
      if (k === peerSelKey.current && (!l.length || peerGrp.current?.parent === S.current?.scene)) return;
      peerSelKey.current = k;
      peerSelRef.current = l;
      drawHilite();
    },
    fit: () => {
      if (softView.current) return softView.current.fit();
      fitKeepDir();
    },
    snapshot: (cheap) => {
      if (softView.current) return softView.current.snapshot();
      const s = S.current;
      if (!s) return null;
      const shot = s.cpuShot();
      if (shot || (cheap && s.cpuOnly())) return shot;
      s.job.finish();
      s.lightUp();
      s.renderer.render(s.scene, s.camera);
      return s.renderer.domElement.toDataURL("image/png");
    },
    camera: () => {
      if (softView.current) return softView.current.camera?.() ?? null;
      const s = S.current;
      return s ? { p: s.persp.position.toArray(), n: [s.persp.near, s.persp.far], o: s.orthoCam.position.toArray(), z: s.orthoCam.zoom, t: s.controls.target.toArray(), u: s.persp.up.toArray() } : null;
    },
    setCamera: (c: unknown) => {
      if (softView.current) return softView.current.setCamera?.(c);
      const s = S.current;
      const v = c as { p: [number, number, number]; n: [number, number]; o: [number, number, number]; z: number; t: [number, number, number]; u?: [number, number, number] } | null;
      if (!s || !v?.p) return;
      setCamUp(s, v.u ? new THREE.Vector3(...v.u) : undefined);
      s.persp.position.fromArray(v.p);
      [s.persp.near, s.persp.far] = v.n;
      s.persp.updateProjectionMatrix();
      s.orthoCam.position.fromArray(v.o);
      s.orthoCam.zoom = v.z;
      s.controls.target.fromArray(v.t);
      updateOrthoFrustum();
      s.inertia.stop();
      s.controls.update();
      s.render();
    },
    boxPick: (r, crossing) => (softView.current?.boxPick ? softView.current.boxPick(r, crossing) : (boxApi.current?.(r, crossing) ?? null)),
    frame: () => {
      if (softView.current) return softView.current.frame?.() ?? null;
      const s = S.current;
      if (!s) return null;
      s.job.finish();
      s.lightUp();
      s.renderer.render(s.scene, s.camera);
      return [s.renderer.domElement];
    },
    viewState: () => {
      if (softView.current) return softView.current.viewState?.() ?? null;
      const s = S.current;
      if (!s) return null;
      const t = s.controls.target;
      const d = s.persp.position.clone().sub(t);
      const h = 2 * d.length() * Math.tan((s.persp.fov * Math.PI) / 360);
      d.normalize();
      return { dir: [d.x, d.y, d.z], target: [t.x, t.y, t.z], height: s.camera === s.orthoCam ? h / Math.max(1e-9, s.orthoCam.zoom) : h };
    },
    setViewState: (c: NeutralCam) => {
      if (softView.current) return softView.current.setViewState?.(c);
      const s = S.current;
      if (!s || !(c.height > 0)) return;
      setCamUp(s);
      const d = new THREE.Vector3(...c.dir);
      if (Math.abs(d.z) > 0.99999 * d.length()) d.y -= 1e-4 * Math.sign(d.z || 1); // pohled shora / zdola (osa nahoru = Z)
      d.normalize();
      const dist = c.height / (2 * Math.tan((s.persp.fov * Math.PI) / 360));
      s.controls.target.set(c.target[0], c.target[1], c.target[2]);
      s.persp.position.copy(s.controls.target).addScaledVector(d, dist);
      s.persp.near = dist / 500;
      s.persp.far = Math.max(dist * 50, s.radius * 100);
      s.persp.updateProjectionMatrix();
      s.orthoCam.position.copy(s.persp.position);
      s.orthoCam.zoom = 1;
      updateOrthoFrustum();
      s.inertia.stop();
      s.controls.update();
      s.render();
    },
    dragOrbit: (rad) => {
      const c = S.current?.controls as unknown as (OrbitControls & { _rotateLeft: (a: number) => void }) | undefined;
      if (!c) return;
      if (rad === null) return c.dispatchEvent({ type: "end" } as never);
      c.dispatchEvent({ type: "start" } as never);
      c._rotateLeft(rad);
    },
    drawInfo: () => {
      const cv = host.current?.querySelector("canvas");
      const p = probeWebGL();
      return { mode: S.current?.cpuOn() ? "threads" : "webgl", renderer: p.renderer ?? "?", w: cv?.width ?? 0, h: cv?.height ?? 0 };
    },
    project: (p: Vec3) => {
      const s = S.current;
      if (softView.current || !s) return null;
      const rect = s.renderer.domElement.getBoundingClientRect();
      const v = new THREE.Vector3(p[0], p[1], p[2]).project(s.camera);
      return Math.abs(v.z) > 1 ? null : { x: ((v.x + 1) / 2) * rect.width + rect.left, y: ((1 - v.y) / 2) * rect.height + rect.top };
    },
    screenOfPoint: (p: Vec3) => {
      const s = S.current;
      if (softView.current || !s) return null;
      const rect = s.renderer.domElement.getBoundingClientRect();
      const v = new THREE.Vector3(p[0], p[1], p[2]).project(s.camera);
      if (v.z < -1 || v.z > 1 || Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98) return null;
      return { x: ((v.x + 1) / 2) * rect.width + rect.left, y: ((1 - v.y) / 2) * rect.height + rect.top };
    },
    screenOf: (q: ProbeQuery) => {
      if (softView.current) return softView.current.screenOf?.(q) ?? null;
      const s = S.current;
      const pick = probePick.current;
      if (!s || !pick) return null;
      const pr = propsRef.current;
      const av = q.compId !== undefined ? pr.assembly?.find((a) => a.id === q.compId) : undefined;
      if (q.compId !== undefined && !av) return null;
      const obj = av ? (s.asmGroup.children.find((o) => (o as THREE.Mesh).isMesh && !isCapObject(o) && o.userData.id === av.id) as THREE.Mesh | undefined) : undefined;
      const src = av ? { mesh: av.mesh, vertices: av.vertices, matrix: obj ? obj.matrix.elements : av.matrix } : { mesh: pr.mesh, vertices: pr.vertices, matrix: s.model.matrix.elements };
      const rect = s.renderer.domElement.getBoundingClientRect();
      const project = (p: Vec3): [number, number] | null => {
        const v = new THREE.Vector3(p[0], p[1], p[2]).project(s.camera);
        if (v.z < -1 || v.z > 1 || Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98) return null;
        return [((v.x + 1) / 2) * rect.width + rect.left, ((1 - v.y) / 2) * rect.height + rect.top];
      };
      return findOnScreen(entityCandidates(src, q.kind, q.index), q, project, (x, y) => pick(x, y, q.kind));
    },
    /** popisky entit na obrazovce (souřadnice vůči 3D oknu) – pro automatizaci */
    hintList: () => softView.current?.hintList?.() ?? hintsRef.current.map((hh) => ({ id: hh.id, kind: hh.kind, index: hh.index, x: hh.x, y: hh.y, title: hh.title })),
    /** „klikne“ na popisek (syntetické pointer události na plátně – stejná cesta jako myš) */
    clickHint: (id: string, additive = false) => {
      if (softView.current?.clickHint) return softView.current.clickHint(id, additive);
      const hh = hintsRef.current.find((x) => x.id.toUpperCase() === id.trim().toUpperCase());
      const s = S.current;
      if (!hh || !s) return false;
      const r = s.renderer.domElement.getBoundingClientRect();
      const init: PointerEventInit = { clientX: r.left + hh.x, clientY: r.top + hh.y, button: 0, buttons: 1, bubbles: true, cancelable: true, pointerType: "mouse", pointerId: 1, isPrimary: true, ctrlKey: additive };
      s.renderer.domElement.dispatchEvent(new PointerEvent("pointerdown", init));
      s.renderer.domElement.dispatchEvent(new PointerEvent("pointerup", { ...init, buttons: 0 }));
      return true;
    },
    bounds: () => {
      if (softView.current) return softView.current.bounds();
      const s = S.current;
      return { center: s ? [s.center.x, s.center.y, s.center.z] : [0, 0, 0], radius: s?.radius ?? 100 };
    },
    focus: (center: Vec3, radius: number) => {
      // softwarový náhled (bez WebGL): tentýž směr pohledu, cíl = střed, viditelná výška ≈ 2,4 × poloměr (kolo 7, bod 5 – přiblížení
      // na místo průniku z panelu Kolize; dřív focus softwarový náhled ignoroval)
      if (softView.current) {
        const v = softView.current.viewState?.();
        if (v && softView.current.setViewState) softView.current.setViewState({ dir: v.dir, target: [center[0], center[1], center[2]], height: Math.max(2.4 * radius, 1e-3) });
        return;
      }
      const s = S.current;
      if (!s) return;
      const c = new THREE.Vector3(...center);
      const dir = s.camera.position.clone().sub(s.controls.target).normalize();
      const dist = fitDistance(Math.max(radius, s.radius / 100), s.persp.fov, s.persp.aspect);
      s.persp.position.copy(c).addScaledVector(dir, dist);
      s.persp.near = dist / 500;
      s.persp.far = Math.max(dist * 50, s.radius * 100);
      s.persp.updateProjectionMatrix();
      s.orthoCam.position.copy(s.persp.position);
      s.orthoCam.zoom = 1;
      s.orthoCam.updateProjectionMatrix();
      s.controls.target.copy(c);
      updateOrthoFrustum();
      s.inertia.stop();
      s.controls.update();
      s.render();
    },
  }));

  return (
    <div className={softOn ? "invisible absolute inset-0" : "absolute inset-0"}>
      <div ref={host} data-gl-host data-projection-gl={props.ortho ? "ortho" : "persp"} data-grid={props.showGrid === false ? "off" : "on"} className="absolute inset-0" />
      {/* U2 (vlna 24, K11): popisek kandidáta u kurzoru („Plocha F3 (2/4) – Tab nebo Alt+kolečko = další“) a rámeček lupy hustého místa */}
      <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden">
        <div ref={loupeRef} style={{ display: "none", width: 150, height: 150 }} className="absolute left-0 top-0 rounded-md border-2 border-[#f59e0b] shadow-lg">
          <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#e03930]" />
          <span className="absolute bottom-0.5 right-1 rounded bg-white/85 px-1 text-[9.5px] font-semibold text-[#92400e]">{tr("Lupa 4×")}</span>
        </div>
        <div ref={tipRef} style={{ display: "none" }} className="absolute left-0 top-0 w-max max-w-[min(340px,calc(100%-16px))] rounded border border-[#f59e0b]/60 max-sm:max-w-[250px] bg-white/95 px-1.5 py-0.5 text-[11px] font-medium text-[#1f2933] shadow" />
      </div>
      {/* popisky kót měření */}
      <div ref={labelsRef} className="pointer-events-none absolute inset-0 overflow-hidden">
        {(props.measure?.labels ?? []).map((l, i) => (
          <div key={i} data-measure-label className="absolute left-0 top-0 whitespace-nowrap rounded border border-brand/40 bg-white/95 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-600 shadow">
            {l.text}
          </div>
        ))}
      </div>
      {/* popisek úsečky vůle pohybové studie (vlna 22, bod 6); v softwarovém náhledu ho kreslí viewport-soft.tsx – tady by byl
          druhý, neviditelný [data-gap-label] (3D okno je pod náhledem „invisible“) */}
      {props.gap && !softOn && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div ref={gapLabelRef} data-gap-label data-gap-below={props.gap.below ? "1" : "0"} className={`absolute left-0 top-0 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold shadow ${props.gap.below ? "border-brand/50 bg-white/95 text-brand-600" : "border-[#16a34a]/50 bg-white/95 text-[#166534]"}`}>
            {props.gap.label}
          </div>
        </div>
      )}
      {/* popisky entit pro výběr bez trefování (klik na střed popisku = klik na entitu; pointer-events: none) */}
      {props.hints && hintList.length > 0 && (
        <div data-hints className="pointer-events-none absolute inset-0 overflow-hidden">
          {hintList.map((hh) => (
            <div
              key={hh.id}
              data-hint={hh.id}
              data-kind={hh.kind}
              data-index={hh.index}
              title={hh.title}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded px-1 font-mono text-[10px] font-semibold leading-[14px] text-white shadow ${hh.kind === "face" ? "bg-[#2563eb]/90" : hh.kind === "edge" ? "bg-[#059669]/90" : "bg-[#7c3aed]/90"}`}
              style={{ left: hh.x, top: hh.y }}
            >
              {hh.id}
            </div>
          ))}
        </div>
      )}
      {/* Pohledová kostka (Nastavení → Navigační krychle; vypnutá = skrytá, pohledy dál z pásu Zobrazení a klávesami) */}
      <ViewCube
        ref={cubeRef}
        hidden={props.showViewCube === false}
        onGo={(d) => cubeGo(() => (sideOf(d) ? fitTo(sideOf(d)!) : (fitTo("iso"), cubeNav.look(d))))}
        onHome={() => cubeGo(() => fitTo("iso"))}
        onRoll={cubeNav.roll}
        onOrbit={cubeNav.orbit}
      />
      {/* osový kříž */}
      <svg ref={triadRef} viewBox="0 0 72 72" className={`pointer-events-none absolute bottom-10 left-3 z-10 h-[72px] w-[72px]${props.showTriad === false ? " hidden" : ""}`} data-triad aria-hidden>
        {["#E03930", "#16A34A", "#2563EB"].map((c, i) => (
          <g key={i}>
            <line data-ax={i} x1="36" y1="36" x2="36" y2="36" stroke={c} strokeWidth="2.2" strokeLinecap="round" />
            <text data-lab={i} x="36" y="36" fontSize="10" fontWeight="700" fill={c} textAnchor="middle" fontFamily="Roboto, Arial">
              {"XYZ"[i]}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
});

const LIGHT_EDGE = 0xe6e4e5;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

function niceStep(x: number) {
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const n = x / p;
  return (n < 2 ? 1 : n < 5 ? 2 : 5) * p;
}

let zebraTex: THREE.Texture | null = null;
/** Matcap textura s vodorovnými pruhy – odraz pruhů ukazuje zlomy a nehladké přechody ploch. */
function zebraTexture() {
  if (zebraTex) return zebraTex;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f4f6f8";
  g.fillRect(0, 0, 512, 512);
  g.fillStyle = "#1b2430";
  const stripes = 14;
  for (let i = 0; i < stripes; i++) {
    const y = (i / stripes) * 512;
    g.fillRect(0, y, 512, 512 / stripes / 2);
  }
  // lehké stínění po okrajích matcapu, ať je tvar čitelný
  const grad = g.createRadialGradient(256, 256, 120, 256, 256, 256);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(0,0,0,0.55)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  zebraTex = new THREE.CanvasTexture(c);
  zebraTex.colorSpace = THREE.SRGBColorSpace;
  return zebraTex;
}
