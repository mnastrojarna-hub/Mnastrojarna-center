/**
 * Vlna 28, MO28-08 – výpočet pevnosti v jádře (worker / vlákno CLI): stavba dílu, dvě sítě po sobě (hrubší a jemnější, aby
 * bylo vidět, jestli se špička napětí ještě mění), statika, vlastní kmity.
 */
import { span, tick, withWork, type Stage } from "./progress";
import { clip, inPart, type Box } from "./face-part";
import { probeAt, type Probe } from "./probe";
import { buildDoc } from "../build";
import type { CadDoc } from "../types";
import { cutSector } from "./sector-cut";
import { MAP_LIMIT, wholeMap } from "./whole-map";
import { cutNormals, nameFaces, pickCount, symmetricFaces, symmetryOf, type Sector } from "./sector";
import { solveFree, solveSector } from "./rotor";
import { MeshError, tetMesh, type Surface, type TetMesh, type V3 } from "./mesh";
import { solveModes } from "./modes";
import { solveStatic, SolveError, type Loads, type Mat, type Result, type Support } from "./solve";

/** proč výpočet nevyšel: díl není držený · plocha není v síti · příliš tenký/velký na síť · bez tělesa · síť neodpovídá dílu · otáčky mimo těžiště */
export type StrengthWhy = "loose" | "face" | "size" | "coarse" | "empty" | "volume" | "modes" | "unbalanced" | "blades" | "slow" | "mesh";
export type StrengthReq = { mat: Mat; supports: Support[]; loads: Loads | null; modes?: number; size?: number; /** místa, kde se má napětí vypsat */ probes?: V3[] };
export type Spot = { v: number; p: V3; /** nejbližší plocha (index), −1 = uvnitř */ face: number };
export type StrengthRun = { h: number; nodes: number; cells: number; max: number; /** největší napětí mimo okolí vetknutí */ clear?: number; error: number };
export type StrengthOut = {
  why?: StrengthWhy;
  /** síť, na které to skončilo: velikost prvku a o kolik se její objem liší od dílu (0,05 = 5 %) */
  bad?: { h: number; gap: number };
  runs: StrengthRun[];
  /** kg */
  mass: number;
  volume: number;
  /** počítal se jen výsek 1/`parts` souměrného rotujícího dílu; napětí a posunutí platí pro celý díl */
  parts?: number;
  /** charakteristická tloušťka 2V/A mm */
  thick: number;
  stat?: {
    vm: Spot;
    /** největší napětí mimo prvky u vetknutých ploch (null = díl nemá vetknutou plochu nebo je vše u ní) */
    clear: Spot | null;
    /** rozhodující špička leží u hrany, kterou síť srazila (nepatří žádné ploše) */
    chip?: true;
    /** největší hlavní napětí (tah) */
    s1: Spot;
    /** je v místě největšího napětí převážně tah */
    tension: boolean;
    u: Spot;
    /** rotující díl: největší zvětšení poloměru (bez naklopení a posunu podél osy) */
    grow?: Spot;
    reaction: V3;
    probes?: Probe[];
  };
  modes?: { f: number[]; free: boolean };
  /** povrch pro barevnou mapu: souřadnice, trojúhelníky, napětí a posunutí v uzlech */
  map?: { x: Float32Array; t: Uint32Array; vm: Float32Array; u: Float32Array; /** [začátek, počet, plocha] po trojicích – trojúhelníky jsou seřazené podle ploch dílu (výběr plochy v obarveném modelu) */ g: Int32Array };
  ms: number;
};

/** uzlů v první a nejvýš v poslední síti */
const FIRST = 11_000;
const LAST = 90_000;

export function surfaceOf(mesh: { vertices: ArrayLike<number>; triangles: ArrayLike<number>; faceGroups: ArrayLike<number> }): Surface & { volume: number; area: number } {
  const f = new Int32Array(mesh.triangles.length / 3).fill(-1);
  for (let i = 0; i < mesh.faceGroups.length; i += 3) for (let k = mesh.faceGroups[i] / 3; k < (mesh.faceGroups[i] + mesh.faceGroups[i + 1]) / 3; k++) f[k] = mesh.faceGroups[i + 2];
  let [volume, area] = [0, 0];
  const v = mesh.vertices;
  for (let i = 0; i < mesh.triangles.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * mesh.triangles[i + k]).map((o) => [v[o], v[o + 1], v[o + 2]]);
    const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    area += Math.hypot(...n) / 2;
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6;
  }
  return { v, t: mesh.triangles, f, volume: Math.abs(volume), area };
}

/** největší hlavní napětí */
export function principal(s: ArrayLike<number>, o: number): number {
  const [a, b, c, d, e, f] = [s[o], s[o + 1], s[o + 2], s[o + 3], s[o + 4], s[o + 5]];
  const m = (a + b + c) / 3;
  const p = Math.sqrt(((a - m) ** 2 + (b - m) ** 2 + (c - m) ** 2 + 2 * (d * d + e * e + f * f)) / 6);
  if (!(p > 1e-12)) return m;
  const [A, B, C, D, E, F] = [a - m, b - m, c - m, d, e, f].map((q) => q / p);
  const det = A * (B * C - E * E) - D * (D * C - E * F) + F * (D * E - B * F);
  return m + 2 * p * Math.cos(Math.acos(Math.max(-1, Math.min(1, det / 2))) / 3);
}

export function statOf(m: TetMesh, req: Pick<StrengthReq, "supports" | "loads" | "probes">, r: Result): NonNullable<StrengthOut["stat"]> {
  const n = m.x.length / 3;
  // plocha, na které uzel leží
  const face = new Int32Array(n).fill(-1);
  for (let i = 0; i < m.bf.length; i++) for (let k = 0; k < 6; k++) if (m.bf[i] >= 0) face[m.bt[6 * i + k]] = m.bf[i];
  const spot = (val: (i: number) => number, skip?: Uint8Array): Spot | null => {
    let [v, at] = [-Infinity, -1];
    for (let i = 0; i < n; i++) {
      if (skip?.[i]) continue;
      const x = val(i);
      if (x > v) [v, at] = [x, i];
    }
    return at < 0 ? null : { v, p: [m.x[3 * at], m.x[3 * at + 1], m.x[3 * at + 2]], face: face[at] };
  };
  // prvky, které se dotýkají vetknuté plochy, a jejich sousedé
  const fixed = req.supports.filter((s) => !s.slide).map((s) => ({ F: new Set(s.faces), box: s.box }));
  const near = new Uint8Array(n);
  let any = false;
  for (let i = 0; i < m.bf.length; i++) if (fixed.some((s) => s.F.has(m.bf[i]) && inPart(m, i, s.box))) for (let k = 0; k < 6; k++) any = !!(near[m.bt[6 * i + k]] = 1);
  if (any)
    for (let ring = 0; ring < 2; ring++) {
      const was = near.slice();
      for (let e = 0; e < m.el.length; e += 10) if (Array.from({ length: 10 }, (_, k) => was[m.el[e + k]]).some(Boolean)) for (let k = 0; k < 10; k++) near[m.el[e + k]] = 1;
    }
  const at = r.vmMax.at;
  const clear = any ? spot((i) => r.vm[i], near) : null;
  const peak = (clear ?? spot((i) => r.vm[i]))!.p;
  const chip = m.bf.some((f, i) => f < 0 && [0, 1, 2].some((k) => Math.hypot(...peak.map((v, j) => m.x[3 * m.bt[6 * i + k] + j] - v)) < m.h));
  const spin = req.loads?.spin;
  const len = spin ? Math.hypot(...spin.d) : 1;
  /** posunutí uzlu ve směru od osy otáčení */
  const radial = (i: number): number => {
    const q = [0, 1, 2].map((k) => m.x[3 * i + k] - spin!.p[k]);
    const a = [0, 1, 2].reduce((v, k) => v + q[k] * spin!.d[k], 0) / (len * len);
    const e = q.map((v, k) => v - a * spin!.d[k]);
    return [0, 1, 2].reduce((v, k) => v + e[k] * r.u[3 * i + k], 0) / (Math.hypot(...e) || 1);
  };
  return {
    vm: spot((i) => r.vm[i])!,
    clear,
    ...(chip ? { chip: true as const } : {}),
    s1: spot((i) => principal(r.s, 6 * i))!,
    tension: r.s[6 * at] + r.s[6 * at + 1] + r.s[6 * at + 2] >= 0,
    u: spot((i) => Math.hypot(r.u[3 * i], r.u[3 * i + 1], r.u[3 * i + 2]))!,
    ...(spin ? { grow: spot(radial)! } : {}),
    reaction: r.reaction,
    ...(req.probes ? { probes: req.probes.map((p) => probeAt(m, r.s, p)) } : {}),
  };
}

/** povrch sítě s hodnotami; šestiuzlový trojúhelník jako čtyři malé, `coarse` = jako jeden; `skip` = plochy, které se nekreslí */
export function mapOf(m: TetMesh, vm: ArrayLike<number>, u: ArrayLike<number>, skip: readonly number[] = [], coarse = false): NonNullable<StrengthOut["map"]> {
  const id = new Int32Array(m.x.length / 3).fill(-1);
  const list: number[] = [];
  const at = (p: number) => (id[p] < 0 ? (id[p] = list.push(p) - 1) : id[p]);
  const t: number[] = [];
  // trojúhelník přes hranu nemá jednu plochu – patří k ploše souseda
  const own = new Map<number, number>();
  for (let i = 0; i < m.bf.length; i++) if (m.bf[i] >= 0 && !skip.includes(m.bf[i])) for (let k = 0; k < 6; k++) own.set(m.bt[6 * i + k], m.bf[i]);
  const faceAt = (i: number) => (m.bf[i] >= 0 ? m.bf[i] : ([0, 1, 2].map((k) => own.get(m.bt[6 * i + k])).find((q) => q !== undefined) ?? 0));
  const order = Array.from(m.bf, (_, i) => [faceAt(i), i]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const g: number[] = [];
  const step = coarse ? 3 : 12;
  for (const [face, n] of order) {
    if (skip.includes(face)) continue;
    if (g[g.length - 1] === face && g.length) g[g.length - 2] += step;
    else g.push(t.length, step, face);
    const i = 6 * n;
    if (coarse) {
      t.push(at(m.bt[i]), at(m.bt[i + 1]), at(m.bt[i + 2]));
      continue;
    }
    const [a, b, c, d, e, f] = [0, 1, 2, 3, 4, 5].map((k) => at(m.bt[i + k]));
    t.push(a, d, f, d, b, e, f, e, c, d, e, f);
  }
  return { x: Float32Array.from(list.flatMap((p) => [m.x[3 * p], m.x[3 * p + 1], m.x[3 * p + 2]])), t: Uint32Array.from(t), g: Int32Array.from(g), vm: Float32Array.from(list, (p) => vm[p]), u: Float32Array.from(list.flatMap((p) => [u[3 * p], u[3 * p + 1], u[3 * p + 2]])) };
}

/**
 * Síť výseku: u hrany v rovině souměrnosti nesmí chybět roh (trojúhelník sítě, který nepatří žádné ploše) – v plném dílu tam materiál
 * pokračuje a vynechaný roh dělá falešný vrub (špička o 40 % větší). Zkusí se pár blízkých velikostí prvku, vezme se nejčistší síť.
 */
function cleanMesh(s: Surface, h: number, planes: readonly V3[], p: V3): TetMesh {
  let best: TetMesh | null = null;
  let least = Infinity;
  for (const k of [1, 0.96, 0.92, 0.88, 0.84, 0.8, 1.04, 0.76, 0.72, 0.68]) {
    const m = tetMesh(s, h * k);
    const on = (i: number) => planes.some((n) => Math.abs((m.x[3 * i] - p[0]) * n[0] + (m.x[3 * i + 1] - p[1]) * n[1] + (m.x[3 * i + 2] - p[2]) * n[2]) < 1e-3 * h);
    const lost = m.bf.reduce((n, f, i) => n + (f < 0 && [0, 1, 2].some((q) => on(m.bt[6 * i + q])) ? 1 : 0), 0);
    if (lost < least) [best, least] = [m, lost];
    if (!lost) break;
  }
  return best!;
}

/** výsek souměrného dílu: čísla rovin řezu, kolikrát je výsek v dílu, povrch bez řezů */
type SectorJob = { sym: Sector; cuts: number[]; normals: V3[]; parts: number; h?: number; area: number };

/** těžiště zadaných ploch tělesa (nebo jejich části) z trojúhelníků povrchu */
function centreOf(s: Surface, faces: readonly number[], box?: Box): V3 {
  const F = new Set(faces);
  const c: V3 = [0, 0, 0];
  let all = 0;
  for (let i = 0; i < s.f.length; i++) {
    if (!F.has(s.f[i])) continue;
    const P = clip([0, 1, 2].map((k) => [0, 1, 2].map((j) => s.v[3 * s.t[3 * i + k] + j])), box);
    for (let q = 2; q < P.length; q++) {
    const [a, b, d] = [P[0], P[q - 1], P[q]];
    const [u, v] = [b, d].map((q) => q.map((z, j) => z - a[j]));
    const A = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
    all += A;
    for (let j = 0; j < 3; j++) c[j] += (A * (a[j] + b[j] + d[j])) / 3;
    }
  }
  return c.map((v) => v / (all || 1)) as V3;
}

export type Step = (part: number, stage: Stage) => void;

/** výpočet nad povrchem dílu (bez jádra – testy) */
export function strengthOf(s: Surface & { volume: number; area: number }, req: StrengthReq, step?: Step, sector?: SectorJob): StrengthOut {
  return withWork(step, () => strengthRun(s, req, sector));
}

function strengthRun(s: Surface & { volume: number; area: number }, req: StrengthReq, sector?: SectorJob): StrengthOut {
  const t0 = Date.now();
  const thick = (2 * s.volume) / (sector ? sector.area : s.area);
  const parts = sector?.parts ?? 1;
  const out: StrengthOut = { runs: [], mass: s.volume * parts * req.mat.rho * 1e-9, volume: s.volume * parts, thick, ms: 0, ...(sector ? { parts } : {}) };
  const end = (why?: StrengthWhy): StrengthOut => ({ ...out, ...(why ? { why } : {}), ms: Date.now() - t0 });
  const most = req.modes ? 0.8 : 1;
  /** druhá síť má asi 2,7× víc uzlů, proto čtyři pětiny času */
  const share = (k: number) => (req.size || !req.loads ? span(0, most) : span(k ? 0.2 * most : 0, k ? most : 0.2 * most));
  const first = req.size ?? sector?.h ?? Math.min(Math.cbrt((16 * s.volume) / FIRST), 0.9 * thick);
  let m: TetMesh | null = null;
  // tah lopatek je zadaný pro celý díl
  const own = req.loads?.pull && sector ? { ...req.loads, pull: req.loads.pull.map((q) => ({ ...q, f: q.f / parts })) } : req.loads;
  const loads = own?.force ? { ...own, force: own.force.map((q) => ({ ...q, at: centreOf(s, q.faces, q.box) })) } : own;
  /** jemnější síť se nevejde: pro srovnání se spočítá hrubší, výsledek zůstává z jemnější (runs jde vždy od hrubé k jemné) */
  const coarser = (part: SectorJob) => {
    const h = 1.4 * out.runs[0].h;
    try {
      const c = cleanMesh(s, h, part.normals, loads!.spin!.p);
      if (Math.abs(c.volume / s.volume - 1) > 0.03) return;
      const r = solveSector(c, req.mat, req.supports, loads!, part.normals, loads!.spin!.d, parts);
      const clear = statOf(c, req, r).clear;
      out.runs.unshift({ h, nodes: c.x.length / 3, cells: c.el.length / 10, max: r.vmMax.v, error: r.error, ...(clear ? { clear: clear.v } : {}) });
    } catch (e) {
      // hrubá síť na výsek nestačí: srovnání není, výsledek jemné platí
      if (!(e instanceof SolveError || e instanceof MeshError)) throw e;
    }
  };
  try {
    for (let k = 0; k < (req.size || !req.loads ? 1 : 2); k++) {
      let h = k ? out.runs[0].h / 1.4 : first;
      const guess = (16 * s.volume) / h ** 3;
      // výsek má skutečných uzlů víc, než říká objem (tenký klín); druhá síť jen když zůstane v mezi
      if (sector && k && out.runs[0].nodes * 2.2 > LAST) {
        share(k);
        coarser(sector);
        break;
      }
      if (guess > (req.size ? 2 : 1) * LAST) {
        if (k) break;
        return end("size");
      }
      share(k);
      let next = sector ? cleanMesh(s, h, sector.normals, req.loads!.spin!.p) : tetMesh(s, h);
      // síť musí mít stejný objem jako díl – jinak některou stěnu nebo díru vynechala
      const gap = () => next.volume / s.volume - 1;
      // velikost prvku volí program: tenké místo nebo díru, které první síť vynechala, zkusí chytit jemnější (LT28-19, válec s vidlicí)
      for (let n = 0; !req.size && !sector && !k && Math.abs(gap()) > 0.03 && n < 4 && (16 * s.volume) / (h / 1.25) ** 3 < LAST; n++) {
        h /= 1.25;
        next = tetMesh(s, h);
      }
      if (Math.abs(gap()) > 0.03) {
        if (k) break;
        out.bad = { h, gap: gap() };
        return end("volume");
      }
      m = next;
      const run: StrengthRun = { h, nodes: m.x.length / 3, cells: m.el.length / 10, max: 0, error: 0 };
      if (loads) {
        const r = sector
          ? solveSector(m, req.mat, req.supports, loads, sector.normals, loads.spin!.d, parts)
          : loads.spin && !req.supports.length
            ? solveFree(m, req.mat, loads)
            : solveStatic(m, req.mat, req.supports, loads);
        out.stat = statOf(m, req, r);
        // rovina řezu výseku je uvnitř dílu, žádná plocha to není
        if (sector) for (const q of [out.stat.vm, out.stat.s1, out.stat.u, ...(out.stat.grow ? [out.stat.grow] : []), ...(out.stat.clear ? [out.stat.clear] : [])]) if (sector.cuts.includes(q.face)) q.face = -1;
        if (sector) {
          const seen = m.bf.reduce((n, f) => n + (sector.cuts.includes(f) ? 0 : 1), 0);
          out.map = wholeMap(mapOf(m, r.vm, r.u, sector.cuts, 4 * seen * parts > MAP_LIMIT), sector.sym, parts / 2, loads.spin!.p, loads.spin!.d);
        } else out.map = mapOf(m, r.vm, r.u);
        Object.assign(run, { max: r.vmMax.v, error: r.error, ...(out.stat.clear ? { clear: out.stat.clear.v } : {}) });
      }
      out.runs.push(run);
    }
    if (req.modes && m) {
      span(0.8, 1);
      tick("modes", 0);
      const q = solveModes(m, req.mat, req.supports, req.modes);
      out.modes = { f: q.modes.map((x) => x.f), free: q.free };
      if (!out.map && q.modes[0]) {
        const u = q.modes[0].u;
        out.map = mapOf(m, Float64Array.from({ length: m.x.length / 3 }, (_, i) => Math.hypot(u[3 * i], u[3 * i + 1], u[3 * i + 2])), u);
      }
    }
  } catch (e) {
    if (e instanceof SolveError || e instanceof MeshError) {
      // jemná síť se nedopočítala, hrubší ano: platí hrubší (srovnání sítí pak chybí)
      if (e.message === "slow" && out.stat) return end();
      return end(e.message as StrengthWhy);
    }
    throw e;
  }
  return end();
}

export async function strengthOfDoc(doc: CadDoc, req: StrengthReq, step?: Step): Promise<StrengthOut> {
  const res = await buildDoc(doc);
  if (!res.body || !res.mesh?.triangles.length) return { why: "empty", runs: [], mass: 0, volume: 0, thick: 0, ms: 0 };
  const whole = surfaceOf(res.mesh);
  if (req.loads?.pull?.length) {
    const pull = everySlot(whole, req.loads);
    if (!pull) return { why: "blades", runs: [], mass: 0, volume: 0, thick: 0, ms: 0 };
    req = { ...req, loads: { ...req.loads, pull } };
  }
  const part = sectorOf(res.body, whole, req);
  if (part) {
    const r = strengthOf(part.s, req, step, part.job);
    if (!r.why) return r;
  }
  return strengthOf(whole, req, step);
}

/** plochy jedné drážky → všechny stejné drážky kolem osy; null = počet lopatek nesedí s počtem drážek */
function everySlot(s: ReturnType<typeof surfaceOf>, l: Loads): Loads["pull"] | null {
  const sym = l.spin ? symmetryOf(s, l.spin.p, l.spin.d) : null;
  if (!sym) return l.pull;
  const out = l.pull!.map((q) => {
    const g = new Set(q.faces.map((f) => sym.group[f]).filter((k) => k >= 0));
    const size = Array.from(g, (k) => sym.group.reduce((n, v) => n + (v === k ? 1 : 0), 0));
    if (q.count && size.some((n) => n % q.count!)) return null;
    return { ...q, faces: [...q.faces.filter((f) => sym.group[f] < 0), ...Array.from(sym.group, (k, f) => (g.has(k) ? f : -1)).filter((f) => f >= 0)] };
  });
  return out.some((q) => !q) ? null : (out as NonNullable<Loads["pull"]>);
}

/** MO28-06: rotující díl souměrný kolem osy → půlka jedné rozteče; null = počítá se celý díl */
function sectorOf(body: NonNullable<Awaited<ReturnType<typeof buildDoc>>["body"]>, whole: ReturnType<typeof surfaceOf>, req: StrengthReq): { s: ReturnType<typeof surfaceOf>; job: SectorJob } | null {
  const l = req.loads;
  if (!l?.spin || [...req.supports, ...(l.pressure ?? [])].some((q) => q.box) || req.modes || req.probes || l.accel || l.force?.length || l.moment?.length || l.temp || l.skin) return null;
  const { p, d } = l.spin;
  const sym = symmetryOf(whole, p, d);
  if (!sym || ![...req.supports, ...(l.pressure ?? []), ...(l.pull ?? [])].every((q) => symmetricFaces(sym, q.faces))) return null;
  const thick = (2 * whole.volume) / whole.area;
  const pick = pickCount(sym, whole.volume, (k) => req.size ?? Math.min(Math.cbrt((8 * whole.volume) / k / (l.pull?.length ? 2 * FIRST : FIRST)), 0.9 * thick));
  if (!pick) return null;
  const { n } = pick;
  const mesh = cutSector(body, sym, n, p, d);
  if (!mesh) return null;
  const s = surfaceOf(mesh);
  // výsek musí být přesně díl celku – jinak souměrnost neplatí
  if (Math.abs((2 * n * s.volume) / whole.volume - 1) > 0.004) return null;
  const cuts = Math.max(...Array.from(new Set(Array.from(whole.f)))) + 1;
  nameFaces(s, whole, sym, n, p, d, cuts);
  return { s, job: { sym, cuts: [cuts, cuts + 1], normals: cutNormals(sym, n), parts: 2 * n, h: pick.h, area: whole.area / (2 * n) } };
}
