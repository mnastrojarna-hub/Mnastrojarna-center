import { afterGpu } from "../cad/gpu-pace";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/** Co se má ukázat (motorka, proudový motor). */
export type SampleDef = {
  file: string;
  /** skupiny podsestav: číslo nebo jméno uzlů 1. úrovně; `color` přebarví celou skupinu */
  groups: readonly { id: string; nodes: readonly string[]; color?: number }[];
  glass?: Record<string, number>;
  /** směr výchozího pohledu */
  view?: readonly [number, number, number];
  /** podélný řez posuvnou rovinou; `shaft` = na které hřídeli se díl točí (0 = stojí) */
  section?: { shaft: (group: string, part: string) => 0 | 1 | 2 };
};

export type SampleScene = {
  /** počty kusů skupin */
  counts: Record<string, number>;
  /** zvýrazní jednu skupinu (ostatní zprůhlední); null = celek */
  select: (id: string | null) => void;
  /** rozložení 0–1 */
  explode: (t: number) => void;
  /** posun řezu 0–1 (0 = bez řezu, 0,5 = osou); jen u modelu s řezem */
  cut: (t: number) => void;
  spin: (on: boolean) => void;
  zoom: (factor: number) => void;
  reset: () => void;
  dispose: () => void;
};

type Part = { mesh: THREE.Mesh; material: THREE.Material; group: string };
type Block = { node: THREE.Object3D; home: THREE.Vector3; shift: THREE.Vector3 };

const VIEW = [1, 0.42, 1.05] as const;
/** otáčky za sekundu nízkotlaké a vysokotlaké hřídele (zpomalené, poměr zhruba jako ve skutečnosti) */
const SPIN = [0, 0.08, 0.3];

/**
 * Materiál pro řez: rovina odřízne, co je před ní, a kde je pak vidět vnitřní strana povrchu, tam se díváme do plného materiálu –
 * vybarví se rovnou barvou. Uzavřená tělesa tak mají plnou plochu řezu bez dalšího výpočtu.
 */
function cutMaterial(color: number, plane: THREE.Plane): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.48, side: THREE.DoubleSide, clippingPlanes: [plane] });
  const c = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.12).convertLinearToSRGB();
  m.onBeforeCompile = (sh) => {
    sh.uniforms.cutColor = { value: c };
    sh.fragmentShader = "uniform vec3 cutColor;\n" + sh.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (!gl_FrontFacing) gl_FragColor = vec4(cutColor, 1.0);");
  };
  m.customProgramCacheKey = () => "cut"; // jeden program pro všechny barvy
  return m;
}

/** Scéna ukázkové sestavy. Kreslí jen při změně (šetří baterii); při chybě WebGL nebo souboru vyhodí výjimku. */
export async function openSample(host: HTMLElement, signal: AbortSignal, def: SampleDef): Promise<SampleScene> {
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

    const response = await fetch(def.file, { signal });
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
    const groupOf = new Map<string, string>(def.groups.flatMap((g) => g.nodes.map((n) => [n, g.id] as const)));
    const counts = Object.fromEntries(def.groups.map((g) => [g.id, 0])) as Record<string, number>;
    const parts: Part[] = [];
    const blocks: Block[] = [];
    /** řez: nechá se jen to, co je za rovinou */
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e4);
    const paint = new Map(def.groups.flatMap((g) => (g.color === undefined ? [] : [[g.id, cutMaterial(g.color, plane)] as const])));
    const rotors: { node: THREE.Object3D; shaft: 1 | 2 }[] = [];
    if (def.section) {
      renderer.localClippingEnabled = true;
      cleanup.push(() => paint.forEach((m) => m.dispose()));
    }
    const glass = new Map<string, THREE.Material>();
    const tops: { node: THREE.Object3D; group: string }[] = [];
    model.traverse((o) => {
      const group = groupOf.get(o.userData.number ?? o.userData.name ?? "");
      if (group && !tops.some((t) => isInside(o, t.node))) tops.push({ node: o, group });
    });
    for (const { node, group } of tops) {
      const mid = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()).sub(center);
      if (def.section) mid.set(mid.x, 0, 0); // souosé díly se rozkládají podél osy
      const world = node.getWorldPosition(new THREE.Vector3());
      const target = node.parent!.worldToLocal(world.add(mid.multiplyScalar(0.9)));
      blocks.push({ node, home: node.position.clone(), shift: target.sub(node.position) });
      node.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        counts[group] += o instanceof THREE.InstancedMesh ? o.count : 1;
        const own = paint.get(group);
        if (own) (o.material as THREE.Material).dispose();
        if (own) o.material = own;
        const opacity = def.glass?.[numberOf(o, node)];
        if (opacity) {
          const src = o.material as THREE.MeshStandardMaterial;
          if (!glass.has(src.uuid)) glass.set(src.uuid, Object.assign(src.clone(), { transparent: true, opacity, roughness: 0.12, metalness: 0, depthWrite: false, side: THREE.DoubleSide }));
          o.material = glass.get(src.uuid)!;
        }
        parts.push({ mesh: o, material: o.material as THREE.Material, group });
      });
    }
    // rotory: každý díl se otáčí kolem osy motoru (osa X podsestavy), ne kolem svého středu
    if (def.section) for (const p of parts) {
      const shaft = def.section.shaft(p.group, String(p.mesh.userData.name ?? p.mesh.name));
      if (!shaft) continue;
      const pivot = new THREE.Group();
      p.mesh.parent!.add(pivot);
      pivot.add(p.mesh);
      rotors.push({ node: pivot, shaft });
    }
    const ghost = new THREE.MeshBasicMaterial({ color: 0x6c6d6f, transparent: true, opacity: def.section ? 0.02 : 0.07, depthWrite: false, clippingPlanes: def.section ? [plane] : null });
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
    controls.autoRotate = !reduce && !def.section;
    controls.autoRotateSpeed = 0.9;
    cleanup.push(() => controls.dispose());

    /** nastaví kameru ze směru `dir` tak, aby kvádry dílů vyplnily obraz (promítne rohy a dorovná střed i vzdálenost) */
    const fit = (boxes: THREE.Box3[], dir: THREE.Vector3) => {
      const all = boxes.reduce((a, b) => a.union(b), new THREE.Box3());
      const mid = all.getCenter(new THREE.Vector3());
// souosý motor: místo rohů kvádru, které přečnívají, obvod obou čel
      const corners = def.section
        ? boxes.flatMap((b) => Array.from({ length: 32 }, (_, i) => {
            const a = (i >> 1) * (Math.PI / 8), c = b.getCenter(new THREE.Vector3()), h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
            return new THREE.Vector3(i & 1 ? b.max.x : b.min.x, c.y + h.y * Math.cos(a), c.z + h.z * Math.sin(a));
          }))
        : boxes.flatMap((b) => Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z)));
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
    let spinning = false;
    let seen = true;
    let last = 0;
    let rest = 0;
    /** předchozí snímek se ještě kreslí; `again` = mezitím si někdo řekl o další */
    let busy = false;
    let again = false;
    let waiting = () => {};
    const draw = (now = performance.now()) => {
      frame = 0;
      busy = true; // i změna pohledu z controls.update() počká na dokreslení
      window.clearTimeout(rest);
      if (spinning) {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        for (const r of rotors) r.node.rotateX(SPIN[r.shaft] * dt * Math.PI * 2);
      }
      const moving = controls.update();
      renderer.render(scene, camera);
      const more = moving || controls.autoRotate || spinning;
      waiting();
      // zařízení, které pohyb nestíhá, dostane mezi snímky stejně dlouhý oddech – stránka zůstane ovladatelná
      waiting = afterGpu(renderer.getContext(), (ms) => {
        busy = false;
        const go = () => { if (more || again) { again = false; ask(); } };
        if (more && ms > 40) rest = window.setTimeout(go, Math.min(ms, 4000));
        else go();
      });
    };
    const ask = () => {
      if (busy) again = true;
      else if (!frame && !document.hidden && seen) frame = requestAnimationFrame(draw);
    };
    cleanup.push(() => (cancelAnimationFrame(frame), window.clearTimeout(rest), waiting()));
    let selected: string | null = null;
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

    const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; ask(); }); // mimo obrazovku se nekreslí
    eye.observe(host);
    cleanup.push(() => eye.disconnect());

    let sized = false;
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      focus(sized ? undefined : new THREE.Vector3(...(def.view ?? VIEW)).normalize());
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
      cut(t) {
        const r = Math.max(-box.min.z, box.max.z); // osa motoru = osa X scény
        plane.constant = t <= 0 ? 1e4 : r * (1 - 2 * t);
        ask();
      },
      spin(on) {
        spinning = on;
        last = performance.now();
        ask();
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
        focus(new THREE.Vector3(...(def.view ?? VIEW)).normalize());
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
