import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { SAMPLE_FILE, SAMPLE_GLASS, SAMPLE_GROUPS, type SampleGroupId } from "@/content/cad-sample";

export type SampleScene = {
  /** počty kusů skupin */
  counts: Record<SampleGroupId, number>;
  /** zvýrazní jednu skupinu (ostatní zprůhlední); null = celek */
  select: (id: SampleGroupId | null) => void;
  /** rozložení 0–1 */
  explode: (t: number) => void;
  zoom: (factor: number) => void;
  reset: () => void;
  dispose: () => void;
};

type Part = { mesh: THREE.Mesh; material: THREE.Material; group: SampleGroupId };
type Block = { node: THREE.Object3D; home: THREE.Vector3; shift: THREE.Vector3 };

const VIEW = new THREE.Vector3(1, 0.42, 1.05).normalize();

/** Scéna ukázkové sestavy. Kreslí jen při změně (šetří baterii); při chybě WebGL nebo souboru vyhodí výjimku. */
export async function openSample(host: HTMLElement, signal: AbortSignal): Promise<SampleScene> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const cleanup: (() => void)[] = [() => { renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); }];
  const dispose = () => { while (cleanup.length) cleanup.pop()!(); };
  try {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.75;
    cleanup.push(() => { env.dispose(); pmrem.dispose(); });
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(3, 5, 4);
    scene.add(sun);

    const response = await fetch(SAMPLE_FILE, { signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await response.arrayBuffer(), "");
    signal.throwIfAborted();
    const model = gltf.scene;
    scene.add(model);
    model.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).length() / 2;

    // --- skupiny podsestav a průhledná skla ---
    const groupOf = new Map<string, SampleGroupId>(SAMPLE_GROUPS.flatMap((g) => g.nodes.map((n) => [n as string, g.id] as const)));
    const counts = Object.fromEntries(SAMPLE_GROUPS.map((g) => [g.id, 0])) as Record<SampleGroupId, number>;
    const parts: Part[] = [];
    const blocks: Block[] = [];
    const glass = new Map<string, THREE.Material>();
    const tops: { node: THREE.Object3D; group: SampleGroupId }[] = [];
    model.traverse((o) => {
      const group = groupOf.get(o.userData.number ?? "");
      if (group && !tops.some((t) => isInside(o, t.node))) tops.push({ node: o, group });
    });
    for (const { node, group } of tops) {
      const mid = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()).sub(center);
      const world = node.getWorldPosition(new THREE.Vector3());
      const target = node.parent!.worldToLocal(world.add(mid.multiplyScalar(0.9)));
      blocks.push({ node, home: node.position.clone(), shift: target.sub(node.position) });
      node.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        counts[group]++;
        const opacity = SAMPLE_GLASS[numberOf(o, node)];
        if (opacity) {
          const src = o.material as THREE.MeshStandardMaterial;
          if (!glass.has(src.uuid)) glass.set(src.uuid, Object.assign(src.clone(), { transparent: true, opacity, roughness: 0.12, metalness: 0, depthWrite: false, side: THREE.DoubleSide }));
          o.material = glass.get(src.uuid)!;
        }
        parts.push({ mesh: o, material: o.material as THREE.Material, group });
      });
    }
    const ghost = new THREE.MeshBasicMaterial({ color: 0x6c6d6f, transparent: true, opacity: 0.07, depthWrite: false });
    cleanup.push(() => {
      ghost.dispose();
      for (const p of parts) { p.mesh.geometry.dispose(); p.material.dispose(); }
    });

    // --- kamera a ovládání ---
    const camera = new THREE.PerspectiveCamera(30, 1, radius / 50, radius * 40);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !reduce;
    controls.enablePan = false;
    controls.enableZoom = window.matchMedia("(pointer: coarse)").matches; // kolečko až po kliknutí, ať stránka jde posouvat
    controls.minDistance = radius * 0.3;
    controls.maxDistance = radius * 9;
    controls.maxPolarAngle = Math.PI * 0.62;
    controls.autoRotate = !reduce;
    controls.autoRotateSpeed = 0.9;
    cleanup.push(() => controls.dispose());

    /** nastaví kameru ze směru `dir` tak, aby kvádry dílů vyplnily obraz (promítne rohy a dorovná střed i vzdálenost) */
    const fit = (boxes: THREE.Box3[], dir: THREE.Vector3) => {
      const all = boxes.reduce((a, b) => a.union(b), new THREE.Box3());
      const mid = all.getCenter(new THREE.Vector3());
      const corners = boxes.flatMap((b) => Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)));
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      let dist = (all.getSize(new THREE.Vector3()).length() / 2 / tan) * 1.5;
      for (let pass = 0; pass < 6; pass++) {
        camera.position.copy(mid).addScaledVector(dir, dist);
        camera.lookAt(mid);
        camera.updateMatrixWorld();
        const view = new THREE.Box2();
        for (const c of corners) {
          const p = c.clone().project(camera);
          view.expandByPoint(new THREE.Vector2(p.x, p.y));
        }
        const c = view.getCenter(new THREE.Vector2());
        const size = view.getSize(new THREE.Vector2());
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
        mid.addScaledVector(right, c.x * tan * camera.aspect * dist).addScaledVector(up, c.y * tan * dist);
        dist *= Math.max(size.x, size.y) / 1.8;
      }
      controls.target.copy(mid);
      camera.position.copy(mid).addScaledVector(dir, dist);
    };
    let frame = 0;
    const draw = () => {
      frame = 0;
      const moving = controls.update();
      renderer.render(scene, camera);
      if (moving || controls.autoRotate) ask();
    };
    const ask = () => { if (!frame && !document.hidden) frame = requestAnimationFrame(draw); };
    cleanup.push(() => cancelAnimationFrame(frame));
    let selected: SampleGroupId | null = null;
    const focus = (dir = camera.position.clone().sub(controls.target).normalize()) => {
      fit(parts.filter((p) => !selected || p.group === selected).map((p) => new THREE.Box3().setFromObject(p.mesh)), dir);
      ask();
    };
    const stop = () => { controls.autoRotate = false; };
    const el = renderer.domElement;
    const down = () => { stop(); controls.enableZoom = true; ask(); };
    const leave = (e: PointerEvent) => { if (e.pointerType === "mouse" && !e.buttons) controls.enableZoom = false; };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerleave", leave);
    controls.addEventListener("change", ask);
    document.addEventListener("visibilitychange", ask);
    cleanup.push(() => document.removeEventListener("visibilitychange", ask));

    let sized = false;
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      focus(sized ? undefined : VIEW.clone());
      sized = true;
      renderer.render(scene, camera);
    };
    el.style.display = "block";
    host.appendChild(el);
    resize();
    const watch = new ResizeObserver(resize);
    watch.observe(host);
    cleanup.push(() => watch.disconnect());

    return {
      counts,
      select(id) {
        selected = id;
        stop();
        for (const p of parts) {
          const on = !id || p.group === id;
          p.mesh.material = on ? p.material : ghost;
          p.mesh.renderOrder = on ? 0 : 1;
        }
        focus();
      },
      explode(t) {
        stop();
        for (const b of blocks) b.node.position.copy(b.home).addScaledVector(b.shift, t);
        model.updateMatrixWorld(true);
        focus();
      },
      zoom(factor) {
        stop();
        const d = camera.position.clone().sub(controls.target);
        d.setLength(THREE.MathUtils.clamp(d.length() * factor, controls.minDistance, controls.maxDistance));
        camera.position.copy(controls.target).add(d);
        ask();
      },
      reset() {
        stop();
        focus(VIEW.clone());
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}

function isInside(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}

/** číslo dílu sítě: vlastní, nebo nejbližšího předka pod `root` */
function numberOf(o: THREE.Object3D, root: THREE.Object3D): string {
  for (let p: THREE.Object3D | null = o; p && p !== root.parent; p = p.parent) if (p.userData.number) return p.userData.number as string;
  return "";
}
