/**
 * Paměť na zobrazení velké sestavy (vlna 26, B2 / B3). Sítě dílů drží stránka i grafická karta; u sestav ve stovkách MB by
 * jejich součet prohlížeč shodil. Díly se proto načítají od největšího a viditelné první, jen dokud se vejdou do rozpočtu.
 * Skryté díly svou síť pustí (vrátí se při zobrazení) a na uvolněné místo se samy načtou další. Nikdy se nic neztratí: co
 * načtené není, je vidět ve stromu, a přesné operace (měření, export, kontrola) berou data dílů z původního souboru.
 */
import { BLOB_PREFIX } from "../blobs";
import type { BuildResult, ComponentSource, Vec3 } from "../types";

/** velikost polí sítě dílu; na kartě a v dávkách kreslení je zhruba dvakrát až třikrát tolik navíc */
export function meshBytes(r: BuildResult | undefined | null): number {
  const m = r?.mesh;
  if (!m) return 0;
  let n = 0;
  for (const a of [m.vertices, m.normals, m.triangles, m.faceGroups, m.lines, m.edgeGroups, m.lod?.vertices, m.lod?.normals, m.lod?.triangles, r.vertices as unknown]) n += (a as ArrayBufferView | undefined)?.byteLength ?? 0;
  return n;
}

const MB = 1048576;
/** rozpočet sítí podle paměti zařízení (prohlížeč hlásí nejvýš 8 GB); `extra` = kolikrát uživatel povolil víc */
export function viewBudget(extra = 0, memGB = (typeof navigator !== "undefined" ? (navigator as { deviceMemory?: number }).deviceMemory : undefined) ?? 8): number {
  const base = memGB >= 8 ? 850 * MB : memGB >= 4 ? 350 * MB : memGB >= 1 ? 120 * MB : 12 * MB;
  return base * 1.5 ** extra;
}

/** úhlopříčka obálky dílu [mm] ze struktury souboru – známá dřív než síť (step-assembly.ts `box`) */
const sizes = new Map<string, number>();
export function notePartSizes(parts: readonly { id?: string; box?: [Vec3, Vec3] | null }[]) {
  for (const p of parts) if (p.id && p.box) sizes.set(BLOB_PREFIX + p.id, Math.hypot(...p.box[1].map((v, i) => v - p.box![0][i])));
}
export const partSize = (s: ComponentSource): number => (s.kind === "file" ? (sizes.get(s.data) ?? 0) : 0);

type Leaf = { key: string; hidden?: boolean; comp: { source: ComponentSource } };

/**
 * Co načíst: viditelné díly první, od největšího. `tight` = rozpočet už jednou nestačil – skryté díly se nenačítají vůbec.
 */
export function loadPlan(leaves: readonly Leaf[], has: (key: string) => boolean, tight: boolean): Map<string, ComponentSource> {
  const seen = new Map<string, { source: ComponentSource; shown: boolean }>();
  for (const l of leaves) {
    if (has(l.key)) continue;
    const x = seen.get(l.key);
    if (x) x.shown ||= !l.hidden;
    else seen.set(l.key, { source: l.comp.source, shown: !l.hidden });
  }
  const list = [...seen].filter(([, x]) => x.shown || !tight);
  // řadí se jen podle známých rozměrů (velký soubor); jinak zůstane pořadí sestavy
  return new Map(list.map(([k, x], i) => ({ k, x, i, d: partSize(x.source) })).sort((a, b) => Number(b.x.shown) - Number(a.x.shown) || b.d - a.d || a.i - b.i).map(({ k, x }) => [k, x.source]));
}

/** díl se sítí na zobrazení (skrytý díl, který ji pustil, má v mezipaměti jen míry – objem, hmotnost, obálku) */
const released = new WeakSet<BuildResult>();
export const isLoaded = (r: BuildResult | undefined): boolean => !!r && !released.has(r);

/** pustí sítě dílů, které nejsou vidět v žádném výskytu (míry zůstanou – kusovník a hmotnost se nemění); vrací uvolněné bajty */
export function releaseHidden(leaves: readonly Leaf[], cache: Map<string, BuildResult>): number {
  const shown = new Set(leaves.filter((l) => !l.hidden).map((l) => l.key));
  let freed = 0;
  for (const l of leaves)
    if (!shown.has(l.key) && isLoaded(cache.get(l.key))) {
      const { mesh: _m, vertices: _v, ...rest } = cache.get(l.key)!;
      freed += meshBytes(cache.get(l.key));
      void _m, _v;
      const slim: BuildResult = { ...rest, mesh: null };
      released.add(slim);
      cache.set(l.key, slim);
    }
  return freed;
}
