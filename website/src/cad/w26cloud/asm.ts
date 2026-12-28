/** Sestava ↔ cloudová mezipaměť (vlna 26, C1): otisky dílů, uložení a nalezení uložené sady. Prohlížeč i CLI. */
import { flattenLeaves } from "../asm-flatten";
import type { BuildResult, CadDoc, ComponentSource } from "../types";
import { secretsOf } from "../w26vykon/lite-cache";
import { openSet, saveSet, type SaveProgress } from "./cloud";
import { asmFind, sha256, type CloudPart } from "./format";
import { CloudError } from "./net";
import { addRecord, cloudState, dropRecord, type CloudRecord } from "./state";
import { quiet } from "../w28hlaseni/quiet";

type Part = { key: string; source: ComponentSource };
export type Result = { key: string; result: BuildResult };

/** různé díly sestavy (každý jednou) */
export function partsOf(doc: CadDoc): Part[] {
  const m = new Map<string, ComponentSource>();
  for (const l of flattenLeaves(doc)) if (!m.has(l.key)) m.set(l.key, l.comp.source);
  return [...m].map(([key, source]) => ({ key, source }));
}
/** otisk obsahu každého dílu (data velkého souboru se přečtou z disku); klíč dílu je náhrada tam, kde otisk dat není */
async function shas(parts: Part[]): Promise<Map<string, string>> {
  const known = new Map((await secretsOf(parts, true)).map((x) => [x.key, x.secret]));
  const out = new Map<string, string>();
  for (const p of parts) out.set(p.key, known.get(p.key) ?? (await sha256(`mncad-key|${p.key}`)));
  return out;
}

/** Uloží sestavu do cloudu a zapamatuje si klíč. `resultOf` = síť dílu; díly, které se nenačetly, v sadě chybí (`miss`). */
export async function saveAsm(doc: CadDoc, resultOf: (key: string) => BuildResult | null | undefined, app: string, o: { days: number; signal?: AbortSignal; onProgress?: (p: SaveProgress) => void }): Promise<CloudRecord> {
  const parts = partsOf(doc);
  const sha = await shas(parts);
  o.signal?.throwIfAborted();
  const good: CloudPart[] = [];
  const missing: string[] = [];
  for (const p of parts) {
    const result = resultOf(p.key);
    if (result?.mesh?.triangles.length) good.push({ key: p.key, sha: sha.get(p.key)!, result });
    else missing.push(sha.get(p.key)!);
  }
  if (!good.length) throw new CloudError("incomplete");
  const r = await saveSet(doc, good, app, { ...o, missing });
  addRecord(r);
  return r;
}

/** uložená sada pro tyto díly (stejná sestava a verze programu); null = není */
export async function findSaved(parts: Part[], app: string): Promise<{ rec: CloudRecord; sha: Map<string, string> } | null> {
  const list = cloudState().sets.filter((r) => r.app === app);
  if (!list.length || !parts.length) return null;
  const sha = await shas(parts);
  const find = await asmFind(sha.values());
  const rec = list.reverse().find((r) => r.find === find);
  return rec ? { rec, sha } : null;
}

export type Opener = typeof openSet;
/**
 * Díly uložené v cloudu – po dávkách `onChunk`. Vrací klíče dodaných dílů; když se to nepovede, zbytek se spočítá jako
 * bez cloudu. Sada, která na serveru už není, se zapomene.
 */
export async function getSaved(parts: Part[], app: string, onChunk: (r: Result[]) => void, o: { signal?: AbortSignal; more?: () => boolean; open?: Opener } = {}): Promise<Set<string>> {
  const hits = new Set<string>();
  const f = await findSaved(parts, app).catch((bug0) => quiet(bug0, "asm.f", null));
  if (!f) return hits;
  try {
    const bySha = new Map<string, string[]>();
    for (const [k, s] of f.sha) bySha.set(s, [...(bySha.get(s) ?? []), k]);
    const s = await (o.open ?? openSet)(f.rec.id, f.rec.key, { signal: o.signal });
    if (s.manifest.app !== app) return hits;
    for await (const l of s.parts) {
      const res = l.flatMap((x) => (bySha.get(s.manifest.parts[x.i][0]) ?? []).map((key) => ({ key, result: x.result })));
      for (const r of res) hits.add(r.key);
      if (res.length) onChunk(res);
      if (o.more && !o.more()) break;
    }
  } catch (e) {
    if (o.signal?.aborted) throw e;
    if (e instanceof CloudError && e.reason === "not-found") dropRecord(f.rec.id);
  }
  return hits;
}
