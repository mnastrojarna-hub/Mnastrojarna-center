/**
 * Telefon: díl, který byl vidět celý, má být vidět celý i po otevření spodního okna (nižší obraz) a po přidání prvku, který ho
 * zvětší. Přiblížený detail se nemění – kdo část dílu schválně nevidí, tomu se pohled nepřerovná.
 */
import * as THREE from "three";

const q = new THREE.Vector3();
/** celá obálka leží v obraze kamery */
export function wholeSeen(cam: THREE.Camera, b: THREE.Box3): boolean {
  if (b.isEmpty()) return false;
  cam.updateMatrixWorld();
  for (let i = 0; i < 8; i++) {
    q.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam);
    if (Math.abs(q.x) > 1 || Math.abs(q.y) > 1 || q.z > 1) return false;
  }
  return true;
}
