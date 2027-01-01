/** PN28 – přípojky v sestavě a spojení dvou dílů plochou na plochu. Čistý výpočet: polohy komponent, žádné jádro. */
import { findComp } from "../agent-asm";
import { mul3, apply3 } from "../assembly";
import { tr } from "../i18n";
import { portsOf, sexWord, type Port } from "../library/pneu-ports";
import { add, cross, dot, expRot, len, placementOf, poseOf, scale, sub, toWorld, unit, type Pose } from "../mates-kin";
import type { AsmComponent, CadDoc, Vec3 } from "../types";
import { fold } from "../w28potrubi/units";
import type { Side } from "./parse";

export type WorldPort = Port & { comp: AsmComponent };
export const compPorts = (c: AsmComponent): Port[] => (c.source.kind === "part" ? portsOf(c.source.doc) : []);
/** přípojka v souřadnicích sestavy */
export function inWorld(c: AsmComponent, p: Port): WorldPort {
  const P = poseOf(c.placement);
  return { ...p, comp: c, at: toWorld(P, p.at), z: unit(apply3(P.R, p.z)), x: unit(apply3(P.R, p.x)) };
}
/** „2 · G1/4 (vnitřní)“ */
export const portText = (p: Port): string => `${p.label} (${sexWord(p.sex)})`;

/** označení přípojky nese díl v jazyce, ve kterém vznikl; příkaz ho smí říct česky, anglicky i německy */
const WORDS = [
  ["závit", "thread", "gewinde"], ["pístnice", "rod", "kolbenstange"], ["vzadu", "rear", "hinten"], ["vpředu", "front", "vorn"], ["válec", "cylinder", "zylinder"], ["čep", "pin", "bolzen"], ["hadice", "tube", "schlauch"],
  ["vstup", "inlet", "eingang"], ["výstup", "outlet", "ausgang"], ["rozvodič", "valve", "ventil"], ["deska", "plate", "platte"], ["základ", "base", "basis"], ["místo", "station", "platz"], ["manometr", "gauge", "manometer"],
  ["oko", "eye", "auge"], ["krk", "neck", "hals"], ["pohon", "actuator", "antrieb"], ["hřídel", "shaft", "welle"], ["vozík", "carriage", "schlitten"], ["úchop", "grip", "griff"], ["spojka", "coupling", "kupplung"], ["díl", "part", "teil"],
  ["drážka", "slot", "nut"], ["trn", "stem", "dorn"],
].map((w) => w.map(fold));
const plain = (id: string): string => fold(id).split(/\s+/).map((w) => WORDS.find((g) => g.includes(w))?.[0] ?? w).join(" ");

export function findPort(doc: CadDoc, s: Side): WorldPort {
  const c = findComp(doc, s.comp);
  const list = compPorts(c);
  if (!list.length) throw new Error(tr("„{0}“ nemá přípojky – spojit jdou díly pneumatiky z knihovny", c.name));
  const key = fold(s.port);
  const word = plain(s.port);
  const hits = [list.filter((p) => fold(p.id) === key || plain(p.id) === word), list.filter((p) => fold(p.label) === key || fold(p.join) === key)].find((x) => x.length);
  if (!hits) throw new Error(tr("„{0}“ přípojku „{1}“ nemá – má: {2}", c.name, s.port, list.map((p) => p.label).join(", ")));
  if (hits.length > 1) throw new Error(tr("„{0}“ má takových přípojek víc – napište označení: {1}", c.name, hits.map((p) => p.id).join(", ")));
  return inWorld(c, hits[0]);
}
export const fits = (a: Port, b: Port): boolean => a.join === b.join && (a.sex === "b" ? b.sex === "b" : b.sex !== "b" && a.sex !== b.sex);

/** co už v přípojce je: díl dosednutý na ni, nebo hadice */
export function occupant(doc: CadDoc, p: WorldPort): WorldPort | null {
  if (p.join === "plane") return null;
  const near = bound(doc, p.comp.id); // dva díly vložené do počátku se kryjí, ale spojené nejsou
  for (const c of doc.components ?? []) {
    if (c.id === p.comp.id || (!c.hose && !p.comp.hose && !near.has(c.id))) continue;
    for (const q of compPorts(c)) {
      if (!fits(p, q)) continue;
      const w = inWorld(c, q);
      if (len(sub(w.at, p.at)) < 1e-3 && dot(w.z, p.z) < -0.999) return w;
    }
  }
  return null;
}
export function mustBeFree(doc: CadDoc, p: WorldPort): void {
  const o = occupant(doc, p);
  if (o) throw new Error(tr("přípojka „{0}“ dílu „{1}“ je obsazená: {2}", p.label, p.comp.name, o.comp.name));
}

/** komponenty pevně nebo pohyblivě svázané s `id` (pístnice s tělesem, už připojené šroubení) */
export function bound(doc: CadDoc, id: string): Set<string> {
  const out = new Set([id]);
  for (let grown = true; grown; ) {
    grown = false;
    for (const m of doc.mates ?? []) {
      if (m.suppressed) continue;
      const ids = [m.a, m.b, m.c, m.d].flatMap((r) => (r ? [r.compId] : []));
      if (!ids.some((x) => out.has(x))) continue;
      for (const x of ids) if (!out.has(x)) [grown] = [true, out.add(x)];
    }
  }
  return out;
}
const isHeld = (doc: CadDoc, ids: Set<string>): boolean => (doc.components ?? []).some((c) => ids.has(c.id) && c.fixed) || (doc.mates ?? []).some((m) => m.type === "fixed" && !m.suppressed && ids.has(m.a.compId));

/** poloha dílu, při které přípojka `p` dosedne na `to` (osy proti sobě) */
function seat(p: WorldPort, to: WorldPort, turn: number, gap: number): Pose {
  const z = scale(to.z, -1);
  const frame = (x: Vec3, n: Vec3): [Vec3, Vec3, Vec3] => {
    const y = unit(cross(n, x));
    return [unit(cross(y, n)), y, n];
  };
  const from = frame(p.x, p.z);
  const goal = frame(apply3(expRot(scale(to.z, (turn * Math.PI) / 180)), to.x), z);
  // otočení D přenese rám přípojky na cílový: D = Σ goalₖ ⊗ fromₖ
  const R = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => goal[0][i] * from[0][j] + goal[1][i] * from[1][j] + goal[2][i] * from[2][j])) as Pose["R"];
  const at = add(to.at, scale(to.z, gap));
  return { R, p: add(at, scale(apply3(R, p.at), -1)) };
}
/** Spojí přípojky: přisune se první díl (i s tím, co je k němu připojené), když je ukotvený, tak druhý. */
export function joinParts(doc: CadDoc, sa: Side, sb: Side, turn = 0, wish?: number): { doc: CadDoc; a: WorldPort; b: WorldPort; gap: number } {
  const [a, b] = [findPort(doc, sa), findPort(doc, sb)];
  if (a.comp.id === b.comp.id) throw new Error(tr("obě přípojky jsou na témž dílu „{0}“", a.comp.name));
  if (!fits(a, b)) throw new Error(a.join === b.join ? tr("„{0}“ a „{1}“ jsou oba {2} – chybí mezi nimi spojka", a.label, b.label, sexWord(a.sex)) : tr("„{0}“ a „{1}“ k sobě nepatří – závit, hadice i deska musí mít stejný rozměr", a.label, b.label));
  for (const p of [a, b]) mustBeFree(doc, p);
  const [ga, gb] = [bound(doc, a.comp.id), bound(doc, b.comp.id)];
  if (ga.has(b.comp.id)) throw new Error(tr("„{0}“ a „{1}“ už jsou spojené vazbami", a.comp.name, b.comp.name));
  // závit pístnice bývá delší než závit v dílu: zbytek zůstane venku (místo pro pojistnou matici)
  const [m, f] = a.sex === "m" ? [a, b] : [b, a];
  const gap = wish ?? Math.max(0, (m.len ?? 0) - (f.len ?? m.len ?? 0));
  const first = !isHeld(doc, ga);
  if (!first && isHeld(doc, gb)) throw new Error(tr("„{0}“ i „{1}“ jsou ukotvené – jeden uvolněte", a.comp.name, b.comp.name));
  const D = first ? seat(a, b, turn, gap) : seat(b, a, turn, gap);
  const moved = first ? ga : gb;
  const components = (doc.components ?? []).map((c) => {
    if (!moved.has(c.id)) return c;
    const P = poseOf(c.placement);
    return { ...c, placement: placementOf({ R: mul3(D.R, P.R), p: add(apply3(D.R, P.p), D.p) }) };
  });
  return { doc: { ...doc, components }, a, b, gap };
}
