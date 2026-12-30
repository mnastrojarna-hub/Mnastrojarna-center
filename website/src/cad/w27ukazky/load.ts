/**
 * Otevření velké ukázky (vlna 27, UK27): soubor z vlastní domény se stáhne až po kliknutí, sítě dílů jsou v něm předem
 * spočítané. Totéž v CLI – `fetch` tam čte soubor vedle programu nebo z webu (cli/node-shims.ts).
 */
import { sourceKey } from "../assembly";
import { tr } from "../i18n";
import type { BuildResult, CadDoc, ComponentSource } from "../types";
import { examplePart, openExample } from "./pack";
import { quiet } from "../w28hlaseni/quiet";
import { noteMateFaces } from "../w28rychlost/mate-faces";

export const exampleUrl = (file: string) => `/cad/ukazky/${file}.mnu`;

/** bloky sítí naposledy otevřené ukázky (starší se uvolní) a už rozbalené díly */
let blocks: Uint8Array[] = [];
let ready: Promise<Map<string, BuildResult>> | null = null;

/** Stáhne ukázku a vrátí její dokument; `onBytes` = průběh stahování (celkem 0 = velikost server neřekl). */
export async function loadExampleFile(file: string, o: { signal?: AbortSignal; onBytes?: (got: number, total: number) => void } = {}): Promise<CadDoc> {
  let bytes: Uint8Array;
  try {
    const r = await fetch(exampleUrl(file), { signal: o.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const total = Number(r.headers.get("content-length")) || 0;
    if (!r.body || !o.onBytes) bytes = new Uint8Array(await r.arrayBuffer());
    else {
      const list: Uint8Array[] = [];
      let got = 0;
      const rd = r.body.getReader();
      for (let x = await rd.read(); !x.done; x = await rd.read()) {
        list.push(x.value);
        o.onBytes((got += x.value.length), Math.max(total, got));
      }
      bytes = new Uint8Array(got);
      let at = 0;
      for (const b of list) bytes.set(b, (at += b.length) - b.length);
    }
  } catch (e) {
    if (o.signal?.aborted) throw e;
    throw new Error(tr("Ukázku se nepodařilo stáhnout ({0}). Zkontrolujte připojení k internetu a zkuste to znovu.", (e as Error).message));
  }
  const x = await openExample(bytes).catch(() => {
    throw new Error(tr("Soubor ukázky je poškozený – obnovte stránku a zkuste to znovu."));
  });
  blocks = x.blocks;
  ready = null;
  return x.doc;
}

/** Předpočítané díly otevřené ukázky (podle obsahu zdroje); nic otevřeného = prázdná množina a žádná práce. */
export async function exampleParts(parts: readonly { key: string }[], onChunk: (r: { key: string; result: BuildResult }[]) => void): Promise<Set<string>> {
  const hits = new Set<string>();
  if (!blocks.length) return hits;
  ready ??= (async () => {
    const m = new Map<string, BuildResult>();
    for (const b of blocks) {
      const p = await examplePart(b).catch((bug0) => quiet(bug0, "load.p", null));
      if (!p) continue;
      m.set(p.key, p.result);
      noteMateFaces(p.key, p.result);
    }
    return m;
  })();
  const m = await ready;
  const res = parts.flatMap((p) => (m.has(p.key) ? [{ key: p.key, result: m.get(p.key)! }] : []));
  for (let i = 0; i < res.length; i += 16) onChunk(res.slice(i, i + 16));
  for (const r of res) hits.add(r.key);
  return hits;
}

/** Hotový obraz dílu z ukázky – ukáže se hned, přesné těleso mezitím počítá jádro. */
export async function exampleBuild(doc: CadDoc): Promise<BuildResult | null> {
  if (!blocks.length || doc.kind === "assembly") return null;
  let hit: BuildResult | null = null;
  await exampleParts([{ key: sourceKey({ kind: "part", doc } as ComponentSource) }], (r) => (hit = r[0].result));
  return hit;
}
