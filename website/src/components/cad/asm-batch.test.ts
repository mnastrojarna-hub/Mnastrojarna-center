// Dávky velké sestavy (kolo 17f): sdílená geometrie opakovaných dílů, zástupné objekty mimo kreslenou vrstvu, vyjmutí
// komponenty (vybraná / tažená) a růst kapacity při načítání po dávkách.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AsmBatcher, PROXY_LAYER, type BatchItem } from "./asm-batch";
import { REST } from "@/cad/w26vykon/draw-levels";
import { helperCount, lateHelpers } from "./import-watch";

function box(): { geo: THREE.BufferGeometry; edges: THREE.BufferGeometry } {
  const geo = new THREE.BoxGeometry(10, 10, 10);
  geo.deleteAttribute("uv");
  const edges = new THREE.BufferGeometry();
  edges.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 10, 0, 0, 0, 0, 0, 0, 10, 0]), 3));
  return { geo, edges };
}
function items(n: number, shapes: { geo: THREE.BufferGeometry; edges: THREE.BufferGeometry }[], o: Partial<BatchItem> = {}): BatchItem[] {
  return Array.from({ length: n }, (_, i) => {
    const s = shapes[i % shapes.length];
    return {
      id: `c${i}`,
      geo: s.geo,
      edges: s.edges,
      matrix: new THREE.Matrix4().makeTranslation(i * 20, 0, 0),
      faceColor: new THREE.Color(0x999999),
      faceAlpha: 1,
      edgeColor: new THREE.Color(0x1b2430),
      edgeAlpha: 0.75,
      faceProxy: new THREE.Mesh(s.geo),
      edgeProxy: new THREE.LineSegments(s.edges),
      ...o,
    };
  });
}
const batches = (b: AsmBatcher) => b.group.children as THREE.BatchedMesh[];

describe("asm-batch", () => {
  it("po nakreslení pustí druhou kopii vrcholů z paměti stránky; nahraná neúplně zůstane, nový díl založí dávku znovu (vlna 27)", () => {
    const b = new AsmBatcher();
    const a = box();
    b.update(items(4, [a]), { display: "shadedEdges", clipping: [] });
    const pos = () => batches(b)[0].geometry.getAttribute("position") as THREE.BufferAttribute;
    expect(b.compact()).toBe(0); // karta ještě nic nedostala
    expect(pos().array.length).toBeGreaterThan(0);
    for (const m of batches(b)) for (const x of [...Object.values(m.geometry.attributes), m.geometry.getIndex()]) (x as THREE.BufferAttribute | null)?.onUploadCallback();
    expect(b.compact()).toBeGreaterThan(0);
    expect(pos().array.length).toBe(0);
    const kept = batches(b)[0];
    b.update(items(9, [a]).slice(0, 5), { display: "shadedEdges", clipping: [] }); // stejný díl víckrát: dávka zůstává
    expect(batches(b)[0]).toBe(kept);
    b.update(items(5, [a, box()]), { display: "shadedEdges", clipping: [] });
    expect(batches(b)[0]).not.toBe(kept);
    expect(Array.from(pos().array).some((v) => v !== 0)).toBe(true);
  });

  // vlna 26 (A4): dřív se během pohybu drobné díly jen skrývaly (`cullSmall`), teď o podrobnosti každého dílu rozhoduje
  // `prepare` podle `quality` – zkouška hlídá totéž chování (jen drobné, ne vyjmuté, v klidu vše) nad skutečným seznamem pro kartu
  it("během pohybu se drobné díly nekreslí (vyjmutý ano), po zastavení se vrátí; přiblížené se kreslí", () => {
    const b = new AsmBatcher();
    const big = { geo: new THREE.BoxGeometry(400, 400, 400), edges: box().edges };
    const tiny = { geo: new THREE.BoxGeometry(1, 1, 1), edges: box().edges };
    const list = items(20, [big, tiny]);
    b.update(list, { display: "shadedEdges", clipping: [] });
    b.solo(list[3].faceProxy!, true); // vybraný drobný díl
    const cam = new THREE.PerspectiveCamera(45, 1, 1, 1e6);
    cam.position.set(200, 0, 3000);
    cam.updateMatrixWorld(true);
    b.quality = { lod: 40, box: 0, cull: 3 };
    b.prepare(cam, 800);
    expect(b.drawn).toMatchObject({ full: 10, box: 0, hidden: 10 });
    expect(list[3].faceProxy!.layers.isEnabled(0)).toBe(true); // vyjmutý se kreslí zvlášť
    // přiblížení: drobné díly blízko kamery se zase kreslí
    cam.position.set(20, 0, 210);
    cam.updateMatrixWorld(true);
    b.prepare(cam, 800);
    expect(b.drawn.full).toBeGreaterThan(b.drawn.hidden);
    // klid: vše v pohledu plnou sítí, vyjmutý (list[3]) v dávce chybí
    cam.position.set(200, 0, 3000);
    cam.updateMatrixWorld(true);
    b.quality = REST;
    b.prepare(cam, 800);
    expect(b.drawn).toMatchObject({ full: 19, lod: 0, box: 0, hidden: 0 });
    b.dispose();
  });

  it("malé díly jako obálka jedním voláním karty, střední hrubší sítí, mimo pohled nic; hrany jen u plné sítě", () => {
    const b = new AsmBatcher();
    const lod = new THREE.BoxGeometry(400, 400, 400);
    lod.deleteAttribute("uv");
    const ball = { geo: new THREE.SphereGeometry(200, 40, 30), edges: box().edges };
    ball.geo.deleteAttribute("uv");
    const small = { geo: new THREE.SphereGeometry(4, 40, 30), edges: box().edges };
    small.geo.deleteAttribute("uv");
    const list = [...items(5, [ball], { lod }), ...items(30, [small]), ...items(4, [ball], { matrix: new THREE.Matrix4().makeTranslation(0, 1e6, 0) })];
    b.update(list, { display: "shadedEdges", clipping: [] });
    const cam = new THREE.PerspectiveCamera(45, 1, 1, 1e7);
    cam.position.set(200, 0, 3000);
    cam.updateMatrixWorld(true);
    b.quality = { lod: 120, box: 8, cull: 0 };
    b.prepare(cam, 800);
    expect(b.drawn).toEqual({ full: 0, lod: 5, box: 30, hidden: 4, triangles: 5 * 12 + 30 * 12 });
    const boxes = b.group.children.find((o) => (o as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh;
    expect(boxes.count).toBe(30);
    // kvádr má polohu a rozměr obálky dílu (±4 mm kolem x = 20)
    const m = new THREE.Matrix4();
    boxes.getMatrixAt(1, m);
    const bb = new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5)).applyMatrix4(m);
    expect(bb.min.x).toBeCloseTo(16, 1);
    expect(bb.max.x).toBeCloseTo(24, 1);
    const lines = batches(b).find((x) => (x as unknown as { isLineSegments?: boolean }).isLineSegments)! as unknown as { _multiDrawCount: number };
    expect(lines._multiDrawCount).toBe(0);
    b.quality = REST;
    b.prepare(cam, 800);
    expect(b.drawn).toMatchObject({ full: 35, lod: 0, box: 0, hidden: 4 });
    expect(lines._multiDrawCount).toBe(35);
    expect(boxes.visible).toBe(false);
    b.dispose();
  });

  it("A3: 30 000 výskytů šroubu = jedna geometrie; přestavba a příprava snímku nerostou s N²", () => {
    const b = new AsmBatcher();
    const list = items(30000, [box()]);
    let t0 = performance.now();
    b.update(list, { display: "shadedEdges", clipping: [] });
    b.update(list, { display: "shadedEdges", clipping: [] });
    expect(performance.now() - t0).toBeLessThan(3000); // dřív řazení volných čísel při každé instanci: desítky sekund
    expect(b.stats).toMatchObject({ geometries: 2, instances: 60000, vertices: 24 + 4 });
    const faces = batches(b).find((m) => m.isMesh)!;
    expect(faces.geometry.getAttribute("position").count).toBeLessThan(10000); // kapacita sítě nezávisí na počtu výskytů
    const cam = new THREE.PerspectiveCamera(45, 1, 1, 1e7);
    cam.position.set(300000, 0, 900000);
    cam.updateMatrixWorld(true);
    t0 = performance.now();
    for (let i = 0; i < 20; i++) b.prepare(cam, 800);
    expect((performance.now() - t0) / 20).toBeLessThan(40);
    b.dispose();
  }, 60000);

  it("500 komponent ze 3 dílů = 2 dávky (tělesa + hrany), geometrie každého dílu jen jednou", () => {
    const b = new AsmBatcher();
    const shapes = [box(), box(), box()];
    const list = items(500, shapes);
    b.update(list, { display: "shadedEdges", clipping: [] });
    expect(batches(b).length).toBe(2);
    expect(b.stats.geometries).toBe(6);
    expect(b.stats.instances).toBe(1000);
    expect(batches(b).every((m) => m.instanceCount === 500)).toBe(true);
    // zástupné objekty se nekreslí (kamera vidí jen vrstvu 0), ale raycast je najde
    expect(list.every((it) => it.faceProxy!.layers.mask === 1 << PROXY_LAYER)).toBe(true);
    const lines = batches(b).find((m) => (m as unknown as { isLineSegments?: boolean }).isLineSegments)!;
    expect((lines as unknown as { isMesh: boolean }).isMesh).toBe(false);
    b.dispose();
  });

  it("vyjmutí komponenty: kreslí se zvlášť, její kopie v dávce je skrytá; zpět do dávky", () => {
    const b = new AsmBatcher();
    const list = items(10, [box()]);
    b.update(list, { display: "shadedEdges", clipping: [] });
    const p = list[3].faceProxy!;
    expect(b.solo(p, true)).toBe(true);
    expect(p.layers.isEnabled(0)).toBe(true);
    const faces = batches(b).find((m) => m.isMesh)!;
    const visible = () => Array.from({ length: 10 }, (_, i) => faces.getVisibleAt(i)).filter(Boolean).length;
    expect(visible()).toBe(9);
    expect(b.solo(p, true)).toBe(false);
    expect(b.solo(p, false)).toBe(true);
    expect(visible()).toBe(10);
    expect(p.layers.isEnabled(0)).toBe(false);
    b.dispose();
  });

  it("průhledné komponenty ve vlastní dávce, Stínovaný bez hran, drátový model bez těles", () => {
    const b = new AsmBatcher();
    const s = [box()];
    b.update([...items(5, s), ...items(3, s, { faceAlpha: 0.3 })], { display: "shadedEdges", clipping: [] });
    expect(batches(b).length).toBe(3);
    b.update(items(8, s, { edgeColor: null }), { display: "shaded", clipping: [] });
    expect(batches(b).length).toBe(1);
    b.update(items(8, s, { faceColor: null }), { display: "wireframe", clipping: [] });
    expect(batches(b).length).toBe(1);
    expect(batches(b)[0].isMesh).toBe(false);
    b.dispose();
  });

  it("načítání po dávkách: přibývající díly se vejdou nebo se dávka založí znovu s rezervou; řez nastaví rovinu materiálu", () => {
    const b = new AsmBatcher();
    const shapes = Array.from({ length: 40 }, () => box());
    for (let n = 4; n <= 40; n += 6) {
      b.update(items(n * 2, shapes.slice(0, n)), { display: "shadedEdges", clipping: [] });
      expect(b.stats.geometries).toBe(n * 2);
      expect(batches(b).find((m) => m.isMesh)!.instanceCount).toBe(n * 2);
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 5);
    b.update(items(10, shapes), { display: "shadedEdges", clipping: [plane] });
    expect(batches(b).every((m) => (m.material as THREE.Material).clippingPlanes?.[0] === plane)).toBe(true);
    b.dispose();
  });

  it("pomocná jádra pro načtení sestavy: jen velké sestavy, podle jader a paměti", () => {
    expect(helperCount(10, 8, 8)).toBe(0);
    expect(helperCount(300, 8, 8)).toBe(3);
    expect(helperCount(300, 2, 8)).toBe(1);
    expect(helperCount(300, 1, 8)).toBe(0);
    expect(helperCount(300, 8, 2)).toBe(0);
    expect(helperCount(30, 8, 8)).toBe(2);
    // pár těžkých dílů: jádra se přidají, až když fronta čeká; slabé zařízení zůstává u jednoho
    expect(lateHelpers(0, 8, 8)).toBe(0);
    expect(lateHelpers(2, 8, 8)).toBe(2);
    expect(lateHelpers(9, 8, 8)).toBe(3);
    expect(lateHelpers(9, 2, 8)).toBe(1);
    expect(lateHelpers(9, 8, 2)).toBe(0);
  });
});

describe("části dávky (vlna 26, A6)", () => {
  it("plná část se při přidání dílů znovu nezakládá – posílá se jen rozdělaná", async () => {
    const { SHARD_V } = await import("./asm-batch");
    const big = (n: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(300), 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
      g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
      return g;
    };
    const mk = (g: THREE.BufferGeometry, i: number) => ({ id: `d${i}`, geo: g, edges: null, matrix: new THREE.Matrix4(), faceColor: new THREE.Color(1, 0, 0), faceAlpha: 1, edgeColor: null, edgeAlpha: 1, faceProxy: new THREE.Object3D(), edgeProxy: null });
    const items = Array.from({ length: 5 }, (_, i) => mk(big(SHARD_V / 2 - 10), i));
    const b = new AsmBatcher();
    b.update(items.slice(0, 3), { display: "shaded", clipping: [] });
    const first = b.group.children.slice();
    expect(first.length).toBe(2); // 2 díly + 1 díl
    b.update(items, { display: "shaded", clipping: [] });
    expect(b.group.children.length).toBe(3);
    expect(b.group.children).toContain(first[0]); // plná část zůstala
    // díl odebraný ze sestavy: prázdná část zmizí, ostatní zůstanou
    b.update(items.slice(0, 2), { display: "shaded", clipping: [] });
    expect(b.group.children).toEqual([first[0]]);
    b.dispose();
  });
});

describe("příprava karty předem (vlna 27)", () => {
  const run = async (o: { used?: boolean; view?: THREE.Camera | null } = {}) => {
    const b = new AsmBatcher();
    if (o.used) b.update(items(9, [box()]), { display: "shadedEdges", clipping: [] });
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(45, 1, 1, 1e5);
    cam.position.set(100, 200, 300);
    cam.lookAt(0, 0, 0);
    const drawn: { kind: string; count: number; inView: boolean }[] = [];
    const renderer = {
      compileAsync: async () => undefined,
      render(sc: THREE.Scene, c: THREE.Camera) {
        sc.updateMatrixWorld();
        const [g] = sc.children;
        const vis = g.children.filter((x) => x.visible);
        expect(vis).toHaveLength(1);
        const m = vis[0] as THREE.Mesh & { isBatchedMesh?: boolean; isInstancedMesh?: boolean; isLineSegments?: boolean; _multiDrawCount?: number; _multiDrawCounts?: Int32Array };
        const p = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
        const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
        drawn.push({ kind: `${m.isBatchedMesh ? "batch" : m.isInstancedMesh ? "boxes" : "solo"}${m.isLineSegments ? "-lines" : ""}`, count: m._multiDrawCount === 1 ? m._multiDrawCounts![0] : -1, inView: f.intersectsSphere(new THREE.Sphere(p, 10)) });
      },
    };
    await b.warmup(renderer as unknown as THREE.WebGLRenderer, cam, scene, () => (o.view === undefined ? cam : o.view));
    expect(scene.children).toHaveLength(0);
    return drawn;
  };
  it("každý druh kreslení se jednou nakreslí mimo záběr, po jednom na snímek, a ve scéně nic nezůstane", async () => {
    const d = await run();
    expect(d.map((x) => x.kind).sort()).toEqual(["batch", "batch-lines", "boxes", "solo", "solo-lines"]);
    expect(d.every((x) => !x.inView)).toBe(true);
    expect(d.find((x) => x.kind === "batch")!.count).toBe(36);
    expect(d.find((x) => x.kind === "batch-lines")!.count).toBe(2);
  });
  it("když se sestava už kreslí nebo okno zaniklo, nedělá se nic", async () => {
    expect(await run({ used: true })).toEqual([]);
    expect(await run({ view: null })).toEqual([]);
  });
});
