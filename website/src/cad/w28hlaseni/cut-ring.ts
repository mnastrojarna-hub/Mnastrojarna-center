/**
 * Hlášení „poloha Válec 4 – Z 7,13“ u klece: otvory vymodelované jednotlivými odebranými válci (ne kruhovým polem) rovnoměrně na
 * kružnici chtěly souřadnici X a Z pro každý z nich – 24 kót, z nichž polovina se vzájemně vylučovala jako duplicitní. Strojař
 * takovou řadu kótuje jednou: Ø roztečné kružnice, počet a „rovnoměrně“ (ISO 129-1). Čisté funkce nad stromem prvků.
 */
import type { CadDoc, Feature, Vec3 } from "../types";

type Tool = { f: Feature; p: Vec3; k: 0 | 1 | 2; sig: string };
/** roztečná kružnice řady nástrojů; `n` = počet otvorů na ní */
export type CutRing = { center: Vec3; dir: Vec3; step: number; n: number; partAxis?: boolean };

const toolOf = (f: Feature, axis: (f: Feature) => { p: Vec3; k: 0 | 1 | 2 } | null): Tool | null => {
  if (f.suppressed || f.type !== "cylinder" || f.mode !== "cut") return null;
  const a = axis(f);
  return a ? { f, ...a, sig: `${a.k}:${f.radius.toFixed(4)}:${f.height.toFixed(4)}:${a.p[a.k].toFixed(4)}` } : null;
};

/** tři a víc stejných odebraných válců s rovnoběžnou osou rovnoměrně po celé kružnici, ke které patří `f` */
export function cutRing(doc: CadDoc, f: Feature, axis: (f: Feature) => { p: Vec3; k: 0 | 1 | 2 } | null, round: (c: Vec3, k: 0 | 1 | 2) => boolean): CutRing | null {
  const me = toolOf(f, axis);
  if (!me) return null;
  const same = doc.features.flatMap((x) => toolOf(x, axis) ?? []).filter((t) => t.sig === me.sig);
  // opakuje-li některý z nich pole nebo zrcadlení, polohy na listu určuje ten prvek
  const ids = new Set(same.map((t) => t.f.id));
  if (same.length < 3 || doc.features.some((g) => !g.suppressed && ((g.type === "pattern" && (g.featureIds?.length ? g.featureIds : [g.featureId]).some((i) => ids.has(i))) || g.type === "mirror"))) return null;
  const [i, j] = ([0, 1, 2] as const).filter((x) => x !== me.k);
  const n = same.length;
  const c = [0, 0, 0] as Vec3;
  c[me.k] = me.p[me.k];
  for (const x of [i, j]) c[x] = same.reduce((s, t) => s + t.p[x], 0) / n;
  const r = Math.hypot(me.p[i] - c[i], me.p[j] - c[j]);
  if (r < 1e-3 || same.some((t) => Math.abs(Math.hypot(t.p[i] - c[i], t.p[j] - c[j]) - r) > 2e-3)) return null;
  const step = 360 / n;
  const angs = same.map((t) => (Math.atan2(t.p[j] - c[j], t.p[i] - c[i]) * 180) / Math.PI).sort((a, b) => a - b);
  const tol = (2e-3 / r) * (180 / Math.PI) + 1e-3;
  if (angs.some((a, q) => Math.abs((q ? a - angs[q - 1] : a + 360 - angs[n - 1]) - step) > tol)) return null;
  for (const x of [i, j]) if (Math.abs(c[x]) < 1e-3) c[x] = 0;
  const dir = [0, 0, 0] as Vec3;
  dir[me.k] = 1;
  // střed na ose rotačního tvaru dílu určuje jeho obrys; jinde ho musí určit kóta nebo osa na listu
  return { center: c, dir, step, n, ...(round(c, me.k) ? { partAxis: true } : {}) };
}
