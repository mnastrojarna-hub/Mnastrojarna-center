/**
 * Přesná světová obálka sestavy – JEDNA implementace pro aplikaci i CLI: operace jádra `asmEnvelope` (asm-kernel.ts, vlna 15
 * B10): viditelné listy, díly natočené po násobcích 90° rohy přesné lokální obálky, obecně natočené změřené v umístění (rohy
 * lokální obálky by obálku zvětšily – zkouška 959: o 3 mm), pružiny v aktuální délce, velké importy ze sítě (`approx`).
 *
 * Používá ji stav sestavy (`asmStatus` → `stav`, závěrečný stav běhu, `window.mcad.status()`, řádek D v CLI cli/job.ts)
 * i `kontrola sestava` (check.ts). Brána B6 fáze B měřila obálku zde vlastním měřením listů; při integraci s vlnou 15
 * (w14-int2) se sloučila s operací jádra, aby obálka sestavy měla jeden výpočet.
 */
import { flattenLeaves } from "../asm-flatten";
import type { BuildResult, CadDoc, Vec3 } from "../types";
import type { KernelApi } from "./kernel";
import { quiet } from "../w28hlaseni/quiet";

/** jednotková matice listu (po sloupcích) – měření dílu komponenty v jeho lokálních souřadnicích */
export const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/**
 * Přesná obálka sestavy z jádra; `approx` = počet velkých importů měřených ze sítě. Null = díl / 2D výkres, jádro bez operace
 * (starší hostitel) nebo chyba – volající ponechá obálku z lokálních obálek dílů.
 */
export async function asmWorldBox(k: Partial<Pick<KernelApi, "asmEnvelope" | "lightParts">>, doc: CadDoc, cache?: Map<string, BuildResult>): Promise<{ bbox: [Vec3, Vec3]; approx: number } | null> {
  if (doc.kind !== "assembly" || !k.asmEnvelope) return null;
  // vlna 26 (A2): sestava s díly v odlehčeném režimu – obálka ze sítí, přesná tělesa se kvůli obálce nestaví (3 000 dílů = minuty)
  const light = k.lightParts?.();
  if (light?.size && cache) {
    const m = meshWorldBox(doc, cache, light);
    if (m) return m;
  }
  const env = await k.asmEnvelope(doc).catch((bug0) => quiet(bug0, "asm-box.env", null));
  return env?.bbox && env.bbox.every((v) => v.every(Number.isFinite)) ? { bbox: env.bbox, approx: env.approx } : null;
}

const own = new WeakMap<object, [Vec3, Vec3]>();
/** hrubý obrys listu: rohy vlastní obálky dílu (síť i přesná obálka) v umístění listu */
function roughBox(v: ArrayLike<number> & object, exact: [Vec3, Vec3] | undefined, m: number[]): { a: Vec3; b: Vec3 } {
  let o = own.get(v);
  if (!o) {
    o = [
      [Infinity, Infinity, Infinity],
      [-Infinity, -Infinity, -Infinity],
    ];
    for (let i = 0; i + 2 < v.length; i += 3)
      for (let k = 0; k < 3; k++) {
        if (v[i + k] < o[0][k]) o[0][k] = v[i + k];
        if (v[i + k] > o[1][k]) o[1][k] = v[i + k];
      }
    own.set(v, o);
  }
  const a: Vec3 = [m[12], m[13], m[14]];
  const b: Vec3 = [m[12], m[13], m[14]];
  for (let k = 0; k < 3; k++)
    for (let j = 0; j < 3; j++) {
      const p = m[j * 4 + k] * Math.min(o[0][j], exact?.[0][j] ?? Infinity);
      const q = m[j * 4 + k] * Math.max(o[1][j], exact?.[1][j] ?? -Infinity);
      a[k] += Math.min(p, q);
      b[k] += Math.max(p, q);
    }
  const e = 1e-9 * (1 + Math.max(...a.map(Math.abs), ...b.map(Math.abs))); // zaokrouhlení nesmí nic vynechat
  return { a: a.map((x) => x - e) as Vec3, b: b.map((x) => x + e) as Vec3 };
}

/**
 * Obálka sestavy ze sítí dílů (vrcholy sítě leží na tělese – odchylka nejvýš tolerance sítě). `approx` = počet listů měřených
 * ze sítě. null = v sestavě žádný odlehčený díl není (nebo některý díl ještě nemá síť) – obálku spočítá jádro z těles.
 */
export function meshWorldBox(doc: CadDoc, cache: Map<string, BuildResult>, light: ReadonlySet<string>): { bbox: [Vec3, Vec3]; approx: number } | null {
  const leaves = flattenLeaves(doc).filter((l) => !l.hidden);
  if (!leaves.some((l) => light.has(l.key))) return null;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  // VE28-13: hrubý obrys listu (natočená vlastní obálka sítě) vždy obsahuje přesný. List, jehož hrubý obrys leží v tom, co už je
  // změřené, výsledek změnit nemůže a jeho body se neprocházejí; začíná se nejkrajnějšími listy.
  const todo: { r: BuildResult; v: ArrayLike<number>; m: number[]; a: Vec3; b: Vec3 }[] = [];
  for (const l of leaves) {
    const r = cache.get(l.key);
    if (!r) return null;
    const v = r.mesh?.vertices;
    if (v?.length) todo.push({ r, v, m: l.matrix, ...roughBox(v, r.metrics?.bbox, l.matrix) });
  }
  const approx = todo.length;
  const first = new Set<(typeof todo)[number]>();
  if (todo.length > 6)
    for (let k = 0; k < 3; k++) {
      first.add(todo.reduce((p, q) => (q.a[k] < p.a[k] ? q : p)));
      first.add(todo.reduce((p, q) => (q.b[k] > p.b[k] ? q : p)));
    }
  for (const { r, v, m, a, b: z } of [...first, ...todo.filter((x) => !first.has(x))]) {
    if (a.every((x, k) => x >= lo[k] && z[k] <= hi[k])) continue;
    // díl natočený jen po 90°: stačí rohy jeho obálky, jinak všechny vrcholy sítě
    const straight = [0, 1, 2, 4, 5, 6, 8, 9, 10].every((i) => Math.abs(m[i]) < 1e-9 || Math.abs(Math.abs(m[i]) - 1) < 1e-9);
    const b = straight ? r.metrics?.bbox : undefined;
    const add = (x: number, y: number, z: number) => {
      for (let k = 0; k < 3; k++) {
        const w = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k];
        if (w < lo[k]) lo[k] = w;
        if (w > hi[k]) hi[k] = w;
      }
    };
    if (b) for (const x of [b[0][0], b[1][0]]) for (const y of [b[0][1], b[1][1]]) for (const z of [b[0][2], b[1][2]]) add(x, y, z);
    else for (let i = 0; i + 2 < v.length; i += 3) add(v[i], v[i + 1], v[i + 2]);
  }
  return approx ? { bbox: [lo, hi], approx } : null;
}
