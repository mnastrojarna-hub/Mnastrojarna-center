/**
 * Vlna 28, SI28-13 – vrstva proudění ve 3D okně: řez rychlostí, proudnice a částice, které po nich plynou. Částice běží jen když je
 * uživatel chce, nemá v systému omezené animace a stránka je vidět; na pomalém počítači (bez grafické karty) se samy zastaví.
 */
import { afterGpu } from "../gpu-pace";
import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { along, toModel, type Stream } from "@/cad/w28tunel/field";
import type { TunnelOut } from "@/cad/w28tunel/job";
import { bandOf, BANDS, linearColors } from "@/cad/w28pevnost/picture";

export type FlowScene = { axes: TunnelOut["axes"]; streams: Stream[]; slice: { x: Float32Array; t: Uint32Array; c: Float32Array } | null; top: number; move: boolean; /** proudění uvnitř dílu: kreslí se i přes stěny */ inside?: boolean };
/** číslo otvoru ve 3D okně */
export type Tag = { at: readonly number[]; text: string; color: string };
/** vrstva pro 3D okno: vloží se do scény a vrátí úklid */
export type Overlay = (scene: THREE.Scene, render: () => void) => () => void;
export const calm = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const EACH = 33;
const SLOW = 90;

const TAG = 64;
/** čísla otvorů – stále stejně velká a vždy vidět */
export function tagLayer(tags: Tag[]): Overlay {
  return (scene, render) => {
    const g = new THREE.Group();
    g.name = "opening-tags";
    for (const t of tags) {
      const c = document.createElement("canvas");
      c.width = c.height = TAG;
      const x = c.getContext("2d");
      if (!x) continue;
      x.fillStyle = t.color;
      x.beginPath();
      x.arc(TAG / 2, TAG / 2, TAG / 2 - 3, 0, 2 * Math.PI);
      x.fill();
      x.lineWidth = 4;
      x.strokeStyle = "#fff";
      x.stroke();
      x.fillStyle = "#fff";
      x.font = `bold ${t.text.length > 1 ? 30 : 38}px Roboto, Arial, sans-serif`;
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(t.text, TAG / 2, TAG / 2 + 2);
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, sizeAttenuation: false, toneMapped: false }));
      s.position.set(t.at[0], t.at[1], t.at[2]);
      s.scale.setScalar(innerWidth < 640 ? 0.05 : 0.032);
      s.renderOrder = 30;
      s.raycast = () => undefined;
      g.add(s);
    }
    scene.add(g);
    render();
    return () => {
      scene.remove(g);
      for (const s of g.children as THREE.Sprite[]) {
        s.material.map?.dispose();
        s.material.dispose();
      }
      render();
    };
  };
}
export const both = (...l: Overlay[]): Overlay => (scene, render) => {
  const off = l.map((o) => o(scene, render));
  return () => off.forEach((f) => f());
};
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
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: f.inside ? 1 : 0.88, depthTest: !f.inside });
      const m = new THREE.Mesh(geo, mat);
      m.name = "flow-slice";
      m.renderOrder = f.inside ? 6 : 2;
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
      const mat = new LineMaterial({ vertexColors: true, linewidth: 1.8, worldUnits: false, toneMapped: false, depthTest: !f.inside });
      const l = new LineSegments2(geo, mat);
      l.raycast = () => undefined;
      l.renderOrder = f.inside ? 7 : 3;
      g.add(l);
      trash.push(geo, mat);
    }
    scene.add(g);
    let timer = 0;
    let gone = false;
    let waiting = () => {};
    const run = f.move && f.streams.length > 0 && !calm();
    if (run) {
      const GAP = Math.max(...f.streams.map((s) => s.t[s.t.length - 1])) / 7;
      const spots = f.streams.flatMap((s) => Array.from({ length: Math.max(1, Math.ceil(s.t[s.t.length - 1] / GAP)) }, (_, i) => ({ s, at: i * GAP })));
      const pos = new Float32Array(3 * spots.length);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({ color: 0x1b2430, size: 5, sizeAttenuation: false, toneMapped: false, depthTest: !f.inside });
      const dots = new THREE.Points(geo, mat);
      dots.frustumCulled = false;
      dots.raycast = () => undefined;
      let asked = 0;
      // `render()` snímek jen objedná: dokreslení se měří od chvíle, kdy se body opravdu vykreslily
      dots.onAfterRender = (r) => {
        const from = asked;
        asked = 0;
        if (from) waiting = afterGpu(r.getContext(), () => drawn(performance.now() - from));
      };
      dots.renderOrder = f.inside ? 8 : 4;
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
      const next = () => { timer = window.setTimeout(() => requestAnimationFrame(tick), EACH); };
      const tick = () => {
        if (gone) return;
        const t = performance.now();
        const dt = Math.min(100, t - last);
        last = t;
        if (document.hidden) return next();
        clock += (dt / 1000) * (GAP / 1.1);
        place();
        asked = t;
        render();
      };
      // další snímek až po dokreslení předchozího; zařízení, které nestíhá ani tak, dostane stojící obraz
      const drawn = (cost: number) => {
        if (gone) return;
        slow = cost > SLOW ? slow + 1 : 0;
        if (slow < 4 && cost < 8 * SLOW) return next();
        gone = true;
        g.remove(dots);
        render();
        moving?.(false);
      };
      place();
      next();
    }
    moving?.(run);
    render();
    return () => {
      gone = true;
      window.clearTimeout(timer);
      waiting();
      scene.remove(g);
      for (const t of trash) t.dispose();
      render();
    };
  };
}
export const modelPoint = toModel;
