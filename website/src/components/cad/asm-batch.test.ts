// Dávky velké sestavy (kolo 17f): sdílená geometrie opakovaných dílů, zástupné objekty mimo kreslenou vrstvu, vyjmutí
// komponenty (vybraná / tažená) a růst kapacity při načítání po dávkách.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { AsmBatcher, PROXY_LAYER, type BatchItem } from "./asm-batch";
import { helperCount } from "./import-watch";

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
  it("během pohybu se dočasně skryjí jen drobné díly (ne vyjmuté), po zastavení se vrátí", () => {
    const b = new AsmBatcher();
    const big = { geo: new THREE.BoxGeometry(400, 400, 400), edges: box().edges };
    const tiny = { geo: new THREE.BoxGeometry(1, 1, 1), edges: box().edges };
    const list = items(20, [big, tiny]);
    b.update(list, { display: "shadedEdges", clipping: [] });
    b.solo(list[3].faceProxy!, true); // vybraný drobný díl
    const cam = new THREE.PerspectiveCamera(45, 1, 1, 1e6);
    cam.position.set(200, 0, 3000);
    cam.updateMatrixWorld(true);
    const faces = batches(b).find((m) => m.isMesh)!;
    const visible = () => Array.from({ length: 20 }, (_, i) => faces.getVisibleAt(i));
    expect(b.cullSmall(cam, 800, 3)).toBe(9);
    expect(visible().filter((v, i) => i % 2 === 0 && v).length).toBe(10);
    expect(visible()[3]).toBe(false); // vyjmutý se kreslí zvlášť (jeho kopie zůstává skrytá)
    expect(visible().filter(Boolean).length).toBe(10);
    // přiblížení: drobné díly blízko kamery se zase kreslí
    cam.position.set(0, 0, 10);
    cam.updateMatrixWorld(true);
    expect(b.cullSmall(cam, 800, 3)).toBeLessThan(9);
    expect(b.uncull()).toBe(true);
    expect(visible().filter(Boolean).length).toBe(19);
    expect(b.uncull()).toBe(false);
    b.dispose();
  });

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
  });
});
