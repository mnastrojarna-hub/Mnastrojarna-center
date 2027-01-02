/**
 * ZV28-05: nejspíš příčina kolize z ploch, které se průniku dotýkají (čistá úvaha nad čísly, bez jádra). Všechno je
 * v souřadnicích dílu A; `hole` = díl, do kterého má hřídel / dřík / hlava vejít.
 */
import type { CadDoc, Vec3 } from "../types";
import type { ClashCause } from "./kolize-typ";
import { add, axisOffset, dot, extent, len, mul, parallel, type Cyl, type Sig } from "./kolize-plochy";

export type Side = { /** všechny plochy dílu */ all: Sig[]; /** plochy na povrchu průniku */ hit: Sig[]; volume: number; doc: CadDoc | null };
export type Drill = { side: "a" | "b"; r: number; depth: number; at: Vec3; dir: Vec3 };
export type Found = { cause: ClashCause; args: number[]; /** posun B vůči A, který osy srovná */ align?: Vec3; drill?: Drill; /** osa, podél které se vytahuje */ axis?: Vec3 };

const EPS = 1e-3;
const same = (a: number, b: number) => Math.abs(a - b) <= 1e-4 * Math.max(a, b);
const cyls = (l: Sig[]) => l.filter((s): s is Cyl => s.kind === "cylinder");

/** ozubené kolo s rovnoběžnými osami: modul v čele, zuby, korekce */
export function gearOf(doc: CadDoc | null): { m: number; z: number; x: number } | null {
  const f = doc?.features?.find((q) => q.type === "ext" && !q.suppressed && /^gear\.(spur|helical|herringbone)/.test((q as { ext?: string }).ext ?? "")) as { data?: Record<string, unknown> } | undefined;
  const n = (k: string) => Number(f?.data?.[k]);
  const beta = n("beta") || 0;
  return f && n("m") > 0 && n("z") > 0 ? { m: n("m") / Math.cos((beta * Math.PI) / 180), z: n("z"), x: n("x") || 0 } : null;
}

/**
 * O kolik kolo `side` pootočit kolem jeho osy, aby zub přišel do mezery protikusu (záběr na spojnici os). Fáze zubu na spojnici
 * se u obou kol musí doplnit na půl rozteče; stejný začátek profilu (zub i mezera v nule) se vyruší. [rad]
 */
export function meshTurn(m: number[], za: number, zb: number, side: "a" | "b"): number {
  const at = Math.atan2(m[10], m[9]);
  const [ta, tb] = [(2 * Math.PI) / za, (2 * Math.PI) / zb];
  const pa = at / ta;
  const pb = (at + Math.PI - Math.atan2(m[3], m[0])) / tb;
  const miss = pa + pb - 0.5;
  return (miss - Math.round(miss)) * (side === "a" ? ta : tb);
}

/** hřídel, hlava nebo dřík dílu `t` proti dírám dílu `h` */
function round(h: Side, t: Side, side: "a" | "b", pts: Float64Array, volume: number): Found | null {
  // závitové díry už mají v tělese jmenovitý průměr (kolize-op.ts), dřík v nich nepřekáží
  const bores = cyls(h.all).filter((c) => c.bore);
  const shafts = cyls(t.hit).filter((c) => !c.bore).sort((a, b) => b.r - a.r);
  const found: (Found & { rank: number })[] = [];
  for (const s of shafts) {
    const [lo, hi] = extent(pts, s.dir);
    const on = (v: number) => add(s.o, s.dir, v - dot(s.o, s.dir));
    const near = bores.filter((b) => parallel(b.dir, s.dir)).map((b) => ({ b, off: axisOffset(s, b) })).sort((p, q) => len(p.off) - len(q.off));
    const co = near.filter((q) => len(q.off) < 0.05).map((q) => q.b);
    // vrtá se ze strany, kde průnik končí na povrchu dílu s dírou
    const open = h.hit.find((f) => f.kind === "plane" && parallel(f.dir, s.dir) && Math.abs(f.off * dot(f.dir, s.dir) - hi) < 0.01 && dot(f.dir, s.dir) > 0);
    const drill = (fromHi: boolean): Drill => ({ side, r: s.r, depth: hi - lo, at: on(fromHi ? hi : lo), dir: fromHi ? mul(s.dir, -1) : s.dir });
    if (co.length) {
      const fit = co.find((b) => b.r >= s.r - EPS);
      const wide = Math.max(...co.map((b) => b.r));
      if (fit) {
        const mid = (dot(fit.box[0], s.dir) + dot(fit.box[1], s.dir)) / 2;
        found.push({ rank: 3, cause: "bottom", args: [hi - lo, 2 * s.r], axis: s.dir, drill: drill(mid > (lo + hi) / 2) });
      } else if (cyls(t.all).some((c) => !c.bore && c.r < s.r - EPS && c.r <= wide + EPS && parallel(c.dir, s.dir) && len(axisOffset(s, c)) < 0.05)) found.push({ rank: 2, cause: "head", args: [2 * s.r, hi - lo], axis: s.dir, drill: drill(!!open) });
      else found.push({ rank: 1, cause: "oversize", args: [2 * s.r, 2 * wide], axis: s.dir, drill: drill(!!open) });
      continue;
    }
    const miss = near.find((q) => q.b.r >= s.r - EPS && len(q.off) < s.r + q.b.r);
    if (miss) found.push({ rank: 0, cause: "offaxis", args: [len(miss.off)], align: miss.off, axis: s.dir });
    // plný válec v plném materiálu, který z dílu aspoň na jedné straně vychází = díra tu chybí
    else if (Math.abs(volume / (Math.PI * s.r ** 2 * (hi - lo)) - 1) < 0.02 && h.hit.some((f) => f.kind === "plane" && parallel(f.dir, s.dir))) found.push({ rank: 4, cause: "nohole", args: [2 * s.r, hi - lo], axis: s.dir, drill: drill(!!open) });
  }
  return found.sort((a, b) => a.rank - b.rank)[0] ?? null;
}

/** nejspíš příčina; `m` = poloha B v souřadnicích A, `turn` = odchylka od pravých úhlů [°] */
export function findCause(a: Side, b: Side, m: number[], pts: Float64Array, volume: number, turn: number): Found {
  if (same(volume, a.volume) && same(volume, b.volume)) return { cause: "duplicate", args: [] };
  const ga = gearOf(a.doc);
  const gb = gearOf(b.doc);
  if (ga && gb && same(ga.m, gb.m) && Math.abs(m[8]) > 1 - 1e-6) {
    const now = Math.hypot(m[9], m[10]);
    const want = (ga.m * (ga.z + gb.z)) / 2 + ga.m * (ga.x + gb.x);
    if (now > EPS && now < want - EPS) return { cause: "gear", args: [now, want], align: [(m[9] / now) * (want - now), (m[10] / now) * (want - now), 0] };
  }
  const r = [round(a, b, "a", pts, volume), round(b, a, "b", pts, volume)].filter((q): q is Found & { rank: number } => !!q).sort((p, q) => p.rank - q.rank)[0];
  if (r) return r;
  if (turn > 0.02 && turn < 12) return { cause: "turned", args: [turn] };
  if (same(volume, Math.min(a.volume, b.volume))) return { cause: "inside", args: [] };
  return { cause: "pushed", args: [] };
}
