/** ZV28-05: vstup operace jádra `clashAdvice` – připraví tělesa dvojice, projde okolí posunutého dílu a hlídá čas. */
import * as r from "replicad";
import { flattenAssembly, type FlatComponent } from "../assembly";
import { pairIntersection } from "../asm-clash";
import { partEntry, relOf, rtOf, worldBox } from "../asm-kernel";
import { boolOp, volumeOf } from "../clash-detail";
import { tappedFeatures, type ClashPair } from "../clash-class";
import { fastBounds } from "../fastbox";
import type { CadDoc, Vec3 } from "../types";
import { advise, Pairing, type Leaf } from "./kolize-jadro";
import { add, dot, extent, overlap, sigsOf, type Cyl, type Shape } from "./kolize-plochy";
import type { ClashAdvice } from "./kolize-typ";

const key = (p: readonly string[]) => p.join("/");
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
/** okolí se u obří sestavy neprochází (kontrola kolizí ho po opravě projde celé) */
const MAX_NEAR = 800;

/** díl s dírami se závitem na jmenovitý průměr: dřík v závitu není chyba a v radě by jen překážel */
function openThreads(l: FlatComponent, body: Shape): Shape | null {
  const taps = l.comp.source.kind === "part" ? tappedFeatures(l.comp.source.doc).flatMap((t) => (t.D ? [t.D] : [])) : [];
  if (!taps.length) return null;
  let out: Shape | null = null;
  const bores = sigsOf(body, l.key).filter((s): s is Cyl => s.kind === "cylinder" && s.bore);
  for (const b of bores.slice(0, 200)) {
    const D = taps.find((d) => 2 * b.r < d && 2 * b.r > 0.74 * d);
    if (!D) continue;
    const c = Float64Array.from(Array.from({ length: 8 }, (_, k) => [b.box[k & 1][0], b.box[(k >> 1) & 1][1], b.box[k >> 2][2]]).flat());
    const [lo, hi] = extent(c, b.dir);
    const h = b.r * Math.sqrt(Math.max(0, 1 - Math.max(...b.dir.map(Math.abs)) ** 2)) * 2; // šikmá osa: obálka přečnívá
    const tool = r.makeCylinder(D / 2, hi - lo - 2 * h, add(b.o, b.dir, lo + h - dot(b.o, b.dir)) as never, b.dir as never) as Shape;
    const next = boolOp("cut", out ?? body, tool);
    tool.delete();
    if (!next) continue;
    out?.delete();
    out = next;
  }
  return out;
}

/**
 * Rady ke dvojicím `pairs`; `known` = všechny dvojice, které se protínají už teď (šroub v závitu…), aby je kontrola okolí
 * nehlásila jako nový náraz. Po `ms` se další dvojice nepočítají (výsledek je kratší než vstup) – volající to řekne.
 */
export async function clashAdvice(doc: CadDoc, pairs: readonly ClashPair[], known: readonly ClashPair[], ms = 15_000, onProgress?: (done: number, total: number) => void): Promise<ClashAdvice[]> {
  const until = Date.now() + ms;
  const leaves = flattenAssembly(doc);
  const byPath = new Map(leaves.map((f) => [key(f.path), f]));
  const now = new Set(known.map((p) => pairKey(key(p.aPath ?? [p.a]), key(p.bPath ?? [p.b]))));
  const held = new Map<string, Shape | null>();
  const bodyOf = async (f: FlatComponent): Promise<Shape | null> => {
    if (!held.has(f.key)) {
      const e = await partEntry(f.key, f.comp.source);
      held.set(f.key, e.body ? (e.body.clone() as Shape) : null);
    }
    return held.get(f.key)!;
  };
  const boxes = new Map<string, [Vec3, Vec3]>();
  const ownBox = async (f: FlatComponent) => {
    let b = boxes.get(f.key);
    const s = b ? null : await bodyOf(f);
    if (s) boxes.set(f.key, (b = fastBounds(s)));
    return b ?? null;
  };
  /** do čeho komponenta `comp` narazí po posunu o `by` */
  const others = async (comp: string[], by: Vec3): Promise<string[][]> => {
    if (leaves.length > MAX_NEAR) return [];
    const mine = leaves.filter((f) => !f.hidden && comp.every((id, i) => f.path[i] === id));
    const rest = leaves.filter((f) => !f.hidden && !mine.includes(f));
    const hits: string[][] = [];
    for (const f of mine) {
      const own = await ownBox(f);
      if (!own) continue;
      const at = { ...f.placement, position: add(f.placement.position, by) };
      const box = worldBox(own, rtOf(at));
      for (const g of rest) {
        if (now.has(pairKey(key(f.path), key(g.path))) || hits.some((h) => key(h) === key(g.path))) continue;
        const gb = await ownBox(g);
        if (!gb || !overlap(box, worldBox(gb, rtOf(g.placement)), -1e-3)) continue;
        const x = pairIntersection((await bodyOf(f))!, (await bodyOf(g))!, relOf(rtOf(at), rtOf(g.placement)).m);
        if (x && volumeOf(x) > 1e-3) hits.push(g.path);
        x?.delete();
        if (hits.length > 3) return hits;
      }
    }
    return hits;
  };
  const out: ClashAdvice[] = [];
  const opened = new Map<string, Shape | null>();
  const ready = async (f: FlatComponent): Promise<Leaf | null> => {
    const body = await bodyOf(f);
    if (!body) return null;
    if (!opened.has(f.key)) opened.set(f.key, openThreads(f, body));
    const o = opened.get(f.key);
    return { f: o ? { ...f, key: `${f.key}|závity` } : f, body: o ?? body, ...(o ? { orig: sigsOf(body, f.key) } : {}) };
  };
  try {
    for (const [i, p] of pairs.entries()) {
      if (Date.now() > until) break;
      onProgress?.(i, pairs.length);
      const fa = byPath.get(key(p.aPath ?? [p.a]));
      const fb = byPath.get(key(p.bPath ?? [p.b]));
      const A = fa && (await ready(fa));
      const B = fb && (await ready(fb));
      if (!A || !B) continue;
      const a = await advise(new Pairing(doc, A, B, volumeOf(A.body), volumeOf(B.body), others), until);
      if (a) out.push({ aPath: A.f.path, bPath: B.f.path, ...a });
    }
  } finally {
    for (const s of [...held.values(), ...opened.values()]) s?.delete();
  }
  return out;
}
