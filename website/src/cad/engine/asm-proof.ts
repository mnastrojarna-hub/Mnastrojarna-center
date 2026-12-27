/**
 * Doklad původu sestavy (vlna 27, MG27-03): porovnání sestavy s přehráním a vložené vlastní dokumenty.
 *
 *  - `asmTreeDiff` – sestava × přehraná sestava: počet dílů, geometrie každého dílu (otisk bez náhodných id, jinak změřená
 *    jádrem) a jeho poloha. Dřív se u sestavy porovnal jen počet prvků (vždy 0 × 0), takže ručně zaměněný díl prošel.
 *  - `asmSumDiff` – sestava × soubor STEP (rozdělený jinak): součet objemu a povrchu a společné těžiště.
 *  - `embeddedDocs`, `matchOwn` – `otevřít "podsestava.mncad"` v deníku: soubor doloží JEN vložený dokument se zakázkou,
 *    jehož vlastní deník se přehrál a dal tentýž model (engine/provenance-replay.ts `proveDoc`). Obsah z disku se nečte
 *    naslepo – bez důkazu je původ NEOVĚŘENO; cizí STEP / BREP kdekoli uvnitř = S IMPORTEM (cad/provenance.ts `docImports`).
 */
import { asmMassProps, type MassLeaf, type PartMass } from "../asm-mass";
import { flattenLeaves } from "../asm-flatten";
import { fnv8 } from "../agent-strict-policy";
import { tr } from "../i18n";
import { jobOf } from "../job";
import { meshMassProps } from "../motion-mass";
import type { OwnDoc } from "../provenance";
import type { CadDoc, ComponentSource } from "../types";
import type { EngineHost } from "./host";
import { modelRev } from "./result-key";

type Kernel = EngineHost["kernel"];
const POS_TOL = 0.001;

/** otisk zdroje listu bez náhodných id (díl = revize modelu, soubor = klíč obsahu) */
const srcRev = (s: ComponentSource, key: string): string => (s.kind === "part" ? modelRev({ ...s.doc, kind: "part" }) : key);

type Measured = PartMass & { /** ploch, hran, těles */ n: string };
async function measured(kernel: Kernel, s: ComponentSource, key: string): Promise<Measured | null> {
  const r = (await kernel.asmParts([{ key, source: s }]))?.[0]?.result;
  const m = r?.metrics;
  if (!m) return null;
  const com = r.mesh ? meshMassProps(r.mesh.vertices, r.mesh.triangles)?.com : undefined;
  return { volume: m.volume, area: m.area, ...(com ? { com } : {}), bbox: m.bbox as PartMass["bbox"], n: `${m.faces}/${m.edges}/${m.solids ?? 1}` };
}
const near = (a: number, b: number, rel = 1e-6, abs = 0.01) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b)) + abs;

/** rozdíly sestavy proti přehrání (prázdné = shoda); nejvýš 3 vyjmenované */
export async function asmTreeDiff(kernel: Kernel, doc: CadDoc, replayed: CadDoc): Promise<string[]> {
  if (modelRev(doc) === modelRev(replayed)) return [];
  const a = flattenLeaves(doc);
  const b = flattenLeaves(replayed);
  if (a.length !== b.length) return [b.length || !a.length ? tr("dílů v sestavě {0} × {1}", a.length, b.length) : tr("deník neobsahuje vložení dílů – zakázka začala až po nich (zakázka začít zadej jako první)")];
  const out: string[] = [];
  const cache = new Map<string, Measured | null>();
  const of = async (l: (typeof a)[number]) => {
    if (!cache.has(l.key)) cache.set(l.key, await measured(kernel, l.comp.source, l.key));
    return cache.get(l.key)!;
  };
  for (let i = 0; i < a.length && out.length < 3; i++) {
    const x = a[i];
    const y = b[i];
    const name = x.path.join("/") || x.comp.name;
    if (x.matrix.some((v, k) => Math.abs(v - y.matrix[k]) > (k >= 12 ? POS_TOL : 1e-6))) out.push(tr("„{0}“: jiná poloha", name));
    else if (x.hidden !== y.hidden) out.push(tr("„{0}“: skrytí se liší", name));
    else if (srcRev(x.comp.source, x.key) !== srcRev(y.comp.source, y.key)) {
      const [p, q] = [await of(x), await of(y)];
      if (!p || !q || p.n !== q.n || (p.com && q.com && Math.hypot(...p.com.map((v, k) => v - q.com![k])) > 0.01) || !near(p.volume, q.volume) || !near(p.area, q.area) || p.bbox.some((v, s) => v.some((c, k) => Math.abs(c - q.bbox[s][k]) > POS_TOL))) out.push(tr("„{0}“: jiná geometrie dílu", name));
    }
  }
  return out;
}

async function totals(kernel: Kernel, doc: CadDoc) {
  const leaves = doc.kind === "assembly" ? flattenLeaves(doc) : [{ id: "p", key: "p", matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], comp: { name: doc.name, source: { kind: "part" as const, doc } } }];
  const parts = new Map<string, PartMass | null>();
  for (const l of leaves) if (!parts.has(l.key)) parts.set(l.key, await measured(kernel, l.comp.source, l.key));
  const ml: MassLeaf[] = leaves.map((l) => ({ id: l.id, name: l.comp.name, key: l.key, matrix: l.matrix, mass: { density: 1 }, material: "" }));
  return { sum: asmMassProps(ml, parts), n: leaves.length };
}

/** rozdíly souboru výstupu (STEP – díly rozdělené podle souboru) proti přehrané sestavě: součty a těžiště */
export async function asmSumDiff(kernel: Kernel, out: CadDoc, replayed: CadDoc): Promise<{ diff: string[]; geo: string; replayGeo: string }> {
  const a = (await totals(kernel, out)).sum;
  const b = (await totals(kernel, replayed)).sum;
  const diff: string[] = [];
  const lost = [...new Set([...a.missing, ...b.missing])];
  if (lost.length) diff.push(tr("díly nejde změřit: {0}", lost.slice(0, 3).join(", ")));
  if (!near(a.volume, b.volume, 1e-5)) diff.push(tr("objem {0} × {1} mm³", Math.round(a.volume), Math.round(b.volume)));
  if (!near(a.area, b.area, 1e-5)) diff.push(tr("povrch {0} × {1} mm²", Math.round(a.area), Math.round(b.area)));
  const size = b.bbox ? Math.hypot(...b.bbox[1].map((v, i) => v - b.bbox![0][i])) : 0;
  if (!a.cog !== !b.cog || (a.cog && b.cog && Math.hypot(...a.cog.map((v, i) => v - b.cog![i])) > 0.01 + 1e-4 * size)) diff.push(tr("těžiště sestavy se liší"));
  const fp = (t: typeof a) => fnv8(`V=${Math.round(t.volume)};A=${Math.round(t.area)}`);
  return { diff, geo: fp(a), replayGeo: fp(b) };
}

/* ───────────────────────── vložené vlastní dokumenty ───────────────────────── */

/** dokumenty dílů a podsestav uvnitř sestavy, každý obsah (název + revize + zakázka) jednou, shora dolů */
export function embeddedDocs(doc: CadDoc): CadDoc[] {
  const out = new Map<string, CadDoc>();
  const seen = new WeakSet<CadDoc>();
  const walk = (d: CadDoc) => {
    for (const c of d.components ?? []) {
      if (c.source.kind === "file" || seen.has(c.source.doc)) continue;
      const e = c.source.doc;
      seen.add(e);
      const k = `${e.name}|${modelRev(e)}|${jobOf(e)?.id ?? "-"}`;
      if (!out.has(k)) out.set(k, e);
      if (c.source.kind === "asm") walk(e);
    }
  };
  walk(doc);
  return [...out.values()];
}

const base = (f: string) => f.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "").trim().toLowerCase();

/** vložený dokument, který byl otevřen ze souboru deníku: podle záznamu otevření (název + revize), jinak podle názvu souboru */
export function matchOwn(own: OwnDoc, docs: readonly CadDoc[]): CadDoc | null {
  if (own.name) {
    const same = docs.filter((d) => d.name === own.name);
    const hit = same.find((d) => modelRev(d) === own.rev) ?? same[0];
    if (hit) return hit;
  }
  return docs.find((d) => d.name.trim().toLowerCase() === base(own.file)) ?? null;
}
