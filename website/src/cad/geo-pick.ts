/**
 * Výběr z geometrie kliknutím (vlna 24, kolo 3, stopa z2) – jedna společná schopnost pro formuláře sestavy:
 * vazby (hrana / vrchol), pružina (sedla), motor (cíl), stopa bodu, porovnání s referencí (3 body).
 *
 * Klik v 3D okně (WebGL i softwarový náhled) dá položku výběru (plocha / hrana / vrchol listu sestavy + bod kliku);
 * aplikace k ní z jádra načte geometrii entity v souřadnicích dílu (`MateFaceInfo`: rovina, válec, úsečka, kružnice,
 * bod…) a tento modul z ní spočte světový „vybraný prvek“: bod, osu, rovinu. Čisté funkce – běží v prohlížeči i v testech.
 */
import { apply3, rotMatrix, transformPoint, type Mat3 } from "./assembly";
import { tr } from "./i18n";
import type { Placement, Vec3 } from "./types";

/** Co formulář chce: bod (vrchol, střed hrany / kružnice, bod na ploše), osa (válec, kružnice, úsečka), rovina, nebo přímo entitu. */
export type PickWant = "point" | "axis" | "plane" | "face" | "edge" | "vertex";

/** Geometrie entity v souřadnicích dílu (podmnožina `MateFaceInfo` z asm-kernel). */
export type EntGeo = { kind: "plane" | "cylinder" | "other" | "sphere" | "line" | "circle" | "curve" | "point"; origin: Vec3; normal: Vec3; radius?: number; extent?: [number, number]; pts?: Vec3[] };

/** Vybraný prvek ve světových souřadnicích sestavy. */
export type PickGeo = {
  /** komponenta nejvyšší úrovně a list (díl) – u dílu bez podsestavy stejné */
  compId: string;
  leaf?: string;
  ent: "face" | "edge" | "vertex";
  index: number;
  kind: EntGeo["kind"];
  /** bod: vrchol, střed kružnice, uchopený bod hrany, bod kliku na ploše (u válce průmět na osu, je-li `axisPoint`) */
  point: Vec3;
  /** osa: válec / kužel, kružnice (osa kolmo na její rovinu), úsečka */
  axis?: { origin: Vec3; dir: Vec3 };
  /** rovina: rovinná plocha (normála ven) nebo rovina kružnice */
  plane?: { origin: Vec3; normal: Vec3 };
  radius?: number;
  /** krátký popis pro hlášku a pole formuláře („střed kružnice R5 [10; 0; 4]“) */
  text: string;
};

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const r4 = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
export const roundV = (p: Vec3): Vec3 => [r4(p[0]), r4(p[1]), r4(p[2])];
const fmt = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");
export const fmtPt = (p: Vec3) => `[${p.map(fmt).join("; ")}]`;

/** Kolmý průmět bodu na přímku (počátek, jednotkový směr). */
export function projectOnLine(p: Vec3, origin: Vec3, dir: Vec3): Vec3 {
  const d = unit(dir);
  return add(origin, mul(d, dot(sub(p, origin), d)));
}

/**
 * Entita listu (souřadnice dílu) → vybraný prvek ve světě. `click` = bod kliku ve světě (plocha, hrana), `at` = uchopený
 * bod hrany z 3D okna (začátek / konec / střed / střed kružnice).
 */
export function pickGeo(
  g: EntGeo,
  world: Placement,
  o: { compId: string; leaf?: string; ent: "face" | "edge" | "vertex"; index: number; click?: Vec3; at?: "start" | "end" | "mid" | "center" },
): PickGeo {
  const R = rotMatrix(world.rotation);
  const P = (v: Vec3) => transformPoint(world, v);
  const D = (v: Vec3) => unit(apply3(R, v));
  const base = { compId: o.compId, ...(o.leaf && o.leaf !== o.compId ? { leaf: o.leaf } : {}), ent: o.ent, index: o.index, kind: g.kind };
  const click = o.click;
  if (g.kind === "point") {
    const p = P(g.origin);
    return { ...base, point: roundV(p), text: tr("vrchol {0}", fmtPt(p)) };
  }
  if (g.kind === "circle") {
    const c = P(g.origin);
    const n = D(g.normal);
    const pts = (g.pts ?? []).map(P);
    // uchopený začátek / konec / střed délky oblouku má přednost; jinak střed kružnice (osa díry, čep)
    const snap = o.at === "start" ? pts[0] : o.at === "end" ? pts[pts.length - 1] : o.at === "mid" && pts.length ? pts[Math.floor(pts.length / 2)] : null;
    const p = snap ?? c;
    return { ...base, point: roundV(p), axis: { origin: roundV(c), dir: roundV(n) }, plane: { origin: roundV(c), normal: roundV(n) }, radius: g.radius, text: snap ? tr("bod oblouku {0}", fmtPt(p)) : tr("střed kružnice R{0} {1}", fmt(g.radius ?? 0), fmtPt(c)) };
  }
  if (g.kind === "line") {
    const pts = (g.pts ?? [g.origin]).map(P);
    const a = pts[0];
    const b = pts[pts.length - 1];
    const d = D(g.normal);
    const p = o.at === "start" ? a : o.at === "end" ? b : o.at === "mid" || !click ? mul(add(a, b), 0.5) : projectOnLine(click, a, d);
    return { ...base, point: roundV(p), axis: { origin: roundV(a), dir: roundV(d) }, text: o.at === "start" ? tr("začátek hrany {0}", fmtPt(p)) : o.at === "end" ? tr("konec hrany {0}", fmtPt(p)) : tr("střed hrany {0}", fmtPt(p)) };
  }
  if (g.kind === "curve") {
    const pts = (g.pts ?? [g.origin]).map(P);
    const p = o.at === "end" ? pts[pts.length - 1] : o.at === "mid" ? pts[Math.floor(pts.length / 2)] : o.at === "start" || !click ? pts[0] : pts.reduce((best, q) => (Math.hypot(...sub(q, click)) < Math.hypot(...sub(best, click)) ? q : best), pts[0]);
    return { ...base, point: roundV(p), text: tr("bod křivky {0}", fmtPt(p)) };
  }
  if (g.kind === "plane") {
    const n = D(g.normal);
    const org = P(g.origin);
    const p = click ? sub(click, mul(n, dot(sub(click, org), n))) : org;
    return { ...base, point: roundV(p), plane: { origin: roundV(org), normal: roundV(n) }, text: tr("bod na rovinné ploše {0}", fmtPt(p)) };
  }
  if (g.kind === "cylinder") {
    const ax = D(g.normal);
    const org = P(g.origin);
    const [t0, t1] = g.extent ?? [0, 0];
    const mid = add(org, mul(ax, (t0 + t1) / 2));
    // bod osy proti místu kliku (průmět), bez kliku střed osy v rozsahu plochy
    const p = click ? projectOnLine(click, org, ax) : mid;
    return { ...base, point: roundV(p), axis: { origin: roundV(mid), dir: roundV(ax) }, radius: g.radius, text: tr("osa válce R{0} {1}", fmt(g.radius ?? 0), fmtPt(p)) };
  }
  const p = click ?? P(g.origin);
  return { ...base, point: roundV(p), text: tr("bod {0}", fmtPt(p)) };
}

const WANT_TEXT: Record<PickWant, () => string> = {
  point: () => tr("bod (vrchol, hranu, kružnici nebo plochu)"),
  axis: () => tr("osu (válcovou plochu, kružnici nebo rovnou hranu)"),
  plane: () => tr("rovinnou plochu"),
  face: () => tr("plochu"),
  edge: () => tr("hranu"),
  vertex: () => tr("vrchol"),
};
/** text výzvy „vyberte …“ podle toho, co formulář chce */
export const wantText = (w: PickWant) => WANT_TEXT[w]();

/** Vyhoví vybraný prvek tomu, co formulář chce? Vrací text chyby pro stavový řádek, nebo null. */
export function pickProblem(want: PickWant, g: PickGeo): string | null {
  if (want === "point") return null;
  if (want === "axis") return g.axis ? null : tr("Tady je potřeba osa – klikněte na válcovou plochu (díra, čep), kružnici nebo rovnou hranu.");
  if (want === "plane") return g.plane && g.kind === "plane" ? null : tr("Tady je potřeba rovinná plocha.");
  if (want === "face") return g.ent === "face" ? null : tr("Vyberte plochu.");
  if (want === "edge") return g.ent === "edge" ? null : tr("Vyberte hranu.");
  return g.ent === "vertex" ? null : tr("Vyberte vrchol.");
}

/** Filtr výběru 3D okna pro daný požadavek (bod a osa berou vše – vrchol, hranu i plochu). */
export function pickFilter(want: PickWant): "all" | "face" | "edge" | "vertex" {
  return want === "plane" || want === "face" ? "face" : want === "edge" ? "edge" : want === "vertex" ? "vertex" : "all";
}

/** Světový bod → souřadnice komponenty (inverze umístění). */
export function toLocal(pl: Placement, p: Vec3): Vec3 {
  const R = rotMatrix(pl.rotation);
  const d = sub(p, pl.position);
  // Rᵀ·d
  return roundV([R[0] * d[0] + R[3] * d[1] + R[6] * d[2], R[1] * d[0] + R[4] * d[1] + R[7] * d[2], R[2] * d[0] + R[5] * d[1] + R[8] * d[2]]);
}

/**
 * Cíl lineárního motoru z geometrie: pohyblivý bod `from` (na řízeném dílu) má dojet k cíli `to` (bod / rovina) podél osy
 * pohybu motoru. `axisDir` = světový směr posunu řízeného dílu, když hodnota motoru roste (`motorReach`: směr pohybu × znaménko
 * rozsahu). Vrací hodnotu motoru: aktuální hodnota + posuv podél osy − mezera.
 */
export function motorTargetValue(o: { current: number; axisDir: Vec3; from: Vec3; to: Vec3; toNormal?: Vec3; gap?: number }): number {
  const d = unit(o.axisDir);
  const delta = sub(o.to, o.from);
  // k rovině: posuv tak, aby bod ležel v rovině (průsečík přímky pohybu s rovinou); k bodu: průmět na osu pohybu
  let travel = dot(delta, d);
  if (o.toNormal) {
    const n = unit(o.toNormal);
    const dn = dot(d, n);
    if (Math.abs(dn) > 1e-9) travel = dot(delta, n) / dn;
  }
  const gap = o.gap ?? 0;
  travel -= Math.sign(travel || 1) * gap;
  return r4(o.current + travel);
}

// ── zarovnání podle párů bodů (Horn: jednotkový kvaternion, vlastní vektor symetrické 4×4) ──

/** Vlastní čísla a vektory symetrické matice (Jacobi) – n ≤ 4. */
function jacobiEigen(A0: number[][]): { values: number[]; vectors: number[][] } {
  const n = A0.length;
  const A = A0.map((r) => r.slice());
  const V: number[][] = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-300) continue;
        const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
  }
  return { values: A.map((r, i) => r[i]), vectors: V };
}

/**
 * Tuhá transformace (rotace R po řádcích + posun t), která páry bodů `from[i]` → `to[i]` přiloží co nejlépe (nejmenší
 * čtverce). Potřebuje nejméně 3 body, které neleží na jedné přímce. Vrací i největší zbylou odchylku páru (mm).
 */
export function fitPairs(from: Vec3[], to: Vec3[]): { R: Mat3; t: Vec3; maxErr: number } | { error: string } {
  const n = Math.min(from.length, to.length);
  if (n < 3) return { error: tr("Zarovnání potřebuje 3 páry bodů (model → reference).") };
  const ca = mul(from.slice(0, n).reduce(add, [0, 0, 0] as Vec3), 1 / n);
  const cb = mul(to.slice(0, n).reduce(add, [0, 0, 0] as Vec3), 1 / n);
  const A = from.slice(0, n).map((p) => sub(p, ca));
  const B = to.slice(0, n).map((p) => sub(p, cb));
  // body na jedné přímce: druhé největší rozpětí je nulové
  const spread = (P: Vec3[]) => {
    let best = 0;
    for (let i = 0; i < P.length; i++)
      for (let j = i + 1; j < P.length; j++)
        for (let k = j + 1; k < P.length; k++) {
          const u = sub(P[j], P[i]);
          const v = sub(P[k], P[i]);
          best = Math.max(best, Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]));
        }
    return best;
  };
  if (spread(A) < 1e-6 || spread(B) < 1e-6) return { error: tr("Tři body leží na jedné přímce – vyberte body, které tvoří trojúhelník.") };
  const S = [0, 1, 2].map((i) => [0, 1, 2].map((j) => A.reduce((s, a, k) => s + a[i] * B[k][j], 0)));
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const N = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ];
  const { values, vectors } = jacobiEigen(N);
  const k = values.indexOf(Math.max(...values));
  const [w, x, y, z] = vectors.map((r) => r[k]);
  const R: Mat3 = [
    w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z,
  ];
  const t = sub(cb, apply3(R, ca));
  const maxErr = Math.max(...from.slice(0, n).map((p, i) => Math.hypot(...sub(add(apply3(R, p), t), to[i]))));
  return { R, t, maxErr };
}

/** Osa a úhel (°) rotační matice – pro otočení tělesa jádrem (rotate(úhel, počátek, osa)). */
export function axisAngle(R: Mat3): { axis: Vec3; deg: number } {
  const c = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2));
  const ang = Math.acos(c);
  if (ang < 1e-12) return { axis: [0, 0, 1], deg: 0 };
  let ax: Vec3 = [R[7] - R[5], R[2] - R[6], R[3] - R[1]];
  if (Math.hypot(...ax) < 1e-9) {
    // 180°: osa ze sloupce R + I s největší normou
    const cols: Vec3[] = [
      [R[0] + 1, R[3], R[6]],
      [R[1], R[4] + 1, R[7]],
      [R[2], R[5], R[8] + 1],
    ];
    ax = cols.reduce((a, b) => (Math.hypot(...b) > Math.hypot(...a) ? b : a));
  }
  return { axis: unit(ax), deg: (ang * 180) / Math.PI };
}
