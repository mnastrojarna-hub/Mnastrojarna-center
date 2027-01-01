/**
 * LT28-14 – podrobný motor v letadle: místo gondoly a náhradního motoru se vloží otevřená sestava, třeba s tisíci díly.
 * Tady se najde a změří: délka, průměr, hmotnost a obrys shora, na který dosedne stojina. Motor se neupravuje ani nezmenšuje.
 */
import type { Leaf } from "../asm-flatten";
import { containsAsm, findOpenAssembly } from "../w25asm17/insert-asm";
import type { Workspace } from "../engine/workspace";
import { cadLocale, tr } from "../i18n";
import type { BuildResult, CadDoc } from "../types";
import type { Craft, RealEngine } from "./craft";
import { weigh } from "./weigh";

const fold = (s: string) => s.trim().toLowerCase();
const no = (t: string): never => {
  throw new Error(tr("drak: {0}", t));
};

/** sestava motoru podle jména: otevřená záložka, jinak motor z už postaveného letadla (přestavba bez znovuotevření motoru) */
export function findEngine(ws: Workspace, name: string, craft: string): CadDoc {
  const open = findOpenAssembly(ws, name);
  if (open && open.generator?.kind !== "airframe") {
    if (containsAsm(open, craft)) no(tr("sestava motoru „{0}“ obsahuje letadlo „{1}“, nejde vložit sama do sebe", name, craft));
    if (!open.components?.length) no(tr("sestava motoru „{0}“ je prázdná; nejdřív do ní vlož díly", name));
    return open;
  }
  const own = [ws.present(), ...ws.tabs().flatMap((t) => ws.docOf?.(t.id) ?? [])];
  for (const d of own) if (d.generator?.kind === "airframe") for (const c of d.components ?? []) if (c.source.kind === "asm" && fold(c.source.doc.name) === fold(name)) return c.source.doc;
  const names = ws.tabs().filter((t) => t.kind === "assembly").map((t) => t.title);
  return no(tr("sestava motoru „{0}“ není otevřená; nejdřív ji otevři, pak postav drak. Otevřené sestavy: {1}", name, names.join(", ") || "–"));
}

/** pásů po délce motoru pro obrys shora */
const BINS = 160;

/** změří motor ze sítí jeho dílů: osa motoru je osa X sestavy, vstup vzduchu je na menším X */
export function measureEngine(doc: CadDoc, leaves: readonly Leaf[], get: (key: string) => BuildResult | undefined): RealEngine {
  const w = weigh(leaves, get);
  if (w.bad.length) no(tr("sestava motoru „{0}“ má neplatné nebo nezměřené díly: {1}", doc.name, `${[...new Set(w.bad)].slice(0, 5).join(", ")}${w.bad.length > 5 ? " …" : ""}`));
  let [x0, x1, r1] = [Infinity, -Infinity, 0];
  const box = [Infinity, -Infinity, Infinity, -Infinity];
  const each = (f: (p: Float64Array, t: Uint32Array) => void) => {
    for (const l of leaves) {
      const m = get(l.key)?.mesh;
      if (!m) continue;
      const [v, R] = [m.vertices, l.matrix];
      const p = new Float64Array(v.length);
      for (let i = 0; i < v.length; i += 3) for (let k = 0; k < 3; k++) p[i + k] = R[k] * v[i] + R[4 + k] * v[i + 1] + R[8 + k] * v[i + 2] + R[12 + k];
      f(p, m.triangles);
    }
  };
  each((p) => {
    for (let i = 0; i < p.length; i += 3) {
      const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
      x0 = Math.min(x0, x), x1 = Math.max(x1, x);
      r1 = Math.max(r1, Math.hypot(y, z));
      box[0] = Math.min(box[0], y), box[1] = Math.max(box[1], y), box[2] = Math.min(box[2], z), box[3] = Math.max(box[3], z);
    }
  });
  const len = x1 - x0;
  if (!(len > 0)) no(tr("sestava motoru „{0}“ nemá žádné těleso", doc.name));
  // motor kolem osy X: obálka je kolem ní zhruba souměrná
  if (Math.max(Math.abs(box[0] + box[1]), Math.abs(box[2] + box[3])) > 0.25 * r1) no(tr("sestava motoru „{0}“ není kolem osy X; otoč a posuň ji tak, aby osa motoru byla osa X a vstup vzduchu byl na menším X", doc.name));
  // obrys: největší poloměr v horní výseči ±30°, kde stojí stojina; hrany sítě se rozepíšou do všech pásů, kterými jdou
  const R = new Float64Array(BINS + 1);
  const step = len / BINS;
  const put = (i: number, y: number, z: number) => {
    if (z > 0 && Math.abs(y) < 0.577 * z) R[i] = Math.max(R[i], Math.hypot(y, z));
  };
  each((p, t) => {
    for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) {
      const [a, b] = [3 * t[i + k], 3 * t[i + ((k + 1) % 3)]];
      if (p[a + 2] <= 0 && p[b + 2] <= 0) continue;
      const [ua, ub] = [(p[a] - x0) / step, (p[b] - x0) / step];
      for (const [u, q] of [[ua, a], [ub, b]] as const) for (const j of [Math.floor(u), Math.ceil(u)]) put(Math.min(BINS, Math.max(0, j)), p[q + 1], p[q + 2]);
      const [lo, hi] = ua < ub ? [ua, ub] : [ub, ua];
      for (let j = Math.ceil(lo); j <= Math.floor(hi); j++) {
        const s = ub === ua ? 0 : (j - ua) / (ub - ua);
        put(j, p[a + 1] + s * (p[b + 1] - p[a + 1]), p[a + 2] + s * (p[b + 2] - p[a + 2]));
      }
    }
  });
  return { doc, x0, len, d: 2 * r1, kg: w.total, n: leaves.length, top: Array.from(R, (r, i): [number, number] => [i * step, r]).filter(([, r]) => r > 0) };
}

const nf = (v: number, d: number) => v.toLocaleString(cadLocale(), { maximumFractionDigits: d });

/** motor do popisu: rozměry a hmotnost se zapíšou i do textu, aby je znal let, součinitele a zatížení křídla */
export function seatEngines(c: Craft, of: (name: string) => RealEngine): string[] {
  const notes: string[] = [];
  for (const p of c.pods) {
    if (!p.asm) continue;
    const e = (p.real = of(p.asm));
    [p.d, p.len, p.engine] = [Math.round(e.d), Math.round(e.len), Math.round(e.kg * 1000) / 1000];
    const q = (s: string) => `"${s.replace(/["„“;]/g, "'")}"`;
    const add = `gondola ${q(p.id)} průměr ${p.d} délka ${p.len} motor ${p.engine}`;
    c.text = `${c.text.split("; ").filter((s) => s !== add).join("; ")}; ${add}`;
    notes.push(tr("Motor {0} je podrobná sestava „{1}“: {2} kusů, {3} kg, průměr {4} m, délka {5} m; gondola je její součástí", p.id, e.doc.name, nf(e.n, 0), nf(e.kg, 0), nf(e.d / 1000, 2), nf(e.len / 1000, 2)));
  }
  return notes;
}
