/**
 * Vlna 28, SI28-08 – rozměry lopatek z nakresleného dílu: povrch se řeže souosými válci, řezy lopatek musí být uzavřené, stejné a rovnoměrně
 * po obvodu. Odečte se průměr, náboj, počet, tětiva, úhel nastavení a tloušťka. Když to nejde spolehlivě, skončí to důvodem, ne odhadem.
 * Tvar profilu se neodečítá – jeho vlastnosti jsou z měření v tunelu a vybírá ho uživatel.
 */
import { tr } from "../i18n";
import type { KernelApi } from "../engine/kernel";
import type { CadDoc } from "../types";
import { bodyOf } from "../w28tunel/request";
import { FOILS } from "./foil";
import { RAD, TurboError } from "./gas";
import type { Axis, BladeSpec, TurboCmd } from "./parse";

type P3 = [number, number, number];
export type Measured = { D: number; hub: number; n: number; chord: [number, number][]; twist: [number, number][]; thick: number; /** rovný plech s tupými konci */ plate: boolean; axis: Axis };
type Loop = { area: number; chord: number; angle: number; thick: number; at: number; z: number; /** tupé konce, ne profil */ plate: boolean };
const ORDER: Record<Axis, [number, number, number]> = { x: [1, 2, 0], y: [2, 0, 1], z: [0, 1, 2] };
const bad = (why: string): never => {
  throw new TurboError(tr("lopatky z dílu nejde spolehlivě změřit: {0}", why), tr("napiš rozměry ručně: průměr, náboj, lopatek, tětiva, úhel"));
};

/** vrcholy sousedních ploch se liší o zaokrouhlení; do 1 µm se sjednotí, jinak by řez nebyl uzavřený */
function weld(tri: P3[][]): void {
  const cell = new Map<string, P3[]>();
  const [size, near] = [0.1, 1e-3];
  for (const t of tri)
    for (let i = 0; i < 3; i++) {
      const p = t[i];
      // soused za hranicí buňky se hledá, jen když je bod u ní
      const [xs, ys, zs] = p.map((v) => [...new Set([Math.floor(v / size), Math.floor((v - near) / size), Math.floor((v + near) / size)])]);
      let hit: P3 | undefined;
      for (const x of xs) for (const y of ys) for (const z of zs) hit ??= cell.get(`${x},${y},${z}`)?.find((q) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < near);
      if (hit) t[i] = hit;
      else {
        const k = `${xs[0]},${ys[0]},${zs[0]}`;
        const old = cell.get(k);
        if (old) old.push(p);
        else cell.set(k, [p]);
      }
    }
}
const eq = (a: P3, b: P3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** rozdělení dlouhých hran v půli; sousední trojúhelníky se dělí stejně, takže povrch zůstane uzavřený */
function refine(tri: P3[][], h: number): P3[][] {
  let now = tri;
  for (let pass = 0; pass < 9; pass++) {
    const next: P3[][] = [];
    let split = false;
    for (const t of now) {
      const long = [0, 1, 2].map((i) => Math.hypot(...([0, 1, 2].map((k) => t[i][k] - t[(i + 1) % 3][k]) as P3)) > h);
      const cnt = long.filter(Boolean).length;
      if (!cnt) {
        next.push(t);
        continue;
      }
      split = true;
      const mid = (i: number): P3 => [0, 1, 2].map((k) => (t[i][k] + t[(i + 1) % 3][k]) / 2) as P3;
      if (cnt === 3) next.push([t[0], mid(0), mid(2)], [mid(0), t[1], mid(1)], [mid(2), mid(1), t[2]], [mid(0), mid(1), mid(2)]);
      else if (cnt === 1) {
        const i = long.indexOf(true);
        next.push([t[i], mid(i), t[(i + 2) % 3]], [mid(i), t[(i + 1) % 3], t[(i + 2) % 3]]);
      } else {
        const i = (long.indexOf(false) + 1) % 3; // hrany i a i+1 se dělí
        const [a, b, c] = [t[i], t[(i + 1) % 3], t[(i + 2) % 3]];
        const [p, q] = [mid(i), mid((i + 1) % 3)];
        next.push([p, b, q], [a, p, q], [a, q, c]);
      }
    }
    now = next;
    if (!split) break;
    if (now.length > 1_500_000) bad(tr("povrch je na měření příliš podrobný"));
  }
  return now;
}
/** rovný plech: směr a délka nejužšího pásu, mají-li oba konce víc než půl tloušťky; u profilu nic */
function plate(q: readonly (readonly [number, number])[]): [number, number, number] | null {
  let best: [number, number, number, number, number] | null = null;
  for (const [i, p] of q.entries()) {
    const w = q[(i + 1) % q.length];
    const d = Math.hypot(w[0] - p[0], w[1] - p[1]);
    if (d < 1e-6) continue;
    const [u, v] = [(w[0] - p[0]) / d, (w[1] - p[1]) / d];
    const c = q.map((x) => x[1] * u - x[0] * v);
    const width = Math.max(...c) - Math.min(...c);
    if (best && width >= best[2] - 1e-9) continue;
    const a = q.map((x) => x[0] * u + x[1] * v);
    best = [u, v, width, Math.min(...a), Math.max(...a)];
  }
  if (!best) return null;
  const [u, v, width, lo, hi] = best;
  const at = (s: number): number => {
    const c = q.flatMap((p, i) => {
      const w = q[(i + 1) % q.length];
      const [a, b] = [p[0] * u + p[1] * v - s, w[0] * u + w[1] * v - s];
      return a < 0 === b < 0 ? [] : [p[1] * u - p[0] * v + (a / (a - b)) * (w[1] * u - w[0] * v - p[1] * u + p[0] * v)];
    });
    return c.length ? Math.max(...c) - Math.min(...c) : 0;
  };
  const L = hi - lo;
  return Math.min(at(lo + 0.02 * L), at(hi - 0.02 * L)) > 0.5 * width ? [u, v, L] : null;
}
type Span = { t: P3[]; lo: number; hi: number };
/** uzavřené řezy válcem o poloměru r; `null` = čára řezu není uzavřená */
function cut(tri: readonly Span[], r: number): { loops: Loop[]; rings: number } | null {
  const pts: [number, number][] = [];
  const id = new Map<string, number>();
  const link: number[][] = [];
  const put = (a: P3, b: P3): number => {
    // přesný průsečík hrany s válcem
    const d: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [A, B, C] = [d[0] * d[0] + d[1] * d[1], a[0] * d[0] + a[1] * d[1], a[0] * a[0] + a[1] * a[1] - r * r];
    const s = Math.sqrt(Math.max(0, B * B - A * C));
    const t = [(-B - s) / A, (-B + s) / A].find((x) => x >= -1e-9 && x <= 1 + 1e-9) ?? 0.5;
    const p: P3 = [a[0] + t * d[0], a[1] + t * d[1], a[2] + t * d[2]];
    const k = p.map((v) => Math.round(v * 2000)).join(",");
    const old = id.get(k);
    if (old !== undefined) return old;
    id.set(k, pts.length);
    link.push([]);
    return pts.push([Math.atan2(p[1], p[0]), p[2]]) - 1;
  };
  for (const { t, lo, hi } of tri) {
    if (hi < r || lo >= r) continue;
    const f = t.map((p) => Math.hypot(p[0], p[1]) >= r);
    const e = [0, 1, 2].filter((i) => f[i] !== f[(i + 1) % 3]);
    const [a, b] = e.map((i) => put(t[i], t[(i + 1) % 3]));
    if (a !== b) link[a].push(b), link[b].push(a);
  }
  const seen = new Uint8Array(pts.length);
  const loops: Loop[] = [];
  let rings = 0;
  for (let s = 0; s < pts.length; s++) {
    if (seen[s] || !link[s].length) continue;
    const path: [number, number][] = [];
    let [prev, at] = [-1, s];
    let turn = pts[s][0];
    for (;;) {
      seen[at] = 1;
      path.push([turn, pts[at][1]]);
      if (link[at].length !== 2) return null;
      const next = link[at][0] === prev ? link[at][1] : link[at][0];
      let dt = pts[next][0] - pts[at][0];
      if (dt > Math.PI) dt -= 2 * Math.PI;
      if (dt < -Math.PI) dt += 2 * Math.PI;
      turn += dt;
      [prev, at] = [at, next];
      if (at === s) break;
      if (path.length > pts.length) return null;
    }
    if (Math.abs(turn - path[0][0]) > 1) {
      rings++;
      continue;
    }
    const q = path.map(([a, z]) => [a * r, z] as const);
    let [area, mx, mz] = [0, 0, 0];
    q.forEach((p, i) => {
      const w = q[(i + 1) % q.length];
      const c = p[0] * w[1] - w[0] * p[1];
      area += c / 2;
      mx += ((p[0] + w[0]) * c) / 6;
      mz += ((p[1] + w[1]) * c) / 6;
    });
    if (Math.abs(area) < 1e-3) continue;
    // tětiva = nejvzdálenější dvojice bodů
    let [best, A, B] = [0, q[0], q[0]];
    const far = (p: readonly [number, number]) => q.reduce((m, w) => (Math.hypot(w[0] - p[0], w[1] - p[1]) > Math.hypot(m[0] - p[0], m[1] - p[1]) ? w : m), q[0]);
    for (const from of [q[0], q[Math.floor(q.length / 3)], q[Math.floor((2 * q.length) / 3)]]) {
      let p = from;
      for (let i = 0; i < 6; i++) p = far(p);
      const o = far(p);
      const d = Math.hypot(o[0] - p[0], o[1] - p[1]);
      if (d > best) [best, A, B] = [d, p, o];
    }
    let [u, v] = [(B[0] - A[0]) / best, (B[1] - A[1]) / best];
    // tupé konce (rovný plech): nejvzdálenější body jsou úhlopříčka, směr dá nejužší pás kolem řezu
    const flat = plate(q);
    if (flat) [u, v, best] = flat;
    const off = q.map((p) => (p[0] - A[0]) * -v + (p[1] - A[1]) * u);
    const ang = Math.atan2(v, u);
    loops.push({ area: Math.abs(area), chord: best, angle: ang > Math.PI / 2 ? ang - Math.PI : ang <= -Math.PI / 2 ? ang + Math.PI : ang, thick: (Math.max(...off) - Math.min(...off)) / best, at: mx / area / r, z: mz / area, plate: !!flat });
  }
  return { loops, rings };
}
/** stejné lopatky rovnoměrně po obvodu; jinak nic */
function blades(c: { loops: Loop[] } | null): { n: number; loop: Loop } | null {
  if (!c || !c.loops.length) return null;
  const big = Math.max(...c.loops.map((l) => l.area));
  const l = c.loops.filter((x) => x.area > 0.02 * big);
  if (l.length < 2 || l.some((x) => x.area < 0.96 * big || Math.abs(x.chord / l[0].chord - 1) > 0.02 || Math.abs(x.angle - l[0].angle) > 1.5 * RAD || Math.abs(x.z - l[0].z) > 0.02 * l[0].chord)) return null;
  const at = l.map((x) => ((x.at % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).sort((a, b) => a - b);
  const step = (2 * Math.PI) / l.length;
  if (at.some((a, i) => Math.abs((i + 1 < at.length ? at[i + 1] : at[0] + 2 * Math.PI) - a - step) > 2 * RAD)) return null;
  const mean = (f: (x: Loop) => number) => l.reduce((s, x) => s + f(x), 0) / l.length;
  return { n: l.length, loop: { ...l[0], chord: mean((x) => x.chord), angle: mean((x) => x.angle), thick: mean((x) => x.thick) } };
}
/** `tri` = 9 čísel na trojúhelník, mm */
export function measure(tri: ArrayLike<number>, want?: Axis): Measured {
  const found: Measured[] = [];
  const body: P3[][] = [];
  for (let i = 0; i < tri.length; i += 9) body.push([0, 3, 6].map((k): P3 => [tri[i + k], tri[i + k + 1], tri[i + k + 2]]));
  weld(body);
  /** důvod první osy, kolem které něco vypadalo jako lopatky */
  let why = "";
  for (const axis of want ? [want] : (["z", "x", "y"] as const)) {
    const o = ORDER[axis];
    const all: P3[][] = [];
    const mid = [0, 0];
    let vol = 0;
    for (const q of body) {
      const t = q.map((p): P3 => [p[o[0]], p[o[1]], p[o[2]]]);
      const [a, b, c] = t;
      const v = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
      vol += v;
      for (const k of [0, 1]) mid[k] += (v * (a[k] + b[k] + c[k])) / 4;
      all.push(t);
    }
    // osa otáčení souměrného kola prochází těžištěm
    const [cx, cy] = Math.abs(vol) > 1e-9 ? [mid[0] / vol, mid[1] / vol] : [0, 0];
    for (const t of all) for (const p of t) (p[0] -= cx), (p[1] -= cy);
    let R = 0;
    for (const t of all) for (const p of t) R = Math.max(R, Math.hypot(p[0], p[1]));
    const fine = refine(all.filter((t) => !eq(t[0], t[1]) && !eq(t[1], t[2]) && !eq(t[0], t[2])), R / 24).map((t): Span => {
      const d = t.map((p) => Math.hypot(p[0], p[1]));
      return { t, lo: Math.min(...d), hi: Math.max(...d) };
    });
    const at = Array.from({ length: 41 }, (_, i) => R * (0.1 + (0.89 * i) / 40)).map((r) => ({ r: r * 1.000003, got: blades(cut(fine, r * 1.000003)) }));
    // souvislý pás ke špičce se stejným počtem lopatek
    const last = at.findLastIndex((x) => x.got);
    if (last < 0) continue;
    if (at[last].r < 0.93 * R) {
      why ||= tr("lopatky končí na poloměru {0} mm, ale díl má {1} mm (obruč nebo jiná část na obvodu)", at[last].r.toFixed(1), R.toFixed(1));
      continue;
    }
    const n = at[last].got!.n;
    let first = last;
    while (first > 0 && at[first - 1].got?.n === n) first--;
    const use = at.slice(first, last + 1);
    if (use.length < 8) {
      why ||= tr("souvislé řezy lopatek jsou jen na {0} poloměrech, potřeba je aspoň 8", use.length);
      continue;
    }
    const sign = Math.sign(use[Math.floor(use.length * 0.7)].got!.loop.angle) || 1;
    const pts = use.filter((_, i) => i % 2 === 0 || i === use.length - 1);
    const thick = use[Math.floor(use.length * 0.7)].got!.loop.thick;
    // skok úhlu mezi sousedními řezy znamená, že se řez nečte jako profil
    if (use.some((x, i) => i && Math.abs(x.got!.loop.angle - use[i - 1].got!.loop.angle) > 15 * RAD)) {
      why ||= tr("úhel lopatky se mezi sousedními poloměry mění skokem");
      continue;
    }
    if (Math.abs(use[Math.floor(use.length * 0.7)].got!.loop.angle) > 75 * RAD) {
      why ||= tr("plochy kolem osy {0} stojí podél osy, jako lopatky nepracují", axis);
      continue;
    }
    if (thick > 0.35) {
      why ||= tr("řez lopatky je moc tlustý na profil (tloušťka {0} % tětivy)", Math.round(100 * thick));
      continue;
    }
    // list má stát zhruba kolmo k ose; šikmý znamená, že se kolo čte kolem cizí osy
    const lean = Math.abs(use[use.length - 1].got!.loop.z - use[0].got!.loop.z) / (use[use.length - 1].r - use[0].r);
    if (lean > 0.27) {
      why ||= tr("lopatky jsou k ose {0} skloněné o {1}°, čeká se zhruba pravý úhel", axis, Math.round(Math.atan(lean) / RAD));
      continue;
    }
    found.push({ D: (2 * R) / 1000, hub: (2 * use[0].r) / 1000, n, chord: pts.map((x) => [x.r / 1000, x.got!.loop.chord / 1000]), twist: pts.map((x) => [x.r / 1000, sign * x.got!.loop.angle]), thick, plate: use[Math.floor(use.length * 0.7)].got!.loop.plate, axis });
  }
  // dvoulistou vrtuli jde číst i kolem příčné osy; tam ale listy na špičce stojí skoro podél osy
  const tip = (f: Measured) => Math.abs(f.twist[f.twist.length - 2][1]) / RAD;
  found.sort((x, y) => tip(x) - tip(y));
  if (found.length > 1 && !(tip(found[0]) < 40 && tip(found[1]) > 50)) bad(tr("lopatky vycházejí kolem více os ({0}); připiš k příkazu, která platí, třeba osa z", found.map((f) => f.axis).join(", ")));
  return found[0] ?? bad(why || tr("na souosých řezech nejsou aspoň dvě stejné lopatky rovnoměrně po obvodu"));
}
export const wantsPart = (c: TurboCmd): boolean => (c.k === "prop" || c.k === "fan") && !!c.blades.from;
/** povrch otevřeného dílu pro měření; měří se až ve vlákně výpočtu */
export type Part = { tri: Float32Array; name: string };
export const partOf = async (kernel: Pick<KernelApi, "build" | "asmParts">, doc: CadDoc): Promise<Part> => ({ tri: (await bodyOf(kernel, doc)).tri, name: doc.name });
/** doplní rozměry, které nejsou v příkazu napsané; `notes` říká, co se změřilo */
export function fillBlades(c: TurboCmd, part: Part): { cmd: TurboCmd; notes: string[] } {
  if (c.k !== "prop" && c.k !== "fan") return { cmd: c, notes: [] };
  const b: BladeSpec = c.blades;
  const m = measure(part.tri, b.from?.axis);
  const notes = [tr("Změřeno z dílu „{0}“, osa {1}: průměr {2} mm, lopatky od průměru {3} mm, počet {4}, tětiva a úhel ve 2/3 poloměru {5} mm a {6}°, tloušťka {7} %.", part.name, m.axis, (m.D * 1000).toFixed(1), (m.hub * 1000).toFixed(1), m.n, (near(m.chord, m.D / 3) * 1000).toFixed(1), (near(m.twist, m.D / 3) / RAD).toFixed(1), (100 * m.thick).toFixed(1)), tr("Smysl otáčení se bere takový, aby vrtule táhla; prohnutí a tvar profilu se z dílu neodečítá, platí zvolený profil.")];
  const foil = b.foil ?? FOILS["clark-y"]();
  const doubts: string[] = [];
  if (m.plate) doubts.push(tr("řez lopatky je rovný plech s tupými konci, zvolený profil ho jen přibližuje"));
  else if (Math.abs(m.thick - foil.thick) > 0.04) doubts.push(tr("lopatka má tloušťku {0} %, profil {1} se měřil s {2} %", (100 * m.thick).toFixed(0), foil.name, (100 * foil.thick).toFixed(0)));
  const twist = b.twist ?? (b.pitch ? undefined : m.twist);
  return { cmd: { ...c, blades: { ...b, D: b.D ?? m.D, hub: b.hub ?? m.hub, n: b.n ?? m.n, chord: b.chord ?? m.chord, doubts, ...(twist ? { twist } : {}) } }, notes };
}
const near = (a: readonly [number, number][], r: number): number => a.reduce((m, p) => (Math.abs(p[0] - r) < Math.abs(m[0] - r) ? p : m), a[0])[1];
