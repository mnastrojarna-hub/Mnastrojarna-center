/**
 * Úhlové položky kontroly úplnosti kót (R8, M1-18) – čisté funkce bez jádra.
 *
 * Šikmá díra, šikmá rovina a kužel mají vedle průměrů a poloh i ÚHEL. Úhel se kótuje v pohledu, kde je vidět ve skutečné
 * velikosti: osa díry / kužele leží v rovině pohledu, šikmá rovina je vidět jako přímka (pohled podél její hrany). Kóta
 * položku splní podle GEOMETRIE, ne podle čísla:
 *
 * - **osa šikmé díry** (směr ve dvou osách modelu): jedno rameno leží na ose díry (čerchovaná osa pohledu), druhé je rovnoběžné
 *   s osou modelu v rovině pohledu (hrana plochy vstupu, obrys dílu) – hodnota je úhel osy od té osy modelu (θ, 90° − θ, doplněk);
 * - **šikmá rovina** (normála ve dvou osách): rameno na stopě roviny (hrana šikmé plochy v pohledu podél ní), druhé rovnoběžné
 *   s osou modelu v rovině pohledu;
 * - **kužel**: rameno na površce (obrysu kužele v pohledu kolmém na osu), druhé na druhé površce (vrcholový úhel 2α), na ose
 *   kužele (α) nebo kolmo na osu (90° ∓ α – čelo).
 *
 * Kóta, jejíž rameno leží jinde nebo jejíž hodnota neodpovídá tělesu (po změně modelu), položku nesplní – žádné „✓“ podle čísla.
 */
import { tr } from "./i18n";
import type { CheckView, DimReq, DimSuggestion } from "./dim-complete";
import type { DrawingAnnotation, Vec2, Vec3 } from "./types";
import { angleArmsFallback } from "./w25pravda18/angle-fallback";

/** úhlová položka: osa díry (body vstupu, směr vrtání), šikmá rovina (bod, normála), kužel (osa, rozsah a poloměry na koncích) */
export type AngReq =
  | { kind: "axis"; pts: Vec3[]; dir: Vec3 }
  | { kind: "plane"; p: Vec3; n: Vec3; /** rovnoběžné šikmé plochy / plochy téhož úkosu (týž úhel) – kóta na kterékoli položku splní */ alts?: { p: Vec3; n: Vec3 }[] }
  | { kind: "cone"; p: Vec3; dir: Vec3; t0: number; t1: number; r0: number; r1: number };
/** úhlová kóta listu: ramena v souřadnicích pohledu (y dolů) a zobrazená hodnota [°] */
export type AngFact = { i: number; view: string; l1: [Vec2, Vec2]; l2: [Vec2, Vec2]; value: number; tol: string; label: string };
/** pohled s geometrií (PlacedView z drawing.ts) – návrh kóty hledá hrany a osy pohledu */
type GeoView = Omit<CheckView, "ents"> & { ents?: readonly ({ t: "line"; a: Vec2; b: Vec2; hidden?: boolean } | { t: "arc" })[]; axes?: readonly [Vec2, Vec2][]; arrows?: readonly [Vec2, Vec2][] };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const unit3 = (a: Vec3): Vec3 => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const upOf = (c: { d: Vec3; x: Vec3 }) => cross(c.d, c.x);
const projQ = (c: { d: Vec3; x: Vec3 }, p: Vec3): Vec2 => [dot(p, c.x), -dot(p, upOf(c))];
/** směr modelu → jednotkový směr v pohledu (y dolů) */
const projDir = (c: { d: Vec3; x: Vec3 }, v: Vec3): Vec2 => {
  const q: Vec2 = [dot(v, c.x), -dot(v, upOf(c))];
  const l = Math.hypot(q[0], q[1]);
  return l < 1e-9 ? [0, 0] : [q[0] / l, q[1] / l];
};
const DEG = 180 / Math.PI;
const AXV: readonly Vec3[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];
const AXN = ["X", "Y", "Z"] as const;
const fmt = (n: number) => (Math.round(n * 100) / 100).toString().replace(".", ",");
/** úsečka (dva body) → bod a jednotkový směr; nulová délka → null */
type Line2 = { p: Vec2; u: Vec2 };
const lineOf = (a: Vec2, b: Vec2): Line2 | null => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return l < 1e-9 ? null : { p: a, u: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
};
/** rovnoběžné směry (do 0,2°) */
const par = (u: Vec2, v: Vec2) => Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.0035;
/** úsečka leží na přímce (oba konce do `tol` mm, rovnoběžně) */
const onLine = (s: [Vec2, Vec2], L: Line2, tol = 0.05) => {
  const m = lineOf(s[0], s[1]);
  const off = (q: Vec2) => Math.abs(L.u[0] * (q[1] - L.p[1]) - L.u[1] * (q[0] - L.p[0]));
  return !!m && par(m.u, L.u) && off(s[0]) <= tol && off(s[1]) <= tol;
};
/** ostrý úhel dvou směrů [°] (0…90) */
const acute = (u: Vec2, v: Vec2) => {
  const c = Math.min(1, Math.abs(u[0] * v[0] + u[1] * v[1]));
  return Math.acos(c) * DEG;
};
const near = (a: number, b: number) => Math.abs(a - b) <= 0.05;

/** Úhel kóty (jako drawing.ts `angleGeom`): ramena, sektor podle směru `angDeg` k místu kóty → zobrazená hodnota [°]. */
export function angleValue(A: Vec2, B: Vec2, A2: Vec2, B2: Vec2, angDeg: number): number | null {
  const l1 = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const l2 = Math.hypot(B2[0] - A2[0], B2[1] - A2[1]);
  if (l1 < 1e-9 || l2 < 1e-9) return null;
  const d1: Vec2 = [(B[0] - A[0]) / l1, (B[1] - A[1]) / l1];
  const d2: Vec2 = [(B2[0] - A2[0]) / l2, (B2[1] - A2[1]) / l2];
  const cr = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(cr) < 1e-6) return null;
  const rad = (angDeg * Math.PI) / 180;
  const p: Vec2 = [Math.cos(rad), Math.sin(rad)];
  const al = (p[0] * d2[1] - p[1] * d2[0]) / cr;
  const be = (d1[0] * p[1] - d1[1] * p[0]) / cr;
  const r1: Vec2 = al >= 0 ? d1 : [-d1[0], -d1[1]];
  const r2: Vec2 = be >= 0 ? d2 : [-d2[0], -d2[1]];
  let sw = Math.atan2(r2[1], r2[0]) - Math.atan2(r1[1], r1[0]);
  while (sw > Math.PI) sw -= 2 * Math.PI;
  while (sw < -Math.PI) sw += 2 * Math.PI;
  return Math.abs(sw) * DEG;
}

/** úhlová kóta listu jako fakt (hodnota z ramen, ne z textu) */
export function angFactOf(a: DrawingAnnotation, i: number, tol: string, label: (v: number) => string): AngFact | null {
  if (a.type !== "dim" || a.kind !== "angle" || a.view === "sheet") return null;
  const value = angleValue(a.a, a.b, a.a2, a.b2, a.ang);
  if (value === null) return null;
  return { i, view: a.view, l1: [a.a, a.b], l2: [a.a2, a.b2], value, tol, label: label(value) };
}

/** osy modelu ležící v rovině pohledu (směr v pohledu) */
const inPlaneAxes = (cam: { d: Vec3; x: Vec3 }) => AXV.map((e, k) => ({ k, w: projDir(cam, e) })).filter((x, k) => Math.abs(dot(AXV[k], cam.d)) < 1e-3 && (x.w[0] || x.w[1]));

/** přímky prvku v pohledu (rameno kóty musí ležet na některé) a směr osy (kužel); null = úhel v tomto pohledu není vidět skutečně */
function featureLines(q: AngReq, cam: { d: Vec3; x: Vec3 }): { lines: Line2[]; axis?: Vec2 } | null {
  if (q.kind === "axis") {
    if (Math.abs(dot(cam.d, unit3(q.dir))) > 1e-3) return null;
    const u = projDir(cam, q.dir);
    return { lines: q.pts.map((p) => ({ p: projQ(cam, p), u })) };
  }
  if (q.kind === "plane") {
    // každá plocha položky svou normálou (R4O1-5: úkos – plochy jehlanu mají týž sklon, ale různé normály; vidět jsou v různých
    // pohledech); rovnoběžné plochy (stejná normála) dávají rovnoběžné přímky jako dřív
    const lines = [{ p: q.p, n: q.n }, ...(q.alts ?? [])].flatMap((x) => {
      const n = unit3(x.n);
      if (Math.abs(dot(cam.d, n)) > 1e-3) return [];
      return [{ p: projQ(cam, x.p), u: projDir(cam, cross(n, cam.d)) }];
    });
    return lines.length ? { lines } : null;
  }
  const dir = unit3(q.dir);
  if (Math.abs(dot(cam.d, dir)) > 1e-3) return null;
  const w = unit3(cross(cam.d, dir));
  const lines = [1, -1].flatMap((s) => {
    const L = lineOf(projQ(cam, add(add(q.p, mul(dir, q.t0)), mul(w, s * q.r0))), projQ(cam, add(add(q.p, mul(dir, q.t1)), mul(w, s * q.r1))));
    return L ? [L] : [];
  });
  return { lines, axis: projDir(cam, dir) };
}

/** polovina vrcholového úhlu kužele [°] */
const halfAngle = (q: Extract<AngReq, { kind: "cone" }>) => Math.atan2(Math.abs(q.r1 - q.r0), Math.abs(q.t1 - q.t0)) * DEG;

/**
 * Splňuje úhlová kóta položku? Rameno na přímce prvku, druhé rameno podle druhu (osa modelu v rovině pohledu / druhá površka /
 * osa kužele / kolmice na osu) a hodnota odpovídá tělesu.
 */
export function angFits(q: AngReq, x: AngFact, cam: { d: Vec3; x: Vec3 }): boolean {
  const fl = featureLines(q, cam);
  if (!fl) return false;
  for (const [L, M] of [
    [x.l1, x.l2],
    [x.l2, x.l1],
  ] as const) {
    const on = fl.lines.findIndex((F) => onLine(L, F));
    if (on < 0) continue;
    const m = lineOf(M[0], M[1]);
    if (!m) continue;
    const F = fl.lines[on];
    if (q.kind === "cone") {
      const a = halfAngle(q);
      const other = fl.lines.find((G, j) => j !== on && onLine(M, G));
      if (other && (near(x.value, 2 * a) || near(x.value, 180 - 2 * a))) return true;
      if (fl.axis && par(m.u, fl.axis) && (near(x.value, a) || near(x.value, 180 - a))) return true;
      if (fl.axis && Math.abs(m.u[0] * fl.axis[0] + m.u[1] * fl.axis[1]) < 0.0035 && (near(x.value, 90 - a) || near(x.value, 90 + a))) return true;
      continue;
    }
    // osa díry / šikmá rovina: druhé rameno rovnoběžné s osou modelu v rovině pohledu, hodnota = úhel od té osy (nebo doplněk)
    for (const ax of inPlaneAxes(cam)) {
      if (!par(m.u, ax.w)) continue;
      const al = acute(F.u, ax.w);
      if (al > 0.01 && (near(x.value, al) || near(x.value, 180 - al))) return true;
    }
  }
  return false;
}

/** jmenovitý úhel položky [°] a popisek (osa díry od převládající osy modelu, šikmá rovina od nejbližší osy, kužel vrcholový) */
export function angNominal(q: AngReq): { value: number; ref?: string } {
  if (q.kind === "cone") return { value: 2 * halfAngle(q) };
  const v = unit3(q.kind === "axis" ? q.dir : q.n);
  if (q.kind === "axis") {
    const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0);
    return { value: Math.acos(Math.min(1, Math.abs(v[k]))) * DEG, ref: AXN[k] };
  }
  // šikmá rovina: úhel stopy (přímky plochy v pohledu podél její hrany) od bližší z obou os modelu, ke kterým je šikmo –
  // stopa ⟂ normála v rovině těch os: složka stopy na ose k1 = složka normály na k2
  // složka pod 1e-4 je šum (týž práh jako výběr šikmých rovin v dim-brep.ts) – jinak „0° od osy “ bez osy (REG4-2-2); rovina
  // šikmo ke všem třem osám: rozhodují dvě největší složky
  let ks = [0, 1, 2].filter((k) => Math.abs(v[k]) > 1e-4);
  if (ks.length === 3) ks = ks.sort((a, b) => Math.abs(v[b]) - Math.abs(v[a])).slice(0, 2).sort();
  if (ks.length !== 2) return { value: 0 };
  const t = [0, 0, 0];
  t[ks[0]] = Math.abs(v[ks[1]]);
  t[ks[1]] = Math.abs(v[ks[0]]);
  const k = t[ks[0]] >= t[ks[1]] ? ks[0] : ks[1];
  return { value: Math.acos(Math.min(1, t[k])) * DEG, ref: AXN[k] };
}

/** pohledy, kde je úhel položky vidět ve skutečné velikosti (výpis „chybí … v pohledu …“) */
export const angViews = (q: AngReq, views: readonly CheckView[]) => views.filter((v) => v.cam && !v.brk && featureLines(q, v.cam)).map((v) => v.key);

/** úhlová kóta listu splňující položku (index faktu), nebo null */
export function angMatch(q: AngReq, facts: readonly AngFact[], views: readonly CheckView[]): AngFact | null {
  for (const x of facts) {
    const v = views.find((w) => w.key === x.view);
    if (v?.cam && !v.brk && angFits(q, x, v.cam)) return x;
  }
  return null;
}

/**
 * Leží šipka pomocného pohledu (hrot → písmeno) v sektoru úhlové kóty s vrcholem `P` a rameny `u1`, `u2` do vzdálenosti oblouku
 * a čísla (12 + 8 mm listu)? Sektor se bere o 20° širší – číslo stojí za obloukem.
 */
function sectorHit(P: Vec2, u1: Vec2, u2: Vec2, v: GeoView): boolean {
  const s = v.s ?? 1;
  const reach = 20 / s;
  const bis = unit2([u1[0] + u2[0], u1[1] + u2[1]]);
  const half = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]))) / 2 + (20 * Math.PI) / 180;
  for (const [a, b] of v.arrows ?? []) {
    for (let k = 0; k <= 24; k++) {
      const q: Vec2 = [a[0] + ((b[0] - a[0]) * k) / 24 - P[0], a[1] + ((b[1] - a[1]) * k) / 24 - P[1]];
      const d = Math.hypot(q[0], q[1]);
      if (d > reach) continue;
      if (d < 1e-9 || Math.acos(Math.max(-1, Math.min(1, (q[0] * bis[0] + q[1] * bis[1]) / d))) <= half) return true;
    }
  }
  return false;
}
const unit2 = (u: Vec2): Vec2 => {
  const l = Math.hypot(u[0], u[1]) || 1;
  return [u[0] / l, u[1] / l];
};

/**
 * Návrh úhlové kóty (`výkres dokótovat`, GUI „Doplnit“): pohled, kde je úhel vidět skutečně, rameno na ose díry (osa pohledu) /
 * hraně šikmé plochy / površce kužele a druhé rameno na hraně rovnoběžné s osou modelu (u díry hrana plochy vstupu), na druhé
 * površce nebo na ose kužele. Body v souřadnicích agenta (y nahoru); `r` = poloměr oblouku kóty [mm modelu]. Null = v žádném
 * pohledu na listu nejde (chybí pohled, osa pohledu, hrana) – položka dostane důvod.
 */
export function angSuggest(q: AngReq, views: readonly GeoView[]): (DimSuggestion & { kind: "angle" }) | null {
  const ag = (p: Vec2): Vec2 => [p[0], -p[1]];
  const seg = (P: Vec2, u: Vec2, a: number, b: number): [Vec2, Vec2] => [ag([P[0] + u[0] * a, P[1] + u[1] * a]), ag([P[0] + u[0] * b, P[1] + u[1] * b])];
  for (const v of views) {
    if (!v.cam || v.brk) continue;
    const fl = featureLines(q, v.cam);
    if (!fl || !fl.lines.length) continue;
    const lines = (v.ents ?? []).flatMap((e) => (e.t === "line" && !e.hidden ? [e] : []));
    const axes = v.axes ?? [];
    const along = (F: Line2) => lines.filter((e) => onLine([e.a, e.b], F, 0.02));
    if (q.kind === "axis") {
      const F = fl.lines[0];
      // osa díry jako čerchovaná osa pohledu (bez ní by rameno kóty nemělo na listu geometrii)
      const ax = axes.find((s) => onLine(s, F, 0.02));
      if (!ax) continue;
      const P = F.p;
      // druhé rameno: hrana rovnoběžná s osou modelu, přednostně ta, na které díra začíná (plocha vstupu)
      let best: { e: { a: Vec2; b: Vec2 }; w: Vec2; d: number } | null = null;
      for (const pa of inPlaneAxes(v.cam)) {
        if (acute(F.u, pa.w) < 0.01) continue;
        for (const e of lines) {
          const m = lineOf(e.a, e.b);
          if (!m || !par(m.u, pa.w)) continue;
          const d = Math.abs(m.u[0] * (P[1] - e.a[1]) - m.u[1] * (P[0] - e.a[0]));
          // rameno musí hranu překrývat: patka kolmice ze vstupu leží na hraně nebo těsně u ní (Q26-01 – nejbližší hrana
          // jinde, než díra začíná, rameno nedá a úhel dřív zůstal neokótovaný, i když ho dává další hrana)
          const t = (P[0] - e.a[0]) * m.u[0] + (P[1] - e.a[1]) * m.u[1];
          // vlna 26: šikmý vstup díry do povrchu válce hranu přeruší víc než o 4 mm (Ø6 pod 45° = ±4,24) – mezera do 12 mm patří
          // téže hraně, rameno pak začíná až za ústím díry
          const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
          if (t < (d < 0.02 ? -12 : -4) || t > L + (d < 0.02 ? 12 : 4)) continue;
          if (!best || d < best.d - 1e-6) best = { e, w: m.u, d };
        }
      }
      // příčný řez hřídelí: obrys je kružnice, hrana rovnoběžná s osou modelu v pohledu není → druhé rameno je krátká vynesená
      // přímka ve směru osy z konce osy díry (ISO 129-1; vazba „h“ – virtualArm)
      if (!best) {
        const ref = angNominal(q).ref;
        const w0 = inPlaneAxes(v.cam).filter((x) => acute(F.u, x.w) >= 0.01).sort((a, b) => (AXN[b.k] === ref ? 1 : 0) - (AXN[a.k] === ref ? 1 : 0))[0]?.w;
        if (!w0) continue;
        const o: Vec2 = [-F.u[0], -F.u[1]];
        const w: Vec2 = w0[0] * o[0] + w0[1] * o[1] >= 0 ? w0 : [-w0[0], -w0[1]];
        // vrchol na konci osy před ústím díry: vazba „h“ drží na konci druhého ramene a oblouk s číslem stojí mimo obrys
        const [far, E] = (ax[1][0] - ax[0][0]) * o[0] + (ax[1][1] - ax[0][1]) * o[1] >= 0 ? ax : [ax[1], ax[0]];
        return { kind: "angle", view: v.key, l1: [ag(far), ag(E)], l2: seg(E, w, 0, 0.5) };
      }
      // ramena od vstupu VEN z materiálu (proti směru vrtání) – oblouk kóty nad plochou vstupu, ne přes obrys dílu
      const out: Vec2 = [-F.u[0], -F.u[1]];
      const w: Vec2 = best.w[0] * out[0] + best.w[1] * out[1] >= 0 ? best.w : [-best.w[0], -best.w[1]];
      // patka kolmice z bodu vstupu na hranu → úsečka podél hrany (rameno musí hranu překrývat)
      const E = best.e;
      const m = lineOf(E.a, E.b)!;
      const t = (P[0] - E.a[0]) * m.u[0] + (P[1] - E.a[1]) * m.u[1];
      const foot: Vec2 = [E.a[0] + m.u[0] * t, E.a[1] + m.u[1] * t];
      const ts = [0, Math.hypot(E.b[0] - E.a[0], E.b[1] - E.a[1])].map((s) => s - t);
      const tw = (s: number) => s * (m.u[0] * w[0] + m.u[1] * w[1]);
      const lo = Math.min(tw(ts[0]), tw(ts[1]));
      const hi = Math.max(tw(ts[0]), tw(ts[1]));
      const a2 = Math.max(lo, -1);
      const b2 = Math.min(hi, Math.max(lo, 0) + 5);
      if (b2 - a2 < 0.5) continue;
      // šipka pomocného pohledu (vede rovnoběžně s osou středem rodiče) v sektoru nad plochou vstupu → kóta týž úhel
      // ve vrcholovém sektoru pod plochou (ramena dovnitř materiálu), aby se oblouk a číslo nekřížily se šipkou a písmenem
      if (sectorHit(P, out, w, v)) {
        const inw: Vec2 = [-out[0], -out[1]];
        const wi: Vec2 = [-w[0], -w[1]];
        const a3 = Math.max(-hi, -1);
        const b3 = Math.min(-lo, 5);
        if (b3 - a3 >= 0.5 && !sectorHit(P, inw, wi, v)) return { kind: "angle", view: v.key, l1: seg(P, inw, -1, 5), l2: seg(foot, wi, a3, b3) };
      }
      return { kind: "angle", view: v.key, l1: seg(P, out, -5, 1), l2: seg(foot, w, a2, b2) };
    }
    if (q.kind === "plane") {
      const byLen = (x: { a: Vec2; b: Vec2 }, y: { a: Vec2; b: Vec2 }) => Math.hypot(y.b[0] - y.a[0], y.b[1] - y.a[1]) - Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]);
      // kolo 18 (pravda): šikmá stěna uvnitř materiálu (kapsa) má v pohledu jen skrytou hranu – náhradní výběr níž
      const allLines = (v.ents ?? []).flatMap((e) => (e.t === "line" ? [e] : []));
      const own = fl.lines.flatMap((F) => along(F)).sort(byLen)[0] ?? fl.lines.flatMap((F) => allLines.filter((e) => onLine([e.a, e.b], F, 0.02))).sort(byLen)[0];
      if (!own) continue;
      // druhé rameno: hrana rovnoběžná s osou modelu se společným koncem (roh, kde šikmá plocha začíná); přednost má osa, od které
      // je úhel položky (26,57° od osy X – vodorovná hrana), aby kóta ukázala tutéž hodnotu jako výpis
      const ref = angNominal(q).ref;
      const pa = inPlaneAxes(v.cam).sort((a, b) => (AXN[b.k] === ref ? 1 : 0) - (AXN[a.k] === ref ? 1 : 0));
      let pick: { e: { a: Vec2; b: Vec2 }; V: Vec2 } | null = null;
      for (const x of pa) {
        for (const e of lines) {
          if (e === own || pick) continue;
          const m = lineOf(e.a, e.b);
          if (!m || !par(m.u, x.w)) continue;
          const V = [own.a, own.b].find((c) => [e.a, e.b].some((d) => Math.hypot(c[0] - d[0], c[1] - d[1]) < 1e-3));
          if (V) pick = { e, V };
        }
      }
      if (!pick) {
        const fb = angleArmsFallback(own, allLines, pa.map((x) => x.w));
        if (!fb) continue;
        return { kind: "angle", view: v.key, l1: [ag(fb[0][0]), ag(fb[0][1])], l2: [ag(fb[1][0]), ag(fb[1][1])] };
      }
      const far = (s: { a: Vec2; b: Vec2 }, V: Vec2): [Vec2, Vec2] => (Math.hypot(s.a[0] - V[0], s.a[1] - V[1]) < 1e-3 ? [s.a, s.b] : [s.b, s.a]);
      const [o1, o2] = far(own, pick.V);
      const [e1, e2] = far(pick.e, pick.V);
      // ostrý úhel (26,57°, ne vnitřní 153,43° / 116,57°): rameno hrany orientované k šikmé ploše – je-li hrana na druhé straně,
      // kótuje se k jejímu prodloužení (úsečka zadaná proti směru hrany, vazba na hranu zůstává)
      const u = lineOf(o1, o2)!.u;
      const w = lineOf(e1, e2)!.u;
      const l2: [Vec2, Vec2] = u[0] * w[0] + u[1] * w[1] >= 0 ? [e1, e2] : [e2, e1];
      return { kind: "angle", view: v.key, l1: [ag(o1), ag(o2)], l2: [ag(l2[0]), ag(l2[1])] };
    }
    // kužel: površka a osa (sklon α – oblouk mezi osou a horní površkou, číslo mimo čerchovanou osu), bez osy obě površky (2α)
    const sil = fl.lines.map((F) => along(F)[0]);
    if (!fl.axis) continue;
    const A = fl.axis;
    // vzdálenost bodu od osy kužele v pohledu (osa prochází středem úsečky mezi površkami)
    const mid: Vec2 = [(fl.lines[0].p[0] + (fl.lines[1]?.p[0] ?? fl.lines[0].p[0])) / 2, (fl.lines[0].p[1] + (fl.lines[1]?.p[1] ?? fl.lines[0].p[1])) / 2];
    const rad = (c: Vec2) => Math.abs((c[0] - mid[0]) * A[1] - (c[1] - mid[1]) * A[0]);
    // od menšího poloměru k většímu (od vrcholu) – oba paprsky od vrcholu svírají 2α
    const fromApex = (s: { a: Vec2; b: Vec2 }): [Vec2, Vec2] => (rad(s.a) <= rad(s.b) ? [s.a, s.b] : [s.b, s.a]);
    const half = halfAngle(q);
    if (half < 0.01) continue;
    // poloměr oblouku: od vrcholu do středu površky (vrchol leží na ose, často mimo díl)
    const apexT = (q.r0 * q.t1 - q.r1 * q.t0) / ((q.r0 - q.r1) || 1e-9);
    const Lm = Math.abs((q.t0 + q.t1) / 2 - apexT) / Math.cos((half * Math.PI) / 180);
    const ax = axes.find((s) => {
      const m = lineOf(s[0], s[1]);
      return !!m && par(m.u, A) && rad(s[0]) < 0.05;
    });
    // horní površka (menší y pohledu) – oblouk nad osou
    const s0 = sil.filter((x): x is NonNullable<typeof x> => !!x).sort((x, y) => x.a[1] + x.b[1] - (y.a[1] + y.b[1]))[0];
    if (s0 && ax) {
      const [a1, b1] = fromApex(s0);
      const u1 = lineOf(a1, b1)!.u;
      // osa orientovaná od vrcholu jako površka – paprsky svírají α
      const [x0, x1] = (ax[1][0] - ax[0][0]) * u1[0] + (ax[1][1] - ax[0][1]) * u1[1] >= 0 ? [ax[0], ax[1]] : [ax[1], ax[0]];
      return { kind: "angle", view: v.key, l1: [ag(a1), ag(b1)], l2: [ag(x0), ag(x1)], r: Lm };
    }
    if (sil[0] && sil[1]) {
      const [a1, b1] = fromApex(sil[0]);
      const [a2, b2] = fromApex(sil[1]);
      return { kind: "angle", view: v.key, l1: [ag(a1), ag(b1)], l2: [ag(a2), ag(b2)], r: Lm };
    }
  }
  return null;
}

/** popisek položky „úhel osy Díra 1 – 30° od osy Z“, „úhel šikmé plochy F5 – 30°“, „úhel kužele F3 – vrcholový 60° (sklon k ose 30°)“ */
export function angLabel(q: AngReq, name: string): string {
  const n = angNominal(q);
  if (q.kind === "axis") return tr("úhel osy {0} – {1}° od osy {2}", name, fmt(n.value), n.ref ?? "");
  if (q.kind === "plane") return tr("úhel šikmé plochy {0} – {1}° od osy {2}", name, fmt(n.value), n.ref ?? "");
  return tr("úhel kužele {0} – vrcholový {1}° (sklon k ose {2}°)", name, fmt(n.value), fmt(n.value / 2));
}

/** položka bez pohledu, kde je úhel vidět skutečně – důvod pro výpis */
export const angNoViewWhy = (q: AngReq) =>
  q.kind === "plane" ? tr("na listu není pohled podél hrany šikmé plochy (plocha jako přímka) – přidejte ho (výkres pohledy …, výkres pohled pomocný …)") : tr("na listu není pohled s osou v rovině pohledu – přidejte ho (výkres pohledy …, řez osou)");
