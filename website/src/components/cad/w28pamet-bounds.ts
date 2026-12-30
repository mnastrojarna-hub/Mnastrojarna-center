/**
 * Vlna 28 (VE28-02): obálky sítě dílu se počítají jednou. Přepnutí záložky zakládá geometrii 3D okna znovu nad týmiž poli a
 * procházelo pokaždé všechny body všech dílů – u sestavy s 1 411 součástmi čtvrtina zaseknutí okna.
 */
import * as THREE from "three";

const memo = new WeakMap<object, { sphere: THREE.Sphere; box: THREE.Box3 }>();
/** nastaví geometrii obalovou kouli i kvádr podle pole bodů (`vertices` = pole, ze kterého geometrie je) */
export function setBounds(geo: THREE.BufferGeometry, vertices: Float32Array): void {
  let b = memo.get(vertices);
  if (!b) {
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    memo.set(vertices, (b = { sphere: geo.boundingSphere!.clone(), box: geo.boundingBox!.clone() }));
    return;
  }
  geo.boundingSphere = b.sphere.clone();
  geo.boundingBox = b.box.clone();
}
