/** Popisky údajů ve 3D (BD28-05): co se u které plochy ukáže, kde popisek visí a jak se popisky rozestaví, aby se nepřekrývaly. */
import type { FaceLite } from "../agent";
import { tr } from "../i18n";
import type { CadDoc, Vec3 } from "../types";
import { factsLine } from "./legend";
import { tableOf } from "./sig";
import { factsOf, holeFaces, sameCylinder } from "./spec";
import { rowOf } from "./table";

export type TagGroup = "part" | "holes" | "seats";
export const TAG_GROUPS: TagGroup[] = ["part", "holes", "seats"];
export const tagGroupName = (g: TagGroup): string => (g === "part" ? tr("Celek") : g === "holes" ? tr("Díry") : tr("Dosedací plochy"));
/** víc popisků najednou se nedá číst a zdržovaly by otáčení */
export const TAGS_MAX = 40;

export type Tag = {
  id: string;
  group: TagGroup;
  faces: number[];
  lines: string[];
  color?: string;
  /** rovina: bod a normála; válec: osa, poloměr a konce (díra se popisuje u ústí, které je blíž pohledu) */
  at: { p: Vec3; n?: Vec3 } | { o: Vec3; d: Vec3; r: number; h: [number, number]; inner: boolean };
};
const num = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");
/** údaje na řádky do 30 znaků, dělí se jen mezi údaji */
export function wrapFacts(s: string, max = 30): string[] {
  const out: string[] = [];
  for (const x of s.split(" · ")) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length + x.length + 3 <= max) out[out.length - 1] = `${last} · ${x}`;
    else out.push(x);
  }
  return out;
}

export function tagsOf(doc: CadDoc, faces: readonly FaceLite[]): Tag[] {
  const { facts } = factsOf(doc, faces);
  const holes = holeFaces(doc, faces);
  const table = tableOf(doc);
  const byIndex = new Map(faces.map((f) => [f.index, f]));
  const seen = new Set<number>();
  const out: Tag[] = [];
  for (const [i, f] of [...facts].sort((a, b) => a[0] - b[0])) {
    if (seen.has(i)) continue;
    const face = byIndex.get(i);
    const text = factsLine(f);
    if (!face || !text) continue;
    // stejné díry jednoho prvku mají jeden popisek s počtem
    const h = holes.get(i);
    const l = [...new Set((h ? [...holes].filter(([k, x]) => x.id === h.id && factsLine(facts.get(k)) === text).map(([k]) => k) : [i]).flatMap((k) => sameCylinder(faces, k)))].filter((k) => facts.has(k));
    l.forEach((k) => seen.add(k));
    const n = new Set(l.map((k) => Math.min(...sameCylinder(faces, k)))).size;
    const c = face.cyl && !face.cyl.cone ? face.cyl : null;
    if (!c && !face.center) continue;
    const color = doc.mbd?.on ? rowOf(table, f)?.color : undefined;
    out.push({
      id: `t${i}`,
      group: c?.inner ? "holes" : f.seat ? "seats" : "part",
      faces: l,
      lines: wrapFacts(`${n > 1 ? `${n}× ` : ""}${c && !f.thread ? `Ø${num(2 * c.r)} ` : ""}${text}`),
      ...(color ? { color } : {}),
      at: c ? { o: c.o, d: c.d, r: c.r, h: c.h, inner: !!c.inner } : { p: face.center!, ...(face.normal ? { n: face.normal } : {}) },
    });
  }
  return out;
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (o: Vec3, d: Vec3, k: number): Vec3 => [o[0] + d[0] * k, o[1] + d[1] * k, o[2] + d[2] * k];
/** bod, na který popisek ukazuje při pohledu ze směru `dir` (od modelu ke kameře); `back` = plocha je odvrácená */
export function tagPoint(t: Tag, dir: Vec3): { p: Vec3; back: boolean } {
  const a = t.at;
  if ("p" in a) return { p: a.p, back: !!a.n && dot(a.n, dir) < -0.02 };
  const k = dot(a.d, dir);
  if (a.inner) return { p: along(a.o, a.d, k >= 0 ? Math.max(...a.h) : Math.min(...a.h)), back: false };
  const side: Vec3 = [dir[0] - k * a.d[0], dir[1] - k * a.d[1], dir[2] - k * a.d[2]];
  const len = Math.hypot(...side) || 1;
  return { p: along(along(a.o, a.d, (a.h[0] + a.h[1]) / 2), [side[0] / len, side[1] / len, side[2] / len], a.r), back: false };
}

export type Spot = { id: string; x: number; y: number; w: number; h: number };
export type Placed = Spot & { /** levý horní roh popisku */ lx: number; ly: number };
export type Rect = { x: number; y: number; w: number; h: number };
/** rozestaví popisky kolem svých bodů směrem od středu: nepřekrývají se, drží se v okně a mimo `taken` (kostka, okna); co se nevejde, vynechá */
export function placeTags(spots: readonly Spot[], box: { w: number; h: number }, taken: readonly Rect[] = [], gap = 4): Placed[] {
  if (!spots.length) return [];
  const cx = spots.reduce((s, a) => s + a.x, 0) / spots.length;
  const out: Placed[] = [];
  const free = (x: number, y: number, s: Spot) => !taken.some((o) => x < o.x + o.w && x + s.w > o.x && y < o.y + o.h && y + s.h > o.y) && x >= 2 && y >= 2 && x + s.w <= box.w - 2 && y + s.h <= box.h - 2 && !out.some((o) => x < o.lx + o.w + gap && x + s.w + gap > o.lx && y < o.ly + o.h + gap && y + s.h + gap > o.ly);
  for (const s of [...spots].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const right = s.x >= cx;
    let best: Placed | null = null;
    for (let k = 0; k < 28 && !best; k++) {
      const dy = -s.h - 14 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (s.h / 2 + gap);
      for (const r of [right, !right]) {
        const x = Math.min(Math.max(r ? s.x + 14 : s.x - 14 - s.w, 2), Math.max(2, box.w - s.w - 2));
        const y = s.y + dy;
        // popisek nesmí ležet na bodu, který popisuje
        const covers = s.x > x - 3 && s.x < x + s.w + 3 && s.y > y - 3 && s.y < y + s.h + 3;
        if (!covers && free(x, y, s)) {
          best = { ...s, lx: x, ly: y };
          break;
        }
      }
    }
    if (best) out.push(best);
  }
  return out;
}
