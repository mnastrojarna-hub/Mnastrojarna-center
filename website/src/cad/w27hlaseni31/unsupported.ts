/**
 * Vlna 27: kontrola opory ve směru gravitace PŘED výpočtem dynamiky. Hřídel na dvou souosostech bez axiální vazby se
 * v kinematice točí správně, po zapnutí gravitace ale ujede volným pádem stovky metrů a kolize se počítají nad nesmyslnými
 * polohami. V poloze t = 0 se zjistí tělesa, která by se vlastní tíhou dala do čistého posuvu plným zrychlením g – nedrží je
 * žádná vazba, motor, mez ani pružina ve směru gravitace. Vazby, motory a dotčené meze se berou jako řádky J·V = 0 (stejné
 * řádky a projekce jako integrátor). Kyvadlo, páka ani díl, který dopadne na mez, mezi ně nepatří.
 * Čisté funkce bez jádra; texty hlášení (cs / en / de) skládá `unsupportedNotes`.
 */
import { rotMatrix } from "../assembly";
import type { MotionResult } from "../motion";
import type { DynResult } from "../motion-dynamic";
import type { MotorNote } from "../motor-model";
import { getLang, tr } from "../i18n";
import type { CadDoc, Mate, Placement, Vec3 } from "../types";

export type LooseBody = { id: string; ids: string[] };
/** díl opustil obálku výchozí sestavy: snímek, čas a ujetá dráha [mm] */
export type LeftBody = { id: string; step: number; t: number; d: number };
type Row = { j: Float64Array; b: number };
/** opora, která působí jen jedním směrem: hodnota a její gradient podle rychlostí těles; `lo` / `hi` = brání klesání / růstu */
export type OneSided = { grad: () => Float64Array | null; lo: boolean; hi: boolean };

const dotV = (j: Float64Array, V: Float64Array) => j.reduce((s, x, a) => s + x * V[a], 0);

/** tělesa bez opory ve směru `g`; `rows` = rovnosti vazeb a motorů v t = 0, `project` = projekce integrátoru */
export function unsupportedBodies(o: { bodies: readonly { id: string; ids: string[] }[]; g: Vec3; rows: readonly { j: Float64Array }[]; sided: readonly OneSided[]; project: (V: Float64Array, rows: Row[]) => Float64Array }): LooseBody[] {
  const n = o.bodies.length;
  if (!n) return [];
  const free = new Float64Array(n * 6);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) free[i * 6 + k] = o.g[k];
  const rows: Row[] = o.rows.map((x) => ({ j: x.j, b: 0 }));
  let V = o.project(free, rows);
  const rest = o.sided.map((s) => ({ ...s, j: s.grad() })).filter((s): s is typeof s & { j: Float64Array } => !!s.j);
  // mez nebo pružina, ke které se tělesa tíhou blíží, je opora; po jejím přidání se pohyb ostatních změní → znovu
  for (let guard = rest.length; guard >= 0; guard--) {
    const k = rest.findIndex((s) => {
      const v = dotV(s.j, V);
      return (s.lo && v < -1e-6) || (s.hi && v > 1e-6);
    });
    if (k < 0) break;
    rows.push({ j: rest[k].j, b: 0 });
    rest.splice(k, 1);
    V = o.project(free, rows);
  }
  return o.bodies.flatMap((b, i) => {
    const along = V[i * 6] * o.g[0] + V[i * 6 + 1] * o.g[1] + V[i * 6 + 2] * o.g[2];
    const turn = Math.hypot(V[i * 6 + 3], V[i * 6 + 4], V[i * 6 + 5]);
    return along > 0.999 && turn < 1e-6 ? [{ id: b.id, ids: [...b.ids] }] : [];
  });
}

export type Box = [Vec3, Vec3];
/** obálka kvádru `b` po umístění */
export function placedBox(b: Box, p: Placement): Box {
  const R = rotMatrix(p.rotation);
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let c = 0; c < 8; c++) {
    const v = [b[c & 1][0], b[(c >> 1) & 1][1], b[(c >> 2) & 1][2]];
    for (let i = 0; i < 3; i++) {
      const w = R[i * 3] * v[0] + R[i * 3 + 1] * v[1] + R[i * 3 + 2] * v[2] + p.position[i];
      lo[i] = Math.min(lo[i], w);
      hi[i] = Math.max(hi[i], w);
    }
  }
  return [lo, hi];
}
export const joinBox = (a: Box | null, b: Box): Box => (a ? [a[0].map((v, i) => Math.min(v, b[0][i])) as Vec3, a[1].map((v, i) => Math.max(v, b[1][i])) as Vec3] : b);
const apart = (a: Box, b: Box) => [0, 1, 2].some((i) => a[1][i] < b[0][i] || a[0][i] > b[1][i]);

/** hlídá, kdy těleso bez opory celé opustí obálku výchozí sestavy (kvádry dílů v souřadnicích komponent) */
export function envelopeWatch(loose: readonly LooseBody[], start: Readonly<Record<string, Placement>>, boxOf: (id: string) => Box | null): { left: LeftBody[]; see(place: Readonly<Record<string, Placement>>, step: number, t: number): boolean } {
  const left: LeftBody[] = [];
  let env: Box | null = null;
  if (loose.length)
    for (const [id, p] of Object.entries(start)) {
      const b = boxOf(id);
      if (b) env = joinBox(env, placedBox(b, p));
    }
  return {
    left,
    see(place, step, t) {
      if (!env) return false;
      for (const l of loose) {
        if (left.some((x) => x.id === l.id)) continue;
        const boxes = l.ids.flatMap((id) => (boxOf(id) && place[id] ? [placedBox(boxOf(id)!, place[id])] : []));
        if (!boxes.length || !boxes.every((b) => apart(b, env!))) continue;
        left.push({ id: l.id, step, t, d: Math.hypot(...place[l.id].position.map((v, i) => v - start[l.id].position[i])) });
      }
      return left.length > 0;
    },
  };
}

const num = (v: number, d = 3) => {
  const s = String(Math.round(v * 10 ** d) / 10 ** d || 0);
  return getLang() === "en" ? s : s.replace(".", ",");
};
const q = (s: string) => `"${s.replace(/"/g, "")}"`;

/** název komponenty v textu a v příkazu: u stejných názvů přezdívka nebo pořadí `#k` (příkaz jinak skončí „je v sestavě 2×“) */
const label = (doc: CadDoc, id: string, cmd = false): string => {
  const cs = doc.components ?? [];
  const i = cs.findIndex((c) => c.id === id);
  if (i < 0) return id;
  const c = cs[i];
  if (cs.filter((x) => x.name === c.name).length < 2) return c.name;
  const ref = c.alias || `#${i + 1}`;
  return cmd ? ref : c.alias ? `${c.name} [${ref}]` : `${c.name} ${ref}`;
};

/** hotový příkaz vazby, která díl ve směru gravitace podepře (Závěs místo samotné Souososti, jinak Kontakt) */
export function supportCmd(doc: CadDoc, l: LooseBody): string {
  const own = new Set(l.ids);
  const nm = (id: string) => label(doc, id, true);
  const seat = tr("<dosedací plocha>");
  const near = (doc.mates ?? []).filter((m): m is Mate => !m.suppressed && !!m.b?.compId && own.has(m.a.compId) !== own.has(m.b.compId));
  const con = near.find((m) => m.type === "concentric" && !m.a.ent && !m.b.ent);
  if (con) {
    const [a, b] = own.has(con.a.compId) ? [con.a, con.b] : [con.b, con.a];
    const f = (r: typeof a) => `F${r.face + 1}${r.leaf ? `@${r.leaf}` : ""}`;
    return tr("sestava vazba závěs {0} {1} {2} {3} {4} {5}", q(nm(a.compId)), f(a), seat, q(nm(b.compId)), f(b), seat);
  }
  const m = near[0];
  const [a, b] = m ? (own.has(m.a.compId) ? [m.a.compId, m.b.compId] : [m.b.compId, m.a.compId]) : [l.id, ""];
  return tr("sestava vazba kontakt {0} {1} {2} {3}", q(nm(a)), seat, b ? q(nm(b)) : tr("\"<opora>\""), seat);
}

/** ⚠ motion.unsupported za každé těleso bez opory a ⚠ motion.left-envelope, když opustilo obálku sestavy */
export function unsupportedNotes(res: MotionResult | null | undefined, doc: CadDoc): MotorNote[] {
  const d = (res as DynResult | null | undefined)?.dynamic;
  if (!res || !d) return [];
  const nm = (id: string) => label(doc, id);
  const MAX = 12;
  const loose = d.loose ?? [];
  const out: MotorNote[] = loose.slice(0, MAX).map((l) => {
    const args = [l.ids.map(nm).slice(0, 4).join(", ") + (l.ids.length > 4 ? ` +${l.ids.length - 4}` : ""), supportCmd(doc, l)];
    return { code: "motion.unsupported", args, text: tr("díl „{0}“ nic nedrží ve směru gravitace (vazby, motory, meze ani pružiny) – v dynamice padá volným pádem; doplňte oporu: {1}", ...args) };
  });
  if (loose.length > MAX) out.push({ code: "motion.unsupported", args: [String(loose.length - MAX), ""], text: tr("dalších dílů bez opory ve směru gravitace: {0}", loose.length - MAX) });
  const left = d.left ?? [];
  if (left.length) {
    const f = left[0];
    const args = [left.slice(0, MAX).map((x) => nm(x.id)).join(", ") + (left.length > MAX ? ` +${left.length - MAX}` : ""), num(f.t, 4), String(f.step)];
    out.push({ code: "motion.left-envelope", args, text: tr("díly bez opory opustily obálku sestavy: {0} – poprvé v t = {1} s (snímek {2})", ...args) + (res.collisionsChecked ? tr("; kolize se od toho snímku nepočítají, výsledek pohybu není použitelný, dokud díly nepodepřete") : tr("; výsledek pohybu není použitelný, dokud díly nepodepřete")) });
  }
  return out;
}
