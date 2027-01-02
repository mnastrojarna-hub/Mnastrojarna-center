/**
 * Trvalé vazby sestavy (Kontakt, Zarovnat, Souosost, Vzdálenost, Úhel, Rovnoběžnost) – sekvenční řešič.
 * Čisté funkce: geometrii ploch dodá volající (`FaceGeo` v souřadnicích komponenty nejvyšší úrovně).
 * Každá vazba posune/natočí pohyblivou komponentu (`a`, pokud není ukotvená; jinak `b`). Projde se dvakrát,
 * aby se dořešily řetězené vazby, a nakonec se zkontrolují zbytky (konflikt = vazbu nelze splnit s ostatními).
 */
import { apply3, eulerXYZ, mul3, rotMatrix, rotationBetween, transformPoint, type Mat3 } from "./assembly";
import { tr } from "./i18n";
import { kinHasValue } from "./mate-spec";
import { followChains } from "./w28pohyb/chain-follow";
import { modernGear } from "./w28pohyb/old-gear";
import { expRot, initMate, isKinMate, kinResidual, placementOf, pivotOf, poseOf, resNorm, solvePoses, worldOf, wrap, type KinCtx, type Pose } from "./mates-kin";
import type { AsmComponent, CadDoc, Mate, MateRef, MateType, MeshData, Placement, Vec3 } from "./types";

/**
 * Geometrie plochy / hrany / vrcholu v souřadnicích komponenty nejvyšší úrovně. U válce/kužele: `normal` = směr osy, `origin` = bod na ose;
 * koule: `origin` = střed; „point“ = vrchol; hrana „line“ (`origin` = začátek, `normal` = směr, `pts` = konce), „circle“ (střed, osa,
 * poloměr), „curve“ (`pts` = body lomené čáry). `pts` + `tris` (+ `nrm`) = síť plochy (vačka).
 */
export type FaceGeo = {
  kind: "plane" | "cylinder" | "other" | "sphere" | "point" | "line" | "circle" | "curve";
  origin: Vec3;
  normal: Vec3;
  radius?: number;
  pts?: Vec3[];
  tris?: number[];
  nrm?: Vec3[];
};
export type GeoProvider = (ref: MateRef) => FaceGeo | null;
/** „lost“ = vazba má ztracenou referenci (plocha po změně dílu neexistuje / je nejednoznačná – vlna 22, bod 20): mimo řešení */
export type MateStatus = "ok" | "conflict" | "missing" | "suppressed" | "lost";
/** Strany vazby se ztracenou referencí (cad/mate-remap.ts). */
export const lostSides = (m: Mate): ("a" | "b" | "c" | "d")[] => (["a", "b", "c", "d"] as const).filter((k) => !!m[k]?.lost);
/** Má vazba ztracenou referenci? Taková vazba se neřeší (komponenta se nehýbe) a nikdy nemá stav „ok“. */
export const mateLost = (m: Mate): boolean => !!(m.a.lost || m.b.lost || m.c?.lost || m.d?.lost);
/** Vazba mimo řešení: potlačená nebo se ztracenou referencí. */
const mateOff = (m: Mate): boolean => !!m.suppressed || mateLost(m);

export const MATE_LABEL: Record<MateType, string> = {
  mate: "Kontakt",
  flush: "Zarovnat",
  concentric: "Souosost",
  distance: "Vzdálenost",
  angle: "Úhel",
  parallel: "Rovnoběžně",
  fixed: "Ukotvit",
  perpendicular: "Kolmo",
  tangent: "Tečně",
  coincident: "Shodně",
  symmetric: "Symetricky",
  width: "Šířka",
  path: "Dráha",
  slot: "Drážka",
  hinge: "Závěs",
  lock: "Zámek",
  limitDistance: "Mez vzdálenosti",
  limitAngle: "Mez úhlu",
  gear: "Ozubená kola",
  rack: "Hřeben a pastorek",
  screw: "Šroub",
  cam: "Vačka",
  universal: "Kardan",
};

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const r6 = (v: number) => Math.round(v * 1e6) / 1e6 || 0; // „|| 0“: žádná −0 v umístěních a popisech
const rv = (v: Vec3): Vec3 => [r6(v[0]), r6(v[1]), r6(v[2])];

/** Plocha ve světových souřadnicích podle umístění komponenty. */
export function worldGeo(pl: Placement, g: FaceGeo): FaceGeo {
  return { ...g, origin: transformPoint(pl, g.origin), normal: norm(apply3(rotMatrix(pl.rotation), g.normal)) };
}

/** Natočení umístění tak, aby lokální směr `local` mířil na světový `target`; otáčí se nejmenší možnou rotací. */
function rotateTo(pl: Placement, local: Vec3, target: Vec3): Placement {
  const R = rotMatrix(pl.rotation);
  const cur = norm(apply3(R, local));
  const Q = rotationBetween(cur, norm(target));
  const R2: Mat3 = mul3(Q, R);
  return { position: pl.position, rotation: eulerXYZ(R2) };
}

/** Řešení jedné vazby: vrátí nové umístění pohyblivé komponenty. */
export function solveOne(mate: Mate, moving: Placement, gA: FaceGeo, worldB: FaceGeo): Placement {
  const nB = norm(worldB.normal);
  switch (mate.type) {
    case "mate":
    case "flush":
    case "distance": {
      const want = mate.type === "flush" ? nB : scale(nB, -1);
      let pl = rotateTo(moving, gA.normal, mate.flip ? scale(want, -1) : want);
      const wA = worldGeo(pl, gA);
      if (mate.center) {
        pl = { ...pl, position: rv(add(pl.position, sub(worldB.origin, wA.origin))) };
      } else {
        const d = dot(sub(worldB.origin, wA.origin), nB) + (mate.type === "distance" ? (mate.value ?? 0) : 0);
        pl = { ...pl, position: rv(add(pl.position, scale(nB, d))) };
      }
      return pl;
    }
    case "concentric": {
      // osa A rovnoběžně s osou B (menší otočení, nebo obráceně při flip), pak bod osy A na osu B
      const R = rotMatrix(moving.rotation);
      const curDir = norm(apply3(R, gA.normal));
      let want = dot(curDir, nB) >= 0 ? nB : scale(nB, -1);
      if (mate.flip) want = scale(want, -1);
      let pl = rotateTo(moving, gA.normal, want);
      const wA = worldGeo(pl, gA);
      const rel = sub(wA.origin, worldB.origin);
      const perp = sub(rel, scale(nB, dot(rel, nB)));
      pl = { ...pl, position: rv(sub(pl.position, perp)) };
      return pl;
    }
    case "parallel": {
      const want = mate.flip ? scale(nB, -1) : nB;
      return rotateTo(moving, gA.normal, want);
    }
    case "angle": {
      const R = rotMatrix(moving.rotation);
      const curDir = norm(apply3(R, gA.normal));
      let axis = cross(nB, curDir);
      if (Math.hypot(...axis) < 1e-9) axis = Math.abs(nB[0]) < 0.9 ? cross(nB, [1, 0, 0]) : cross(nB, [0, 1, 0]);
      axis = norm(axis);
      const ang = (((mate.value ?? 0) * (mate.flip ? -1 : 1)) * Math.PI) / 180;
      // Rodrigues: otočení nB kolem osy o úhel
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const target: Vec3 = add(add(scale(nB, c), scale(cross(axis, nB), s)), scale(axis, dot(axis, nB) * (1 - c)));
      return rotateTo(moving, gA.normal, target);
    }
    case "fixed":
      return moving;
    default:
      // pokročilé a mechanické vazby řeší solveMates (projekce + globální řešič) – potřebují polohy obou komponent
      return moving;
  }
}

/** Zbytková chyba vazby (0 = splněno). */
export function residual(mate: Mate, wA: FaceGeo, wB: FaceGeo): number {
  const nA = norm(wA.normal);
  const nB = norm(wB.normal);
  const d = sub(wA.origin, wB.origin);
  switch (mate.type) {
    case "mate":
    case "flush":
    case "distance": {
      const sign = (mate.type === "flush" ? 1 : -1) * (mate.flip ? -1 : 1);
      const ang = Math.abs(dot(nA, nB) - sign);
      const gap = Math.abs(dot(d, nB) - (mate.type === "distance" ? (mate.value ?? 0) : 0));
      const ctr = mate.center ? Math.hypot(...d) : 0;
      return ang * 10 + gap + ctr;
    }
    case "concentric": {
      const ang = Math.hypot(...cross(nA, nB));
      const perp = sub(d, scale(nB, dot(d, nB)));
      return ang * 10 + Math.hypot(...perp);
    }
    case "parallel":
      return Math.abs(dot(nA, nB) - (mate.flip ? -1 : 1)) * 10;
    case "angle": {
      const a = (Math.acos(Math.max(-1, Math.min(1, dot(nA, nB)))) * 180) / Math.PI;
      return Math.abs(a - Math.abs(mate.value ?? 0)) / 10;
    }
    case "fixed":
      return 0;
    default:
      return 0;
  }
}

/** `mates` = vazby s doplněným výchozím stavem (Ozubení, Šroub, Hřeben, Kardan, Závěs, Zámek) – volající je uloží do dokumentu. */
export type SolveResult = { components: AsmComponent[]; status: Record<string, MateStatus>; moved: string[]; mates?: Mate[] };

/** Geometrie odkazu s mezipamětí po dobu jednoho řešení (síť vačky se tak nepřevádí při každém vyhodnocení). */
export function memoGeo(geo: GeoProvider): GeoProvider {
  const cache = new Map<string, FaceGeo | null>();
  return (ref) => {
    const k = `${mateRefKey(ref)}:${ref.ent ?? ""}`;
    if (!cache.has(k)) cache.set(k, geo(ref));
    return cache.get(k)!;
  };
}

/**
 * Zbytek pokročilé vazby, který se už neřeší (komponenta zůstane, kde je). VAZ-universal (vlna 24, kolo 3b): natočení se ukládá
 * na 1e-6° a fáze vazeb také – zbytek z tohoto zaokrouhlení (řádu 1e-6 mm) dřív spustil řešič, ten polohu „opravil“ o šum
 * a výpis sestavy pak hlásil „polohy v dokumentu vazbám neodpovídají“ (střídání dvou zaokrouhlených poloh). Mez konfliktu je 1e-3.
 */
export const KIN_SATISFIED = 1e-5;

/** Kontext globálního řešiče nad komponentami (polohy z mapy, úhly do ±180°, nebo podle `ang`). */
export function kinCtx(poses: Map<string, Pose>, geo: GeoProvider, ang?: KinCtx["ang"]): KinCtx {
  return { pose: (id) => poses.get(id), geo, ang: ang ?? ((_k, d) => wrap(d)) };
}

/** Komponenty, se kterými může hýbat globální řešič: nepevné komponenty v souvislé skupině vazeb, která obsahuje některou z `seeds`. */
export function kinCluster(mates: Mate[], seeds: Set<string>, isFixed: (id: string) => boolean): { vars: string[]; mates: Mate[] } {
  const active = mates.filter((m) => !mateOff(m) && m.type !== "fixed");
  const refsOf = (m: Mate) => [m.a, m.b, m.c, m.d].filter((r): r is MateRef => !!r).map((r) => r.compId);
  const set = new Set(seeds);
  for (let grow = true; grow; ) {
    grow = false;
    for (const m of active) {
      const ids = refsOf(m);
      if (ids.some((id) => set.has(id) && !isFixed(id)) && ids.some((id) => !set.has(id))) {
        ids.forEach((id) => set.add(id));
        grow = true;
      }
    }
  }
  const vars = [...set].filter((id) => !isFixed(id));
  const used = active.filter((m) => refsOf(m).some((id) => vars.includes(id)));
  return { vars, mates: used };
}

/** nejdelší hledání jiné sestavy uzavřené smyčky [ms] – jen když vazby v nynější poloze nevyjdou */
const LOOP_MS = 1500;
/**
 * Smyčka ze základních vazeb (klika – ojnice – píst – válec jen souosostmi): sekvenční průchody ji nezavřou a globální řešič se
 * pouštěl jen u pokročilých vazeb, takže mechanismus, který složit jde, skončil konfliktem. Vazby s nesplněným zbytkem se proto
 * dořeší společně: z poloh dokumentu, z výsledku průchodů a z několika natočení kolem os vazeb (z úvratě jeden krok nevyjde).
 * Převezme se jen úplné řešení celé skupiny; jinak zůstane výsledek průchodů a konflikt.
 */
function closeLoops(mates: Mate[], comps: AsmComponent[], moved: Set<string>, geo: GeoProvider, doc: CadDoc, isFixed: (id: string) => boolean): void {
  const g = memoGeo(geo);
  const poses = new Map(comps.map((c) => [c.id, poseOf(c.placement)] as const));
  const ctx = kinCtx(poses, g);
  const refs = (m: Mate) => [m.a, m.b, m.c, m.d].filter((r): r is MateRef => !!r);
  const ok = (m: Mate) => {
    const r = kinResidual(m, ctx);
    return !r || resNorm(r) <= 1e-3; // vazba bez geometrie se neřeší (stav „chybí“)
  };
  const bad = mates.filter((m) => !mateOff(m) && m.type !== "fixed" && !ok(m));
  if (!bad.length) return;
  const cl = kinCluster(mates, new Set(bad.flatMap((m) => refs(m).map((r) => r.compId))), isFixed);
  // jediná pohyblivá součást: průchody i projekce ji umí samy, společné řešení nepřidá nic
  if (cl.vars.length < 2) return;
  const resid = () => cl.mates.flatMap((m) => kinResidual(m, ctx) ?? []);
  const atDoc = new Map((doc.components ?? []).map((c) => [c.id, poseOf(c.placement)] as const));
  const atPass = new Map(poses);
  const t0 = Date.now();
  // osa, kolem které se součást smí natočit (první souosost); natočení o násobky zlatého úhlu – pokaždé stejná řada pokusů
  const axis = new Map(cl.vars.map((id) => {
    const m = cl.mates.find((x) => (x.type === "concentric" || x.type === "hinge") && (x.a.compId === id || x.b.compId === id));
    return [id, m ? g(m.a.compId === id ? m.a : m.b) : null] as const;
  }));
  const tries = cl.vars.length > 40 ? 2 : 10;
  for (let k = 0; k < tries && (k < 2 || Date.now() - t0 < LOOP_MS); k++) {
    cl.vars.forEach((id, i) => {
      const P = (k === 1 ? atPass : atDoc).get(id)!;
      const ax = k > 1 ? axis.get(id) : null;
      if (!ax) return void poses.set(id, P);
      const w = worldOf(P, ax);
      const R = expRot(scale(w.normal, wrap(2.399963 * (k - 1) * (i + 1))));
      poses.set(id, { R: mul3(R, P.R), p: add(apply3(R, sub(P.p, w.origin)), w.origin) });
    });
    solvePoses(poses, cl.vars.map((id) => ({ id, pivot: pivotOf(id, cl.mates, ctx) })), resid, { maxIter: 80, until: t0 + (k < 2 ? 4 : 1) * LOOP_MS });
    if (!cl.mates.every(ok)) continue;
    for (const id of cl.vars) {
      const c = comps.find((x) => x.id === id)!;
      const pl = placementOf(poses.get(id)!);
      const next = { position: rv(pl.position), rotation: pl.rotation };
      const was = doc.components?.find((x) => x.id === id)?.placement;
      c.placement = next;
      if (JSON.stringify(next) === JSON.stringify(was)) moved.delete(id);
      else moved.add(id);
    }
    return;
  }
}

/**
 * Sekvenční řešení všech vazeb. `anchorId` = komponenta, kterou uživatel právě přesunul (bere se jako pevná).
 * Pohybuje se `a`; je-li ukotvená (fixed / anchor / první komponenta bez jiné ukotvené), pohybuje se `b`.
 */
export function solveMates(doc: CadDoc, geo: GeoProvider, anchorId?: string | null, passes = 2): SolveResult {
  const comps = (doc.components ?? []).map((c) => ({ ...c }));
  const byId = new Map(comps.map((c) => [c.id, c]));
  const mates0 = doc.mates ?? [];
  const status: Record<string, MateStatus> = {};
  const moved = new Set<string>();
  // vazba Ukotvit = komponenta se chová jako ukotvená i bez příznaku `fixed`; uplatní se dřív, než se určí implicitní kotva (první komponenta)
  for (const m of mates0) {
    if (m.suppressed) status[m.id] = "suppressed";
    else if (mateLost(m)) status[m.id] = "lost"; // ztracená reference: vazba mimo řešení, komponenty se kvůli ní nehýbou
    else if (m.type === "fixed") {
      const c = byId.get(m.a.compId);
      if (c) c.fixed = true;
      status[m.id] = c ? "ok" : "missing";
    }
  }
  const anyFixed = comps.some((c) => c.fixed);
  const isFixed = (id: string) => {
    const c = byId.get(id);
    if (!c) return true;
    if (id === anchorId) return true;
    if (c.fixed) return true;
    if (!anyFixed && comps[0]?.id === id && anchorId == null) return true;
    return false;
  };
  // pokročilé a mechanické vazby: výchozí stav stupňů volnosti z aktuálních poloh (jen sestavy, které je mají – původní beze změny)
  const hasKin = mates0.some((m) => !mateOff(m) && isKinMate(m.type));
  const kgeo = hasKin ? memoGeo(geo) : geo;
  const posesNow = () => new Map(comps.map((c) => [c.id, poseOf(c.placement)] as const));
  let initMates: Mate[] | undefined;
  let mates = mates0;
  if (hasKin) {
    // nový převod (Ozubení, Hřeben) se zachytí až v poloze, kterou dílům dají ostatní vazby – z rozházených poloh by kolo zbytečně
    // pootočil, nebo by se s vazbami natočení kol rozešel
    const fresh = (m: Mate) => (m.type === "gear" || m.type === "rack") && !m.phase && !mateOff(m);
    if (mates0.some(fresh) && mates0.some((m) => !mateOff(m) && m.type !== "fixed" && !fresh(m))) {
      const pre = solveMates({ ...doc, mates: mates0.map((m) => (fresh(m) ? { ...m, suppressed: true } : m)) }, kgeo, anchorId, passes);
      for (const c of pre.components) byId.get(c.id)!.placement = c.placement;
      for (const id of pre.moved) moved.add(id);
    }
    const poses0 = posesNow();
    const ctx0 = kinCtx(poses0, kgeo);
    const active = mates0.filter((m) => !mateOff(m));
    const held = (id: string) => isFixed(id) || active.some((m) => !["gear", "rack", "fixed"].includes(m.type) && [m.a, m.b, m.c, m.d].some((r) => r?.compId === id));
    const next = mates0.map((m) => {
      if (mateOff(m)) return m;
      const loose = m.type === "gear" && !(held(m.a.compId) && held(m.b.compId));
      // kolo mezitím dostalo uložení nebo jde o starší dokument: převod se dál měří od spojnice os (w28pohyb/old-gear.ts)
      if (m.type === "gear" && !loose) {
        const now = modernGear(m, active, poses0, kgeo, kinCtx);
        if (now) return now;
      }
      return initMate(m, ctx0, loose);
    });
    if (next.some((m, i) => m !== mates0[i])) mates = initMates = next;
  }
  /** projekce jedné pokročilé vazby: pohne jen pohyblivou komponentou (nejmenší změna polohy) */
  const project = (m: Mate, movId: string, movRef: MateRef) => {
    const poses = posesNow();
    const ctx = kinCtx(poses, kgeo);
    const g = kgeo(movRef);
    const P = poses.get(movId)!;
    const pivot = g ? worldOf(P, g).origin : P.p;
    const r0 = kinResidual(m, ctx);
    if (!r0) return false;
    if (resNorm(r0) < KIN_SATISFIED) return true;
    solvePoses(poses, [{ id: movId, pivot }], () => kinResidual(m, ctx) ?? [], { maxIter: 40 });
    const c = byId.get(movId)!;
    const pl = placementOf(poses.get(movId)!);
    const next = { position: rv(pl.position), rotation: pl.rotation };
    if (JSON.stringify(next) !== JSON.stringify(c.placement)) {
      c.placement = next;
      moved.add(movId);
    }
    return true;
  };
  // smyčka uložená se zaokrouhlením 1e-6: průchod by ji posunul o šum a stav vazeb by se hlásil jako neplatný pro polohy dokumentu
  const settled = !hasKin && !mates.some((m) => m.flip && m.type === "concentric") && (() => {
    const ctx = kinCtx(posesNow(), geo);
    return mates.every((m) => mateOff(m) || m.type === "fixed" || resNorm(kinResidual(m, ctx)) < 2 * KIN_SATISFIED);
  })();
  if (settled) for (const m of mates) if (!mateOff(m) && m.type !== "fixed") status[m.id] = "ok";
  for (let pass = 0; pass < (settled ? 0 : passes); pass++) {
    for (const m of mates) {
      if (mateOff(m) || m.type === "fixed") continue;
      if (isKinMate(m.type)) {
        const aFix = isFixed(m.a.compId);
        const movRef = aFix && !isFixed(m.b.compId) ? m.b : m.a;
        if (!byId.get(m.a.compId) || !byId.get(m.b.compId)) {
          status[m.id] = "missing";
          continue;
        }
        if (isFixed(movRef.compId)) {
          status[m.id] = resNorm(kinResidual(m, kinCtx(posesNow(), kgeo))) < 1e-3 ? "ok" : "conflict";
          continue;
        }
        status[m.id] = project(m, movRef.compId, movRef) ? "ok" : "missing";
        continue;
      }
      const gA = geo(m.a);
      const gB = geo(m.b);
      const cA = byId.get(m.a.compId);
      const cB = byId.get(m.b.compId);
      if (!gA || !gB || !cA || !cB) {
        status[m.id] = "missing";
        continue;
      }
      let movingRef = m.a;
      let targetRef = m.b;
      let gMov = gA;
      let gTar = gB;
      let swap = false;
      if (isFixed(m.a.compId) && !isFixed(m.b.compId)) {
        movingRef = m.b;
        targetRef = m.a;
        gMov = gB;
        gTar = gA;
        swap = true;
      }
      const mov = byId.get(movingRef.compId)!;
      const tar = byId.get(targetRef.compId)!;
      if (isFixed(mov.id)) {
        // obě ukotvené – jen kontrola
        status[m.id] = residual(m, worldGeo(cA.placement, gA), worldGeo(cB.placement, gB)) < 1e-3 ? "ok" : "conflict";
        continue;
      }
      const wTar = worldGeo(tar.placement, gTar);
      // při prohození rolí (hýbe se B) se vzdálenost dál měří od roviny B k ploše A: u protilehlých ploch znaménko zachová otočení
      // normály, u souhlasně orientovaných (flip) se musí obrátit – jinak by B skončila na opačné straně a vazba hlásila konflikt
      const mm: Mate = swap && m.type === "distance" && m.flip ? { ...m, value: -(m.value ?? 0) } : m;
      const next = solveOne(mm, mov.placement, gMov, wTar);
      if (JSON.stringify(next) !== JSON.stringify(mov.placement)) {
        mov.placement = next;
        moved.add(mov.id);
      }
      status[m.id] = "ok";
    }
  }
  // globální řešič: sekvenční průchody neuzavřou smyčky (klika – ojnice – píst) ani vztahy stupňů volnosti – dořeší je společně
  if (hasKin) {
    const poses = posesNow();
    const ctx = kinCtx(poses, kgeo);
    const seeds = new Set(mates.filter((m) => !mateOff(m) && isKinMate(m.type)).flatMap((m) => [m.a, m.b, m.c, m.d].filter((r): r is MateRef => !!r).map((r) => r.compId)));
    const cl = kinCluster(mates, seeds, isFixed);
    const resid = () => cl.mates.flatMap((m) => kinResidual(m, ctx) ?? []);
    const r0 = resid();
    if (cl.vars.length && r0.reduce((s, v) => s + v * v, 0) > KIN_SATISFIED ** 2) {
      solvePoses(poses, cl.vars.map((id) => ({ id, pivot: pivotOf(id, cl.mates, ctx) })), resid, { maxIter: 80 });
      for (const id of cl.vars) {
        const c = byId.get(id)!;
        const pl = placementOf(poses.get(id)!);
        const next = { position: rv(pl.position), rotation: pl.rotation };
        if (JSON.stringify(next) !== JSON.stringify(c.placement)) {
          c.placement = next;
          moved.add(id);
        }
      }
    }
  }
  closeLoops(mates, comps, moved, kgeo, doc, isFixed);
  // kontrola zbytků po všech průchodech (konflikty)
  const ctxEnd = hasKin ? kinCtx(posesNow(), kgeo) : null;
  for (const m of mates) {
    if (mateOff(m) || m.type === "fixed" || status[m.id] === "missing") continue;
    if (isKinMate(m.type)) {
      const r = kinResidual(m, ctxEnd!);
      status[m.id] = !r ? "missing" : resNorm(r) > 1e-3 ? "conflict" : "ok";
      continue;
    }
    const gA = geo(m.a);
    const gB = geo(m.b);
    const cA = byId.get(m.a.compId);
    const cB = byId.get(m.b.compId);
    if (!gA || !gB || !cA || !cB) continue;
    if (residual(m, worldGeo(cA.placement, gA), worldGeo(cB.placement, gB)) > 1e-3) status[m.id] = "conflict";
    else if (status[m.id] === "conflict") status[m.id] = "ok"; // dořešená smyčka
  }
  for (const id of followChains(doc, comps)) moved.add(id); // KT28-18: články řetězu a řemenu jdou s koly
  return { components: comps, status, moved: [...moved], ...(initMates ? { mates: initMates } : {}) };
}

/** Klíč pro mezipaměť geometrie plochy. */
export const mateRefKey = (ref: MateRef) => `${ref.leaf ?? ref.compId}:${ref.face}`;

/** Vazby, které se týkají dané komponenty. */
export const matesOf = (doc: CadDoc, compId: string) => (doc.mates ?? []).filter((m) => m.a.compId === compId || m.b.compId === compId);

// ---------------- rozpracovaná vazba (panel vazeb): typy, výchozí hodnota, ukotvení ----------------

/** Typ vazby v UI; „center“ = Kontakt se ztotožněním středů ploch. */
export type MateMode = "mate" | "flush" | "center" | "concentric" | "distance" | "angle" | "parallel" | KinMateType;
/** Pokročilé a mechanické druhy vazeb (zadávání: cad/mate-spec.ts). */
export type KinMateType = Exclude<MateType, "mate" | "flush" | "concentric" | "distance" | "angle" | "parallel" | "fixed">;
/**
 * Rozpracovaná vazba (stav UI): `a` = plocha pohyblivé komponenty `compId`, `b` = plocha cílové komponenty. U Vzdálenosti / Úhlu
 * se po výběru obou ploch čeká na potvrzení hodnoty (`value` = předvyplněná naměřená, `flip` = orientace, při které díl zůstane, kde je).
 * Režim „dir“ není vazba: jde o výběr plochy v modelu pro směr pole komponenty (`dir` = převzatý směr ve světových souřadnicích).
 */
export type PendingMate = {
  mode: MateMode | "dir";
  compId: string;
  a?: MateRef;
  b?: MateRef;
  value?: number;
  flip?: boolean;
  dir?: Vec3;
  /** U151: plochy vazby Vzdálenost nejsou rovnoběžné – úhel [°], o který vazba komponentu natočí */
  skew?: number;
  /** U148 (vlna 24): bod osy válcové plochy (svět) – střed kruhového pole */
  dirAt?: Vec3;
  /** pokročilé vazby: další odkazy, meze, vynechané nepovinné odkazy, cílová komponenta (Zámek) */
  c?: MateRef;
  d?: MateRef;
  min?: number;
  max?: number;
  skip?: ("c" | "d")[];
  target?: string;
};

/** Druh plochy, kterou vazba potřebuje: Souosost válcovou (nebo kuželovou), ostatní rovinnou. */
export const mateFaceKind = (mode: PendingMate["mode"]): "plane" | "cylinder" => (mode === "concentric" ? "cylinder" : "plane");
/** Vazby s číselnou hodnotou (potvrzuje se až po výběru obou ploch). */
export const mateNeedsValue = (mode: PendingMate["mode"] | MateType): mode is "distance" | "angle" => mode === "distance" || mode === "angle";

/** Rozpracovaná vazba → trvalá vazba (null, dokud nejsou vybrané obě plochy). */
export function mateFromPending(p: PendingMate, id: string): Mate | null {
  if (p.mode === "dir" || !p.a || !p.b) return null;
  const m: Mate = { id, type: p.mode === "center" ? "mate" : p.mode, a: p.a, b: p.b };
  if (p.mode === "center") m.center = true;
  if (mateNeedsValue(p.mode)) m.value = typeof p.value === "number" && Number.isFinite(p.value) ? p.value : 0;
  else if (isKinMate(m.type)) {
    // pokročilé vazby: další odkazy, hodnota (poměr, stoupání…) a meze jen tam, kde je druh vazby používá
    if (p.c) m.c = p.c;
    if (p.d) m.d = p.d;
    // B95 (vlna 24): hodnota jen u vazeb, které ji mají (poměr, stoupání…) – Drážka s hodnotou 0 = čep zamčený na 1. konci
    if (typeof p.value === "number" && Number.isFinite(p.value) && kinHasValue(m.type)) m.value = p.value;
    if (typeof p.min === "number" && Number.isFinite(p.min)) m.min = p.min;
    if (typeof p.max === "number" && Number.isFinite(p.max)) m.max = p.max;
  }
  if (p.flip) m.flip = true;
  return m;
}

const r4 = (v: number) => Math.round(v * 1e4) / 1e4 || 0;

/**
 * Aktuálně naměřená hodnota pro novou vazbu Vzdálenost / Úhel (plochy ve světových souřadnicích). S touto hodnotou (a `flip`)
 * zůstanou komponenty po vytvoření vazby tam, kde jsou: vzdálenost = výška plochy A nad rovinou B podél normály B
 * (míří-li normály souhlasně, vazba se obrátí, aby se díl nepřeklopil), úhel = úhel normál 0–180°.
 */
export function measureMate(type: "distance" | "angle", wA: FaceGeo, wB: FaceGeo): { value: number; flip?: boolean; skew?: number } {
  const nA = norm(wA.normal);
  const nB = norm(wB.normal);
  const c = Math.max(-1, Math.min(1, dot(nA, nB)));
  if (type === "angle") return { value: r4((Math.acos(c) * 180) / Math.PI) };
  const value = r4(dot(sub(wA.origin, wB.origin), nB));
  // U151 (vlna 24): nerovnoběžné plochy vazba Vzdálenost srovná (natočí komponentu) – `skew` = úhel odklonu od rovnoběžnosti [°]
  const skew = r4((Math.acos(Math.abs(c)) * 180) / Math.PI);
  return { value, ...(c > 0 ? { flip: true } : {}), ...(skew > 1e-3 ? { skew } : {}) };
}

/** Výchozí hodnota rozpracované vazby z aktuální polohy komponent (`geo` = geometrie ploch v souřadnicích komponent); u typů bez hodnoty nic. */
export function measureMateIn(doc: CadDoc, geo: GeoProvider, mode: PendingMate["mode"], a: MateRef, b: MateRef): { value?: number; flip?: boolean; skew?: number } {
  if (!mateNeedsValue(mode)) return {};
  const cA = doc.components?.find((c) => c.id === a.compId);
  const cB = doc.components?.find((c) => c.id === b.compId);
  const gA = geo(a);
  const gB = geo(b);
  if (!cA || !cB || !gA || !gB) return { value: 0 };
  return measureMate(mode, worldGeo(cA.placement, gA), worldGeo(cB.placement, gB));
}

const isFixedMateOf = (m: Mate, compId: string) => m.type === "fixed" && m.a.compId === compId;
/** Má komponenta aktivní (nepotlačenou) vazbu Ukotvit? */
export const hasFixedMate = (doc: CadDoc, compId: string) => (doc.mates ?? []).some((m) => isFixedMateOf(m, compId) && !m.suppressed);
/** Příznak `fixed` komponenty podle jejích vazeb Ukotvit (po přidání / smazání / potlačení takové vazby). */
const syncFixed = (doc: CadDoc, compId: string): CadDoc => {
  const on = hasFixedMate(doc, compId);
  return { ...doc, components: (doc.components ?? []).map((c) => (c.id === compId && !!c.fixed !== on ? { ...c, fixed: on } : c)) };
};

/** Přepne vazbu Ukotvit komponenty: přidá ji (a komponentu ukotví), nebo – má-li ji už – odebere (a komponentu uvolní). */
export function toggleFixedMate(doc: CadDoc, compId: string, id: string): CadDoc {
  const mates = doc.mates ?? [];
  const has = mates.some((m) => isFixedMateOf(m, compId));
  const next: Mate[] = has ? mates.filter((m) => !isFixedMateOf(m, compId)) : [...mates, { id, type: "fixed", a: { compId, face: -1 }, b: { compId, face: -1 } }];
  return syncFixed({ ...doc, mates: next }, compId);
}

/** Uvolní komponentu: zruší příznak ukotvení i její vazby Ukotvit. */
export function releaseComponent(doc: CadDoc, compId: string): CadDoc {
  return { ...doc, mates: (doc.mates ?? []).filter((m) => !isFixedMateOf(m, compId)), components: (doc.components ?? []).map((c) => (c.id === compId ? { ...c, fixed: false } : c)) };
}

/** Smaže vazbu; smazáním vazby Ukotvit se komponenta uvolní. */
export function removeMate(doc: CadDoc, mateId: string): CadDoc {
  const m = (doc.mates ?? []).find((x) => x.id === mateId);
  if (!m) return doc;
  const next = { ...doc, mates: (doc.mates ?? []).filter((x) => x.id !== mateId) };
  return m.type === "fixed" ? syncFixed(next, m.a.compId) : next;
}

/** Úprava existující vazby (hodnota, otočení, potlačení, název); potlačení / zapnutí vazby Ukotvit komponentu uvolní / ukotví. */
export function patchMate(doc: CadDoc, mateId: string, patch: Partial<Pick<Mate, "value" | "flip" | "suppressed" | "name" | "min" | "max" | "prefer" | "wheels">>): CadDoc {
  const m = (doc.mates ?? []).find((x) => x.id === mateId);
  if (!m) return doc;
  // `prefer: undefined` = bez preferované strany (klíč se odebere, ne uloží jako undefined)
  const merged = (x: Mate): Mate => {
    const y = { ...x, ...patch };
    if ("prefer" in patch && !patch.prefer) delete y.prefer;
    return y;
  };
  const next = { ...doc, mates: (doc.mates ?? []).map((x) => (x.id === mateId ? merged(x) : x)) };
  return m.type === "fixed" && "suppressed" in patch ? syncFixed(next, m.a.compId) : next;
}

// ---------------- seznam ploch komponenty (výběr plochy vazby bez klikání do 3D) ----------------

/** Geometrie plochy dílu z jádra v souřadnicích dílu (tvarově `MateFaceInfo` z asm-kernel); `cone` = kuželová plocha. */
export type PartFace = FaceGeo & { extent?: [number, number]; cone?: boolean; /** anuloid nebo plocha rotace křivky – má jen osu */ turned?: boolean };
/** Řádek seznamu ploch ve světových souřadnicích sestavy. U válce `origin` = střed osy v rozsahu plochy, `normal` = směr osy. */
export type FaceRow = { face: number; kind: "plane" | "cylinder"; cone?: boolean; turned?: boolean; origin: Vec3; normal: Vec3; radius?: number; length?: number; area?: number };

/** Plocha dílu → řádek seznamu podle světového umístění dílu (null u ploch, které vazby neumí – koule, torus, volné plochy). */
export function faceRow(face: number, info: PartFace, world: Placement, area?: number): FaceRow | null {
  if (info.kind !== "plane" && info.kind !== "cylinder") return null;
  const w = worldGeo(world, info);
  if (info.kind === "plane") return { face, kind: "plane", origin: rv(w.origin), normal: rv(w.normal), area };
  const [t0, t1] = info.extent ?? [0, 0];
  return { face, kind: "cylinder", cone: info.cone || undefined, ...(info.turned ? { turned: true } : {}), origin: rv(add(w.origin, scale(w.normal, (t0 + t1) / 2))), normal: rv(w.normal), radius: info.radius, length: Math.abs(t1 - t0), area };
}

/** Pořadí v seznamu: rovinné plochy od největší, válcové od největšího průměru (pak délky), za nimi kuželové a rotační; shodné podle čísla plochy. */
export function sortFaceRows<T extends FaceRow>(rows: T[]): T[] {
  const taper = (r: FaceRow) => (r.cone || r.turned ? 1 : 0);
  const size = (r: FaceRow) => (r.kind === "plane" ? (r.area ?? 0) : (r.radius ?? 0) * 1e6 + (r.length ?? 0));
  return [...rows].sort((a, b) => (a.kind === b.kind ? taper(a) - taper(b) || size(b) - size(a) || a.face - b.face : a.kind === "plane" ? -1 : 1));
}

/** Plošný obsah jednotlivých ploch tělesa ze sítě (součet trojúhelníků skupiny plochy) – u rovinných ploch přesný až na polygonizaci okrajů. */
export function faceAreas(mesh: Pick<MeshData, "vertices" | "triangles" | "faceGroups">): number[] {
  const { vertices: v, triangles: t, faceGroups: g } = mesh;
  const out: number[] = [];
  for (let i = 0; i + 2 < g.length; i += 3) {
    const face = g[i + 2];
    if (face < 0) continue;
    const end = Math.min(g[i] + g[i + 1], t.length);
    let s = 0;
    for (let k = g[i]; k + 2 < end; k += 3) {
      const a = t[k] * 3;
      const b = t[k + 1] * 3;
      const c = t[k + 2] * 3;
      s += Math.hypot(...cross([v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]], [v[c] - v[a], v[c + 1] - v[a + 1], v[c + 2] - v[a + 2]])) / 2;
    }
    out[face] = (out[face] ?? 0) + s;
  }
  return out;
}

const fmt = (v: number, d = 2) => String(Math.round(v * 10 ** d) / 10 ** d || 0).replace(".", ",");
const fmtPt = (p: Vec3) => `${fmt(p[0])}; ${fmt(p[1])}; ${fmt(p[2])}`;

/** Jednotkový směr bez numerického šumu: zaokrouhlení na 6 míst (0,9999999 → 1; −0 → 0). */
export function snapDir(v: Vec3): Vec3 {
  return norm(v).map((x) => Math.round(x * 1e6) / 1e6 || 0) as Vec3;
}

/** Čitelný směr: hlavní osy „+X“ / „−Z“, jinak složky jednotkového vektoru. */
export function dirLabel(v: Vec3): string {
  const n = snapDir(v);
  const k = n.findIndex((x) => Math.abs(Math.abs(x) - 1) < 1e-4);
  return k >= 0 ? `${n[k] > 0 ? "+" : "−"}${"XYZ"[k]}` : fmtPt(n);
}

/** Čitelný směr osy (bez orientace): „X“ / „Y“ / „Z“, jinak složky vektoru s kladnou první nenulovou složkou. */
export function axisLabel(v: Vec3): string {
  const n = snapDir(v);
  const k = n.findIndex((x) => Math.abs(Math.abs(x) - 1) < 1e-4);
  if (k >= 0) return "XYZ"[k];
  const lead = n.find((x) => Math.abs(x) > 1e-6) ?? 1;
  return fmtPt(lead < 0 ? (n.map((x) => -x || 0) as Vec3) : n);
}

/** Popis plochy do seznamu: `title` = číslo, typ a směr normály / osy; `detail` = poloha a velikost. */
export function faceLabel(r: FaceRow): { title: string; detail: string } {
  const no = tr("Plocha {0}", r.face + 1);
  if (r.kind === "plane") {
    return { title: `${no} · ${tr("rovinná")} · ${tr("normála {0}", dirLabel(r.normal))}`, detail: `${tr("střed {0}", fmtPt(r.origin))}${r.area != null ? ` · ${fmt(r.area, 1)} mm²` : ""}` };
  }
  const type = r.cone ? tr("kuželová") : r.turned ? tr("rotační") : `${tr("válcová")} Ø${fmt((r.radius ?? 0) * 2)}`;
  return { title: `${no} · ${type} · ${tr("osa {0}", axisLabel(r.normal))}`, detail: `${tr("střed osy {0}", fmtPt(r.origin))} · ${tr("délka {0} mm", fmt(r.length ?? 0))}` };
}
