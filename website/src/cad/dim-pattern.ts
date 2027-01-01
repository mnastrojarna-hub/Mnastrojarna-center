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
 * - boky šablonovaného zubu (hřbet stoupá k obvodu – čelní ozubení Hirth) jsou k ose drážky mírně pootočené: natočení určuje
 *   souměrný protilehlý bok téhož výskytu, hloubka není stálá a do popisu nepatří (výšku nese hřbet); boky zapsané jako
 *   spline, které jsou rovinné (`GOther.flat`), patří k poli také;
 * - plochy skloněné v radiálním směru (hřbet a dno zubů) nejsou boky: jeden výskyt v rovině os se kótuje, ostatní určí pole;
 * - u víc než čtyř výskytů stačí okótovat výskyty na jedné ose modelu (kóta v X; táž v Y by byla týž rozměr podruhé);
 * - jinak (natočená orbita bez výskytu v ose) zůstane jedna plocha jako běžná šikmá plocha (úhel a poloha) a ostatní určí pole.
 *
 * Položka pole („36× rovnoměrně“) se splní popisem s odkazem (callout), jehož text má počet „n×“, značku rovnoměrného
 * rozmístění (rovnoměrně / EQS / gleichmäßig) a u profilu i hloubku a úhel, a jehož šipka míří na některý výskyt pole
 * (obálka plochy v pohledu) – geometricky, ne podle čísla kdekoli na listu.
 */
import { tr } from "./i18n";
import type { GBox, GPlane, PartGeom } from "./drawing-dims-geom";
import type { CheckView, DimReq, DimSuggestion } from "./dim-complete";
import { toWorld } from "./defaults";
import type { DrawingAnnotation, SketchEntity, SketchPlane, Vec2, Vec3 } from "./types";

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
export type Ring = { name: string; c: V3; dir: V3; n: number; step: number; /** střed nákresu opakovaného prvku (výskyt, který je v modelu nakreslený) */ src?: V3; /** nákresy dalších polí s touž osou a počtem (díry i žebra 20× po obvodu) */ srcs?: V3[] };

type FeatLike = { sketchId?: string; sketchIds?: string[]; plane?: SketchPlane; entities?: readonly SketchEntity[]; id?: string; type: string; name: string; suppressed?: boolean; kind?: string; count?: number; angle?: number; axis?: string; center?: V3; axisDef?: unknown; featureId?: string; featureIds?: string[]; geometryOnly?: boolean };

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
    const at = src.flatMap((f) => [f.sketchId, ...(f.sketchIds ?? [])]).flatMap((id) => fs.filter((f) => !!id && f.id === id && f.type === "sketch" && !!f.plane)).flatMap((f) => sketchCorners(f.entities ?? []).map((q) => toWorld(f.plane!, q)));
    const mid = at.length ? mul(at.reduce((a, q) => add(a, q), [0, 0, 0] as V3), 1 / at.length) : undefined;
    out.push({ ...(mid ? { src: mid } : {}), name: g.name, c: [...(g.center ?? [0, 0, 0])] as V3, dir: AXV[g.axis ?? "Z"] ?? [0, 0, 1], n, step });
  }
  for (const r of out) {
    const same = out.flatMap((x) => (x.src && x.n === r.n && eqV(x.dir, r.dir) && eqV(x.c, r.c) ? [x.src] : []));
    if (same.length) r.srcs = same;
  }
  return out;
}

/** body nákresu (vrcholy čar, středy kružnic a drážek) */
function sketchCorners(es: readonly SketchEntity[]): Vec2[] {
  const out: Vec2[] = [];
  for (const e of es as readonly (SketchEntity & Record<string, unknown>)[]) {
    if (e.construction) continue;
    for (const v of Object.values(e)) {
      if (!Array.isArray(v)) continue;
      const isP = (q: unknown): q is Vec2 => Array.isArray(q) && q.length === 2 && q.every((x) => typeof x === "number" && Number.isFinite(x));
      if (isP(v)) out.push(v);
      else for (const q of v) if (isP(q)) out.push(q);
    }
  }
  return out;
}

const eqV = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6;

/** otočení vektoru `v` kolem jednotkové osy `k` o úhel `t` [rad] (Rodrigues) */
const rot = (v: V3, k: V3, t: number): V3 => add(add(mul(v, Math.cos(t)), mul(cross(k, v), Math.sin(t))), mul(k, dot(k, v) * (1 - Math.cos(t))));

/** profil drážek / žeber pole: hloubka podél osy pole (stálá po délce drážky), úhel boku od roviny kolmé na osu, vrcholový úhel drážky V */
export type RingProfile = { depth?: number; flank: number; vee?: number };
/** pole na listu (položka R8): plochy výskytů, které pole určuje, a všechny plochy orbit (šipka popisu) */
export type RingReq = { ring: Ring; covered: number[]; faces: GPlane[]; profile?: RingProfile };

type Orbits = { covered: Set<number>; reqs: RingReq[] };
/** MO28-35: kontrola kót se při rozmisťování ptá stokrát na totéž těleso – orbity se počítají jednou */
const seen = new WeakMap<PartGeom, Map<string, Orbits>>();
export function ringOrbits(g: PartGeom, rings: readonly Ring[]): Orbits {
  if (!rings.length) return { covered: new Set(), reqs: [] };
  const by = seen.get(g) ?? new Map<string, Orbits>();
  seen.set(g, by);
  const k = JSON.stringify(rings);
  let r = by.get(k);
  if (!r) by.set(k, (r = orbitsOf(g, rings)));
  return r;
}

/**
 * Orbity rovin pod kruhovými poli. Vrací plochy, které pole určuje (`covered` – nekótují se jako samostatné šikmé plochy,
 * sražení ani polohy) a položky pole s plochami pro kontrolu šipky popisu.
 */
function orbitsOf(g: PartGeom, rings: readonly Ring[]): Orbits {
  const covered = new Set<number>();
  const reqs: RingReq[] = [];
  // roviny tělesa (týž normálový vektor a vzdálenost = jedna rovina; plocha rozdělená překrytím drážek je pořád táž rovina)
  type P = { n: V3; d: number; faces: GPlane[] };
  const planes: P[] = [];
  for (const p of g.planes) {
    if (p.area < 1e-4) continue;
    const d = dot(p.n, p.c);
    // MO28-39: boky dvou různých drážek mohou být skoro rovnoběžné a stejně daleko (0,02°) – táž rovina je to, až když v ní leží i
    // střed druhé plochy
    const e = planes.find((x) => dot(x.n, p.n) > 1 - 1e-7 && Math.abs(x.d - d) < 5e-3 && Math.abs(dot(x.n, p.c) - x.d) < 5e-3 && Math.abs(dot(p.n, x.faces[0].c) - d) < 5e-3);
    if (e) e.faces.push(p);
    else planes.push({ n: p.n, d, faces: [p] });
  }
  for (const o of g.others ?? []) {
    if (!o.flat || o.area < 1e-4) continue;
    const { n, c } = o.flat;
    planes.push({ n, d: dot(n, c), faces: [{ n, c, area: o.area, face: o.face, circles: [], ...(o.box ? { box: o.box } : {}) }] });
  }
  const freeFace = new Set((g.others ?? []).filter((o) => o.flat).map((o) => o.face));
  const axisAligned = (n: V3) => n.some((x) => Math.abs(x) > 1 - 1e-6);
  for (const ring of rings) {
    const cand = planes.filter((P) => Math.abs(dot(P.n, ring.dir)) < 1 - 1e-6 && !covered.has(P.faces[0].face));
    const parent = cand.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const step = (ring.step * Math.PI) / 180;
    // otočení kolem osy pole nemění sklon normály k ose ani vzdálenost roviny od středu pole – stačí hledat mezi takovými rovinami
    const tilt0 = cand.map((P) => dot(P.n, ring.dir));
    const dist0 = cand.map((P) => P.d - dot(P.n, ring.c));
    const slack = 0.02 + 3e-3 * Math.max(0, ...cand.map((P) => Math.hypot(...sub(P.faces[0].c, ring.c)))) + 3e-3 * Math.hypot(...ring.c);
    // VE28-16: normály a vzdálenosti v jednom poli – disk se 118 drážkami jich porovná stovky milionů
    const flatN = new Float64Array(4 * cand.length);
    cand.forEach((P, i) => flatN.set([P.n[0], P.n[1], P.n[2], P.d], 4 * i));
    for (let i = 0; i < cand.length; i++) {
      const P = cand[i];
      const p0 = P.faces[0].c;
      const pool: number[] = [];
      for (let j = 0; j < cand.length; j++) if (Math.abs(tilt0[j] - tilt0[i]) < 3e-3 && Math.abs(dist0[j] - dist0[i]) < slack) pool.push(j);
      for (let k = 1; k < ring.n; k++) {
        const n2 = rot(P.n, ring.dir, k * step);
        const q2 = add(ring.c, rot(sub(p0, ring.c), ring.dir, k * step));
        const d2 = dot(n2, q2);
        const [nx, ny, nz] = n2;
        let j = -1;
        let best = 0;
        for (let m = 0; m < pool.length; m++) {
          const o = 4 * pool[m];
          const c = flatN[o] * nx + flatN[o + 1] * ny + flatN[o + 2] * nz;
          if (!(c > 1 - 1e-6) || (j >= 0 && c <= best) || Math.abs(flatN[o + 3] - d2) >= 0.01 || Math.abs(flatN[o] * q2[0] + flatN[o + 1] * q2[1] + flatN[o + 2] * q2[2] - flatN[o + 3]) >= 0.01) continue;
          j = pool[m];
          best = c;
        }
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
      // MO28-39: přesně rovnoběžná s osou modelu; bok, který po pootočení vyšel o setiny stupně vedle, je pořád šikmá plocha drážky
      let aligned = orb.filter((P) => P.n.some((x) => Math.abs(x) > 1 - 1e-10));
      orb.forEach((P) => faces.push(...P.faces));
      if (ring.n > 4 && aligned.length > 1) {
        const k = [0, 1, 2].find((i) => aligned.some((P) => Math.abs(P.n[i]) > 1 - 1e-6))!;
        aligned = aligned.filter((P) => Math.abs(P.n[k]) > 1 - 1e-6);
      }
      if (aligned.length) {
        for (const P of orb) if (!aligned.includes(P)) mine.push(...P.faces.map((f) => f.face));
        continue;
      }
      const tilt = orb.every((P) => Math.abs(dot(P.n, ring.dir)) > 1e-4);
      const flat = (v: V3) => sub(v, mul(ring.dir, dot(v, ring.dir)));
      const unit = (v: V3) => mul(v, 1 / (Math.hypot(...v) || 1));
      const radial = (P: P) => Math.abs(dot(unit(flat(P.n)), unit(flat(sub(P.faces[0].c, ring.c)))));
      const slope = tilt && orb.every((P) => radial(P) > 0.7);
      // protilehlý bok (zrcadlová normála) téhož nebo sousedního výskytu
      const mate = (P: P) =>
        cand.find((Q) => {
          if (Q === P || Math.abs(dot(P.n, ring.dir) - dot(Q.n, ring.dir)) > 1e-5) return false;
          const [cp, cq] = [flat(sub(P.faces[0].c, ring.c)), flat(sub(Q.faces[0].c, ring.c))];
          const turn = Math.acos(Math.max(-1, Math.min(1, dot(unit(cp), unit(cq)))));
          if (turn > step * 0.75 || Math.abs(Math.hypot(...cp) - Math.hypot(...cq)) > 1e-2) return false;
          const u = unit(add(cp, cq));
          return Math.abs(dot(flat(P.n), u) - dot(flat(Q.n), u)) < 1e-4 && dot(cross(ring.dir, u), flat(P.n)) * dot(cross(ring.dir, u), flat(Q.n)) < 0;
        });
      // natočení orbity určuje výskyt, jehož normála leží v rovině os modelu (průmět normály do roviny kolmé na osu pole
      // je rovnoběžný s osou modelu – drážka podél osy X)
      const anchored = orb.some((P) => {
        const t = dot(P.n, ring.dir);
        const w = sub(P.n, mul(ring.dir, t));
        const l = Math.hypot(...w);
        if (l > 1e-6 && axisAligned(mul(w, 1 / l))) return true;
        const Q = slope ? undefined : mate(P);
        return !!Q && axisAligned(unit(add(flat(sub(P.faces[0].c, ring.c)), flat(sub(Q.faces[0].c, ring.c)))));
      });
      if (tilt && !slope && anchored && ring.dir.some((x) => Math.abs(x) > 1 - 1e-9)) {
        const k = ring.dir.findIndex((x) => Math.abs(x) > 1 - 1e-9);
        const boxes = orb.flatMap((P) => P.faces.map((f) => f.box).filter((b): b is GBox => !!b));
        if (!boxes.length) continue;
        // bok rovnoběžný s osou drážky má po celé délce stejnou hloubku; pootočený (šablonovaný) ne
        const even = orb.some((P) => axisAligned(unit(flat(P.n)))) || orb.every((P) => radial(P) < 1e-3);
        const depth = even ? Math.max(...boxes.map((b) => b[1][k])) - Math.min(...boxes.map((b) => b[0][k])) : undefined;
        // úhel boku v řezu kolmém na drážku (radiální složka normály pootočeného boku do něj nepatří)
        const m0 = mate(orb[0]);
        const out0 = unit(add(flat(sub(orb[0].faces[0].c, ring.c)), m0 ? flat(sub(m0.faces[0].c, ring.c)) : [0, 0, 0]));
        const across = even ? Math.hypot(...flat(orb[0].n)) : Math.abs(dot(flat(orb[0].n), cross(ring.dir, out0)));
        const flank = Math.atan2(across, Math.abs(dot(orb[0].n, ring.dir))) * DEG;
        const vee = orb.some((A) => !!mate(A));
        const pr: RingProfile = { ...(depth !== undefined ? { depth } : {}), flank, ...(vee ? { vee: 180 - 2 * flank } : {}) };
        // pole s více profily (jiná hloubka / úhel) jedním popisem určit nejde – druhá orbita zůstane jako dřív
        if (profile && (Math.abs((profile.depth ?? 0) - (pr.depth ?? 0)) > 1e-3 || Math.abs(profile.flank - pr.flank) > 0.01)) continue;
        profile = pr;
        for (const P of orb) mine.push(...P.faces.map((f) => f.face));
        continue;
      }
      // natočená orbita bez výskytu v ose modelu: jedna plocha zůstane (úhel a poloha), ostatní určí pole
      // rovinná spline se jako samostatná šikmá plocha nekótuje – bez popisu profilu zůstane plochou volného tvaru
      const own = orb.filter((P) => !P.faces.some((f) => freeFace.has(f.face)));
      if (!own.length) continue;
      const inPlane = own.filter((P) => P.n.some((x) => Math.abs(x) < 1e-6));
      // kótuje se výskyt, který je v modelu nakreslený (rohy na okrouhlých mírách), ne jeho pootočená kopie
      const round = (P: P) => P.faces.reduce((m, f) => Math.max(m, (f.box ?? []).flat().filter((x) => Math.abs(x * 10 - Math.round(x * 10)) < 1e-3).length), 0);
      // podle nákresu prvku; bez něj podle okrouhlých mír
      // víc polí téže osy a počtu: nákres, který leží na poloměru a výšce výskytu
      const at0 = (q: V3) => { const w = sub(q, ring.c); return [Math.hypot(...flat(w)), dot(w, ring.dir)]; };
      const f0 = at0(own[0].faces[0].c);
      const s1 = [...(ring.srcs ?? (ring.src ? [ring.src] : []))].sort((a, b) => Math.hypot(at0(a)[0] - f0[0], at0(a)[1] - f0[1]) - Math.hypot(at0(b)[0] - f0[0], at0(b)[1] - f0[1]))[0];
      const s0 = s1 ? flat(sub(s1, ring.c)) : null;
      const near0 = (P: P) => (s0 && Math.hypot(...s0) > 1e-6 && dot(unit(flat(sub(P.faces[0].c, ring.c))), unit(s0)) > Math.cos(step * 0.55) ? 1 : 0);
      const drawn = own.some((P) => near0(P));
      const seed = (inPlane.length && !(drawn && !inPlane.some((P) => near0(P))) ? inPlane : own).reduce((m, P) => (near0(P) - near0(m) || round(P) - round(m) || m.faces[0].face - P.faces[0].face) > 0 ? P : m);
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
  const prof = p ? `${p.vee !== undefined ? `V ${fmt(p.vee)}°` : `${fmt(p.flank)}°`}${p.depth !== undefined ? ` ↧${fmt(p.depth)}` : ""} ` : "";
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
    const deep = r.profile.depth;
    if (deep !== undefined && !ns.some((v) => near(v, deep, Math.max(1e-3, 1e-4 * deep)))) return false;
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
