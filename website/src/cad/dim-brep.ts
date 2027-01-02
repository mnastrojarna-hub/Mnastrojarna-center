/**
 * Kontrola úplnosti kót z VÝSLEDNÉHO TĚLESA (vlna 24, R8 / K1 body 0 a 1) – čisté funkce bez jádra.
 *
 * Vstup je výtah B-repu hlavního modelu listu (`DrawingResult.brep`, cad/drawing-dims-geom.ts `partGeom`: roviny, válce,
 * kužely a anuloidy s osou, poloměrem, obálkou a indexem plochy). Z něj (ne z historie prvků) se odvodí, co musí výkres
 * určit – a párování kóta ↔ plocha jde podle GEOMETRIE kóty, ne podle čísla v textu:
 *
 * - **zaoblení** (část válce, anuloid) – skupina podle poloměru „n× R…“: kóta / popis R (nebo Ø téže plochy – R a Ø téže
 *   plochy jsou jedna kóta) se středem na ose plochy v pohledu podél osy, nebo s odkazem na plochu;
 * - **válce** (hřídel, vrtání, osazení, čep), které nejsou dírou z historie: Ø s počtem; středem v pohledu podél osy, kótou
 *   Ø z boku přes obě površky, nebo popisem na ploše;
 * - **sražení** (krátký kužel / úzká šikmá rovina se standardním úhlem) – popis „a×b°“ s odkazem na sraženou plochu;
 * - **polohy** – každá rovinná plocha kolmá na osu souřadnic a osa válce určuje souřadnici na ose; souřadnice je určená,
 *   když ji kóty (délkové, souřadnicové, Ø přes osu, osy souměrnosti, tabulka děr) spojí se základnou (krajní plochy dílu,
 *   vyznačená základna). Souřadnicové určení obrysu se tak uznává samo; stejné číslo na jiném místě nepomůže.
 *
 * Pomocná tělesa (spotřebovaná `sloučit … odebrat`), ořezové kvádry a zaniklé úseky ve výsledném tělese nejsou, takže se
 * nekótují; hodnoty jsou z přesné geometrie (poloměr plochy, souřadnice roviny), ne z promítnutí. Co se z tělesa poznat
 * nedá (šikmé plochy, obecné kužely, plochy volného tvaru), výsledek vypíše jako „nezkontrolováno“ – nikdy ✓.
 */
import { roundReqs } from "./w28audit/round-reqs";
import { axisIndexOf } from "./w28rychlost/axis-index";
import { textReq } from "./w28motor/text-req";
import { derivedAngle, roundCorners } from "./w27vykres/angle-or-length";
import { hexagons } from "./w27vykres/hexagon";
import { gearProfile } from "./gears/data";
import { CHAINS } from "./gears/tables";
import type { GearData } from "./gears/types";
import { isSpringExt } from "./springs/registry";
import { drawnSpringIndices } from "./drawing-doc";
import { tr } from "./i18n";
import { labelHasAngle } from "./w25a21/pcd-angle";
import type { GBox, GCone, GCyl, GOther, GPlane, GTorus, PartGeom } from "./drawing-dims-geom";
import type { CheckView, DimReq, Facts } from "./dim-complete";
import { angLabel, angNominal, type AngReq } from "./dim-angles";
import { cutHole, type LeftFace } from "./w26pohyb/hole-groups";
import { ringOrbits, ringReqs, type Ring } from "./dim-pattern";
import { byFit } from "./w28vety/fit-of-face";
import type { CadDoc, Vec2, Vec3 } from "./types";
import { noteBug } from "./w28hlaseni/quiet";

/** odkaz položky kontroly na plochy výsledného tělesa (F = index + 1, jako `funkční F7`) */
export type BrepRef = {
  /** plane = poloha roviny, axis = poloha osy válce, round = zaoblení, cyl = průměr válce, chamfer = sražení */
  t: "plane" | "axis" | "round" | "cyl" | "chamfer";
  /** indexy ploch tělesa (0…) */
  faces: number[];
};
/** geometrie plochy pro párování (válce / anuloidy / kužely / šikmé roviny položky) */
export type BrepGeom = { cyls?: GCyl[]; tori?: GTorus[]; cones?: GCone[]; planes?: GPlane[]; legs?: [number, number]; ang?: number };

type V3 = Vec3;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const AXN = ["X", "Y", "Z"] as const;
const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString().replace(".", ",");
const tolOf = (v: number) => Math.max(0.01, Math.abs(v) * 1e-4);
const eq = (a: number, b: number) => Math.abs(a - b) <= tolOf(Math.max(Math.abs(a), Math.abs(b)));
function axisK(v: V3): { k: 0 | 1 | 2; s: 1 | -1 } | null {
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0) as 0 | 1 | 2;
  return Math.abs(v[k]) > 0.999 ? { k, s: v[k] > 0 ? 1 : -1 } : null;
}
const upOf = (c: { d: V3; x: V3 }) => cross(c.d, c.x);
const projQ = (c: { d: V3; x: V3 }, p: V3): Vec2 => [dot(p, c.x), -dot(p, upOf(c))];
const near2 = (a: Vec2, b: Vec2, t: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= t;
/** vzdálenost bodu od osy (bod `p`, směr `d`) */
const axisDist = (q: V3, p: V3, d: V3) => len(cross(sub(q, p), d));
/** celý válec (díra, hřídel) × část válce (zaoblení, konec drážky) */
const FULL = 1.5 * Math.PI;
const isFull = (c: GCyl) => (c.sweep ?? 2 * Math.PI) >= FULL;
/** text seznamu ploch „F3, F7, F8“ (nejvýš 4) */
export const facesText = (fs: readonly number[]) => {
  const u = [...new Set(fs)].sort((a, b) => a - b).map((i) => `F${i + 1}`);
  return u.length > 4 ? `${u.slice(0, 4).join(", ")}…` : u.join(", ");
};
const SRC = () => tr("výsledné těleso");

/** obálka plochy v pohledu (souřadnice pohledu) */
function boxInView(cam: { d: V3; x: V3 }, b: GBox): { lo: Vec2; hi: Vec2 } {
  const pts: Vec2[] = [];
  for (let m = 0; m < 8; m++) pts.push(projQ(cam, [b[(m >> 0) & 1][0], b[(m >> 1) & 1][1], b[(m >> 2) & 1][2]]));
  return { lo: [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))], hi: [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] };
}
/**
 * Obálka rotační plochy z osy (body hran kružnic `pointAt(0 / ½ / 1)` leží jen ve dvou směrech – obálka z nich je plochá):
 * úsek osy t0…t1 s poloměrem `rad` (anuloid: R + r), u části válce (zaoblení) průnik s obálkou bodů hran.
 */
function revBox(p: V3, d: V3, t0: number, t1: number, rad: number, pts?: GBox): GBox {
  const a = add(p, mul(d, t0));
  const b = add(p, mul(d, t1));
  const lo = [0, 1, 2].map((k) => Math.min(a[k], b[k]) - rad * Math.sqrt(Math.max(0, 1 - d[k] * d[k]))) as V3;
  const hi = [0, 1, 2].map((k) => Math.max(a[k], b[k]) + rad * Math.sqrt(Math.max(0, 1 - d[k] * d[k]))) as V3;
  return pts ? [lo.map((v, k) => Math.max(v, pts[0][k])) as V3, hi.map((v, k) => Math.min(v, pts[1][k])) as V3] : [lo, hi];
}
const cylBox = (c: GCyl): GBox => revBox(c.p, c.dir, c.t0, c.t1, c.r, isFull(c) ? undefined : c.box);
const torusBox = (x: GTorus): GBox => revBox(x.p, x.dir, x.t - x.r, x.t + x.r, x.R + x.r);
const coneBox = (x: GCone): GBox => revBox(x.p, x.dir, x.t0, x.t1, Math.max(x.r0, x.r1));
const inBox = (p: Vec2, b: { lo: Vec2; hi: Vec2 }, t: number) => p[0] >= b.lo[0] - t && p[0] <= b.hi[0] + t && p[1] >= b.lo[1] - t && p[1] <= b.hi[1] + t;

/* ───────────────────────── co se z tělesa očekává ───────────────────────── */

/** díry a závity z historie (už mají své položky): osa (střed + směr) a poloměry souosých válců */
type HistHole = { c: V3; dir: V3 };
function historyHoles(hist: readonly DimReq[]): HistHole[] {
  return hist.flatMap((q) => (q.holes ? q.holes.centers.map((c, i) => ({ c, dir: q.holes!.dirs?.[i] ?? q.holes!.dir })) : []));
}
const sameAxis = (a: { p: V3; dir: V3 }, c: { p: V3; dir: V3 }) => Math.abs(Math.abs(dot(a.dir, c.dir)) - 1) < 1e-6 && axisDist(a.p, c.p, c.dir) < 0.01;
const holeIndex = axisIndexOf<HistHole>((h) => ({ p: h.c, dir: h.dir }));
/** válce výtahu podle osy – stovky děr na desce se neporovnávají každá s každou (RZ28-08) */
const cylIndex = axisIndexOf<GCyl>((c) => c);
const coaxialHole = (hs: readonly HistHole[], p: V3, d: V3) => holeIndex(hs).near(p, d).some((h) => Math.abs(Math.abs(dot(h.dir, d)) - 1) < 1e-3 && axisDist(h.c, p, d) < 0.05);

/**
 * díra z historie je ve výsledném tělese: souosý vnitřní válec s poloměrem vrtání (u závitu vrták jádra ≈ 0,8 × jmenovitý
 * poloměr). Díra, kterou další prvek celou odebral (Ø20 uvnitř Ø30 skrz), v tělese není – její kótu nejde nakreslit.
 */
export function holeInBody(g: PartGeom, c: V3, dir: V3, r: number): boolean {
  return cylIndex(g.cyls).near(c, dir).some((x) => !x.ext && Math.abs(Math.abs(dot(x.dir, dir)) - 1) < 1e-3 && axisDist(c, x.p, x.dir) < 0.05 && x.r <= r + 0.01 && x.r >= 0.6 * r - 0.01);
}

/**
 * Výtah bez ploch jiných těles (`sub` = výtahy těles svarového kovu): svar určuje značka ISO 2553, ne kóty – převýšení
 * housenky (část válce R…) ani boky svarového kovu nejsou položkou kontroly. Plocha se páruje podle přesné geometrie
 * (druh, plocha, osa / normála, poloměry, rozsah) – indexy ploch (F…) ostatních těles zůstávají.
 */
export function withoutFaces(g: PartGeom, sub: readonly PartGeom[]): PartGeom {
  const eq = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) <= 1e-6 * (1 + Math.abs(v)));
  const keyCyl = (x: GCyl) => [...x.p, ...x.dir, x.r, x.t0, x.t1, x.area, x.ext ? 1 : 0];
  const keyCone = (x: GCone) => [...x.p, ...x.dir, x.r0, x.r1, x.t0, x.t1, x.area];
  const keyTor = (x: GTorus) => [...x.p, ...x.dir, x.R, x.r, x.t, x.area];
  const keyPl = (x: GPlane) => [...x.n, ...x.c, x.area];
  // plochy mimo rozpoznané druhy (vlna 24, kolo 12): druh, plocha a obálka
  const keyOt = (x: GOther) => [x.area, ...(x.box ? [...x.box[0], ...x.box[1]] : [])];
  const drop = <T>(xs: readonly T[], others: readonly T[], key: (x: T) => number[]) => {
    const ks = others.map(key);
    return xs.filter((x) => !ks.some((k) => eq(key(x), k)));
  };
  const all = <T>(f: (s: PartGeom) => readonly T[]) => sub.flatMap(f);
  return {
    ...g,
    cyls: drop(g.cyls, all((s) => s.cyls), keyCyl),
    cones: drop(g.cones, all((s) => s.cones), keyCone),
    tori: drop(g.tori, all((s) => s.tori), keyTor),
    planes: drop(g.planes, all((s) => s.planes), keyPl),
    otherArea: Math.max(0, g.otherArea - sub.reduce((s, x) => s + x.otherArea, 0)),
    ...(g.others ? { others: g.others.filter((x) => !all((s) => s.others ?? []).some((y) => y.type === x.type && eq(keyOt(x), keyOt(y)))) } : {}),
  };
}

/** úhel sražení: krátký kužel / úzká šikmá rovina se standardním úhlem (jako Chytré kóty – drawing-dims.ts) */
const STD_ANG = [15, 20, 30, 45, 60, 75];
const stdAng = (a: number) => STD_ANG.find((x) => Math.abs(a - x) < 0.6);
/** šikmá rovina je plochou prvku Sražení: rovnoramenné 45° s odvěsnou rovnou vzdálenosti některého prvku Sražení */
const chamferByFeature = (named: ReadonlyMap<number, string>, e0: number, e1: number, std: number) =>
  std === 45 && Math.abs(e0 - e1) < 1e-3 && [...named.keys()].some((d) => Math.abs(d - e0) < 1e-3);

export type BrepReqs = { /** plochy, které určuje popis kruhového pole */ ringFaces: ReadonlySet<number>; reqs: DimReq[]; unchecked: string[] };
/** tvářený prvek plechu z historie (R4O1-10): prolis – průměr u plochy plechu `d`, hloubka `h`, název prvku */
export type FormInfo = { name: string; d: number; h: number };

const envTol = (box: readonly [Vec3, Vec3], k: number) => Math.max(0.05, 0.002 * (box[1][k] - box[0][k]));
/**
 * Obalový vnější válec dílu (hlavy zubů kola, největší Ø hřídele / příruby): jeho Ø sahá na obou kolmých osách po kraj dílu.
 * Vlna 24, kolo 6 (vd1 – VER4-vr-OPP1-23, x-tab2x): hlavový válec kola s lichým počtem zubů kraj dílu nedosahuje (rozpětí hlav
 * 50,629 × 50,889 u dₐ 51) – je obalový, když obrys dílu leží uvnitř jeho kružnice a za patní kružnicí (pásmo zubů).
 */
export function isEnvelope(c: GCyl, box: readonly [Vec3, Vec3], teeth: readonly { tip: number; root: number }[] = []): boolean {
  const ax = axisK(c.dir);
  if (!c.ext || !ax) return false;
  const ks = ([0, 1, 2] as const).filter((k) => k !== ax.k);
  if (ks.every((k) => Math.abs(c.p[k] - c.r - box[0][k]) <= envTol(box, k) && Math.abs(c.p[k] + c.r - box[1][k]) <= envTol(box, k))) return true;
  // vlna 27: kotouč s výřezem na kraji – obrys leží uvnitř kružnice, sahá na ni na třech stranách a čtvrtá (zkrácená výřezem)
  // je dál než půl poloměru za osou; Ø i polohy na jeho osách platí jako u celého kotouče
  const gaps = ks.flatMap((k) => [box[0][k] - (c.p[k] - c.r), c.p[k] + c.r - box[1][k]].map((d) => ({ d, tol: envTol(box, k) })));
  if (gaps.every((x) => x.d >= -x.tol) && gaps.filter((x) => x.d <= x.tol).length === 3 && gaps.every((x) => x.d < c.r / 2)) return true;
  const z = teeth.find((t) => Math.abs(c.r - t.tip) < 0.02);
  return !!z && ks.every((k) => box[0][k] >= c.p[k] - c.r - envTol(box, k) && box[1][k] <= c.p[k] + c.r + envTol(box, k) && box[1][k] - box[0][k] >= 2 * z.root - envTol(box, k));
}

/**
 * Položky kontroly z výsledného tělesa. `hist` = položky z historie, které zůstávají (celkové rozměry, díry po skupinách,
 * polohy odebraných kvádrů / válců / obrysů skic, závity) – co pokrývají, se z tělesa znovu nepožaduje. `names` = názvy
 * prvků Zaoblení / Sražení podle hodnoty (popisek „R5 (Zaoblení 1 · F7, F8)“). Položkám celkových rozměrů z `hist` napříč
 * osou obalového Ø doplní `coax` (id položky toho Ø – vlna 24, kolo 6).
 */
export function brepRequirements(g: PartGeom, hist: readonly DimReq[], bbox: [Vec3, Vec3] | null, names: { fillet: Map<number, string>; chamfer: Map<number, string>; /** platné značky modelu: uložení jednotlivých válců */ fits?: Pick<CadDoc, "functional">; teeth?: readonly { tip: number; root: number; name: string }[]; fixedAng?: readonly number[]; forms?: readonly FormInfo[]; wire?: readonly number[]; helix?: readonly number[]; drafts?: readonly { name: string; a: number }[]; /** plochy rohových přechodů zaoblení se setbackem (dim-freeform.ts) */ setbackFaces?: Iterable<readonly GOther[]>; /** kruhová pole tvarových prvků (dim-pattern.ts) */ rings?: readonly Ring[] } = { fillet: new Map(), chamfer: new Map() }): BrepReqs {
  const reqs: DimReq[] = [];
  const unchecked: string[] = [];
  const holes = historyHoles(hist);
  const threads = hist.filter((q) => q.dim === "thread").map((q) => q.value);
  const box = bbox ?? g.bbox;
  const isBound = (k: number, c: number) => eq(c, box[0][k]) || eq(c, box[1][k]);
  const histAt = (k: number, c: number) => hist.some((q) => q.kind === "pos" && q.axis === k && (q.at ?? []).some((a) => eq(a, c)));
  const named = (m: Map<number, string>, v: number) => [...m.entries()].filter(([x]) => eq(x, v)).map(([, n]) => n);
  const src = (ns: string[], faces: number[]) => `${ns.length ? `${ns.join(", ")} · ` : ""}${facesText(faces)}`;

  for (const t of g.texts ?? []) reqs.push(textReq(t));
  for (const t of g.texts ?? []) unchecked.push(tr("poloha nápisu „{0}“ (určuje model)", t.text));
  // --- válce: celé (díra, hřídel, vrtání) × části (zaoblení, konec drážky)
  const rounds = new Map<string, { r: number; cyls: GCyl[]; tori: GTorus[] }>();
  const fulls = new Map<string, { r: number; ext: boolean; k: number | null; cyls: GCyl[] }>();
  // přerušený válec (zuby kola, drážkování, plocha rozdělená na půlky): souosé úseky téhož poloměru – aspoň 3, nebo dohromady
  // skoro celý obvod – jsou jeden průměr (Ø), ne n× R zaoblení (zaoblení mají každé svou osu)
  const coax = (a: GCyl, b: GCyl) => eq(a.r, b.r) && Math.abs(Math.abs(dot(a.dir, b.dir)) - 1) < 1e-6 && axisDist(a.p, b.p, a.dir) < 0.01;
  const interrupted = (c: GCyl) => {
    const grp = g.cyls.filter((x) => !isFull(x) && coax(c, x));
    return grp.length >= 3 || (grp.length >= 2 && grp.reduce((t, x) => t + (x.sweep ?? 0), 0) >= FULL);
  };
  // pásmo zubů ozubeného kola (OPP1-19, OPP1-23): patní válec a oblouky boků / patních zaoblení mezi patní a hlavovou
  // kružnicí určuje tabulka ozubení / norma (ISO 606, ISO 53) – jako u R16 (opakovaný profil) se samostatně nekótují;
  // hlavová kružnice (dₐ) zůstává položkou (Ø na výkrese jednou)
  const zones: { p: V3; dir: V3; tip: number; root: number }[] = [];
  for (const t of names.teeth ?? []) {
    const rc = g.cyls.find((c) => Math.abs(c.r - t.root) < 0.02 && !!axisK(c.dir)) ?? g.cyls.find((c) => Math.abs(c.r - t.tip) < 0.02 && !!axisK(c.dir));
    if (rc) zones.push({ p: rc.p, dir: rc.dir, tip: t.tip, root: t.root });
  }
  const radialOf = (z: { p: V3; dir: V3 }, q: V3) => {
    const v = sub(q, z.p);
    const t = dot(v, z.dir);
    return Math.hypot(v[0] - t * z.dir[0], v[1] - t * z.dir[1], v[2] - t * z.dir[2]);
  };
  const inTeeth = (c: { p: V3; dir: V3; r: number; box?: GBox }, full: boolean): boolean =>
    zones.some((z) => {
      const coaxial = Math.abs(Math.abs(dot(c.dir, z.dir)) - 1) < 1e-6 && axisDist(z.p, c.p, z.dir) < 0.01;
      if (coaxial) return Math.abs(c.r - z.root) < 0.02;
      if (full || !c.box) return false;
      const mid: V3 = [(c.box[0][0] + c.box[1][0]) / 2, (c.box[0][1] + c.box[1][1]) / 2, (c.box[0][2] + c.box[1][2]) / 2];
      const rho = radialOf(z, mid);
      return rho >= z.root - 0.05 && rho <= z.tip + 0.05;
    });
  // koncové oblouky drážky ze skici: určuje je šířka drážky (položka z historie `arcEnds` – kóta šířky nebo R / Ø oblouku),
  // nejsou samostatné zaoblení „2× R“ (RES6-VD2-KAPSA: kóta šířky drážky jinak R nesplnila a Chytré kóty drážky neprošly)
  const slotArc = (c: GCyl) => !isFull(c) && hist.some((q) => !!q.arcEnds && eq(q.arcEnds.r, c.r) && Math.abs(Math.abs(dot(q.arcEnds.dir, c.dir)) - 1) < 1e-6 && q.arcEnds.centers.some((p) => axisDist(p, c.p, c.dir) < 0.01));
  // čep s vnějším závitem: Ø určuje označení závitu, poloha osy čepu na dílu se ale kótovat musí (závitový čep na desce)
  const shanks: GCyl[] = [];
  for (const c of g.cyls) {
    // vlna 26: souosá s dírou je jen vnitřní plocha (zahloubení); vnější oblouk oka R15 nebo Ø nálitku kolem díry se kótuje
    const covered = (!c.ext && coaxialHole(holes, c.p, c.dir)) || (c.ext && threads.some((t) => eq(t, 2 * c.r))) || slotArc(c);
    if (covered && c.ext && isFull(c) && !shanks.some((a) => sameAxis(a, c))) shanks.push(c);
    if (covered) continue;
    if (zones.length && inTeeth(c, isFull(c))) continue;
    // KT28-10: zbytek obvodu trubky mezi spoji (souosý s jejím celým válcem téhož Ø) není zaoblení „3× R14“ – patří k Ø28
    const rest = !isFull(c) && !interrupted(c) && g.cyls.some((x) => x !== c && x.ext === c.ext && isFull(x) && coax(c, x));
    if (!isFull(c) && !interrupted(c) && !rest) {
      const key = fmt(c.r);
      const e = rounds.get(key) ?? { r: c.r, cyls: [], tori: [] };
      e.cyls.push(c);
      rounds.set(key, e);
      continue;
    }
    const ax = axisK(c.dir);
    const key = `${fmt(c.r)}:${c.ext ? 1 : 0}:${ax ? ax.k : "o"}`;
    const e = fulls.get(key) ?? { r: c.r, ext: c.ext, k: ax ? ax.k : null, cyls: [] };
    e.cyls.push(c);
    fulls.set(key, e);
  }
  // N21-02: díra načatá hranou nebo výřezem (válec přes 200°) patří ke skupině celých děr téhož průměru, ne k zaoblením
  for (const [key, e] of [...rounds]) {
    const join = e.cyls.filter((c) => cutHole({ ext: c.ext, sweep: g.cyls.reduce((t, x) => t + (!isFull(x) && coax(c, x) ? (x.sweep ?? 0) : 0), 0) }) && [...fulls.values()].some((f) => !f.ext && Math.abs(f.r - c.r) < 0.005 && f.k === (axisK(c.dir)?.k ?? null)));
    if (!join.length) continue;
    for (const c of join) [...fulls.values()].find((f) => !f.ext && Math.abs(f.r - c.r) < 0.005 && f.k === (axisK(c.dir)?.k ?? null))!.cyls.push(c);
    e.cyls = e.cyls.filter((c) => !join.includes(c));
    if (!e.cyls.length && !e.tori.length) rounds.delete(key);
  }
  /** plochy téhož průměru mimo skupinu a proč (souosé úseky jsou zahrnuté) */
  const leftOf = (e: { r: number; ext: boolean; k: number | null; cyls: GCyl[] }): LeftFace[] =>
    g.cyls
      .filter((c) => c.ext === e.ext && Math.abs(c.r - e.r) < 0.005 && !e.cyls.includes(c))
      .map((c) => ({
        face: c.face,
        ...(!c.ext && coaxialHole(holes, c.p, c.dir) ? { why: "history" as const } : c.ext && threads.some((t) => eq(t, 2 * c.r)) ? { why: "thread" as const } : slotArc(c) ? { why: "slot" as const } : zones.length && inTeeth(c, isFull(c)) ? { why: "teeth" as const } : !isFull(c) && !interrupted(c) ? { why: "part" as const, deg: Math.round(((c.sweep ?? 0) * 180) / Math.PI) } : { why: "axis" as const }),
      }));
  for (const t of g.tori) {
    if (zones.length && inTeeth({ p: t.p, dir: t.dir, r: t.R, box: t.box }, false)) continue;
    // prstenec, který jiný prvek rozdělil na úseky, má průřez jeden („R3“, ne „2× R3“)
    if (t.tube && g.tori.some((x) => x !== t && x.tube && x.face < t.face && eq(x.r, t.r) && eq(x.R, t.R) && eq(x.t, t.t) && sameAxis(x, t))) continue;
    const key = fmt(t.r);
    const e = rounds.get(key) ?? { r: t.r, cyls: [], tori: [] };
    e.tori.push(t);
    rounds.set(key, e);
  }
  // toroidní drážka (OPP1-21): poloha středu průřezu podél osy (kraj dílu ji neurčuje – zaoblení hrany ano)
  for (const t of g.tori) {
    if (!t.groove) continue;
    const ax = axisK(t.dir);
    if (!ax) continue;
    const pt = add(t.p, mul(t.dir, t.t));
    const c = pt[ax.k];
    if (isBound(ax.k, c) || reqs.some((q) => q.kind === "pos" && q.axis === ax.k && eq(q.value, c))) continue;
    reqs.push({ id: `brep:groove:${ax.k}:${fmt(c)}`, kind: "pos", label: tr("poloha drážky R{0} – {1} {2}", fmt(t.r), AXN[ax.k], fmt(c)), source: src([], [t.face]), dim: "lin", value: c, axis: ax.k, at: [c], point: pt, entity: { t: "plane", faces: [t.face] }, status: "missing" });
  }
  // zápich uvnitř válce (R4O1-14): radiální poloha středu průřezu – průměr kružnice středů Ø2R (délková kóta „Ø“ přes oba
  // středy oblouků v podélném pohledu; ta zároveň určí středy oblouků R16). Drážka na povrchu (střed na válci) ji nepotřebuje –
  // tam střed určuje Ø válce.
  for (const t of g.tori) {
    if (!t.groove || !axisK(t.dir)) continue;
    const onSurface = g.cyls.some((c) => Math.abs(Math.abs(dot(c.dir, t.dir)) - 1) < 1e-6 && axisDist(c.p, t.p, t.dir) < 0.01 && Math.abs(c.r - t.R) < 0.01);
    if (onSurface || t.R < 1e-6) continue;
    const id = `brep:groovedia:${fmt(2 * t.R)}:${fmt(t.t)}`;
    if (reqs.some((q) => q.id === id)) continue;
    const pt = add(t.p, mul(t.dir, t.t));
    reqs.push({ id, kind: "size", label: tr("poloha středu zápichu R{0} – Ø{1}", fmt(t.r), fmt(2 * t.R)), source: src([], [t.face]), dim: "dia", value: 2 * t.R, byValue: true, coneEnd: { c: pt, dir: t.dir, r: t.R }, status: "missing" });
  }
  // AU28-26, AU28-30: kulové plochy a oříznuté prstence
  const ownRound = roundReqs(g, box, facesText, (k, c) => histAt(k, c) || reqs.some((q) => q.kind === "pos" && q.axis === k && eq(q.value, c)), hist);
  reqs.push(...ownRound.reqs);
  for (const [key, e] of rounds) {
    const faces = [...e.cyls.map((c) => c.face), ...e.tori.map((t) => t.face)];
    // oblouky jednoho válce rozděleného výřezem (okno klece otevřené dovnitř i ven) jsou jeden tvar, ne dva
    const n = e.cyls.filter((c, i) => !e.cyls.slice(0, i).some((x) => x.ext === c.ext && coax(x, c))).length + e.tori.length;
    reqs.push({ id: `brep:round:${key}`, kind: "size", label: `${n > 1 ? `${n}× ` : ""}R${fmt(e.r)}`, source: src(named(names.fillet, e.r), faces), dim: "rad", value: e.r, entity: { t: "round", faces }, brepGeom: { cyls: e.cyls, tori: e.tori }, status: "missing" });
  }
  // obalový vnější válec (hlavy zubů kola, největší Ø hřídele / příruby): jeho Ø sahá na obou kolmých osách po kraj dílu –
  // osa souosá s ním je určena kótou toho Ø (souosost, ISO 129-1: souosé prvky na společné ose polohu nepotřebují – OPP1-17,
  // OPP1-23); položka polohy zůstává (počet se nemění), splní ji kóta obalového Ø
  const envs: { id: string; c: GCyl }[] = [];
  for (const [key, e] of fulls) for (const c of e.cyls) if (isEnvelope(c, box, names.teeth)) envs.push({ id: `brep:cyl:${key}`, c });
  // vlna 24, kolo 6 (vd1 – REG4-2-3, VER4-vr-OPP1-23): celkový rozměr napříč osou obalového Ø (165 × 165 příruby Ø165, 52 × 52
  // kola s dₐ 52, rozpětí hlav zubů 50,629 × 50,889 kola z15 s dₐ 51) určuje kóta toho Ø – položka celkového rozměru je splněna
  // s ním (rozměr jednou, ISO 129-1); dokótovat ji proto nekótuje zvlášť a „52“ vedle „Ø52“ je duplicita (drawing-dimdup.ts)
  for (const q of hist) {
    if (!q.id.startsWith("overall:") || q.axis === undefined || !q.span) continue;
    const k = q.axis;
    const env = envs.find((x) => Math.abs(x.c.dir[k]) < 1e-6 && q.span![0] >= x.c.p[k] - x.c.r - envTol(box, k) && q.span![1] <= x.c.p[k] + x.c.r + envTol(box, k));
    if (env) q.coax = env.id;
  }
  // vlna 28 (AG28-02): úseky téhož Ø s různým uložením = každý svá položka (společná kóta „2× Ø20“ unese jen jedno)
  const own = [...fulls].flatMap(([key, e]) => {
    const parts = names.fits ? byFit(names.fits, e.cyls) : [];
    return parts.length < 2 ? [{ key, e, alone: false }] : parts.map((x, i) => ({ key: i ? `${key}:${x.fit ?? "-"}` : key, e: { ...e, cyls: x.cyls }, alone: true }));
  });
  for (const { key, e, alone } of own) {
    // souosé úseky téhož válce (přerušené zápichem, drážkou) = jedna osa; počet = různé osy
    const axes: GCyl[] = [];
    // jedna osa jen u rovnoběžných válců – osy šikmých děr na kruhu se protínají v jednom bodě a splynuly by (N21-02)
    for (const c of e.cyls) if (!axes.some((a) => sameAxis(a, c))) axes.push(c);
    const left = leftOf(e);
    const faces = e.cyls.map((c) => c.face);
    const n = axes.length;
    reqs.push({ id: `brep:cyl:${key}`, kind: "size", label: `${n > 1 ? `${n}× ` : ""}Ø${fmt(2 * e.r)}`, source: src([], faces), dim: "dia", value: 2 * e.r, entity: { t: "cyl", faces }, brepGeom: { cyls: e.cyls }, ...(alone ? { alone: true as const } : {}), ...(left.length ? { left } : {}), status: "missing" });
    if (e.k === null) {
      unchecked.push(tr("poloha šikmé osy Ø{0} ({1})", fmt(2 * e.r), facesText(faces)));
      continue;
    }
    axisPos(axes, e.k, faces);
  }
  for (const c of shanks) {
    const k = axisK(c.dir)?.k;
    if (k !== undefined) axisPos([c], k, [c.face]);
  }
  // poloha osy na obou kolmých osách (souřadnice kraje dílu = základna, nepožaduje se)
  function axisPos(axes: readonly GCyl[], ka: number, faces: number[]) {
    for (const a of axes)
      for (const k of [0, 1, 2] as const) {
        if (k === ka) continue;
        const c = a.p[k];
        if (isBound(k, c) || histAt(k, c)) continue;
        if (reqs.some((q) => q.kind === "pos" && q.axis === k && eq(q.value, c))) continue;
        const env = envs.find((x) => Math.abs(Math.abs(dot(x.c.dir, a.dir)) - 1) < 1e-6 && axisDist(x.c.p, a.p, a.dir) < 0.01);
        reqs.push({ id: `brep:axis:${k}:${fmt(c)}`, kind: "pos", label: tr("poloha osy Ø{0} – {1} {2}", fmt(2 * a.r), AXN[k], fmt(c)), source: src([], faces), dim: "lin", value: c, axis: k, at: [c], point: add(a.p, mul(a.dir, (a.t0 + a.t1) / 2)), entity: { t: "axis", faces: a === axes[0] ? faces : [a.face] }, ...(env ? { coax: env.id } : {}), status: "missing" });
      }
  }

  // --- kužely: sražení × obecný kužel (zahloubení a špičky děr z historie jsou dírou)
  const chams = new Map<string, { legs: [number, number]; ang: number; cones: GCone[]; planes: GPlane[] }>();
  const taper: number[] = [];
  const taperCones: GCone[] = [];
  const dimples = formAxes(g, names.forms ?? []);
  for (const c of g.cones) {
    if (coaxialHole(holes, c.p, c.dir)) continue;
    // kuželová stěna prolisu (R4O1-10, REG4-2-6) není sražení ani obecný kužel – určuje ji prolis (Ø, hloubka, úhel stěny nástroje)
    if (dimples.some((x) => Math.abs(Math.abs(dot(x.dir, c.dir)) - 1) < 1e-6 && axisDist(x.p, c.p, x.dir) < 0.01)) continue;
    const dl = Math.abs(c.t1 - c.t0);
    const dr = Math.abs(c.r1 - c.r0);
    const ang = (Math.atan2(dr, dl) * 180) / Math.PI;
    const std = stdAng(ang);
    const size = Math.max(...[0, 1, 2].map((k) => box[1][k] - box[0][k]));
    if (std === undefined || dl < 1e-6 || Math.max(dl, dr) > Math.min(6, 0.15 * Math.max(c.r0, c.r1, size / 4)) + 1e-6) {
      taper.push(c.face);
      if (dl > 1e-6 && dr > 1e-6) taperCones.push(c);
      continue;
    }
    const key = `${fmt(dl)}×${std}`;
    const e = chams.get(key) ?? { legs: [dl, dr] as [number, number], ang: std, cones: [], planes: [] };
    e.cones.push(c);
    chams.set(key, e);
  }
  // --- roviny: kolmé na osu → souřadnice; úzké šikmé se standardním úhlem → sražení; ostatní šikmé → nezkontrolováno
  const nodes = new Map<string, { k: 0 | 1 | 2; c: number; faces: number[]; p: V3; /** kam plocha hledí po ose (+1 / −1) */ n: number }>();
  const oblique: number[] = [];
  /** šikmé roviny s normálou ve dvou osách – úhel je vidět v pohledu podél třetí osy (M1-18) */
  const tilted: GPlane[] = [];
  const hexFaces = new Set(hexagons(g).flatMap((h) => h.faces));
  const size = Math.max(...[0, 1, 2].map((k) => box[1][k] - box[0][k]));
  const fixedTilt = (n: V3) => {
    const t = (Math.acos(Math.min(1, Math.max(...n.map(Math.abs)))) * 180) / Math.PI;
    return (names.fixedAng ?? []).some((a) => Math.abs(t - a) < 0.05 || Math.abs(t - (90 - a)) < 0.05);
  };
  // konce drátu pružiny (REG4-2-2, RPL-67): malé rovinné plochy (řez drátu – šikmo o úhel stoupání, u oček i kolmo) určuje
  // pružina a její tabulka (EN ISO 2162-2), ne kóty úhlu a polohy; broušené konce tlačné pružiny jsou velké (zůstávají)
  // šroubovice přidaná na těleso (chod šneku z normálií, oblý závit – ne pružina, int4 souhra vd2 × šnek): konce chodu
  // určuje týž prvek, ale nejsou to konce drátu pružiny (list šneku pružinu neuvádí)
  const wireD = Math.max(0, ...(names.wire ?? []), ...(names.helix ?? []));
  const springWire = (names.wire ?? []).length > 0;
  const wireEnds: number[] = [];
  const draftGroups = new Map<string, { a: number; names: string[]; planes: GPlane[] }>();
  // vlna 25 (A15-DIM): natočené výskyty kruhového pole tvarového prvku určuje pole (popis „n× … rovnoměrně“) – ne úhel, poloha
  // ani „sražení“ každé kopie zvlášť (cad/dim-pattern.ts)
  const rings = ringOrbits(g, names.rings ?? []);
  reqs.push(...ringReqs(rings.reqs, facesText, SRC()));
  for (const p of g.planes) {
    if (rings.covered.has(p.face)) continue;
    // vlna 25 (fix 1): degenerovaná rovina nulové plochy (vrchol kužele Ø→0 – jádro nechá „víčko“ 0 mm²) nemá rozměr ani úhel
    // ke kótování – dřív „úhel šikmé plochy F33 – 30°“ u kuželové kapsy na skloněné ose, který nešel splnit
    if (p.area < 1e-4) continue;
    if (wireD > 0 && p.box && Math.max(...[0, 1, 2].map((k) => p.box![1][k] - p.box![0][k])) <= 2.5 * wireD + 1e-6) {
      wireEnds.push(p.face);
      continue;
    }
    // kolmá na osu přesně – axisK (pro směry pohledů a os) pustí odchylku do ~2,5°: úkos 2° stěny otvoru (střižnice) je šikmá
    // plocha (nezkontrolováno), ne „poloha plochy … Y 50,297“ se středem šikmé stěny
    const ax0 = axisK(p.n);
    const ax = ax0 && Math.abs(p.n[ax0.k]) > 1 - 1e-6 ? ax0 : null;
    if (ax) {
      const c = p.c[ax.k];
      if (isBound(ax.k, c)) continue;
      // dno / mezikruží díry z historie (zahloubení, dno slepé díry) určuje popis díry
      if (holeFloor(p, holes, g.cyls, ax.k)) continue;
      const key = `${ax.k}:${fmt(c)}`;
      const e = nodes.get(key) ?? { k: ax.k, c, faces: [], p: p.c, n: Math.sign(p.n[ax.k]) };
      e.faces.push(p.face);
      nodes.set(key, e);
      continue;
    }
    // šikmá rovina: normála ve dvou osách (zkosení hrany) – úzká a se standardním úhlem = sražení
    const ks = [0, 1, 2].filter((k) => Math.abs(p.n[k]) > 1e-4);
    if (ks.length === 2 && p.box) {
      const e0 = p.box[1][ks[0]] - p.box[0][ks[0]];
      const e1 = p.box[1][ks[1]] - p.box[0][ks[1]];
      const ang = (Math.atan2(Math.min(e0, e1), Math.max(e0, e1)) * 180) / Math.PI;
      const std = stdAng(ang) ?? stdAng(90 - ang);
      // vlna 25 (fix 1): velké sražení prvkem Sražení (10×45° na desce 100 mm) je sražení podle historie – odvěsna = vzdálenost
      // prvku; dřív jen úzká plocha (≤ 6 mm), jinak „úhel / poloha šikmé plochy“ vedle popisu „4× 10×45°“ na listu
      if (std !== undefined && Math.min(e0, e1) > 1e-6 && (Math.max(e0, e1) <= Math.min(6, 0.15 * size) + 1e-6 || chamferByFeature(names.chamfer, e0, e1, std))) {
        const legs: [number, number] = [Math.min(e0, e1), Math.max(e0, e1)];
        const key = `${fmt(legs[0])}×${std}`;
        const e = chams.get(key) ?? { legs, ang: std, cones: [], planes: [] };
        e.planes.push(p);
        chams.set(key, e);
        continue;
      }
    }
    // úkos (R4O1-5): plocha se sklonem úkosu z historie (vysunutí s úkosem, prvek Úkos) – jedna položka úhlu úkosu na prvek
    // (kóta na kterékoli ploše úkosu), ne „nezkontrolováno“ (list bez úhlu úkosu byl HOTOVO)
    if (ks.length === 2) {
      const t = (Math.acos(Math.min(1, Math.max(...p.n.map(Math.abs)))) * 180) / Math.PI;
      const dr = (names.drafts ?? []).filter((d) => Math.abs(t - d.a) < 0.05);
      if (dr.length) {
        const key = fmt(dr[0].a);
        const e = draftGroups.get(key) ?? { a: dr[0].a, names: [...new Set(dr.map((d) => d.name))], planes: [] };
        e.planes.push(p);
        draftGroups.set(key, e);
        continue;
      }
    }
    // šestihran určuje rozměr přes plochy – úhel 60° ani poloha rohu se nekótují
    if (hexFaces.has(p.face)) continue;
    oblique.push(p.face);
    // úkos (vysunutí s úkosem, prvek Úkos) a úprava svarových ploch (tupý svar V / ½V …) – sklon určuje prvek / značka svaru,
    // ne kóta úhlu na listu: zůstávají „nezkontrolováno“ (úhel a poloha) jako dřív
    if (ks.length === 2 && !fixedTilt(p.n)) tilted.push(p);
  }
  for (const [key, e] of draftGroups) {
    const [p0, ...rest] = e.planes;
    const q: AngReq = { kind: "plane", p: p0.c, n: p0.n, ...(rest.length ? { alts: rest.map((x) => ({ p: x.c, n: x.n })) } : {}) };
    reqs.push({ id: `brep:draft:${key}`, kind: "size", label: tr("úhel úkosu {0}° ({1} · {2})", fmt(e.a), e.names.join(", "), facesText(e.planes.map((x) => x.face))), source: SRC(), dim: "ang", value: e.a, ang: q, status: "missing" });
  }
  for (const [key, e] of chams) {
    const faces = [...e.cones.map((c) => c.face), ...e.planes.map((p) => p.face)];
    const n = faces.length;
    reqs.push({ id: `brep:cham:${key}`, kind: "size", label: `${n > 1 ? `${n}× ` : ""}${fmt(e.legs[0])}×${e.ang}°`, source: src(named(names.chamfer, e.legs[0]), faces), dim: "lin", value: e.legs[0], entity: { t: "chamfer", faces }, brepGeom: { cones: e.cones, planes: e.planes, legs: e.legs, ang: e.ang }, status: "missing" });
  }
  for (const e of nodes.values()) {
    if (histAt(e.k, e.c)) continue;
    // rovina uvnitř vnějšího válce s osou napříč (dno drážky pro pero na čepu): návrh kóty od protilehlé povrchové přímky
    // TOHOTO čepu (d − t1, ČSN 30 1385), ne od kraje dílu (siluety většího osazení – OPP1-14)
    const host = g.cyls.find((c) => c.ext && isFull(c) && Math.abs(c.dir[e.k]) < 1e-6 && Math.abs(e.c - c.p[e.k]) < c.r - 1e-6 && (() => {
      const t = dot(sub(e.p, c.p), c.dir);
      return t > Math.min(c.t0, c.t1) - 1e-6 && t < Math.max(c.t0, c.t1) + 1e-6;
    })());
    let from: number | undefined;
    // drážka pro pero v náboji (díra s perem, OPP1-23): rovina u díry s osou napříč – boky drážky souměrně k ose díry →
    // návrh šířky drážky od protilehlého boku (b, souměrnost určuje osa díry); dno drážky (t2) od protilehlé povrchové přímky
    // díry (d + t2) – ne od hlav zubů / kraje dílu
    {
      const along = (c: GCyl) => {
        const t = dot(sub(e.p, c.p), c.dir);
        return t > Math.min(c.t0, c.t1) - 1e-6 && t < Math.max(c.t0, c.t1) + 1e-6;
      };
      const radial = (c: GCyl) => {
        const v = sub(e.p, c.p);
        const t = dot(v, c.dir);
        return Math.hypot(v[0] - t * c.dir[0], v[1] - t * c.dir[1], v[2] - t * c.dir[2]);
      };
      for (const c of g.cyls) {
        if (c.ext || Math.abs(c.dir[e.k]) > 1e-6 || !along(c)) continue;
        // MT28-15: vnitřní roh s R (kus válce) není díra – protilehlá přímka by ležela ve vzduchu a kóta by se neměla čeho chytit
        if (g.cyls.reduce((a, x) => (!x.ext && Math.abs(x.r - c.r) < 1e-3 && Math.abs(Math.abs(dot(x.dir, c.dir)) - 1) < 1e-6 && axisDist(x.p, c.p, c.dir) < 0.01 ? a + (x.sweep ?? 2 * Math.PI) : a), 0) < Math.PI) continue;
        const dc = e.c - c.p[e.k];
        const rd = radial(c);
        if (rd <= c.r + 1e-6 || rd > 1.6 * c.r) continue;
        const mirror = c.p[e.k] - dc;
        if (Math.abs(dc) < c.r - 1e-6 && nodes.has(`${e.k}:${fmt(mirror)}`)) {
          from = mirror;
          break;
        }
        // LT28-19: díra bez drážky (plný plášť) – rovina za ní je čelo oka, ne dno drážky; kóta od okraje díry by nedávala smysl
        const whole = c.area > 0.998 * 2 * Math.PI * c.r * Math.abs(c.t1 - c.t0);
        // dno drážky v náboji hledí k ose díry; konec drážky na hřídeli vedle příčné díry od ní – k té díře nepatří
        if (!whole && e.n * dc < 0 && Math.abs(dc) > c.r + 1e-6 && Math.abs(dc) < 1.6 * c.r && Math.abs(rd - Math.abs(dc)) < 0.5 * c.r) {
          from = c.p[e.k] + (dc > 0 ? -c.r : c.r);
          break;
        }
      }
    }
    // drážka / plošky souměrné k ose hřídele: šířka přes oba boky, souměrnost nese osa (ISO 129-1) – ne dvě stejné kóty od
    // protilehlých povrchových přímek; boky musí ležet v témže úseku hřídele
    if (from === undefined && host) {
      const mirror = 2 * host.p[e.k] - e.c;
      const t = (p: V3) => dot(sub(p, host.p), host.dir);
      const other = Math.abs(e.c - host.p[e.k]) > 1e-3 ? nodes.get(`${e.k}:${fmt(mirror)}`) : undefined;
      if (other && Math.abs(t(other.p) - t(e.p)) < 0.05) from = mirror;
    }
    // čep (vnější válec) – až když rovina nepatří k drážce v díře (náboj s drážkou leží uvnitř vnějšího válce náboje)
    if (from === undefined && host) from = host.p[e.k] + (e.c > host.p[e.k] ? -host.r : host.r);
    // výseč velkého válce (plošina lopatky R418): protilehlá povrchová přímka leží mimo díl – kóta tam nemá kam vést (MO28-25)
    if (from !== undefined && box && (from < box[0][e.k] - 0.01 || from > box[1][e.k] + 0.01)) from = undefined;
    reqs.push({ id: `brep:plane:${e.k}:${fmt(e.c)}`, kind: "pos", label: tr("poloha plochy {0} – {1} {2}", facesText(e.faces), AXN[e.k], fmt(e.c)), source: SRC(), dim: "lin", value: e.c, axis: e.k, at: [e.c], point: e.p, entity: { t: "plane", faces: e.faces }, ...(from !== undefined ? { from } : {}), status: "missing" });
  }
  // M1-18: vrcholový úhel kužele a úhel šikmé roviny (normála ve dvou osách) jsou položky – kóta úhlu s ramenem na površce /
  // stopě roviny (cad/dim-angles.ts); průměry kužele a poloha šikmé roviny zůstávají „nezkontrolováno“
  const coneGroups = new Map<string, GCone[]>();
  for (const c of taperCones) {
    const ang = angNominal({ kind: "cone", p: c.p, dir: c.dir, t0: c.t0, t1: c.t1, r0: c.r0, r1: c.r1 }).value;
    // týž kužel rozdělený na více ploch: společná osa a vrchol
    const t = (c.r0 * c.t1 - c.r1 * c.t0) / (c.r0 - c.r1 || 1e-9);
    const apex = add(c.p, mul(c.dir, t));
    const key = `${fmt(Math.round(ang * 100) / 100)}|${(axisK(c.dir)?.k ?? c.dir.map((x) => fmt(Math.abs(x))).join(","))}|${apex.map(fmt).join(",")}`;
    coneGroups.set(key, [...(coneGroups.get(key) ?? []), c]);
  }
  /** kužely s osou mimo osy modelu – průměry a délka zůstávají „nezkontrolováno“ */
  const coneOblique: number[] = [];
  for (const [key, cs] of coneGroups) {
    const c = cs[0];
    const q: AngReq = { kind: "cone", p: c.p, dir: c.dir, t0: c.t0, t1: c.t1, r0: c.r0, r1: c.r1 };
    const faces = cs.map((x) => x.face);
    const coneReq: DimReq = { id: `brep:cone:${key}`, kind: "size", label: angLabel(q, facesText(faces)), source: SRC(), dim: "ang", value: angNominal(q).value, ang: q, status: "missing" };
    reqs.push(coneReq);
    // konce kužele (M1-18): poloha podél osy (není-li tam rovina dílu nebo kraj) a průměr (není-li to průměr souosého válce –
    // ten je položkou sám); kužel mezi dvěma válci tak má úhel, oba průměry i délku, ne jen „nezkontrolováno“
    const ax = axisK(c.dir);
    if (!ax) {
      coneOblique.push(...faces);
      continue;
    }
    const ends = cs.flatMap((x) => [
      { t: x.t0, r: x.r0 },
      { t: x.t1, r: x.r1 },
    ]);
    const tMin = ends.reduce((m, e) => (e.t < m.t ? e : m));
    const tMax = ends.reduce((m, e) => (e.t > m.t ? e : m));
    const perp = ([0, 1, 2] as const).find((k) => k !== ax.k)!;
    for (const e of [tMin, tMax]) {
      const at = add(c.p, mul(c.dir, e.t));
      const cc = at[ax.k];
      const rim = [...at] as V3;
      rim[perp] += e.r;
      if (!isBound(ax.k, cc) && !nodes.has(`${ax.k}:${fmt(cc)}`) && !histAt(ax.k, cc) && !reqs.some((r) => r.kind === "pos" && r.axis === ax.k && eq(r.value, cc)))
        reqs.push({ id: `brep:conepos:${key}:${fmt(cc)}`, kind: "pos", label: tr("poloha konce kužele {0} – {1} {2}", facesText(faces), AXN[ax.k], fmt(cc)), source: SRC(), dim: "lin", value: cc, axis: ax.k, at: [cc], point: rim, entity: { t: "plane", faces }, status: "missing" });
      const cyl = g.cyls.some((y) => eq(y.r, e.r) && Math.abs(Math.abs(dot(y.dir, c.dir)) - 1) < 1e-6 && axisDist(y.p, c.p, c.dir) < 0.01);
      if (e.r > 0.01 && !cyl && !reqs.some((r) => r.id === `brep:conedia:${key}:${fmt(2 * e.r)}`))
        reqs.push({ id: `brep:conedia:${key}:${fmt(2 * e.r)}`, kind: "size", label: tr("Ø{0} (konec kužele {1})", fmt(2 * e.r), facesText(faces)), source: SRC(), dim: "dia", value: 2 * e.r, byValue: true, coneEnd: { c: at, dir: c.dir, r: e.r }, status: "missing" });
    }
    // R4O1-11: úhel kužele určí i průměry obou konců a jejich polohy (délka kužele) – alternativní okótování; průměr konce je
    // položka konce kužele nebo souosého válce téhož poloměru
    {
      const diaReq = (r: number): string | null | undefined => {
        if (r <= 0.01) return null;
        const cd = reqs.find((x) => x.id === `brep:conedia:${key}:${fmt(2 * r)}`);
        if (cd) return cd.id;
        return reqs.find((x) => x.entity?.t === "cyl" && (x.brepGeom?.cyls ?? []).some((y) => eq(y.r, r) && Math.abs(Math.abs(dot(y.dir, c.dir)) - 1) < 1e-6 && axisDist(y.p, c.p, c.dir) < 0.01))?.id;
      };
      const ids = [tMin, tMax].map((e) => diaReq(e.r));
      if (ids.every((x) => x !== undefined))
        coneReq.angAlt = [{ coords: [tMin, tMax].map((e) => ({ k: ax.k, c: add(c.p, mul(c.dir, e.t))[ax.k] })), reqs: ids.filter((x): x is string => !!x) }];
    }
  }
  // prolis plechu (R4O1-10): Ø u plochy plechu a hloubka (hodnotou z prvku, návrh kóty na ose prolisu) a poloha osy na obou
  // kolmých osách (jako osa díry) – dřív žádná položka: prolisy bez kót a list HOTOVO
  const formSeen = new Set<string>();
  for (const x of dimples) {
    const ax = axisK(x.dir)!;
    const key = `${x.form.name}`;
    if (!formSeen.has(key)) {
      formSeen.add(key);
      const n = dimples.filter((y) => y.form === x.form).length;
      const hint = { c: x.entryPt, dir: x.dir, entry: x.entryPt[ax.k] };
      const centers = dimples.filter((y) => y.form === x.form).map((y) => y.entryPt);
      reqs.push({ id: `brep:form:d:${key}`, kind: "size", label: tr("{0}Ø{1} prolisu ({2})", n > 1 ? `${n}× ` : "", fmt(x.form.d), x.form.name), source: SRC(), dim: "dia", value: x.form.d, byValue: true, hint, form: { centers, dir: x.dir, r: x.form.d / 2 }, status: "missing" });
      reqs.push({ id: `brep:form:h:${key}`, kind: "size", label: tr("hloubka prolisu {0} ({1})", fmt(x.form.h), x.form.name), source: SRC(), dim: "lin", value: x.form.h, byValue: true, hint, status: "missing" });
    }
    for (const k of [0, 1, 2] as const) {
      if (k === ax.k) continue;
      const c = x.p[k];
      if (isBound(k, c) || histAt(k, c) || reqs.some((q) => q.kind === "pos" && q.axis === k && eq(q.value, c))) continue;
      reqs.push({ id: `brep:formaxis:${k}:${fmt(c)}`, kind: "pos", label: tr("poloha osy prolisu Ø{0} – {1} {2}", fmt(x.form.d), AXN[k], fmt(c)), source: SRC(), dim: "lin", value: c, axis: k, at: [c], point: x.entryPt, entity: { t: "axis", faces: x.faces }, status: "missing" });
    }
  }
  const planeGroups = new Map<string, GPlane[]>();
  for (const p of tilted) {
    // rovnoběžné šikmé plochy mají týž úhel – stačí jedna kóta (rovnoběžnost je vidět na listu)
    const n = p.n[[0, 1, 2].reduce((m, i) => (Math.abs(p.n[i]) > Math.abs(p.n[m]) ? i : m), 0)] < 0 ? mul(p.n, -1) : p.n;
    const key = n.map((x) => fmt(Math.round(x * 1e4) / 1e4)).join(",");
    planeGroups.set(key, [...(planeGroups.get(key) ?? []), p]);
  }
  for (const [key, ps] of planeGroups) {
    const q: AngReq = { kind: "plane", p: ps[0].c, n: ps[0].n };
    const faces = ps.map((x) => x.face);
    // jedna z rovnoběžných ploch stačí – položka splněná kótou kterékoli z nich (`alts`)
    const alts = ps.slice(1).map((x) => ({ kind: "plane" as const, p: x.c, n: x.n }));
    // R4O1-11: úhel určí i oba rohy stopy plochy okótované délkami (výšky + délka klínu) – alternativní okótování
    const angAlt = ps.flatMap((p) => {
      const ends = traceEnds(p);
      return ends ? [{ coords: ends.flatMap((V) => ends.ks.map((k) => ({ k, c: V[k] }))) }] : [];
    });
    const byLen = derivedAngle(angNominal(q).value) ? roundCorners(ps.map(traceEnds), bbox) : [];
    reqs.push({ id: `brep:obl:${key}`, kind: "size", label: angLabel(q, facesText(faces)), source: SRC(), dim: "ang", value: angNominal(q).value, ang: alts.length ? { ...q, alts } : q, ...(angAlt.length ? { angAlt } : {}), ...(byLen.length ? { byLen } : {}), status: "missing" });
  }
  // poloha šikmé roviny (M1-18): stopa v pohledu podél hrany je úsečka mezi dvěma rohy obálky plochy; s úhlem ji určí kóta, která
  // končí v souřadnici rohu UVNITŘ dílu (kde šikmá plocha začíná – „40“, nebo výška konce „10“); roh v kraji dílu určují celkové
  for (const p of tilted) {
    if (!p.box) continue;
    const ks = ([0, 1, 2] as const).filter((k) => Math.abs(p.n[k]) > 1e-4);
    const [k1, k2] = ks;
    const k3 = ([0, 1, 2] as const).find((k) => !ks.includes(k))!;
    const [lo, hi] = p.box;
    const corner = (a: number, b: number): V3 => {
      const v: V3 = [0, 0, 0];
      v[k1] = a;
      v[k2] = b;
      v[k3] = (lo[k3] + hi[k3]) / 2;
      return v;
    };
    const ends = p.n[k1] * p.n[k2] > 0 ? [corner(lo[k1], hi[k2]), corner(hi[k1], lo[k2])] : [corner(lo[k1], lo[k2]), corner(hi[k1], hi[k2])];
    const alts = ends.flatMap((V) => [k1, k2].filter((k) => !isBound(k, V[k])).map((k) => ({ k, c: V[k], o: { k: k === k1 ? k2 : k1, c: V[k === k1 ? k2 : k1] }, point: V })));
    if (!alts.length) continue;
    const a0 = alts[0];
    reqs.push({ id: `brep:oblpos:${p.face}`, kind: "pos", label: tr("poloha šikmé plochy {0} – {1} {2}", facesText([p.face]), AXN[a0.k], fmt(a0.c)), source: SRC(), dim: "lin", value: a0.c, axis: a0.k, at: [a0.c], point: a0.point, obl: { p: p.c, n: p.n }, oblPos: alts.map(({ k, c, o }) => ({ k, c, o })), entity: { t: "plane", faces: [p.face] }, status: "missing" });
  }
  if (wireEnds.length) unchecked.push(springWire ? tr("konce drátu pružiny {0} (určuje pružina – tabulka pružiny)", facesText(wireEnds)) : tr("konce šroubovice {0} (určuje prvek šroubovice na tělese)", facesText(wireEnds)));
  if (coneOblique.length) unchecked.push(tr("kuželové plochy {0} (průměry a délka kužele)", facesText(coneOblique)));
  const flat = taper.filter((f) => !taperCones.some((c) => c.face === f));
  if (flat.length) unchecked.push(tr("kuželové plochy {0} (úhel a průměry kužele)", facesText(flat)));
  const obliqueOther = oblique.filter((f) => !tilted.some((p) => p.face === f));
  if (obliqueOther.length) unchecked.push(tr("šikmé rovinné plochy {0} (úhel a poloha)", facesText(obliqueOther)));

  // rohové přechody zaoblení se setbackem (vlna 24, kolo 12 – INT3-SETBACK-LIST) určuje parametr setback – položka R8
  // „setback …“ (dim-complete.ts), ne „nezkontrolováno“
  const sbArea = [...(names.setbackFaces ?? [])].reduce((t, fs) => t + fs.reduce((u, o) => u + o.area, 0), 0);
  // rovinné boky zubů kruhového pole (spline) určuje popis pole
  const ringFlats = (g.others ?? []).filter((o) => rings.covered.has(o.face));
  const other = g.otherArea - sbArea - ownRound.area - ringFlats.reduce((t, o) => t + o.area, 0);
  if (other > 1e-6) unchecked.push(tr("plochy volného tvaru (spline, šroubovice) – {0} mm²", fmt(Math.round(other))));
  return { reqs, unchecked, ringFaces: rings.covered };
}

/** konce stopy šikmé roviny (normála ve dvou osách `ks`) v pohledu podél třetí osy – rohy obálky plochy */
function traceEnds(p: GPlane): (V3[] & { ks: (0 | 1 | 2)[] }) | null {
  if (!p.box) return null;
  const ks = ([0, 1, 2] as const).filter((k) => Math.abs(p.n[k]) > 1e-4);
  if (ks.length !== 2) return null;
  const [k1, k2] = ks;
  const k3 = ([0, 1, 2] as const).find((k) => !ks.includes(k))!;
  const [lo, hi] = p.box;
  const corner = (a: number, b: number): V3 => {
    const v: V3 = [0, 0, 0];
    v[k1] = a;
    v[k2] = b;
    v[k3] = (lo[k3] + hi[k3]) / 2;
    return v;
  };
  const ends = p.n[k1] * p.n[k2] > 0 ? [corner(lo[k1], hi[k2]), corner(hi[k1], lo[k2])] : [corner(lo[k1], lo[k2]), corner(hi[k1], hi[k2])];
  return Object.assign(ends, { ks: [k1, k2] });
}

/**
 * Osy prolisů plechu ve výsledném tělese (R4O1-10): kužel (stěna) souosý s anuloidem (zaoblení okraje) bez souosého válce, osa
 * v ose modelu; dno prolisu = kruhová rovina na ose, jejíž vnitřní strana leží o hloubku prolisu od roviny plechu (`entryPt` =
 * střed kružnice Ø prolisu na ploše plechu, `dir` = od plochy plechu ke dnu).
 */
function formAxes(g: PartGeom, forms: readonly FormInfo[]): { p: V3; dir: V3; entryPt: V3; faces: number[]; form: FormInfo }[] {
  const out: { p: V3; dir: V3; entryPt: V3; faces: number[]; form: FormInfo }[] = [];
  if (!forms.length) return out;
  const same = (p: V3, d: V3, q: V3, e: V3) => Math.abs(Math.abs(dot(d, e)) - 1) < 1e-6 && axisDist(q, p, d) < 0.01;
  for (const c of g.cones) {
    const ax = axisK(c.dir);
    if (!ax || out.some((x) => same(x.p, x.dir, c.p, c.dir))) continue;
    if (!g.tori.some((t) => same(c.p, c.dir, t.p, t.dir))) continue;
    if (g.cyls.some((y) => isFull(y) && same(c.p, c.dir, y.p, y.dir))) continue;
    const discs = g.planes.filter((p) => Math.abs(Math.abs(p.n[ax.k]) - 1) < 1e-6 && axisDist(p.c, c.p, c.dir) < 0.05);
    const plate = g.planes.filter((p) => Math.abs(Math.abs(p.n[ax.k]) - 1) < 1e-6 && axisDist(p.c, c.p, c.dir) >= 0.05).map((p) => p.c[ax.k]);
    let hit: { form: FormInfo; disc: GPlane } | undefined;
    for (const form of forms)
      for (const disc of discs) {
        // vnitřní strana dna: o hloubku proti normále je rovina plechu
        const entry = disc.c[ax.k] + form.h * disc.n[ax.k];
        if (!hit && plate.some((z) => Math.abs(z - entry) < 0.02) && Math.max(c.r0, c.r1) <= form.d / 2 + 1e-6) hit = { form, disc };
      }
    if (!hit) continue;
    const entryPt: V3 = [...c.p] as V3;
    entryPt[ax.k] = hit.disc.c[ax.k] + hit.form.h * hit.disc.n[ax.k];
    const dir: V3 = [0, 0, 0];
    dir[ax.k] = hit.disc.n[ax.k] > 0 ? 1 : -1;
    const faces = [...g.cones.filter((x) => same(c.p, c.dir, x.p, x.dir)).map((x) => x.face), ...g.tori.filter((t) => same(c.p, c.dir, t.p, t.dir)).map((t) => t.face)];
    out.push({ p: entryPt, dir, entryPt, faces, form: hit.form });
  }
  return out;
}

const holeRadii = new WeakMap<readonly GCyl[], Map<HistHole, number>>();
/** rovina je dnem / mezikružím díry z historie (zahloubení, dno slepé díry): leží kolem osy díry v rozsahu souosých válců */
function holeFloor(p: GPlane, holes: readonly HistHole[], cyls: readonly GCyl[], k: number): boolean {
  if (!p.box) return false;
  const others = [0, 1, 2].filter((j) => j !== k);
  let known = holeRadii.get(cyls);
  if (!known) holeRadii.set(cyls, (known = new Map()));
  return holes.some((h) => {
    if (Math.abs(Math.abs(h.dir[k]) - 1) > 1e-3) return false;
    // stovky děr na desce: poloměr souosých válců jen jednou za díru
    let rMax = known!.get(h);
    if (rMax === undefined) known!.set(h, (rMax = Math.max(0, ...cylIndex(cyls).near(h.c, h.dir).filter((c) => Math.abs(Math.abs(dot(c.dir, h.dir)) - 1) < 1e-3 && axisDist(h.c, c.p, c.dir) < 0.05).map((c) => c.r))));
    const r = rMax;
    return r > 0 && others.every((j) => p.box![0][j] >= h.c[j] - r - 0.01 && p.box![1][j] <= h.c[j] + r + 0.01);
  });
}

/* ───────────────────────── párování ───────────────────────── */

/** důvod chybějící polohy u kót zapečených v pohledu (Auto / jen celkové) – vlna 24, kolo 4 */
export const BAKED_POS = () => tr("zapečená kóta polohu neurčuje (kótovat chytře)");

/** sjednocení souřadnic na osách (union-find podle zaokrouhlené hodnoty) */
class Links {
  private parent = new Map<string, string>();
  private key = (k: number, c: number) => `${k}:${(Math.round(c * 1000) / 1000 + 0).toFixed(3)}`;
  private find(x: string): string {
    let r = x;
    while (this.parent.has(r) && this.parent.get(r) !== r) r = this.parent.get(r)!;
    if (!this.parent.has(x)) this.parent.set(x, x);
    let y = x;
    while (y !== r) {
      const n = this.parent.get(y)!;
      this.parent.set(y, r);
      y = n;
    }
    return r;
  }
  join(k: number, ...cs: number[]): void {
    const fin = cs.filter((c) => Number.isFinite(c));
    for (let i = 1; i < fin.length; i++) {
      const a = this.find(this.key(k, fin[0]));
      const b = this.find(this.key(k, fin[i]));
      if (a !== b) this.parent.set(a, b);
    }
  }
  same(k: number, a: number, b: number): boolean {
    return this.find(this.key(k, a)) === this.find(this.key(k, b));
  }
}

/** pohled, kde položku kótovat: osa `k` vodorovně / svisle (přednost přední, horní, pravý …) */
export function viewForAxis(views: readonly CheckView[], k: number, along?: V3): string | undefined {
  const cands = views.filter((v) => v.cam && !v.brk && [axisK(v.cam.x)?.k, axisK(upOf(v.cam))?.k].includes(k as 0 | 1 | 2));
  const pref = along ? cands.find((v) => Math.abs(dot(v.cam!.d, along)) > 0.999) : undefined;
  return (pref ?? cands.find((v) => v.key === "front") ?? cands.find((v) => v.key === "top") ?? cands[0])?.key;
}

/**
 * Spáruje položky z tělesa s kótami listu. `take(i, tol)` zapíše kótu, která položku splnila (tolerance funkčních prvků);
 * `datums` = vyznačené základny (souřadnice na ose); `baked` = kóty zapečené v pohledu (polohy nejdou ověřit).
 */
export function brepMatch(reqs: DimReq[], f: Facts, views: readonly CheckView[], bbox: [Vec3, Vec3] | null, o: { /** MO28-49: osy s volným krajem (freeAxes) */ free?: readonly { k: number; lo: number; hi: number }[]; baked: boolean; datums: readonly { k: number; c: number }[]; take: (q: DimReq, i: number, tol: string) => void }): void {
  const L = new Links();
  // délkové a souřadnicové kóty: konce na ose; kóta Ø z boku určuje i osu mezi površkami
  // pomocná kóta v závorce (ISO 129-1) je informativní – polohu plochy neurčuje (OPP1-13, vlna 24 kolo 4); řetězec, který bez
  // ní není spojený se základnou, je neúplný (R8) – závorku pak odebrat (R18)
  for (const x of f.lin) if (!x.aux) L.join(x.k, x.c1, x.c2, ...(x.dia ? [(x.c1 + x.c2) / 2] : []));
  // kóty / popisy Ø se středem (pohled podél osy): střed ± poloměr na obou osách pohledu
  for (const x of f.circ) {
    if (x.kind === "rad" || x.r === undefined) continue;
    const ax = axisK(x.cam.x);
    const up = axisK(upOf(x.cam));
    const rr = x.r;
    if (ax) L.join(ax.k, x.c[0] * ax.s - rr, x.c[0] * ax.s, x.c[0] * ax.s + rr);
    if (up) L.join(up.k, -x.c[1] * up.s - rr, -x.c[1] * up.s, -x.c[1] * up.s + rr);
  }
  // tabulka děr: souřadnice od počátku tabulky (základna dílu)
  for (const r of f.table) {
    const v = views.find((x) => x.key === r.view);
    if (!v?.cam || !bbox) continue;
    const ax = axisK(v.cam.x);
    const up = axisK(upOf(v.cam));
    if (ax) L.join(ax.k, r.c[0] * ax.s, bbox[0][ax.k]);
    if (up) L.join(up.k, -r.c[1] * up.s, bbox[0][up.k]);
  }
  // hloubka odebrání „↧h“ (kapsa, drážka) v pohledu ve směru odebrání: dno je o h pod plochou dílu, kterou pohled vidí –
  // poloha dna je tím spojená s krajem dílu (jako dno slepé díry popisem díry); bez toho by Chytré kóty nesplnily R8 (příklad C)
  if (bbox)
    for (const x of f.depth ?? []) {
      const d = axisK(x.cam.d);
      if (!d) continue;
      const near = d.s > 0 ? bbox[1][d.k] : bbox[0][d.k];
      L.join(d.k, near, near - d.s * x.value);
    }
  // průměry válců z tělesa spárované níže určují i osu (Ø = osa uprostřed površek) – doplní se po párování velikostí
  const sizes = reqs.filter((q) => q.entity && q.kind === "size");
  for (const q of sizes) matchSize(q, f, views, o, L);
  // osy souměrnosti: souměrná dvojice spojená kótou určí osu; známá osa a jeden konec určí druhý (opakovat do ustálení)
  const coords = new Map<number, Set<number>>();
  const addC = (k: number, c: number) => (coords.get(k) ?? coords.set(k, new Set()).get(k)!).add(Math.round(c * 1000) / 1000);
  for (const x of f.lin) [x.c1, x.c2].forEach((c) => addC(x.k, c));
  for (const q of reqs) if (q.axis !== undefined && q.kind === "pos") (q.at ?? [q.value]).forEach((c) => addC(q.axis!, c));
  if (bbox) for (const k of [0, 1, 2]) [bbox[0][k], bbox[1][k]].forEach((c) => addC(k, c));
  // osa souměrnosti = i střed kružnice kótované Ø v pohledu podél osy (značka středu díry): šířka drážky pro pero souměrná
  // k ose díry (ISO 129-1 – souměrnost k ose) určuje polohu obou boků
  const axes = [...f.centers, ...(o.free ?? []).map((x) => ({ k: x.k, c: (x.lo + x.hi) / 2 }))];
  for (const x of f.circ) {
    if (x.kind === "rad") continue;
    let c: Vec2 | null = x.r === undefined ? null : x.c;
    // popis díry bez osové kružnice (Chytré kóty „Ø30 skrz“ u díry kola bez náboje – OPP1-23): střed je osa válce tělesa
    // o poloměru Ø/2 podél směru pohledu, na jehož obvodu leží šipka popisu
    if (!c && x.tip && x.kind === "dia") {
      const rr = x.value / 2;
      for (const q of sizes)
        for (const cy of q.brepGeom?.cyls ?? []) {
          if (c || !eq(cy.r, rr) || Math.abs(Math.abs(dot(cy.dir, x.cam.d)) - 1) > 1e-6) continue;
          const cc = projQ(x.cam, cy.p);
          if (Math.abs(Math.hypot(x.tip[0] - cc[0], x.tip[1] - cc[1]) - rr) < Math.max(0.05, rr * 0.02)) c = cc;
        }
    }
    if (!c) continue;
    const ax = axisK(x.cam.x);
    const up = axisK(upOf(x.cam));
    if (ax) axes.push({ k: ax.k, c: c[0] * ax.s });
    if (up) axes.push({ k: up.k, c: -c[1] * up.s });
  }
  // osa hřídele okótované Ø z boku: šířka drážky / plošek souměrná k ní určuje oba boky stejně jako u díry výš
  for (const q of sizes)
    if (q.status === "ok" && q.dim === "dia")
      // MO28-39: i vývrt, který je osou celého dílu (disk s obvodem proříznutým drážkami nemá venku celý válec)
      for (const c of q.brepGeom?.cyls ?? [])
        if (isFull(c))
          for (const k of [0, 1, 2] as const)
            if (Math.abs(c.dir[k]) < 1e-6 && (c.ext || (!!bbox && Math.abs((bbox[0][k] + bbox[1][k]) / 2 - c.p[k]) < 1e-3)) && !axes.some((x) => x.k === k && eq(x.c, c.p[k]))) axes.push({ k, c: c.p[k] });
  for (let it = 0; it < 4; it++)
    for (const cl of axes) {
      const cs = [...(coords.get(cl.k) ?? [])];
      for (const a of cs) {
        const b = 2 * cl.c - a;
        if (!cs.some((x) => eq(x, b))) continue;
        if (L.same(cl.k, a, b) || L.same(cl.k, a, cl.c)) L.join(cl.k, a, b, cl.c);
      }
    }
  // vlna 24, kolo 6 (vd1 – VER4-vr-OPP1-23): osa obalového vnějšího Ø, jehož kóta je na listu (souosé položky mají `coax`),
  // je základnou rotačního dílu (ISO 129-1) – kolo z30 má rozpětí hlav 95,68 < dₐ 96, kraj dílu tedy s osou kóta Ø nespojí;
  // hloubka drážky v náboji (33,3 od protilehlé površky díry) je pak řetězem spojená s osou bez celkového rozměru 95,68 navíc
  const envAx: { k: number; c: number }[] = [];
  for (const id of new Set(reqs.map((q) => q.coax).filter((x): x is string => !!x)))
    for (const c of reqs.find((x) => x.id === id && x.status === "ok")?.brepGeom?.cyls ?? []) for (const k of [0, 1, 2]) if (Math.abs(c.dir[k]) < 1e-3) envAx.push({ k, c: c.p[k] });
  // střed okótovaného oblouku, který končí na kraji dílu (oko na konci táhla), je od kraje právě o R – jako by tam byla kóta
  const arcs = reqs.filter((q) => q.status === "ok" && q.kind === "size" && (q.dim === "rad" || q.dim === "dia")).flatMap((q) => q.brepGeom?.cyls ?? []);
  if (bbox)
    for (const c of arcs)
      for (const k of [0, 1, 2] as const)
        for (const end of [bbox[0][k], bbox[1][k]]) if (Math.abs(c.dir[k]) < 1e-6 && eq(Math.abs(c.p[k] - end), c.r)) L.join(k, c.p[k], end);
  const base = (k: number, c: number) => (bbox ? L.same(k, c, bbox[0][k]) || L.same(k, c, bbox[1][k]) : false) || o.datums.some((d) => d.k === k && L.same(k, c, d.c)) || !!o.free?.some((d) => d.k === k && (L.same(k, c, d.lo) && L.same(k, c, d.hi))) || envAx.some((d) => d.k === k && L.same(k, c, d.c));
  // LT28-29: roh šikmé plochy ležící na okótovaném oblouku (táhlo zužující se k oku R17) určuje poloměr a poloha jeho středu;
  // dřív musela zůstat i kóta šířky 34 = 2 × R17, ta vylučovala kótu R jako duplicitu a list nešlo vydat
  const onArc = (a: { k: number; c: number }, b: { k: number; c: number } | undefined): boolean =>
    !!b && a.k !== b.k && arcs.some((c) => Math.abs(c.dir[a.k]) + Math.abs(c.dir[b.k]) < 1e-6 && eq(Math.hypot(a.c - c.p[a.k], b.c - c.p[b.k]), c.r) && base(a.k, c.p[a.k]) && base(b.k, c.p[b.k]) && (eq(a.c, c.p[a.k]) || eq(b.c, c.p[b.k]) || base(b.k, b.c)));
  // šířka / délka kapsy, výřezu, obrysu skici (položka z historie s `chain`, RES6-VD2-KAPSA): bez kóty přes obě hrany ji určí
  // i řetěz kót, který obě hrany spojí – navzájem, nebo každou se základnou / krajem dílu (souřadnicové kótování, ISO 129-1)
  if (!o.baked)
    for (const q of reqs) {
      if (!q.chain || q.kind !== "size" || q.status === "ok" || !q.span || q.axis === undefined) continue;
      const [a, b] = q.span;
      if (!L.same(q.axis, a, b) && !(base(q.axis, a) && base(q.axis, b))) continue;
      q.status = "ok";
      q.why = tr("určeno řetězem kót");
    }
  for (const q of reqs) {
    if (!q.entity || q.kind !== "pos" || q.axis === undefined) continue;
    q.view ??= viewForAxis(views, q.axis);
    if (o.baked && !base(q.axis, q.value)) {
      // kóty zapečené v pohledu polohu neurčují – chybí (R8, vlna 24 kolo 4; dřív „nezkontrolováno“ = list agenta HOTOVO)
      q.status = "missing";
      q.why = BAKED_POS();
      continue;
    }
    // osa souosá s obalovým vnějším Ø: určuje ji kóta toho Ø (souosost) – splněno, je-li Ø na listu
    if (q.coax && reqs.some((x) => x.id === q.coax && x.status === "ok")) {
      q.status = "ok";
      continue;
    }
    // šikmá rovina (M1-18): stačí jeden roh stopy spojený se základnou / krajem dílu
    if (q.oblPos) {
      q.status = q.oblPos.some((a) => base(a.k, a.c) || onArc(a, a.o)) ? "ok" : "missing";
      continue;
    }
    // chybí = souřadnice roviny není řetězem kót spojena se základnou ani s krajem dílu (vysvětlení v detailu kontroly)
    q.status = base(q.axis, q.value) ? "ok" : "missing";
  }
  // MO28-36: šikmá plocha zrcadlová k okótované šikmé ploše podle osy souměrnosti (druhý bok drážky) – úhel se podle ISO 129-1
  // kótuje jen na jedné straně; obě plochy musí být na téže ose souměrně i okótované polohou
  const placed = (n: V3, p: V3) => reqs.some((r) => r.oblPos && r.status === "ok" && r.obl && Math.abs(dot(r.obl.n, n)) > 1 - 1e-6 && Math.abs(dot(sub(r.obl.p, p), n)) < 1e-3);
  for (const q of reqs) {
    if (q.ang?.kind !== "plane" || q.status === "ok") continue;
    const mirror = (a: { p: V3; n: V3 }, b: { p: V3; n: V3 }) =>
      axes.some((x) => {
        const n: V3 = [...a.n];
        const p: V3 = [...a.p];
        n[x.k] = -n[x.k];
        p[x.k] = 2 * x.c - p[x.k];
        return Math.abs(dot(n, b.n)) > 1 - 1e-6 && Math.abs(dot(sub(p, b.p), b.n)) < 1e-3;
      });
    const own = [q.ang, ...(q.ang.alts ?? [])];
    const twin = reqs.find((r) => r !== q && r.status === "ok" && r.ang?.kind === "plane" && [r.ang, ...(r.ang.alts ?? [])].some((b) => own.some((a) => mirror(a, b) && placed(a.n, a.p) && placed(b.n, b.p))));
    if (!twin) continue;
    q.status = "ok";
    q.why = tr("souměrně s okótovanou plochou");
  }
  // R4O1-11: úhel šikmé plochy / kužele určený délkami (rohy stopy, konce kužele spojené se základnou; průměry konců na listu) –
  // alternativní úplné okótování (ISO 129-1); dřív ✗ „chybí úhel“, i když list tvar určoval
  for (const q of reqs) {
    if (!q.angAlt?.length) continue;
    const okId = (id: string) => reqs.find((r) => r.id === id)?.status === "ok";
    // kužel s kótou úhlu: oba průměry, úhel a poloha jednoho konce určí i druhý konec (délka kužele je dopočtená) – druhá
    // poloha není potřeba (s ní by byl rozměr předurčený)
    if (q.status === "ok" && q.id.startsWith("brep:cone:") && q.angAlt.some((s) => (s.reqs ?? []).every(okId) && s.coords.some((x) => base(x.k, x.c))))
      for (const r of reqs)
        if (r.id.startsWith(`brep:conepos:${q.id.slice("brep:cone:".length)}:`) && r.status !== "ok") {
          r.status = "ok";
          r.why = tr("určeno úhlem kužele a polohou druhého konce");
        }
    // souřadnice jdou po dvojicích (roh stopy), `i ^ 1` je druhá souřadnice téhož rohu
    const alt = q.angAlt.some((s) => s.coords.every((x, i) => base(x.k, x.c) || onArc(x, s.coords[i ^ 1])) && (s.reqs ?? []).every(okId));
    if (!alt) continue;
    q.byLengths = true;
    if (q.status === "ok") continue;
    q.status = "ok";
    q.why = tr("určeno délkami (alternativní okótování)");
  }
}

/** velikost z tělesa (zaoblení, Ø válce, sražení): kóta / popis na téže ploše podle geometrie; počet kusů */
function matchSize(q: DimReq, f: Facts, views: readonly CheckView[], o: { baked: boolean; take: (q: DimReq, i: number, tol: string) => void }, L: Links): void {
  const g = q.brepGeom ?? {};
  const ents: { face: number; hit: (cam: { d: V3; x: V3 }, c: Vec2, r: number | undefined, tip: Vec2 | undefined) => boolean; cyl?: GCyl }[] = [];
  const t = q.entity!.t;
  for (const c of g.cyls ?? [])
    ents.push({
      face: c.face,
      cyl: c,
      hit: (cam, cc, r, tip) => {
        // úsek s vlastním uložením: kružnice v čelním pohledu neříká, kterého ze stejných průměrů se týká
        if (q.alone && Math.abs(dot(cam.d, c.dir)) > 0.999) return false;
        // pohled podél osy: střed kružnice / oblouku na ose plochy
        if (Math.abs(dot(cam.d, c.dir)) > 0.999 && near2(cc, projQ(cam, c.p), Math.max(0.05, c.r * 0.02)) && (r === undefined || eq(r, c.r))) return true;
        // odkaz popisu na plochu (šipka na obvodu / na ploše z boku)
        return !!tip && inBox(tip, boxInView(cam, cylBox(c)), 0.5);
      },
    });
  for (const x of g.tori ?? [])
    ents.push({ face: x.face, hit: (cam, cc, _r, tip) => inBox(cc, boxInView(cam, torusBox(x)), x.r + 0.5) || (!!tip && inBox(tip, boxInView(cam, torusBox(x)), 0.5)) });
  for (const x of g.cones ?? []) ents.push({ face: x.face, hit: (cam, _c, _r, tip) => !!tip && inBox(tip, boxInView(cam, coneBox(x)), 0.5) });
  for (const x of g.planes ?? []) ents.push({ face: x.face, hit: (cam, _c, _r, tip) => !!tip && !!x.box && inBox(tip, boxInView(cam, x.box), 0.5) });
  const hitFaces = new Set<number>();
  let counted = 0;
  const credit = (i: number, tol: string, faces: number[], count: number) => {
    o.take(q, i, tol);
    faces.forEach((x) => hitFaces.add(x));
    counted += Math.max(count, faces.filter((x) => !twins.includes(x)).length);
  };
  const cylAxes: GCyl[] = [];
  for (const c of t === "cyl" ? (g.cyls ?? []) : []) if (!cylAxes.some((a) => sameAxis(a, c))) cylAxes.push(c);
  // oblouky jednoho válce rozděleného výřezem jsou jeden kus (popis „12× R2,5“, ploch je 24)
  const twins = t === "round" ? (g.cyls ?? []).filter((c, i, l) => l.slice(0, i).some((x) => x.ext === c.ext && eq(x.r, c.r) && sameAxis(x, c))).map((c) => c.face) : [];
  const n = t === "cyl" ? cylAxes.length : q.entity!.faces.length - twins.length;
  if (t === "chamfer") {
    for (const x of f.cham) {
      const legsOk = (g.legs ?? []).some((l) => eq(l, x.value)) && (g.ang === undefined || Math.abs(x.ang - g.ang) < 0.6 || Math.abs(90 - x.ang - g.ang) < 0.6);
      if (!legsOk) continue;
      const faces = ents.filter((e) => e.hit(x.cam, x.tip, undefined, x.tip)).map((e) => e.face);
      if (faces.length) credit(x.i, x.tol, faces, x.count);
    }
  } else {
    for (const x of f.circ) {
      // R a Ø téže plochy jsou jedna kóta
      const r = x.kind === "rad" ? x.value : x.kind === "dia" ? x.value / 2 : NaN;
      if (!(r > 0) || !eq(r, q.dim === "rad" ? q.value : q.value / 2)) continue;
      const faces = ents.filter((e) => e.hit(x.cam, x.c, x.r, x.tip)).map((e) => e.face);
      if (!faces.length) continue;
      credit(x.i, x.tol, faces, x.count);
      // Ø válce určuje jeho osu na obou kolmých osách (střed mezi površkami)
      for (const e of ents) if (e.cyl && faces.includes(e.face) && x.kind === "dia") joinAxis(L, e.cyl);
      // popis „Ø25 ↧15“ v pohledu podél osy: hloubka = délka válce → oba konce válce (vstup a dno zahloubení) jsou spojené
      // (vlna 24, R8: dno odebraného válce / zahloubení u Chytrých kót jinak chybělo jako „poloha plochy … Z 45“)
      for (const e of ents) {
        const c = e.cyl;
        const ka = c && axisK(c.dir);
        if (!c || !ka || !faces.includes(e.face) || Math.abs(dot(x.cam.d, c.dir)) < 0.999 || !x.depth.some((h) => eq(h, Math.abs(c.t1 - c.t0)))) continue;
        L.join(ka.k, c.p[ka.k] + c.dir[ka.k] * c.t0, c.p[ka.k] + c.dir[ka.k] * c.t1);
      }
    }
    if (t === "cyl") {
      // kóta Ø z boku: délková kóta s „Ø“ přes obě površky na ose kolmé k ose válce
      for (const x of f.lin) {
        if (!x.dia || !eq(x.value, q.value)) continue;
        const hits = (g.cyls ?? []).filter((c) => Math.abs(c.dir[x.k]) < 1e-3 && [x.c1, x.c2].some((v) => eq(v, c.p[x.k] - c.r) || eq(v, c.p[x.k] + c.r)) && eq((x.c1 + x.c2) / 2, c.p[x.k]) && (!q.alone || along(c, x)));
        if (!hits.length) continue;
        credit(x.i, x.tol, hits.map((c) => c.face), 1);
        hits.forEach((c) => joinAxis(L, c));
      }
    }
  }
  q.view ??= viewOf(q, views);
  const have = Math.max(counted, [...hitFaces].filter((x) => !twins.includes(x)).length);
  q.have = Math.min(have, n);
  if (have >= n) {
    q.status = "ok";
    return;
  }
  // kóty zapečené v pohledu: jen texty – hodnotou (výsledek to řekne)
  if (o.baked && f.texts.some((x) => (x.kind === q.dim || (q.dim === "dia" && x.kind === "rad")) && eq(x.value, q.value))) {
    q.status = "ok";
    q.why = tr("podle textu kóty – poloha neověřena");
    return;
  }
  q.status = have ? "partial" : "missing";
  if (have) q.why = tr("na listu {0}× z {1}×", have, n);
}

/** pomocné čáry kóty Ø vedou z tohoto úseku válce (rozhoduje jen u stejných průměrů s různým uložením) */
function along(c: GCyl, x: Facts["lin"][number]): boolean {
  const ax = axisK(c.dir);
  if (!ax || x.ko !== ax.k) return false;
  const [a, b] = [c.p[ax.k] + c.dir[ax.k] * c.t0, c.p[ax.k] + c.dir[ax.k] * c.t1].sort((p, q) => p - q);
  return [x.o1, x.o2].every((o) => o >= a - 0.02 && o <= b + 0.02);
}

/** osa válce určená průměrem: souřadnice osy a obou površek na osách kolmých k ose */
function joinAxis(L: Links, c: GCyl): void {
  for (const k of [0, 1, 2]) {
    if (Math.abs(c.dir[k]) > 1e-3) continue;
    L.join(k, c.p[k] - c.r, c.p[k], c.p[k] + c.r);
  }
}

/** pohled, kde je plocha položky nejlépe vidět (osa válce k pozorovateli / šikmá rovina z boku) */
function viewOf(q: DimReq, views: readonly CheckView[]): string | undefined {
  const c = q.brepGeom?.cyls?.[0] ?? q.brepGeom?.tori?.[0] ?? q.brepGeom?.cones?.[0];
  if (c) {
    const v = views.find((x) => x.cam && !x.brk && Math.abs(dot(x.cam.d, c.dir)) > 0.999);
    if (v) return v.key;
    const k = axisK(c.dir);
    if (k) return viewForAxis(views, k.k);
  }
  // šikmá rovina sražení: pohled podél hrany sražení (osa, ve které normála nemá složku) – sražení je tam úsečka
  // (REG4-2-8: kterákoli plocha skupiny – hrany sražení ∥ X jsou úsečkou v pravém pohledu, i když první plocha má hranu ∥ Y)
  for (const pl of q.brepGeom?.planes ?? []) {
    const k = [0, 1, 2].find((j) => Math.abs(pl.n[j]) < 1e-4);
    if (k === undefined) continue;
    const v = views.find((x) => x.cam && !x.brk && Math.abs(x.cam.d[k]) > 0.999);
    if (v) return v.key;
  }
  return views.find((x) => x.cam && !x.brk)?.key;
}

/**
 * Položky z historie, které nahradí těleso: velikosti známé jen hodnotou (zaoblení, sražení, rozteč, skica, rotační profil,
 * výška vysunutí, tloušťka stěny) – na výsledném tělese je pokryjí zaoblení, válce, sražení a polohy rovin; zůstávají
 * závity (těleso je kreslí zjednodušeně) a rozměry děr (popis díry).
 */
export const replacedByBrep = (q: DimReq): boolean => q.id.startsWith("v:") && q.dim !== "thread";

/** názvy prvků Zaoblení / Sražení podle hodnoty (popisek položky z tělesa) */
export function featureNames(doc: { features: readonly { type: string; name: string; suppressed?: boolean; radius?: number; distance?: number; ext?: string; data?: unknown; draftAngle?: number; angle?: number }[] }): { fillet: Map<number, string>; chamfer: Map<number, string>; teeth: { tip: number; root: number; name: string; /** poloměr bočního zaoblení zubu řetězky */ side?: number }[]; fixedAng: number[]; forms: FormInfo[]; wire: number[]; helix: number[]; drafts: { name: string; a: number }[] } {
  const fillet = new Map<number, string>();
  const chamfer = new Map<number, string>();
  const teeth: { tip: number; root: number; name: string; /** poloměr bočního zaoblení zubu řetězky */ side?: number }[] = [];
  /** sklony ploch daných prvkem (M1-18): úkos vysunutí / prvku Úkos, úprava tupého svaru (V / X: ½ úhlu na desku, ½V / K: celý) */
  const fixedAng: number[] = [];
  const forms: FormInfo[] = [];
  /** průměry drátu pružin (REG4-2-2): spring.* (data.d) a šroubovice „spring“ (wire) */
  const wire: number[] = [];
  /** šroubovice přidaná na těleso, které už materiál má (chod šneku, oblý závit, vinutí na dílu) – není pružina (drawing-doc) */
  const helix: number[] = [];
  const drawn = drawnSpringIndices(doc as unknown as Pick<CadDoc, "features">);
  const drafts: { name: string; a: number }[] = [];
  for (const [i, f] of doc.features.entries()) {
    if (f.suppressed) continue;
    if (f.type === "ext" && f.ext && isSpringExt(f.ext) && f.ext !== "spring.disc") {
      const d = (f.data ?? {}) as { d?: number };
      if (typeof d.d === "number" && d.d > 0) wire.push(d.d);
    }
    const fw = (f as { wire?: unknown }).wire;
    if (f.type === "spring" && typeof fw === "number") (drawn.has(i) || (f as { mode?: unknown }).mode !== "add" ? wire : helix).push(fw);
    // prolis plechu (R4O1-10): průměr u plochy plechu a hloubka – osy a dno najde těleso (formAxes)
    if (f.type === "ext" && f.ext === "sheet.dimple") {
      const d = (f.data ?? {}) as { diameter?: number; height?: number };
      if (typeof d.diameter === "number" && d.diameter > 0 && typeof d.height === "number" && d.height > 0) forms.push({ name: f.name, d: d.diameter, h: d.height });
    }
    if (f.type === "extrude" && typeof f.draftAngle === "number" && f.draftAngle) fixedAng.push(Math.abs(f.draftAngle));
    if (f.type === "draft" && typeof f.angle === "number" && f.angle) fixedAng.push(Math.abs(f.angle));
    // úkos (R4O1-5): úhel a název prvku – položka „úhel úkosu“ z ploch s tímto sklonem
    if (f.type === "extrude" && typeof f.draftAngle === "number" && f.draftAngle) drafts.push({ name: f.name, a: Math.abs(f.draftAngle) });
    if (f.type === "draft" && typeof f.angle === "number" && f.angle) drafts.push({ name: f.name, a: Math.abs(f.angle) });
    if (f.type === "ext" && f.ext === "weld.groove") {
      const d = (f.data ?? {}) as { prep?: string; angle?: number };
      const prep = d.prep ?? "V";
      const a = typeof d.angle === "number" && d.angle > 0 ? d.angle : prep === "V" || prep === "Y" || prep === "X" ? 60 : prep === "HV" || prep === "HY" || prep === "K" ? 45 : 10;
      fixedAng.push(a, a / 2);
    }
    if (f.type === "ext" && f.ext) {
      // kolo / řetězka / řemenice: hlavová a patní kružnice ozubení (pásmo zubů – profil určuje tabulka ozubení / norma)
      try {
        const c = gearProfile(f.ext, (f.data ?? {}) as GearData).circles;
        if (c.tip > 0 && c.root > 0) teeth.push({ tip: c.tip / 2, root: c.root / 2, name: f.name, ...(f.ext === "gear.sprocket" ? { side: CHAINS[String((f.data as { chain?: string } | undefined)?.chain ?? "08B")]?.p } : {}) });
      } catch (bug0) {
        noteBug(bug0, "dim-brep.featureNames");
        /* není ozubení nebo neplatné zadání */
      }
    }
    if (f.type === "fillet" && typeof f.radius === "number") fillet.set(f.radius, fillet.has(f.radius) ? `${fillet.get(f.radius)}, ${f.name}` : f.name);
    if (f.type === "chamfer" && typeof f.distance === "number") chamfer.set(f.distance, chamfer.has(f.distance) ? `${chamfer.get(f.distance)}, ${f.name}` : f.name);
  }
  return { fillet, chamfer, teeth, fixedAng, forms, wire, helix, drafts };
}

/** značka rovnoměrného rozmístění v popisu skupiny děr („rovnoměrně“ / EN „EQS“ / DE „gleichmäßig“) */
export const EQS_RE = () => new RegExp(`${[tr("rovnoměrně"), "rovnoměrně", "EQS", "gleichmäßig"].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")}`, "i");

/**
 * MO28: popis „12× Ø12 skrz rovnoměrně“ na jedné díře řady vrtané napříč osou po obvodu skříně popisuje všechny – každá díra
 * má jiný směr, proto má vlastní položku a kontrola dřív žádala ještě „4× Ø12“ a „Ø12“ v dalších pohledech.
 */
function radialRowMatch(reqs: DimReq[], f: Facts, g: PartGeom): void {
  const eqs = EQS_RE();
  const holes = g.cyls.filter((c) => !c.ext);
  for (const x of f.circ) {
    if (x.kind !== "dia" || !x.tip || x.count < 3 || !eqs.test(x.label)) continue;
    const same = holes.filter((c) => eq(c.r, x.value / 2));
    const hit = same.find((c) => inBox(x.tip!, boxInView(x.cam, cylBox(c)), 0.5));
    if (!hit) continue;
    for (const env of g.cyls) {
      if (!isFull(env) || Math.abs(dot(env.dir, hit.dir)) > 1e-4 || axisDist(env.p, hit.p, hit.dir) > Math.abs(dot(sub(env.p, hit.p), env.dir)) + 0.01) continue;
      // střed každé díry (uprostřed její délky) vůči ose dílu: poloha podél osy a směr
      const at = (c: GCyl) => {
        const d = sub(add(c.p, mul(c.dir, (c.t0 + c.t1) / 2)), env.p);
        const t = dot(d, env.dir);
        return { t, d: sub(d, mul(env.dir, t)) };
      };
      const h0 = at(hit);
      const R = Math.hypot(...h0.d);
      if (R < 1e-3) continue;
      const row = same.filter((c) => {
        const q = at(c);
        const len = Math.hypot(...q.d);
        // délka šikmého válce z obálky plochy je jen přibližná – stačí, že jde o tutéž stěnu a díra míří na osu
        return Math.abs(q.t - h0.t) < 0.01 && Math.abs(len - R) < c.r && Math.abs(Math.abs(dot(q.d, c.dir)) - len) < 0.01;
      });
      if (row.length !== x.count) continue;
      const w: V3 = [env.dir[1] * h0.d[2] - env.dir[2] * h0.d[1], env.dir[2] * h0.d[0] - env.dir[0] * h0.d[2], env.dir[0] * h0.d[1] - env.dir[1] * h0.d[0]];
      const angs = row.map((c) => ((d) => Math.atan2(dot(d, w), dot(d, h0.d)))(at(c).d)).sort((a, b) => a - b);
      const step = (2 * Math.PI) / row.length;
      if (angs.some((a, i) => Math.abs((i + 1 < angs.length ? angs[i + 1] : angs[0] + 2 * Math.PI) - a - step) > 1e-3)) continue;
      // i další úseky týchž děr (druhá stěna za dutinou)
      const faces = new Set(same.filter((c) => row.some((o) => sameAxis(c, o))).map((c) => c.face));
      for (const q of reqs) {
        if (q.status === "ok" || q.status === "unchecked" || !q.entity?.faces.length || !q.entity.faces.every((n) => faces.has(n))) continue;
        // velikost všech děr řady; poloha napříč osou dílu plyne z „rovnoměrně“, podél osy zůstává kóta
        if ((q.kind === "size" && q.dim === "dia") || (q.kind === "pos" && q.axis !== undefined && Math.abs(env.dir[q.axis]) < 1e-6)) {
          q.status = "ok";
          delete q.why;
        }
      }
      break;
    }
  }
}

/**
 * Souosost a roztečná kružnice (OPP1-17, vlna 24 kolo 4) – po párování kót: poloha osy, kterou určují vazby kresby, ne
 * souřadnicové kóty (ISO 129-1):
 *  a) bod položky leží na ose obalového vnějšího válce (Ø sahá po kraj dílu – příruba, kolo, hřídel) a ta osa je napříč
 *     osou položky → osu určuje kóta toho Ø (souosost), je-li Ø na listu;
 *  b) bod leží na roztečné kružnici Ø (popis s kružnicí v pohledu podél osy, střed souosý s obalovým Ø), díry jsou
 *     popsány počtem a „rovnoměrně“ (nebo úhlem u roztečné kružnice) a aspoň jedna díra na kružnici leží na osové čáře
 *     pohledu přes střed → polohy všech děr určuje roztečná kružnice s popisem.
 * Kóty zapečené v pohledu (baked) polohy neurčují – pak se nic nemění.
 */
export function coaxPcdMatch(reqs: DimReq[], f: Facts, views: readonly CheckView[], g: PartGeom, bbox: [Vec3, Vec3] | null, baked: boolean, teeth: readonly { tip: number; root: number }[] = []): void {
  if (baked) return;
  radialRowMatch(reqs, f, g);
  // celkový rozměr napříč osou obalového Ø (vd1 – brepRequirements `coax`): splněn kótou toho Ø; dokud Ø chybí, výpis
  // u položky řekne, kterou kótou ji splnit (ne „165 × 165 i Ø165“ – REG4-2-3)
  for (const q of reqs) {
    if (q.kind !== "size" || !q.coax || q.status === "ok" || q.status === "unchecked") continue;
    const env = reqs.find((x) => x.id === q.coax);
    if (env?.status === "ok") {
      q.status = "ok";
      delete q.why;
    } else if (env && !q.why) q.why = tr("splní ji kóta {0}", env.label);
  }
  const box = bbox ?? g.bbox;
  // KT28-10: největší průměr rotačního dílu bývá i hrana kužele nebo kulatého okraje (ráfek) – obálka je tatáž
  const rims = [...g.cones.filter((c) => c.ext).map((c) => ({ ...c, r: Math.max(c.r0, c.r1) })), ...g.tori.map((t) => ({ ...t, r: t.R + t.r, t0: t.t, t1: t.t, ext: true }))];
  const envs = [...g.cyls, ...rims].filter((c) => isEnvelope(c, box, teeth));
  // obalový Ø je na listu (položka velikosti válce s touto plochou, Ø z historie nebo celkový rozměr = Ø splněn)
  const shown = envs.filter((c) => reqs.some((q) => q.kind === "size" && q.status === "ok" && ((q.brepGeom?.cyls ?? []).some((x) => x.face === c.face) || ((q.dim === "dia" || q.id.startsWith("overall:")) && eq(q.value, 2 * c.r)))));
  // roztečná kružnice má střed i na ose jiného souosého válce, jehož Ø na listu je (hrdlo z boku skříně, příruba dílu
  // s postranním hrdlem – obálka dílu pak není kruhová); poloha té osy je vlastní položka
  const sized = g.cyls.filter((c) => isFull(c) && reqs.some((q) => q.kind === "size" && q.status === "ok" && (q.brepGeom?.cyls ?? []).some((x) => x.face === c.face)));
  if (!shown.length && !sized.length) return;
  const onAxis = (c: GCyl, p: V3) => axisDist(c.p, p, c.dir) < 0.01;
  // roztečné kružnice: popis Ø s kružnicí v pohledu podél osy obalového Ø, střed na jeho ose; s popisem skupiny děr
  const eqs = EQS_RE();
  const pcds: { cam: { d: V3; x: V3 }; c: Vec2; r: number; view: string; label: string }[] = [];
  for (const x of f.circ) {
    if (x.kind !== "dia" || x.r === undefined) continue;
    const env = [...shown, ...sized].find((c) => Math.abs(Math.abs(dot(x.cam.d, c.dir)) - 1) < 1e-6 && near2(projQ(x.cam, c.p), x.c, 0.01));
    if (!env) continue;
    const ok = /\d\s*°/.test(x.label) || f.circ.some((h) => h.view === x.view && h.count >= 2 && eqs.test(h.label));
    if (ok) pcds.push({ cam: x.cam, c: x.c, r: x.r, view: x.view, label: x.label });
  }
  const onPcd = (p: V3) => pcds.find((P) => Math.abs(Math.hypot(projQ(P.cam, p)[0] - P.c[0], projQ(P.cam, p)[1] - P.c[1]) - P.r) < 0.05);
  // aspoň jedna díra roztečné kružnice na osové čáře pohledu přes střed, nebo ve vepsaném úhlu od ní („Ø746 9°“)
  const anchored = (P: (typeof pcds)[number]) =>
    reqs.some((q) => {
      if (!q.point || onPcd(q.point) !== P) return false;
      const s = projQ(P.cam, q.point);
      const [dx, dy] = [Math.abs(s[0] - P.c[0]), Math.abs(s[1] - P.c[1])];
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      return dx < 0.01 || dy < 0.01 || labelHasAngle(P.label, deg) || labelHasAngle(P.label, 90 - deg);
    });
  for (const q of reqs) {
    if (q.kind !== "pos" || q.axis === undefined || !q.point || q.status === "ok" || q.status === "unchecked") continue;
    // a) souosost s obalovým Ø (osa položky napříč osou Ø)
    if (shown.some((c) => Math.abs(c.dir[q.axis!]) < 1e-6 && onAxis(c, q.point!))) {
      q.status = "ok";
      delete q.why;
      continue;
    }
    // a2) vlna 24, kolo 6 (vd1 – REG4-2-3): díra se středem na osové čáře obalového Ø (příruba Ø165, díra v X 62,5 / Y 0 –
    // souřadnice Y je souřadnice středu Ø): poloha daná souměrností; kóta od kraje kulatého obrysu (82,5) by byla R Ø165
    // podruhé (drawing-dimdup.ts – duplicita). Totéž kružnice skici vysunutá místo prvku díra (`round`, vlna 27) a otvor
    // odebraným válcem (KT28: díra pro pístní čep napříč pístem – kóta polohy od osy by byla týž rozměr jako Ø pístu)
    if ((q.hole || q.round || q.id.startsWith("cylpos:")) && shown.some((c) => Math.abs(c.dir[q.axis!]) < 1e-6 && Math.abs(q.point![q.axis!] - c.p[q.axis!]) < 0.01)) {
      q.status = "ok";
      delete q.why;
      continue;
    }
    // a3) šikmá radiální díra (osa kolmo protíná osu obalového Ø, vstup na jeho povrchu): místo na obvodu určuje Ø a úhel osy –
    // kóta „14,142“ k bodu na oblém povrchu by byla odvozený rozměr bez hrany v pohledu
    if (q.skew) {
      const P = q.point;
      const d = reqs.find((x) => x.featureId === q.featureId && x.ang?.kind === "axis" && x.ang.pts.some((p) => axisDist(P, p, [1, 0, 0]) + axisDist(P, p, [0, 1, 0]) < 0.01))?.ang;
      const radial = d?.kind === "axis" && shown.some((c) => Math.abs(c.dir[q.axis!]) < 1e-6 && Math.abs(dot(c.dir, d.dir)) < 1e-6 && Math.abs(axisDist(c.p, P, c.dir) - c.r) < 0.01 && axisDist(c.p, sub(P, mul(d.dir, dot(sub(P, c.p), d.dir) / dot(d.dir, d.dir))), c.dir) < 0.01);
      if (radial) {
        q.status = "ok";
        q.why = tr("určuje ji Ø a úhel osy díry");
        continue;
      }
    }
    // a') prvek souměrný k ose obalového Ø (drážka pro pero na hřídeli: šířka souměrně k vykreslené ose – ISO 129-1, jako drážka
    // v náboji k ose díry; R4O1-12 (vd2) – dřív ✗ „poloha … Y -4“, nebo kóta od siluety osazení, které v místě drážky není)
    const sp = q.span;
    if (sp && shown.some((c) => Math.abs(c.dir[q.axis!]) < 1e-6 && Math.abs((sp[0] + sp[1]) / 2 - c.p[q.axis!]) < 0.01)) {
      q.status = "ok";
      q.why = tr("osa souměrnosti");
      continue;
    }
    // b) roztečná kružnice s popisem skupiny
    const P = onPcd(q.point);
    if (P && anchored(P) && (axisK(P.cam.x)?.k === q.axis || axisK(upOf(P.cam))?.k === q.axis)) {
      q.status = "ok";
      delete q.why;
    }
  }
}

/**
 * R4O1-12: návrh kóty polohy prvku z historie (drážka, kapsa, díra) na rotačním dílu s osazeními – kraj dílu (silueta
 * největšího Ø) v místě prvku často není a pomocná čára by visela ve vzduchu („16“ od Ø40 u drážky na čepu Ø30). Kóta vede od
 * povrchové přímky vnějšího válce, na kterém prvek leží (jako dno drážky na čepu – `from` u rovin tělesa).
 */
export function hostFrom(reqs: readonly DimReq[], g: PartGeom, bbox: [Vec3, Vec3] | null): void {
  if (!bbox) return;
  // rotační díl: vnější válec, jehož Ø vyplní obálku dílu na obou kolmých osách (osa dílu)
  const env = g.cyls.find((c) => {
    const ax = axisK(c.dir);
    if (!c.ext || !ax) return false;
    return ([0, 1, 2] as const).filter((k) => k !== ax.k).every((k) => {
      const t = Math.max(0.05, 0.002 * (bbox[1][k] - bbox[0][k]));
      return Math.abs(c.p[k] - c.r - bbox[0][k]) <= t && Math.abs(c.p[k] + c.r - bbox[1][k]) <= t;
    });
  });
  if (!env) return;
  for (const q of reqs) {
    if (q.entity || q.kind !== "pos" || q.axis === undefined || !q.point || q.from !== undefined || Math.abs(env.dir[q.axis]) > 1e-6) continue;
    const k = q.axis;
    const P = q.point;
    // válec osazení v místě prvku (souosý s osou dílu, prvek v jeho délce a v jeho obrysu na ose kóty)
    const host = g.cyls
      .filter((c) => {
        if (!c.ext || !isFull(c) || Math.abs(Math.abs(dot(c.dir, env.dir)) - 1) > 1e-6 || axisDist(c.p, env.p, env.dir) > 0.01) return false;
        const t = dot(sub(P, c.p), c.dir);
        return t > Math.min(c.t0, c.t1) - 1e-6 && t < Math.max(c.t0, c.t1) + 1e-6 && Math.abs(P[k] - c.p[k]) <= c.r + 1e-6;
      })
      .sort((a, b) => a.r - b.r)[0];
    if (!host) continue;
    const lo = host.p[k] - host.r;
    // vlna 26 (V26-07): šikmá díra mimo osu – vzdálenost od osy dílu („12“), ne od površky („32“)
    if (q.skew && Math.abs(q.value - env.p[k]) > 0.01) q.from = env.p[k];
    else if (lo > bbox[0][k] + 1e-6) q.from = lo;
  }
}
