/**
 * Komponenty velké sestavy pod kurzorem (vlna 26, A3/A6): obalové koule všech objektů sestavy v číselných polích, aby najetí
 * myší a výběr neprocházely 30 000 objektů s maticemi. Objekty kreslené zvlášť (vybraná, tažená gizmem) se vrací vždy.
 */
import * as THREE from "three";
import { nearRay } from "@/cad/w26vykon/near-ray";

/** od kolika objektů se předvýběr používá (menší sestavy beze změny) */
export const PICK_MIN = 200;

export type Picked<V> = { mesh: THREE.Mesh; edges: THREE.LineSegments; view: V };
/** rozdělaný seznam: staví se stranou a platí, až když je celý */
export type PickDraft<V> = { objs: Picked<V>[]; c: Float32Array; r: Float32Array; byId: Map<string, Picked<V>>; byTop: Map<string, Picked<V>[]> };
const sp = new THREE.Sphere();

export class PickIndex<V> {
  private c: Float32Array = new Float32Array(0);
  private r: Float32Array = new Float32Array(0);
  private objs: Picked<V>[] = [];
  /** objekt dílu podle id listu */
  byId = new Map<string, Picked<V>>();
  /** díly podle komponenty nejvyšší úrovně */
  byTop = new Map<string, Picked<V>[]>();

  get all(): readonly Picked<V>[] {
    return this.objs;
  }

  static draft<V>(n: number): PickDraft<V> {
    return { objs: [], c: new Float32Array(n * 3), r: new Float32Array(n).fill(-1), byId: new Map(), byTop: new Map() };
  }
  /** přidá díl do rozdělaného seznamu; vrací jeho obalovou kouli ve světě (platí do dalšího volání) */
  static add<V>(d: PickDraft<V>, o: Picked<V>): THREE.Sphere | null {
    const i = d.objs.push(o) - 1;
    const { id, topId } = o.mesh.userData as { id: string; topId: string };
    d.byId.set(id, o);
    const top = d.byTop.get(topId);
    if (top) top.push(o);
    else d.byTop.set(topId, [o]);
    const g = o.mesh.geometry;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingSphere) return null;
    sp.copy(g.boundingSphere).applyMatrix4(o.mesh.matrix);
    if (!(sp.radius >= 0)) return null;
    sp.center.toArray(d.c, i * 3);
    d.r[i] = sp.radius;
    return sp;
  }
  set(d: PickDraft<V>) {
    ({ objs: this.objs, c: this.c, r: this.r, byId: this.byId, byTop: this.byTop } = d);
  }

  /** díly, které paprsek míjí nejvýš o `px` pixelů (+ `pad` jednotek); `pxPerUnit` = pixely na jednotku ve vzdálenosti 1 (perspektiva), nebo kdekoli */
  near(ray: THREE.Ray, persp: boolean, pxPerUnit: number, px = 0, pad = 0): Picked<V>[] {
    if (this.objs.length < PICK_MIN) return this.objs;
    const w = pxPerUnit > 0 ? px / pxPerUnit : 0;
    const hit = new Set(nearRay(this.objs.length, this.c, this.r, ray, pad + (persp ? 0 : w), persp ? w : 0));
    return this.objs.filter((o, i) => hit.has(i) || o.mesh.layers.isEnabled(0));
  }
}
