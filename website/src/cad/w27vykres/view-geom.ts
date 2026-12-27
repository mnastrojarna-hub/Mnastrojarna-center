/**
 * Vlna 27 (VM27-02 až VM27-05): vlastní nastavení pohledů výkresu z modelu – měřítko, posun a výřez jednoho pohledu,
 * natočení a styl ISO pohledu. Čistá geometrie bez jádra; na list ji dává cad/drawing.ts.
 */
import type { Vec2, Vec3 } from "../types";
import type { ExplodeOpt } from "./explode";

/** nastavení jednoho pohledu na listu (klíč front, top…, iso, section, aux:B, cut:C) */
export type ViewOpt = {
  /** vlastní měřítko (0,5 = 1:2); pohled stojí mimo promítací mřížku a má měřítko napsané u sebe */
  scale?: number;
  /** posun od místa, které vyšlo rozvržením [mm listu, y dolů] */
  move?: Vec2;
  /** částečný pohled (ISO 128-3): výřez v souřadnicích pohledu x0, y0, x1, y1 (y dolů) */
  crop?: [number, number, number, number];
  /** skryté hrany v tomto pohledu (čárkovaně / nekreslit); bez hodnoty podle nastavení listu */
  hidden?: boolean;
  /** tečné hrany (přechody zaoblení): tenkou čarou (ISO 128-2, 01.1) / nekreslit; bez hodnoty jako obrys */
  tangent?: TangentMode;
  /** šrafy řezu: úhel [°, proti směru hodin] a rozteč [mm listu]; bez hodnoty podle listu */
  hatch?: { angle?: number; step?: number };
};
export type TangentMode = "thin" | "off";
export type IsoStyle = "edges" | "hidden" | "shaded";
/** natočení a vzhled ISO pohledu: směr k pozorovateli (a svislice u natočení z 3D okna), otočení na listu, styl */
export type IsoOpt = { dir?: Vec3; up?: Vec3; rot?: number; style?: IsoStyle; /** rozložený pohled sestavy: velikost mezer [%] a směr (explode.ts) */ explode?: ExplodeOpt };

export type IsoCam = { d: Vec3; x: Vec3 };
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** osm natočení: rohy krychle; `dir` = znaménka směru k pozorovateli */
export const ISO_PRESETS: { id: string; dir: Vec3; label: string; words: string[] }[] = [
  { id: "pph", dir: [1, -1, 1], label: "Zepředu zprava shora", words: ["predni-pravy-horni", "front-right-top", "vorne-rechts-oben"] },
  { id: "plh", dir: [-1, -1, 1], label: "Zepředu zleva shora", words: ["predni-levy-horni", "front-left-top", "vorne-links-oben"] },
  { id: "zph", dir: [1, 1, 1], label: "Zezadu zprava shora", words: ["zadni-pravy-horni", "back-right-top", "hinten-rechts-oben"] },
  { id: "zlh", dir: [-1, 1, 1], label: "Zezadu zleva shora", words: ["zadni-levy-horni", "back-left-top", "hinten-links-oben"] },
  { id: "ppd", dir: [1, -1, -1], label: "Zepředu zprava zdola", words: ["predni-pravy-spodni", "front-right-bottom", "vorne-rechts-unten"] },
  { id: "pld", dir: [-1, -1, -1], label: "Zepředu zleva zdola", words: ["predni-levy-spodni", "front-left-bottom", "vorne-links-unten"] },
  { id: "zpd", dir: [1, 1, -1], label: "Zezadu zprava zdola", words: ["zadni-pravy-spodni", "back-right-bottom", "hinten-rechts-unten"] },
  { id: "zld", dir: [-1, 1, -1], label: "Zezadu zleva zdola", words: ["zadni-levy-spodni", "back-left-bottom", "hinten-links-unten"] },
];
export const isoPresetOf = (dir: Vec3 | undefined) => {
  const u = unit(dir ?? [1, -1, 1]);
  return ISO_PRESETS.find((p) => dot(u, unit(p.dir)) > 0.99999);
};

/** kamera ISO pohledu; svislice modelu (Z) míří na listu nahoru, `rot` otočí obraz na listu po směru hodin [°] */
export function isoCam(o: IsoOpt | undefined): IsoCam {
  const d = unit(o?.dir ?? [1, -1, 1]);
  const ref: Vec3 = o?.up && Math.hypot(...cross(o.up, d)) > 1e-6 ? o.up : Math.abs(d[2]) < 0.9999 ? [0, 0, 1] : [0, 1, 0];
  const x = unit(cross(ref, d));
  const up = cross(d, x);
  const a = ((o?.rot ?? 0) * Math.PI) / 180;
  if (!a) return { d, x };
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return { d, x: [x[0] * c + up[0] * s, x[1] * c + up[1] * s, x[2] * c + up[2] * s] };
}

export type Rect4 = [number, number, number, number];
/** seřazené rohy výřezu */
export const rect4 = (a: Vec2, b: Vec2): Rect4 => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].map((v) => v + 0) as Rect4;

/** části lomené čáry uvnitř obdélníku */
export function clipPolyRect(pts: readonly Vec2[], [x0, y0, x1, y1]: Rect4): Vec2[][] {
  const out: Vec2[][] = [];
  let cur: Vec2[] = [];
  const flush = () => {
    if (cur.length > 1) out.push(cur);
    cur = [];
  };
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]];
    const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
    let t0 = 0;
    let t1 = 1;
    let ok = true;
    for (const [k, v] of [[-dx, p[0] - x0], [dx, x1 - p[0]], [-dy, p[1] - y0], [dy, y1 - p[1]]]) {
      if (Math.abs(k) < 1e-12) {
        if (v < -1e-9) ok = false;
      } else if (k < 0) t0 = Math.max(t0, v / k);
      else t1 = Math.min(t1, v / k);
    }
    if (!ok || t0 > t1 - 1e-12) {
      flush();
      continue;
    }
    const at = (t: number): Vec2 => [p[0] + dx * t, p[1] + dy * t];
    if (t0 > 0 || !cur.length) {
      flush();
      cur.push(at(t0));
    }
    cur.push(at(t1));
    if (t1 < 1) flush();
  }
  flush();
  return out;
}

/** hranice výřezu (tenká vlnovka, ISO 128-2 01.1) jen tam, kde výřez díl opravdu dělí */
export function cropEdges(box: Rect4, full: Rect4, amp: number): Vec2[][] {
  const [x0, y0, x1, y1] = box;
  const wave = (a: Vec2, b: Vec2): Vec2[] => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u: Vec2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const n = Math.max(12, Math.round(L / (amp * 1.2)));
    const waves = Math.max(1, Math.round(L / (amp * 9)));
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      const s = amp * Math.sin(2 * Math.PI * waves * t);
      return [a[0] + u[0] * L * t - u[1] * s, a[1] + u[1] * L * t + u[0] * s] as Vec2;
    });
  };
  const e = 1e-6;
  const out: Vec2[][] = [];
  if (x0 > full[0] + e) out.push(wave([x0, y0], [x0, y1]));
  if (x1 < full[2] - e) out.push(wave([x1, y0], [x1, y1]));
  if (y0 > full[1] + e) out.push(wave([x0, y0], [x1, y0]));
  if (y1 < full[3] - e) out.push(wave([x0, y1], [x1, y1]));
  return out;
}

/**
 * Promítnutý pohled tažením: z pohledu `cam` směrem `dir` na listu (y dolů) vznikne ten ze šesti hlavních pohledů, jehož směr
 * tomu odpovídá – metoda 1 (E): vpravo od nárysu je pohled zleva; metoda 3 (A): vpravo je pohled zprava.
 */
export function projectedView(cam: IsoCam, dir: "l" | "r" | "t" | "b", method: "E" | "A", cams: Record<string, IsoCam>): string | null {
  const up = cross(cam.d, cam.x);
  const s = method === "E" ? -1 : 1;
  const want: Vec3 = (dir === "r" || dir === "l" ? cam.x : up).map((v) => v * s * (dir === "r" || dir === "t" ? 1 : -1)) as Vec3;
  return Object.entries(cams).find(([k, c]) => k !== "iso" && dot(c.d, want) > 0.999)?.[0] ?? null;
}
