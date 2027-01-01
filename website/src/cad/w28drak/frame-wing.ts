/**
 * LT28-15 – kostra křídla po kusech: každé žebro je samostatný díl a mezi žebry leží podélníky horního i dolního potahu.
 * Stěna zadaná u křídla zastupuje potah i s podélníky, proto se o jejich hmotnost ztenčí.
 */
import { tr } from "../i18n";
import { cutAt, FIT, spanOf, stations, type Box, type Craft, type Cut, type Surf, type V2 } from "./craft";
import { ribPts, rootOf, sparCos, sparPts, sparsOf, under } from "./box";
import { Pen, Rack, Shop, type Unit } from "./frame";
import { drill, type Hole } from "./outfit";
import { pieces, rootReach } from "./solids";

export type WingFrame = { surf: Surf; side: Record<1 | -1, Unit>; /** objem podélníků jedné strany [mm³] */ vol: number; /** objem žeber a nosníků */ bones: number };
const areaOf = (p: V2[]): number => Math.abs(p.reduce((v, a, i) => { const b = p[(i + 1) % p.length]; return v + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);

/** kde kostra začíná: u křídla vně trupu, u ocasních ploch nad dosednutím na trup */
export const startOf = (c: Craft, f: Surf): number => (f.kind === "wing" ? rootOf(c, f) : rootReach(c, f) * spanOf(f) + f.skin);
/** rovina řezu plochy a bod profilu v ní: křídlo a vodorovná plocha svisle podél letadla, svislá plocha vodorovně */
export const planeOf = (f: Surf, q: Cut, m: 1 | -1) => (f.kind === "vtail" ? { kind: "base" as const, name: "XY" as const, offset: q.le[2] } : { kind: "base" as const, name: "XZ" as const, offset: -m * q.le[1] });
export const inPlane = (f: Surf, q: Cut, [u, v]: V2): V2 => [q.le[0] + u, q.le[f.kind === "vtail" ? 1 : 2] + v];
/** ocasní plocha nosníky zadané nemá: dostane lehké, ať se vejdou do hmotnosti zadané stěny a minou válce kormidel */
function tailBox(f: Surf): Box {
  const R = (v: number, to: number) => Math.max(to, Math.round(v / to) * to);
  const t = R(0.35 * f.skin, 0.5);
  const tip = f.segs[f.segs.length - 1].chord;
  return { front: 15, rear: 46, web: t, cap: [R(0.03 * f.chord, 5), R(0.6 * f.skin, 0.5)], tip: [R(0.03 * tip, 5), t], rib: { pitch: R(0.1 * f.chord, 50), t }, str: { pitch: 150, A: 100 } };
}

/** rozdělení podélníků: podíly hloubky a každý kolikátý ještě pokračuje */
function grid(f: Surf, root: Cut): number[] {
  const [a, b] = sparsOf(f);
  const pad = (0.5 * f.box!.cap[0]) / root.chord + 90 / root.chord;
  const n = Math.max(2, Math.round(((b - a - 2 * pad) * root.chord) / 190));
  return Array.from({ length: n + 1 }, (_, i) => a + pad + ((b - a - 2 * pad) * i) / n);
}

export function wingFrame(c: Craft, f0: Surf, runs: Record<string, Hole[]>, group: string): WingFrame | null {
  const own = !!f0.box;
  if (!own && f0.kind === "wing") return null;
  f0 = own ? f0 : { ...f0, box: tailBox(f0) };
  let f = f0;
  let out = lay(c, f, runs, group);
  // plocha potahu obou stran profilu
  const sts = stations(c, f0);
  const skinArea = sts.slice(1).reduce((v, s, i) => v + (sts[i].chord + s.chord) * (s.s - sts[i].s), 0) * 1.02;
  for (let i = 0; i < 2; i++) {
    f = { ...f0, skin: Math.max(0.3 * f0.skin, 1.5, f0.skin - (out.vol + (own ? 0 : out.bones)) / skinArea) };
    out = lay(c, f, runs, group);
  }
  return { surf: f, ...out };
}

function lay(c: Craft, f: Surf, runs: Record<string, Hole[]>, group: string): Omit<WingFrame, "surf"> {
  const sts = stations(c, f);
  const b = f.box!;
  const [r, L] = [startOf(c, f) + 2 * f.skin, spanOf(f)];
  const fin = f.kind === "vtail";
  const axis = fin ? 2 : 1;
  const t = (s: number) => (s - r) / (L - r);
  const us = grid(f, cutAt(sts, r));
  const play = f.skin + FIT;
  let [vol, bones] = [0, 0];
  const one = (m: 1 | -1): Unit => {
    const shop = new Shop(c.material, group);
    const k = new Rack(tr("Kostra křídla"), group);
    const draw = (pen: Pen, s: number, seg: number, pts: (q: Cut) => V2[]): { id: string; area: number } => {
      const q = cutAt(sts, s, seg);
      const p = pts(q).map((v) => inPlane(f, q, v));
      return { id: pen.sketch(planeOf(f, q, m), [{ type: "polyline", points: p, closed: true }]), area: areaOf(p) };
    };
    [vol, bones] = [0, 0];
    for (const p of pieces(c, f)) {
      const [s0, s1] = [Math.max(r, p.s0 + play), p.s1 - play];
      if (s1 - s0 < 4 * f.skin) continue;
      const walls: V2[] = [];
      for (const x of sparsOf(f)) bones += ((areaOf(sparPts(cutAt(sts, s0, p.seg), f, x, t(s0))) + areaOf(sparPts(cutAt(sts, s1, p.seg), f, x, t(s1)))) / 2) * (s1 - s0);
      for (let i = Math.ceil((s0 - r) / b.rib.pitch); r + i * b.rib.pitch + b.rib.t < s1; i++) {
        const s = Math.max(s0, r + i * b.rib.pitch);
        walls.push([s, s + b.rib.t]);
        bones += areaOf(ribPts(cutAt(sts, s, p.seg), f, t(s))) * b.rib.t;
        const mid = f.at[axis] + s + b.rib.t / 2;
        const holes = (runs[`${f.kind}${m}`] ?? []).flatMap((h): Hole[] => {
          const u = (mid - Math.abs(h.a[axis])) / (Math.abs(h.b[axis]) - Math.abs(h.a[axis]));
          if (!(u >= 0 && u <= 1)) return [];
          const at = h.a.map((v, j) => v + (h.b[j] - v) * u);
          const w = b.rib.t / 2 + 2;
          return [fin ? { a: [at[0], at[1], mid - w], b: [at[0], at[1], mid + w], r: h.r } : { a: [at[0], m * (mid - w), at[2]], b: [at[0], m * (mid + w), at[2]], r: h.r }];
        });
        k.put(shop.part(f.kind === "wing" ? tr("Žebro křídla") : tr("Žebro ocasní plochy"), { s, seg: p.seg }, "#a9b4c0", () => {
          const pen = new Pen();
          const [a, e] = [s, s + b.rib.t].map((v) => draw(pen, v, p.seg, (q) => ribPts(q, f, t(s))));
          pen.loft(tr("Žebro"), [a.id, e.id], ((a.area + e.area) / 2) * b.rib.t);
          pen.f.push(...drill(holes));
          return pen;
        }));
      }
      // podélníky mezi žebry; u konce, kde se hloubka zúží, pokračuje jen každý druhý nebo čtvrtý
      const ends = [s0, ...walls.flat(), s1];
      for (let w = 0; w < ends.length; w += 2) {
        const [a, e] = [ends[w] + FIT, ends[w + 1] - FIT];
        if (e - a < 60) continue;
        const out1 = cutAt(sts, e, p.seg);
        const gap = ((us[us.length - 1] - us[0]) / (us.length - 1)) * out1.chord;
        const every = gap > 110 ? 1 : gap > 55 ? 2 : 4;
        us.forEach((u, i) => {
          if (i % every) return;
          const thick = out1.p(u, true)[1] - out1.p(u, false)[1] - 2 * f.skin;
          const [h, wide, tk] = [Math.min(38, 0.22 * thick), Math.min(40, 0.45 * gap * every), 3];
          if (h < 10) return;
          for (const up of [true, false]) {
            const made = shop.part(fin ? (up ? tr("Podélník pravého potahu") : tr("Podélník levého potahu")) : up ? tr("Podélník horního potahu") : tr("Podélník dolního potahu"), { a, u }, "#9fb0a2", () => {
              const pen = new Pen();
              const g = up ? -1 : 1;
              const [x, y] = [a, e].map((v) => draw(pen, v, p.seg, (q) => {
                const half = wide / sparCos(q, u) / 2 / q.chord;
                const [A, B] = under(q, f.skin, u - half, u + half, up);
                const tw = tk / sparCos(q, u);
                const y2 = (x1: number) => A[1] + ((B[1] - A[1]) * (x1 - A[0])) / (B[0] - A[0]);
                return [A, B, [B[0], B[1] + g * tk], [A[0] + tw, y2(A[0] + tw) + g * tk], [A[0] + tw, y2(A[0] + tw) + g * h], [A[0], A[1] + g * h]];
              }));
              pen.loft(tr("Úhelník"), [x.id, y.id], ((x.area + y.area) / 2) * (e - a));
              return pen;
            });
            k.put(made);
            vol += ((wide + h - tk) * tk * (e - a)) / sparCos(out1, u);
          }
        });
      }
    }
    return k.unit();
  };
  return { side: { 1: one(1), [-1]: fin ? null : one(-1) } as Record<1 | -1, Unit>, vol, bones };
}
