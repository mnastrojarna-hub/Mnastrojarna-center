/**
 * Vlna 26, stopa M1 (M26-06, bod 2): stupně volnosti sestavy. Dřív se neurčený díl poznal jen heuristikou ve studii pohybu; tady se
 * počítá obecně: Jacobiho matice zbytků vazeb (tytéž rovnice jako řešič, `kinResidual`) podle 6 volností každé nepevné komponenty,
 * volnosti = nulový prostor matice. Meze (Mez vzdálenosti / úhlu, konce drážky) volnost jen omezují, neberou ji.
 * Výpočet platí pro nynější polohu a hýbe jen kopií poloh.
 */
import { patternHeld } from "../w28klikani/pattern-follow";
import { chainLinks } from "../w28pohyb/chain-follow";
import { geoProvider, type AsmEnv } from "../asm-agent";
import { studyDoc } from "../asm-agent-kin";
import { tr } from "../i18n";
import { hasFixedMate, kinCluster, kinCtx, mateLost, memoGeo, type GeoProvider } from "../mates";
import { mul3 } from "../assembly";
import { dofValue, expRot, initMate, kinResidual, L, pivotOf, poseOf, type Pose } from "../mates-kin";
import type { CadDoc, Mate, Vec3, Placement } from "../types";

/** volný pohyb komponenty: posuv / natočení ve směru osy sestavy, jinak obecný */
export type FreeMove = { kind: "shift" | "turn"; dir: Vec3; axis?: "X" | "Y" | "Z" } | { kind: "mixed" };
export type CompFreedom = { id: string; name: string; dof: number; moves: FreeMove[]; limits: string[]; motors: number[] };
export type Freedom = {
  /** volnosti celé sestavy (pohyby, které vazby dovolí – spřažené díly se počítají jednou) */
  dof: number;
  /** zbývá po odečtení volností, které řídí motory studie */
  comps: CompFreedom[];
  fixed: number;
  /** vazby bez platné geometrie – do rozboru nevstoupily, počet volností je jen horní mez */
  skipped: string[];
  /** kusy pole, které drží jejich vzor (do volností se nepočítají) */
  held?: number;
};

const TOL = 1e-5;

/** rovnice vazby (meze nejsou rovnosti – jako v dynamice) */
export function rows(m: Mate, ctx: ReturnType<typeof kinCtx>): number[] | null {
  const r = kinResidual(m, ctx);
  if (!r) return null;
  if (m.type === "limitDistance" || (m.type === "slot" && m.value === undefined)) return r.slice(0, -1);
  return m.type === "limitAngle" ? [] : r;
}

/** poloha `P0` posunutá o `s` v k-té volnosti: 0–2 natočení kolem X, Y, Z přes `pivot` (s / L rad), 3–5 posuv [mm] */
export function nudge(P0: Pose, pivot: Vec3, k: number, s: number): Pose {
  if (k > 2) return { R: P0.R, p: P0.p.map((x, i) => x + (i === k - 3 ? s : 0)) as Vec3 };
  const w: Vec3 = [0, 0, 0];
  w[k] = s / L;
  const R = expRot(w);
  const d: Vec3 = [P0.p[0] - pivot[0], P0.p[1] - pivot[1], P0.p[2] - pivot[2]];
  return { R: mul3(R, P0.R), p: [0, 1, 2].map((i) => pivot[i] + R[i * 3] * d[0] + R[i * 3 + 1] * d[1] + R[i * 3 + 2] * d[2]) as Vec3 };
}

/** nulový prostor matice (řádky `A`, `n` sloupců) – Gaussova–Jordanova eliminace s výběrem hlavního prvku */
export function nullSpace(A: number[][], n: number, tol = TOL): number[][] {
  const M = A.map((r) => [...r]);
  const piv: number[] = [];
  let row = 0;
  const free: number[] = [];
  for (let c = 0; c < n; c++) {
    let best = row;
    for (let i = row; i < M.length; i++) if (Math.abs(M[i][c]) > Math.abs(M[best]?.[c] ?? 0)) best = i;
    if (row >= M.length || Math.abs(M[best][c]) <= tol) {
      free.push(c);
      continue;
    }
    [M[row], M[best]] = [M[best], M[row]];
    const p = M[row][c];
    for (let j = c; j < n; j++) M[row][j] /= p;
    for (let i = 0; i < M.length; i++) {
      const f = M[i][c];
      if (i === row || Math.abs(f) < 1e-15) continue;
      for (let j = c; j < n; j++) M[i][j] -= f * M[row][j];
    }
    piv.push(c);
    row++;
  }
  return free.map((f) => {
    const v = new Array<number>(n).fill(0);
    v[f] = 1;
    piv.forEach((c, i) => (v[c] = -M[i][f]));
    return v;
  });
}
/** ortonormální báze sloupcového prostoru vektorů */
function basis(vs: number[][], tol = 1e-4): number[][] {
  const out: number[][] = [];
  for (const v0 of vs) {
    const n0 = Math.hypot(...v0);
    if (n0 < tol) continue;
    let v = v0.map((x) => x / n0);
    for (let k = 0; k < 2; k++) for (const b of out) {
      const d = v.reduce((s, x, i) => s + x * b[i], 0);
      v = v.map((x, i) => x - d * b[i]);
    }
    const n = Math.hypot(...v);
    if (n > tol) out.push(v.map((x) => x / n));
  }
  return out;
}
const AX = ["X", "Y", "Z"] as const;
const E: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const axisOf = (v: Vec3) => {
  const i = v.findIndex((x) => Math.abs(Math.abs(x) - 1) < 1e-3);
  return i >= 0 ? AX[i] : undefined;
};
/** pohyby komponenty z báze [ω·L, v]: nejdřív čisté posuvy, pak natočení, zbytek (šroubový pohyb …) obecně */
function movesOf(B: number[][]): FreeMove[] {
  if (!B.length) return [];
  // čisté posuvy = kombinace báze s nulovým natočením
  const T = nullSpace([0, 1, 2].map((i) => B.map((b) => b[i])), B.length, 1e-4);
  const shifts = basis(T.map((c) => [3, 4, 5].map((i) => c.reduce((s, x, k) => s + x * B[k][i], 0)))) as Vec3[];
  const snap = (dirs: Vec3[]): Vec3[] => {
    const inside = E.filter((e) => Math.hypot(...dirs.reduce((r, d) => r.map((x, i) => x - (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) * d[i]) as Vec3, [...e] as Vec3)) < 1e-3);
    return inside.length === dirs.length ? inside : (basis([...inside, ...dirs]) as Vec3[]);
  };
  const mv = (kind: "shift" | "turn", d: Vec3): FreeMove => ({ kind, dir: d, ...(axisOf(d) ? { axis: axisOf(d)! } : {}) });
  const turns = basis(B.map((b) => b.slice(0, 3))) as Vec3[];
  const out: FreeMove[] = snap(shifts).map((d) => mv("shift", d));
  // natočení se zbylým posuvem podél vlastní osy (šroub) = obecný pohyb
  for (const w of snap(turns)) {
    const k = nullSpaceSolve(B, w);
    const v = [3, 4, 5].map((i) => k.reduce((s, x, j) => s + x * B[j][i], 0));
    const rest = v.map((x, i) => x - shifts.reduce((s, d) => s + (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) * d[i], 0));
    out.push(Math.abs(rest[0] * w[0] + rest[1] * w[1] + rest[2] * w[2]) > 1e-3 ? { kind: "mixed" } : mv("turn", w));
  }
  return out;
}
/** koeficienty báze `B`, jejichž natočení je `w` (nejmenší čtverce přes normální rovnice) */
function nullSpaceSolve(B: number[][], w: Vec3): number[] {
  const n = B.length;
  const A = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => B[i][0] * B[j][0] + B[i][1] * B[j][1] + B[i][2] * B[j][2] + (i === j ? 1e-12 : 0)), B[i][0] * w[0] + B[i][1] * w[1] + B[i][2] * w[2]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c; i < n; i++) if (Math.abs(A[i][c]) > Math.abs(A[p][c])) p = i;
    [A[c], A[p]] = [A[p], A[c]];
    for (let i = 0; i < n; i++) {
      if (i === c || !A[c][c]) continue;
      const f = A[i][c] / A[c][c];
      for (let j = c; j <= n; j++) A[i][j] -= f * A[c][j];
    }
  }
  return A.map((r, i) => (r[i] ? r[n] / r[i] : 0));
}

/** největší skupina svázaných dílů, u které se zbylé volnosti studie počítají samy (matice 6n × rovnice; víc jen `sestava volnosti`) */
const AUTO_MAX = 60;

/**
 * Rozbor volností nad připravenou sestavou (`studyDoc`). `driven` = volnosti, které řídí motory studie, se odečtou (KT28-14)
 * a skupiny nad `AUTO_MAX` dílů se přeskočí.
 */
export function freedomOf(doc: CadDoc, geo0: GeoProvider, driven = false): Freedom {
  const geo = memoGeo(geo0);
  const comps = doc.components ?? [];
  const pinned = (id: string) => !!comps.find((c) => c.id === id)?.fixed || hasFixedMate(doc, id);
  // bez ukotvené komponenty drží řešič první z nich (mates.ts)
  const anyFixed = comps.some((c) => pinned(c.id));
  const isFixed = (id: string) => pinned(id) || (!anyFixed && comps[0]?.id === id);
  const poses = new Map(comps.map((c) => [c.id, poseOf(c.placement)] as const));
  const base = kinCtx(poses, geo);
  const all = (doc.mates ?? []).filter((m) => !m.suppressed && !mateLost(m)).map((m) => initMate(m, base));
  const skipped: string[] = (doc.mates ?? []).filter((m) => !m.suppressed && mateLost(m)).map((m) => m.id);
  const out: CompFreedom[] = [];
  let dof = 0;
  const done = new Set<string>();
  for (const c0 of comps) {
    if (done.has(c0.id) || isFixed(c0.id)) continue;
    const { vars, mates } = kinCluster(all, new Set([c0.id]), isFixed);
    vars.forEach((id) => done.add(id));
    if (driven && vars.length > AUTO_MAX) continue;
    const n = vars.length * 6;
    const J: number[][] = [];
    const h = 1e-3; // mm (natočení: h / L rad)
    const own = mates.filter((m) => {
      const r = rows(m, base);
      if (!r) skipped.push(m.id);
      return !!r?.length;
    });
    const motors = driven ? (doc.motion?.motors ?? []).flatMap((mo) => { const m = mates.find((x) => x.id === mo.mate); return m ? [{ m, kind: mo.kind }] : []; }) : [];
    const evalAll = () => [...own.map((m) => rows(m, base) ?? []), ...motors.map(({ m, kind }) => { const v = dofValue(m, kind, base); return v === null ? [] : [v]; })];
    const cols: { m: number[][]; p: number[][] }[] = [];
    for (const id of vars) {
      const P0 = poses.get(id)!;
      const pivot = pivotOf(id, mates, base);
      for (let k = 0; k < 6; k++) {
        const at = (s: number): Pose => nudge(P0, pivot, k, s);
        poses.set(id, at(h));
        const p = evalAll();
        poses.set(id, at(-h));
        const m = evalAll();
        poses.set(id, P0);
        cols.push({ m, p });
      }
    }
    [...own, ...motors].forEach((_, mi) => {
      const len = Math.min(...cols.map((c) => Math.min(c.p[mi].length, c.m[mi].length)));
      for (let r = 0; r < len; r++) J.push(cols.map((c) => (c.p[mi][r] - c.m[mi][r]) / (2 * h)));
    });
    const N = nullSpace(J.map((r) => { const s = Math.hypot(...r); return s > 1e-9 ? r.map((x) => x / s) : r; }), n);
    dof += N.length;
    vars.forEach((id, vi) => {
      const B = basis(N.map((v) => v.slice(vi * 6, vi * 6 + 6)));
      const mine = mates.filter((m) => m.a.compId === id || m.b.compId === id);
      out.push({
        id,
        name: comps.find((c) => c.id === id)!.name,
        dof: B.length,
        moves: movesOf(B),
        limits: mine.filter((m) => m.type === "limitDistance" || m.type === "limitAngle" || (m.type === "slot" && m.value === undefined)).map((m) => m.name ?? m.id),
        motors: (doc.motion?.motors ?? []).flatMap((mo, i) => (mine.some((m) => m.id === mo.mate) ? [i + 1] : [])),
      });
    });
  }
  return { dof, comps: out, fixed: comps.length - out.length, skipped: [...new Set(skipped)] };
}

/**
 * KT28-14: vedené díly (Souosost, Drážka, Dráha), které se po odečtení motorů smějí ve vedení volně posouvat a nic je neomezuje –
 * vedení může vyjet z vidlice. Volné natočení (čep, šroub) polohu nemění a deska jen na Vzdálenosti má volný posuv běžně (poznámka
 * by byla u každé studie) – obojí ukáže `sestava volnosti`.
 */
export const looseComps = (doc: CadDoc, geo: GeoProvider): CompFreedom[] => {
  const guided = new Set((doc.mates ?? []).filter((m) => !m.suppressed && (m.type === "concentric" || m.type === "slot" || m.type === "path")).flatMap((m) => [m.a.compId, m.b.compId]));
  if (!guided.size) return [];
  return freedomOf(doc, geo, true).comps.filter((c) => guided.has(c.id) && !c.limits.length && c.moves.some((m) => m.kind !== "turn"));
};
/**
 * Volné posuvy platné v celé studii (LT28-19): v mrtvém bodě (rovná lomená vzpěra) je volnost jen v té jedné poloze a díl přitom
 * řídí motor – opravdu volný díl je volný i ve třetině a dvou třetinách studie.
 */
export function looseInStudy(doc: CadDoc, geoOf: (d: CadDoc) => GeoProvider, steps: readonly { place: Record<string, Placement> }[]): CompFreedom[] {
  let loose = looseComps(doc, geoOf(doc));
  for (const at of [1 / 3, 2 / 3]) {
    const place = steps[Math.round((steps.length - 1) * at)]?.place;
    if (!loose.length || !place) break;
    const moved: CadDoc = { ...doc, components: doc.components?.map((c) => (place[c.id] ? { ...c, placement: place[c.id] } : c)) };
    const still = new Set(looseComps(moved, geoOf(moved)).map((c) => c.id));
    loose = loose.filter((c) => still.has(c.id));
  }
  return loose;
}
/** „Vedení“ (posuv Z), … */
export const looseText = (list: CompFreedom[], max = 4): string =>
  list.slice(0, max).map((c) => `„${c.name}“ (${c.moves.filter((m) => m.kind !== "turn").map(moveText).join(", ")})`).join(", ") + (list.length > max ? tr(" a další {0}", list.length - max) : "");

const dirText = (d: Vec3) => `[${d.map((x) => Number(x.toFixed(3)).toString().replace(".", ",")).join("; ")}]`;
const moveText = (m: FreeMove): string => (m.kind === "mixed" ? tr("spřažený posuv s natočením (šroubový pohyb)") : m.kind === "shift" ? tr("posuv {0}", m.axis ?? dirText(m.dir)) : tr("natočení kolem {0}", m.axis ?? dirText(m.dir)));

/** řádky protokolu a panelu: souhrn, nedourčené komponenty, věta o mezích */
export function freedomLines(f: Freedom): string[] {
  const free = f.comps.filter((c) => c.dof > 0);
  const out = [
    f.dof === 0
      ? tr("Stupně volnosti: 0 – sestava je plně určená (pevných komponent {0}, držených vazbami {1})", f.fixed, f.comps.length)
      : tr("Stupně volnosti: {0} – volně se může hýbat {1} z {2} komponent", f.dof, free.length, f.comps.length + f.fixed),
  ];
  for (const c of free) out.push(tr(" „{0}“: {1} – {2}", c.name, c.dof, c.moves.map(moveText).join(", ")) + (c.limits.length ? tr(" · omezuje mez: {0}", c.limits.map((x) => `„${x}“`).join(", ")) : "") + (c.motors.length ? tr(" · pohání motor {0}", c.motors.join(", ")) : ""));
  if (f.held) out.push(tr("Kusů pole, které drží jejich vzor: {0}", f.held));
  if (f.skipped.length) out.push(tr("⚠ vazeb mimo rozbor (ztracená nebo chybějící plocha): {0} – volností může být méně", f.skipped.length));
  return out;
}
/** strojová část řádku */
export const freedomKv = (f: Freedom): string => `dof=${f.dof} free=${f.comps.filter((c) => c.dof > 0).length}/${f.comps.length + f.fixed}`;

/** rozbor pro CLI i panel: postaví díly, doplní geometrii vazeb; dokument se nemění */
export async function assemblyFreedom(d: CadDoc, env: AsmEnv): Promise<Freedom> {
  // články řetězu a řemenu drží dráha, ne vazby (w28pohyb/chain-follow.ts)
  const links = chainLinks(d);
  const held = patternHeld(d); // kusy pole drží vzor (w28klikani/pattern-follow.ts)
  const doc = await studyDoc(links.size || held.size ? { ...d, components: d.components!.filter((c) => !links.has(c.id) && !held.has(c.id)) } : d, env);
  return { ...freedomOf(doc, geoProvider(doc, env)), ...(held.size ? { held: held.size } : {}) };
}
