/**
 * Vlna 28, SI28-13 – vrstva proudění ve 3D okně: řez rychlostí, proudnice a částice, které po nich plynou. Částice běží jen když je
 * uživatel chce, nemá v systému omezené animace a stránka je vidět; na pomalém počítači (bez grafické karty) se samy zastaví.
 */
import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { along, toModel, type Stream } from "@/cad/w28tunel/field";
import type { TunnelOut } from "@/cad/w28tunel/job";
import { bandOf, BANDS, linearColors } from "@/cad/w28pevnost/picture";

export type FlowScene = { axes: TunnelOut["axes"]; streams: Stream[]; slice: { x: Float32Array; t: Uint32Array; c: Float32Array } | null; top: number; move: boolean };
/** vrstva pro 3D okno: vloží se do scény a vrátí úklid */
export type Overlay = (scene: THREE.Scene, render: () => void) => () => void;
export const calm = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const EACH = 33;
const SLOW = 90;

export function flowLayer(f: FlowScene, moving?: (on: boolean) => void): Overlay {
  return (scene, render) => {
    const g = new THREE.Group();
    g.name = "flow-layer";
    const [a, b, c] = f.axes;
    g.applyMatrix4(new THREE.Matrix4().set(a[0], b[0], c[0], 0, a[1], b[1], c[1], 0, a[2], b[2], c[2], 0, 0, 0, 0, 1));
    const trash: { dispose(): void }[] = [];
    if (f.slice) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(f.slice.x, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(linearColors(f.slice.c), 3));
      geo.setIndex(new THREE.BufferAttribute(f.slice.t, 1));
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: 0.88 });
      const m = new THREE.Mesh(geo, mat);
      m.name = "flow-slice";
      m.renderOrder = 2;
      g.add(m);
      trash.push(geo, mat);
    }
    if (f.streams.length) {
      const [pos, col]: [number[], number[]] = [[], []];
      for (const s of f.streams) {
        const rgb = Array.from(s.s, (v) => BANDS[bandOf(v, f.top)].map((q) => q / 255));
        for (let i = 0; i + 1 < s.s.length; i++) {
          for (let k = 0; k < 6; k++) pos.push(s.p[3 * i + k]);
          col.push(...rgb[i], ...rgb[i + 1]);
        }
      }
      const geo = new LineSegmentsGeometry();
      geo.setPositions(pos);
      geo.setColors(linearColors(Float32Array.from(col)));
      const mat = new LineMaterial({ vertexColors: true, linewidth: 1.8, worldUnits: false, toneMapped: false });
      const l = new LineSegments2(geo, mat);
      l.raycast = () => undefined;
      l.renderOrder = 3;
      g.add(l);
      trash.push(geo, mat);
    }
    scene.add(g);
    let timer = 0;
    let gone = false;
    const run = f.move && f.streams.length > 0 && !calm();
    if (run) {
      const GAP = Math.max(...f.streams.map((s) => s.t[s.t.length - 1])) / 7;
      const spots = f.streams.flatMap((s) => Array.from({ length: Math.max(1, Math.ceil(s.t[s.t.length - 1] / GAP)) }, (_, i) => ({ s, at: i * GAP })));
      const pos = new Float32Array(3 * spots.length);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ color: 0x1b2430, size: 5, sizeAttenuation: false, toneMapped: false });
      const dots = new THREE.Points(geo, mat);
      dots.frustumCulled = false;
      dots.raycast = () => undefined;
      dots.renderOrder = 4;
      g.add(dots);
      trash.push(geo, mat);
      let clock = 0;
      let last = performance.now();
      let slow = 0;
      const place = () => {
        spots.forEach((q, i) => {
          const end = q.s.t[q.s.t.length - 1];
          // každá částice obíhá v násobku rozestupu, takže mezery zůstávají stejné
          along(q.s, (q.at + clock) % (Math.ceil(end / GAP) * GAP), pos, 3 * i);
        });
        geo.attributes.position.needsUpdate = true;
      };
      const tick = () => {
        if (gone) return;
        timer = window.setTimeout(() => requestAnimationFrame(tick), EACH);
        const t = performance.now();
        const dt = Math.min(100, t - last);
        last = t;
        if (document.hidden) return;
        clock += (dt / 1000) * (GAP / 1.1);
        place();
        render();
        const cost = performance.now() - t;
        slow = cost > SLOW ? slow + 1 : 0;
        if (slow < 4) return;
        gone = true;
        window.clearTimeout(timer);
        g.remove(dots);
        render();
        moving?.(false);
      };
      place();
      timer = window.setTimeout(() => requestAnimationFrame(tick), EACH);
    }
    moving?.(run);
    render();
    return () => {
      gone = true;
      window.clearTimeout(timer);
      scene.remove(g);
      for (const t of trash) t.dispose();
      render();
    };
  };
}
export const modelPoint = toModel;
