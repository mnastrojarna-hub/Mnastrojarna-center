import * as THREE from "three";
import { toWorld } from "@/cad/defaults";
import { entityPath } from "@/cad/sketch";
import type { SketchF } from "@/cad/w28profil/chosen";

/** OP28: do záběru patří i skici viditelné vedle prvního tělesa – jinak vybraná skica zmizí za okrajem. */
export function withSketches(s: { center: THREE.Vector3; radius: number }, sketches: SketchF[]) {
  const box = new THREE.Box3();
  for (const sk of sketches) for (const e of sk.entities) if (!e.construction) for (const q of entityPath(e).pts) box.expandByPoint(new THREE.Vector3(...toWorld(sk.plane, q)));
  if (box.isEmpty()) return;
  const all = new THREE.Sphere(s.center.clone(), s.radius).union(box.getBoundingSphere(new THREE.Sphere()));
  s.center.copy(all.center);
  s.radius = all.radius;
}
