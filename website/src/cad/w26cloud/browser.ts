/** Cloudová mezipaměť v prohlížeči (vlna 26, C1): práce ve workeru, sestavy otevřené odkazem a díly pro načítání sestavy. */
import { MNCAD_VERSION } from "../w25gui18/app-version";
import type { BuildResult, CadDoc, ComponentSource } from "../types";
import { getSaved, type Opener, type Result } from "./asm";
import { deleteSet, openSet, type CloudLink, type OpenedSet } from "./cloud";
import type { CloudAsk, CloudMsg } from "./cloud.worker";
import { cloudConfig } from "./config";
import { exampleParts } from "../w27ukazky/load";
import { viewDoc, viewRef } from "./format";
import { CloudError } from "./net";
import { cloudState, updateCloudState, type CloudRecord } from "./state";
import { quiet, watched } from "../w28hlaseni/quiet";

/** `openSet` ve workeru; nejde-li spustit, běží v hlavním vlákně */
export const openInWorker: Opener = async (id, key, o = {}) => {
  let w: Worker;
  try {
    w = watched(new Worker(new URL("./cloud.worker.ts", import.meta.url), { type: "module" }), "cloud");
  } catch {
    return openSet(id, key, o);
  }
  const queue: CloudMsg[] = [];
  let wake: () => void = () => undefined;
  let dead: Error | null = null;
  const push = (m: CloudMsg) => {
    if (m.bytes !== undefined && !m.head && !m.parts) return void o.onProgress?.(m.bytes, 0);
    queue.push(m);
    wake();
  };
  w.onmessage = (e: MessageEvent<CloudMsg>) => push(e.data);
  const die = (e: Error) => {
    dead = e;
    w.terminate();
    wake();
  };
  w.onerror = () => die(new CloudError("network"));
  const stop = () => die((o.signal?.reason as Error) ?? new Error("abort"));
  o.signal?.addEventListener("abort", stop);
  const next = async (): Promise<CloudMsg> => {
    while (!queue.length) {
      if (dead) throw dead;
      await new Promise<void>((r) => (wake = r));
    }
    const m = queue.shift()!;
    if (m.fail) throw new CloudError(m.fail);
    return m;
  };
  const close = () => {
    o.signal?.removeEventListener("abort", stop);
    w.terminate();
  };
  w.postMessage({ cfg: cloudConfig(), id, key } satisfies CloudAsk);
  try {
    const { head } = await next();
    if (!head) throw new CloudError("damaged");
    async function* parts(): OpenedSet["parts"] {
      try {
        for (;;) {
          const m = await next();
          if (m.done) return;
          if (m.parts) yield m.parts;
        }
      } finally {
        close();
      }
    }
    return { ...head, parts: parts() };
  } catch (e) {
    close();
    throw e;
  }
};

/* ───────── sestava otevřená odkazem ───────── */
export type CloudView = { link: CloudLink; exp: number; bytes: number; parts: number; miss: number; find: string; app: string };
/** sítě dílů sestav otevřených odkazem podle odkazu na data; `rest` = díly, které teprve docházejí */
const got = new Map<string, BuildResult>();
const streams = new Map<string, { s: OpenedSet; job: Promise<void> | null }>();

/** Stáhne popis sestavy z odkazu a vrátí dokument k zobrazení; díly pak dodává `cloudParts`. */
export async function openCloudLink(link: CloudLink): Promise<{ doc: CadDoc; view: CloudView }> {
  const s = await openInWorker(link.id, link.key);
  const one = { s, job: null };
  for (const [sha] of s.manifest.parts) if (!got.has(viewRef(sha))) streams.set(viewRef(sha), one);
  return { doc: viewDoc(s.manifest), view: { link, exp: s.exp, bytes: s.bytes, parts: s.manifest.parts.length, miss: s.manifest.miss ?? 0, find: s.manifest.find, app: s.manifest.app } };
}
const refOf = (s: ComponentSource) => (s.kind === "file" && s.data.startsWith("mnblob:cloud") ? s.data : null);

/** zapamatuje sestavu z odkazu, aby se tu rychle otevřel i její původní soubor (jen na přání uživatele) */
export function keepView(v: CloudView): void {
  updateCloudState((s) => ({ ...s, sets: [...s.sets.filter((x) => x.id !== v.link.id), { id: v.link.id, key: v.link.key, at: Date.now(), exp: v.exp, parts: v.parts, bytes: v.bytes, find: v.find, app: v.app }] }));
}

/** díly dodané z cloudu (klíče) – u nich se program na uložení už neptá */
const served = new Set<string>();
export const isServed = (key: string) => served.has(key);

/** Díly sestavy, které umí dodat cloud: sestava z odkazu, nebo stejná sestava uložená dřív. */
export async function cloudParts(parts: { key: string; source: ComponentSource }[], onChunk: (r: Result[]) => void, o: { signal: AbortSignal; more: () => boolean }): Promise<Set<string>> {
  const hits = new Set<string>();
  const give = (res: Result[]) => {
    for (const r of res) hits.add(r.key), served.add(r.key);
    if (res.length) onChunk(res);
  };
  // vlna 27 (UK27): díly otevřené ukázky mají síť v jejím souboru
  await exampleParts(parts, give);
  if (hits.size) parts = parts.filter((p) => !hits.has(p.key));
  if (!parts.length) return hits;
  const view = new Map(parts.flatMap((p) => (refOf(p.source) ? [[refOf(p.source)!, p.key] as const] : [])));
  if (!view.size) {
    if (!cloudConfig()) return hits;
    await getSaved(parts, MNCAD_VERSION, give, { ...o, open: openInWorker });
    return hits;
  }
  const pass = (refs: Iterable<string>) => give([...refs].flatMap((r) => (view.has(r) && got.has(r) && !hits.has(view.get(r)!) ? [{ key: view.get(r)!, result: got.get(r)! }] : [])));
  pass(view.keys());
  for (const st of new Set([...view.keys()].flatMap((r) => (got.has(r) ? [] : (streams.get(r) ?? []))))) {
    st.job ??= (async () => {
      for await (const l of st.s.parts) {
        const refs = l.map((x) => viewRef(st.s.manifest.parts[x.i][0]));
        l.forEach((x, i) => got.set(refs[i], x.result));
        for (const r of refs) streams.delete(r);
        pass(refs);
      }
    })();
    await st.job;
    pass(view.keys());
  }
  // náhled nemá přesná data, z nichž by se díl dal spočítat
  if ([...view.values()].some((k) => !hits.has(k)) && o.more() && !o.signal.aborted) throw new CloudError("not-found");
  return hits;
}

/** Smaže sadu v cloudu (umí-li to toto zařízení) a zapomene její klíč. */
export async function removeSaved(r: CloudRecord): Promise<void> {
  await deleteSet(r);
  updateCloudState((s) => ({ ...s, sets: s.sets.filter((x) => x.id !== r.id) }));
}
/** „Vymazat vše uložené v prohlížeči“: data v cloudu smazat hned; co nejde (bez připojení), zmizí po vypršení */
export async function wipeCloud(): Promise<void> {
  const sets = cloudState().sets;
  await Promise.all(sets.map((r) => deleteSet(r).catch((bug0) => quiet(bug0, "browser.wipeCloud", false))));
  updateCloudState((s) => ({ ...s, auto: false, sets: [] }));
}
