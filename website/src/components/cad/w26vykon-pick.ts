/**
 * Komponenty velké sestavy pod kurzorem (vlna 26, A3/A6): obalové koule všech objektů sestavy v číselných polích, aby najetí
 * myší a výběr neprocházely 30 000 objektů s maticemi. Objekty kreslené zvlášť (vybraná, tažená gizmem) se vrací vždy.
 */
import * as THREE from "three";
import { nearRay } from "@/cad/w26vykon/near-ray";

/** od kolika objektů se předvýběr používá (menší sestavy beze změny) */
export const PICK_MIN = 200;

export class PickIndex<V> {
  private c = new Float32Array(0);
  private r = new Float32Array(0);
  private objs: { mesh: THREE.Mesh; edges: THREE.LineSegments; view: V }[] = [];
  /** objekt dílu podle id listu */
  readonly byId = new Map<string, { mesh: THREE.Mesh; edges: THREE.LineSegments; view: V }>();

  set(list: { mesh: THREE.Mesh; edges: THREE.LineSegments; view: V }[]) {
    this.objs = list;
    this.byId.clear();
    this.c = new Float32Array(list.length * 3);
    this.r = new Float32Array(list.length).fill(-1);
    const sp = new THREE.Sphere();
    list.forEach((o, i) => {
      this.byId.set(o.mesh.userData.id as string, o);
      const g = o.mesh.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (!g.boundingSphere) return;
      sp.copy(g.boundingSphere).applyMatrix4(o.mesh.matrix);
      if (!(sp.radius >= 0)) return;
      this.c[i * 3] = sp.center.x;
      this.c[i * 3 + 1] = sp.center.y;
      this.c[i * 3 + 2] = sp.center.z;
      this.r[i] = sp.radius;
    });
  }

  /** díly, které paprsek míjí nejvýš o `px` pixelů (+ `pad` jednotek); `pxPerUnit` = pixely na jednotku ve vzdálenosti 1 (perspektiva), nebo kdekoli */
  near(ray: THREE.Ray, persp: boolean, pxPerUnit: number, px = 0, pad = 0): { mesh: THREE.Mesh; edges: THREE.LineSegments; view: V }[] {
    if (this.objs.length < PICK_MIN) return this.objs;
    const w = pxPerUnit > 0 ? px / pxPerUnit : 0;
    const hit = new Set(nearRay(this.objs.length, this.c, this.r, ray, pad + (persp ? 0 : w), persp ? w : 0));
    return this.objs.filter((o, i) => hit.has(i) || o.mesh.layers.isEnabled(0));
  }
}
