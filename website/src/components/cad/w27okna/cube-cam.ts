/**
 * Kamera pro pohledovou kostku (OK27-03): plynulý přechod na nový pohled, směr hrany / rohu, pootočení obrazu o 90° a otáčení
 * tažením za kostku. Konečný pohled nastaví předaná funkce (`fitTo`, `lookFrom`…), přechod k němu jen dojede – výsledek je tedy
 * přesně stejný jako u tlačítek na kartě Zobrazení. „Omezit pohyb“ v systému = skok bez přechodu.
 */
import * as THREE from "three";
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { faceOn, rolledUp, type V3 } from "@/cad/w27okna/cube";

export type CubeScene = { persp: THREE.PerspectiveCamera; orthoCam: THREE.OrthographicCamera; camera: THREE.Camera; controls: OrbitControls; render: () => void };
type Shot = { q: THREE.Quaternion; t: THREE.Vector3; d: number; z: number; up: THREE.Vector3; p: THREE.Vector3; near: number; far: number };
/** vnitřní části OrbitControls: osa otáčení se tam počítá jen při založení, pootočený obraz ji potřebuje změnit */
type Inner = { _quat: THREE.Quaternion; _quatInverse: THREE.Quaternion; _rotateLeft: (a: number) => void; _rotateUp: (a: number) => void };

const Z = new THREE.Vector3(0, 0, 1);
const MS = 260;

/** osa „nahoru“ obou kamer i otáčení */
export function setCamUp(s: CubeScene, up: THREE.Vector3 = Z) {
  if (s.persp.up.distanceToSquared(up) < 1e-12) return;
  s.persp.up.copy(up).normalize();
  s.orthoCam.up.copy(s.persp.up);
  const c = s.controls as unknown as Inner;
  c._quat.setFromUnitVectors(s.persp.up, new THREE.Vector3(0, 1, 0));
  c._quatInverse.copy(c._quat).invert();
}

export function cubeCam(get: () => CubeScene | null, updateOrtho: () => void) {
  let token = 0;
  const half = (s: CubeScene) => Math.tan((s.persp.fov * Math.PI) / 360);
  const grab = (s: CubeScene): Shot => {
    s.camera.updateMatrixWorld();
    const ortho = s.camera === s.orthoCam;
    return { q: s.camera.quaternion.clone(), t: s.controls.target.clone(), d: ortho ? s.orthoCam.top / half(s) : s.camera.position.distanceTo(s.controls.target), z: s.orthoCam.zoom, up: s.persp.up.clone(), p: s.camera.position.clone(), near: s.persp.near, far: s.persp.far };
  };
  const place = (s: CubeScene, t: THREE.Vector3, p: THREE.Vector3, z: number, up: THREE.Vector3) => {
    setCamUp(s, up);
    s.controls.target.copy(t);
    s.persp.position.copy(p);
    s.orthoCam.position.copy(p);
    s.orthoCam.zoom = z;
    updateOrtho();
    s.controls.update();
    s.render();
  };
  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  /** provede `apply` a k jeho výsledku plynule dojede z dosavadního pohledu */
  const fly = (apply: () => void) => {
    const s = get();
    token++;
    if (!s) return apply();
    const a = grab(s);
    apply();
    if (reduced()) return;
    const b = grab(s);
    const my = token;
    const t0 = performance.now();
    const stop = () => void token++;
    const dom = s.controls.domElement as HTMLElement;
    dom.addEventListener("pointerdown", stop, { once: true, capture: true });
    dom.addEventListener("wheel", stop, { once: true, capture: true, passive: true });
    const done = () => {
      dom.removeEventListener("pointerdown", stop, { capture: true });
      dom.removeEventListener("wheel", stop, { capture: true });
    };
    const q = new THREE.Quaternion();
    const step = () => {
      if (my !== token || get() !== s) return done();
      const k = Math.min(1, (performance.now() - t0) / MS);
      if (k >= 1) {
        done();
        return place(s, b.t, b.p, b.z, b.up);
      }
      const e = 1 - (1 - k) ** 3;
      q.slerpQuaternions(a.q, b.q, e);
      const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const t = a.t.clone().lerp(b.t, e);
      place(s, t, t.clone().addScaledVector(dir, a.d + (b.d - a.d) * e), a.z + (b.z - a.z) * e, new THREE.Vector3(0, 1, 0).applyQuaternion(q));
      requestAnimationFrame(step);
    };
    step();
  };
  /** směr pohledu a osa „nahoru“ se zachovanou vzdáleností */
  const look = (s: CubeScene, dir: V3, up: V3 | null) => {
    const a = grab(s);
    const d = new THREE.Vector3(...dir).normalize();
    let axis = Z;
    if (up && Math.abs(d.z) > 0.999) d.addScaledVector(new THREE.Vector3(...up), d.z > 0 ? -1e-4 : 1e-4).normalize(); // shora a zdola: natočení dává nepatrný sklon
    else if (up) axis = new THREE.Vector3(...up);
    place(s, a.t, a.t.clone().addScaledVector(d, a.d), a.z, axis);
  };
  return {
    fly,
    look: (dir: V3) => {
      const s = get();
      if (s) look(s, dir, null);
    },
    /** pootočí obraz o 90°; mimo čelný pohled nic */
    roll: (clockwise: boolean) => {
      const s = get();
      if (!s) return;
      s.camera.updateMatrixWorld();
      const e = s.camera.matrixWorldInverse.elements;
      const f = faceOn([e[0], e[4], e[8]], [e[1], e[5], e[9]], [e[2], e[6], e[10]]);
      if (f) fly(() => look(s, f.dir, rolledUp(f.right, clockwise)));
    },
    orbit: (dx: number, dy: number) => {
      const s = get();
      if (!s) return;
      token++;
      const c = s.controls as unknown as Inner;
      c._rotateLeft(dx * 0.012);
      c._rotateUp(dy * 0.012);
      s.controls.update();
      s.render();
    },
  };
}
