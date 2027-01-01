/** LT28-15 – trup draku po skutečných dílech: rovná část z opakovaných oddílů, příď a záď z dílů na míru; zůstává jen kryt přídě a konce zádi. */
import { cadLocale, tr } from "../i18n";
import { densityInfo } from "../mass-model";
import type { AsmComponent, Feature } from "../types";
import { ringAt, type Body, type Craft } from "./craft";
import { Shop, type Unit } from "./frame";
import { barrel, straight } from "./frame-body";
import { cone, shellVol } from "./frame-cone";
import { drill, type Hole, type Part } from "./outfit";
import { insideOf } from "./frame-clear";
import { bodyDoc, fine } from "./solids";

export type BodyBuild = { ends: { name: string; f: Feature[] }[]; roots: Pick<AsmComponent, "name" | "source" | "placement">[]; notes: string[]; shapes: number; /** potah rovné části, hmotnost konstrukce a stěny, kterou nahrazuje */ sheet: number; kg: number; shell: number; pieces: number };

/** běžný přetlak kabiny v cestovní výšce [MPa] */
const PRESSURE = 0.06;

const part = (b: Body, x0: number, x1: number): Body => ({ skin: b.skin, rings: [ringAt(b, x0), ...b.rings.filter((r) => r.x > x0 + 1e-6 && r.x < x1 - 1e-6), ringAt(b, x1)].map((r, i, a) => ({ ...r, x: i ? (i === a.length - 1 ? x1 : r.x) : x0 })) });
const set = (u: Unit) => ({ name: u.name, source: u.source, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } as AsmComponent["placement"] });

export function buildBody(c: Craft, holes: readonly Hole[], parts: readonly Part[], group: string): BodyBuild | null {
  const b = c.body;
  const d = c.detail;
  if (!b || !d) return null;
  const rho = densityInfo({ material: c.material }).value ?? 2.7;
  const inside = insideOf(parts);
  const m = barrel(b, d, holes, inside, c.material, group, rho);
  const s = straight(b);
  if (!m || !s) return null;
  const [r0, r1] = [b.rings[0].x, b.rings[b.rings.length - 1].x];
  const out: BodyBuild = { ends: [], roots: [set(m.root)], notes: [...m.notes], shapes: m.shapes, sheet: m.sheet, kg: m.root.kg, shell: m.shell, pieces: m.root.pieces };
  /** kde začíná konstrukce: kde je trup aspoň `k` široký */
  const from = (a: number, e: number, k: number): number => { let x = a; for (let i = 0; i < 400 && Math.min(ringAt(b, x).w, ringAt(b, x).h) < k * Math.min(s.w, s.h); i++) x += (e - a) / 400; return x; };
  const end = (way: "nose" | "tail"): number => {
    const [x0, x1] = way === "nose" ? [from(r0, m.x[0], 0.5), m.x[0]] : [m.x[1], from(r1, m.x[1], 0.28)];
    if (x1 - x0 < 4 * d.frame) return way === "nose" ? m.x[0] : m.x[1];
    const want = (shellVol(b, x0, x1, b.skin) * rho) / 1e6;
    let sheet = m.sheet;
    let u: Unit | null = null;
    let shop = new Shop(c.material, group);
    for (let i = 0; i < 4; i++) {
      shop = new Shop(c.material, group);
      u = cone({ b, x0, x1, way, w: s.w, h: s.h, d, holes, inside, notes: i === 3 ? out.notes : [], shop, group, sheet, pressure: s.h >= 1900 });
      if (i < 3) sheet = Math.max(0.16 * b.skin, Math.min(b.skin, sheet + ((want - u.kg) * b.skin) / want));
    }
    out.roots.push(set(u!));
    out.shapes += shop.shapes;
    out.kg += u!.kg;
    out.pieces += u!.pieces;
    out.shell += want;
    if (Math.abs(u!.kg / want - 1) > 0.05) out.notes.push(tr("{0} po dílech váží {1} kg, zjednodušená stěna {2} kg (přibyla podlaha a tlaková přepážka)", u!.name, Math.round(u!.kg), Math.round(want)));
    return way === "nose" ? x0 : x1;
  };
  const [x0, x1] = [end("nose"), end("tail")];
  const mine = (a: number, e: number) => drill(holes.filter((h) => Math.min(h.a[0], h.b[0]) - h.r < e && Math.max(h.a[0], h.b[0]) + h.r > a));
  for (const e of [
    { name: tr("Kryt přídě"), x: [r0, x0], open: [false, true] as [boolean, boolean] },
    { name: tr("Koncový kryt trupu"), x: [x1, r1], open: [true, false] as [boolean, boolean] },
  ]) if (e.x[1] - e.x[0] > 50) out.ends.push({ name: e.name, f: [...bodyDoc(fine(part(b, e.x[0], e.x[1])), e.open), ...mine(e.x[0], e.x[1])] });
  const f = (v: number, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString(cadLocale());
  out.notes.push(tr("Konstrukce trupu: {0} dílů v {1} tvarech, {2} kg proti {3} kg zjednodušené stěny; potah {4} mm", out.pieces.toLocaleString(cadLocale()), out.shapes, Math.round(out.kg).toLocaleString(cadLocale()), Math.round(out.shell).toLocaleString(cadLocale()), f(m.sheet, 2)));
  if (s.h >= 1900) out.notes.push(tr("Přetlak kabiny {0} MPa: obvodové napětí v potahu {1} MPa, podélné {2} MPa (p·r/t, bez výpomoci přepážek)", f(PRESSURE, 2), f((PRESSURE * s.w) / 2 / m.sheet), f((PRESSURE * s.w) / 4 / m.sheet)));
  return out;
}
