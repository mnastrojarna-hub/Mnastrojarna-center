/**
 * Lehký zástupný objekt dílu velké sestavy (VE28-02). Plný objekt three.js má přes dvacet vlastních podobjektů (poloha, otočení, tři
 * matice, události…), z nichž zástupce dávky potřebuje jen matici, vrstvu a údaje dílu: 60 000 plných objektů zaměstnalo správce
 * paměti na stovky milisekund. Lehký objekt dědí všechno ostatní z jednoho společného vzoru – nic z toho se u zástupců nemění.
 */
import * as THREE from "three";
import { enableBvhRaycast } from "../ray-bvh";

const make = <T extends THREE.Mesh | THREE.LineSegments>(o: T): T => {
  o.matrixAutoUpdate = false;
  o.matrixWorldNeedsUpdate = false;
  enableBvhRaycast(o);
  return o;
};
const face = make(new THREE.Mesh());
const edge = make(new THREE.LineSegments());

/** `mtx` = matice dílu ve světě (skupina sestavy leží v počátku); objekt ji převezme */
function light<T extends THREE.Mesh | THREE.LineSegments>(proto: T, geo: THREE.BufferGeometry, mat: THREE.Material, mtx: THREE.Matrix4, data: Record<string, unknown>): T {
  const o = Object.create(proto) as T;
  o.geometry = geo;
  o.material = mat;
  o.matrix = mtx;
  o.matrixWorld = mtx;
  o.layers = new THREE.Layers();
  o.userData = data;
  return o;
}
export const lightMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, mtx: THREE.Matrix4, data: Record<string, unknown>): THREE.Mesh => light(face, geo, mat, mtx, data);
export const lightEdges = (geo: THREE.BufferGeometry, mat: THREE.Material, mtx: THREE.Matrix4, data: Record<string, unknown>): THREE.LineSegments => light(edge, geo, mat, mtx, data);
