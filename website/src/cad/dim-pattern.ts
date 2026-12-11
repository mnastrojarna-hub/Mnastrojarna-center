/**
 * Kruhové pole na výkrese (vlna 25, kolo 3 – A15-DIM, R8). Čisté funkce bez jádra nad výtahem tělesa (`PartGeom.planes`)
 * a historií prvků.
 *
 * Kruhové pole tvarového prvku (lopatky, drážky čelního ozubení Hirth, žebra) dává ve výsledném tělese natočené kopie
 * rovinných ploch: konec lopatky v 22,5°, čelo drážky v 10°, boky drážek. Kontrola kót je dřív brala jako samostatné šikmé
 * plochy (úhel a poloha každé zvlášť – nešly okótovat) nebo jako sražení („4× 3,437×45°“ na konci lopatky). Podle
 * ISO 129-1 se u prvků rovnoměrně rozmístěných na kružnici kótuje JEDEN výskyt a počet s „rovnoměrně“ (EQS):
 *
 * - **orbita** = roviny tělesa, které na sebe převede otočení o k × krok pole kolem osy pole (rovina = normála + vzdálenost,
 *   ne číslo plochy); orbita patří poli, když má aspoň polovinu výskytů (náhodná souměrnost kvádru pod polem 4 děr ne:
 *   pole, které opakuje jen díry, se nebere vůbec);
 * - výskyty s normálou v ose modelu (konec lopatky v 0° / 90°) zůstávají běžnými položkami (poloha plochy) – určují
 *   natočení pole; ostatní (natočené kopie) **určuje pole** – nekótují se zvlášť;
 * - orbita bez výskytu v ose modelu, jejíž plochy jsou skloněné k ose pole (boky drážek): tvar profilu určí popis pole –
 *   hloubka podél osy pole a úhel boku (u drážky V s protilehlými boky vrcholový úhel); natočení musí určovat výskyt, jehož
 *   normála leží v rovině os modelu (drážka podél osy X);
 * - jinak (natočená orbita bez výskytu v ose) zůstane jedna plocha jako běžná šikmá plocha (úhel a poloha) a ostatní určí pole.
 *
 * Položka pole („36× rovnoměrně“) se splní popisem s odkazem (callout), jehož text má počet „n×“, značku rovnoměrného
 * rozmístění (rovnoměrně / EQS / gleichmäßig) a u profilu i hloubku a úhel, a jehož šipka míří na některý výskyt pole
 * (obálka plochy v pohledu) – geometricky, ne podle čísla kdekoli na listu.
 */
import { tr } from "./i18n";
import type { GBox, GPlane, PartGeom } from "./drawing-dims-geom";
import type { CheckView, DimReq, DimSuggestion } from "./dim-complete";
import type { DrawingAnnotation, Vec2, Vec3 } from "./types";

type V3 = Vec3;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const AXV: Record<string, V3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString().replace(".", ",");
const DEG = 180 / Math.PI;
const upOf = (c: { d: V3; x: V3 }) => cross(c.d, c.x);
const projQ = (c: { d: V3; x: V3 }, p: V3): Vec2 => [dot(p, c.x), -dot(p, upOf(c))];

/** kruhové pole z historie: střed, osa, počet, krok [°] */
export type Ring = { name: string; c: V3; dir: V3; n: number; step: number };

type FeatLike = { id?: string; type: string; name: string; suppressed?: boolean; kind?: string; count?: number; angle?: number; axis?: string; center?: V3; axisDef?: unknown; featureId?: string; featureIds?: string[]; geometryOnly?: boolean };

/**
 * Kruhová pole tvarových prvků (ne jen děr – díry mají vlastní popis „n× Ø… rovnoměrně“). Pole s osou zadanou odkazem
 * (`axisDef`) se neberou (osa není známá bez jádra) – jejich plochy zůstávají jako dřív.
 */
export function circularRings(doc: { features: readonly unknown[] }): Ring[] {
  const fs = doc.features as readonly FeatLike[];
  const out: Ring[] = [];
  for (const g of fs) {
    if (g.suppressed || g.type !== "pattern" || g.kind !== "circular" || g.axisDef || g.geometryOnly) continue;
    const ids = g.featureIds?.length ? g.featureIds : g.featureId ? [g.featureId] : [];
    const src = ids.map((id) => fs.find((f) => f.id === id)).filter((f): f is FeatLike => !!f && !f.suppressed);
    if (!src.length || src.every((f) => f.type === "hole")) continue;
    const n = Math.max(1, Math.round(g.count ?? 1));
    const ang = g.angle ?? 360;
    if (n < 2) continue;
    const step = ang >= 360 ? 360 / n : ang / (n - 1);
    out.push({ name: g.name, c: [...(g.center ?? [0, 0, 0])] as V3, dir: AXV[g.axis ?? "Z"] ?? [0, 0, 1], n, step });
  }
  return out;
}

/** otočení vektoru `v` kolem jednotkové osy `k` o úhel `t` [rad] (Rodrigues) */
const rot = (v: V3, k: V3, t: number): V3 => add(add(mul(v, Math.cos(t)), mul(cross(k, v), Math.sin(t))), mul(k, dot(k, v) * (1 - Math.cos(t))));

/** profil drážek / žeber pole: hloubka podél osy pole, úhel boku od roviny kolmé na osu, vrcholový úhel drážky V */
export type RingProfile = { depth: number; flank: number; vee?: number };
/** pole na listu (položka R8): plochy výskytů, které pole určuje, a všechny plochy orbit (šipka popisu) */
export type RingReq = { ring: Ring; covered: number[]; faces: GPlane[]; profile?: RingProfile };

/**
 * Orbity rovin pod kruhovými poli. Vrací plochy, které pole určuje (`covered` – nekótují se jako samostatné šikmé plochy,
 * sražení ani polohy) a položky pole s plochami pro kontrolu šipky popisu.
 */
export function ringOrbits(g: PartGeom, rings: readonly Ring[]): { covered: Set<number>; reqs: RingReq[] } {
  const covered = new Set<number>();
  const reqs: RingReq[] = [];
  if (!rings.length) return { covered, reqs };
  // roviny tělesa (týž normálový vektor a vzdálenost = jedna rovina; plocha rozdělená překrytím drážek je pořád táž rovina)
  type P = { n: V3; d: number; faces: GPlane[] };
  const planes: P[] = [];
  for (const p of g.planes) {
    if (p.area < 1e-4) continue;
    const d = dot(p.n, p.c);
    const e = planes.find((x) => dot(x.n, p.n) > 1 - 1e-7 && Math.abs(x.d - d) < 5e-3);
    if (e) e.faces.push(p);
    else planes.push({ n: p.n, d, faces: [p] });
  }
  const axisAligned = (n: V3) => n.some((x) => Math.abs(x) > 1 - 1e-6);
  for (const ring of rings) {
    const cand = planes.filter((P) => Math.abs(dot(P.n, ring.dir)) < 1 - 1e-6 && !covered.has(P.faces[0].face));
    const parent = cand.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const step = (ring.step * Math.PI) / 180;
    for (let i = 0; i < cand.length; i++) {
      const P = cand[i];
      const p0 = P.faces[0].c;
      for (let k = 1; k < ring.n; k++) {
        const n2 = rot(P.n, ring.dir, k * step);
        const q2 = add(ring.c, rot(sub(p0, ring.c), ring.dir, k * step));
        const d2 = dot(n2, q2);
        const j = cand.findIndex((Q) => dot(Q.n, n2) > 1 - 1e-6 && Math.abs(Q.d - d2) < 0.01);
        if (j >= 0 && j !== i) parent[find(j)] = find(i);
      }
    }
    const groups = new Map<number, P[]>();
    cand.forEach((P, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), P]));
    const mine: number[] = [];
    const faces: GPlane[] = [];
    let profile: RingProfile | undefined;
    for (const orb of groups.values()) {
      if (orb.length < Math.max(2, Math.ceil(ring.n / 2))) continue;
      const aligned = orb.filter((P) => axisAligned(P.n));
      orb.forEach((P) => faces.push(...P.faces));
      if (aligned.length) {
        for (const P of orb) if (!aligned.includes(P)) mine.push(...P.faces.map((f) => f.face));
        continue;
      }
      const tilt = orb.every((P) => Math.abs(dot(P.n, ring.dir)) > 1e-4);
      // natočení orbity určuje výskyt, jehož normála leží v rovině os modelu (průmět normály do roviny kolmé na osu pole
      // je rovnoběžný s osou modelu – drážka podél osy X)
      const anchored = orb.some((P) => {
        const t = dot(P.n, ring.dir);
        const w = sub(P.n, mul(ring.dir, t));
        const l = Math.hypot(...w);
        return l > 1e-6 && axisAligned(mul(w, 1 / l));
      });
      if (tilt && anchored && ring.dir.some((x) => Math.abs(x) > 1 - 1e-9)) {
        const k = ring.dir.findIndex((x) => Math.abs(x) > 1 - 1e-9);
        const boxes = orb.flatMap((P) => P.faces.map((f) => f.box).filter((b): b is GBox => !!b));
        if (!boxes.length) continue;
        const depth = Math.max(...boxes.map((b) => b[1][k])) - Math.min(...boxes.map((b) => b[0][k]));
        const flank = Math.acos(Math.min(1, Math.abs(dot(orb[0].n, ring.dir)))) * DEG;
        // drážka V: boky se zrcadlovými normálami (stejná složka v ose, protisměrné průměty do roviny kolmé na osu)
        const vee = orb.some((A) =>
          orb.some((B) => {
            const wa = sub(A.n, mul(ring.dir, dot(A.n, ring.dir)));
            const wb = sub(B.n, mul(ring.dir, dot(B.n, ring.dir)));
            return Math.abs(dot(A.n, ring.dir) - dot(B.n, ring.dir)) < 1e-6 && dot(wa, wb) < -(1 - 1e-6) * Math.hypot(...wa) * Math.hypot(...wb);
          }),
        );
        const pr: RingProfile = { depth, flank, ...(vee ? { vee: 180 - 2 * flank } : {}) };
        // pole s více profily (jiná hloubka / úhel) jedním popisem určit nejde – druhá orbita zůstane jako dřív
        if (profile && (Math.abs(profile.depth - pr.depth) > 1e-3 || Math.abs(profile.flank - pr.flank) > 0.01)) continue;
        profile = pr;
        for (const P of orb) mine.push(...P.faces.map((f) => f.face));
        continue;
      }
      // natočená orbita bez výskytu v ose modelu: jedna plocha zůstane (úhel a poloha), ostatní určí pole
      const seed = orb.reduce((m, P) => (P.faces[0].face < m.faces[0].face ? P : m));
      for (const P of orb) if (P !== seed) mine.push(...P.faces.map((f) => f.face));
    }
    if (!mine.length) continue;
    mine.forEach((f) => covered.add(f));
    reqs.push({ ring, covered: [...new Set(mine)].sort((a, b) => a - b), faces, ...(profile ? { profile } : {}) });
  }
  return { covered, reqs };
}

/** značka rovnoměrného rozmístění (cs / en / de i překlad aktuálního jazyka) */
const EQS = () => new RegExp([tr("rovnoměrně"), "rovnoměrně", "EQS", "gleichmäßig"].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "i");
/** čísla v textu (desetinná čárka i tečka) */
const numbers = (s: string) => [...s.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => Number(m[1].replace(",", ".")));
const near = (a: number, b: number, t: number) => Math.abs(a - b) <= t;

/** text popisu pole: „36× V 90° ↧3 rovnoměrně“ (profil drážky), „16× rovnoměrně“ */
export function ringText(r: Pick<RingReq, "ring" | "profile">): string {
  const p = r.profile;
  const prof = p ? `${p.vee !== undefined ? `V ${fmt(p.vee)}°` : `${fmt(p.flank)}°`} ↧${fmt(p.depth)} ` : "";
  return `${r.ring.n}× ${prof}${tr("rovnoměrně")}`;
}

/** popisek položky kontroly */
export function ringLabel(r: RingReq, facesText: (fs: readonly number[]) => string): string {
  return tr("{0} ({1} – natočené výskyty {2} určuje pole)", ringText(r), r.ring.name, facesText(r.covered));
}

/** obálka plochy v pohledu (8 rohů) */
function boxInView(cam: { d: V3; x: V3 }, b: GBox): { lo: Vec2; hi: Vec2 } {
  const pts: Vec2[] = [];
  for (let m = 0; m < 8; m++) pts.push(projQ(cam, [b[(m >> 0) & 1][0], b[(m >> 1) & 1][1], b[(m >> 2) & 1][2]]));
  return { lo: [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))], hi: [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] };
}
const inBox = (p: Vec2, b: { lo: Vec2; hi: Vec2 }, t: number) => p[0] >= b.lo[0] - t && p[0] <= b.hi[0] + t && p[1] >= b.lo[1] - t && p[1] <= b.hi[1] + t;

/** popis listu splňuje položku pole: počet, rovnoměrně, profil (hloubka a úhel) a šipka na výskyt pole */
export function ringCalloutOk(q: Pick<DimReq, "pattern">, a: DrawingAnnotation, views: readonly CheckView[]): boolean {
  const r = q.pattern;
  if (!r || a.type !== "callout") return false;
  const text = a.lines.join(" ");
  if (!new RegExp(`(^|[^\\d])${r.n}\\s*×`).test(text) || !EQS().test(text)) return false;
  if (r.profile) {
    const ns = numbers(text);
    const angs = [r.profile.flank, 90 - r.profile.flank, ...(r.profile.vee !== undefined ? [r.profile.vee] : [])];
    if (!/°/.test(text) || !angs.some((x) => ns.some((v) => near(v, x, 0.05)))) return false;
    if (!ns.some((v) => near(v, r.profile!.depth, Math.max(1e-3, 1e-4 * r.profile!.depth)))) return false;
  }
  const v = views.find((x) => x.key === a.view && x.cam && !x.brk);
  if (!v?.cam) return false;
  return r.boxes.some((b) => inBox(a.tip, boxInView(v.cam!, b), 0.5));
}

/** stav položek pole po párování kót (checkSheet): popis s odkazem na výskyt pole */
export function ringMatch(reqs: DimReq[], anns: readonly DrawingAnnotation[], views: readonly CheckView[]): void {
  for (const q of reqs) {
    if (!q.pattern) continue;
    const a = anns.find((x) => ringCalloutOk(q, x, views));
    if (a) {
      q.status = "ok";
      q.anns = [...new Set([...(q.anns ?? []), a.id])];
      delete q.why;
    } else {
      q.status = "missing";
      q.why = tr("popis pole „{0}“ se šipkou na výskyt pole na listu není (výkres dokótovat ho doplní)", q.pattern.text);
    }
  }
}

/** návrh popisu pole: v pohledu podél osy pole (jinak první pohled, kde je výskyt), šipka na střed plochy výskytu */
export function ringSuggest(q: Pick<DimReq, "pattern">, views: readonly CheckView[], bbox: [Vec3, Vec3] | null): DimSuggestion | null {
  const r = q.pattern;
  if (!r) return null;
  const live = views.filter((v) => v.cam && !v.brk);
  const along = live.filter((v) => Math.abs(dot(v.cam!.d, r.dir)) > 0.999);
  const size = bbox ? Math.max(...[0, 1, 2].map((j) => bbox[1][j] - bbox[0][j])) : 50;
  const off = Math.min(15, Math.max(5, 0.12 * size));
  for (const v of [...along, ...live]) {
    // výskyt nejdál od osy pole (šipka mimo střed pohledu, kde jsou osy a popisy děr)
    const b = [...r.boxes].sort((x, y) => far(y, r) - far(x, r))[0];
    if (!b) return null;
    const mid: V3 = [0, 1, 2].map((j) => (b[0][j] + b[1][j]) / 2) as V3;
    const tip = projQ(v.cam!, mid);
    const c = projQ(v.cam!, r.c);
    const u: Vec2 = [tip[0] - c[0], tip[1] - c[1]];
    const l = Math.hypot(u[0], u[1]) || 1;
    return { kind: "callout", view: v.key, tip, at: [tip[0] + (u[0] / l) * off, tip[1] + (u[1] / l) * off], lines: [r.text] };
  }
  return null;
}
const far = (b: GBox, r: { c: V3; dir: V3 }) => {
  const m: V3 = [0, 1, 2].map((j) => (b[0][j] + b[1][j]) / 2) as V3;
  const w = sub(m, r.c);
  return Math.hypot(...sub(w, mul(r.dir, dot(w, r.dir))));
};

/** položky R8 pro pole (dim-brep.ts): jedna na pole, plochy výskytů pro šipku popisu */
export function ringReqs(rr: readonly RingReq[], facesText: (fs: readonly number[]) => string, source: string): DimReq[] {
  return rr.map((r) => ({
    id: `brep:ring:${r.ring.name}`,
    kind: "size" as const,
    label: ringLabel(r, facesText),
    source,
    dim: "lin" as const,
    value: r.ring.n,
    pattern: { n: r.ring.n, c: r.ring.c, dir: r.ring.dir, text: ringText(r), boxes: r.faces.map((f) => f.box).filter((b): b is GBox => !!b), faces: r.covered, ...(r.profile ? { profile: r.profile } : {}) },
    status: "missing" as const,
  }));
}
