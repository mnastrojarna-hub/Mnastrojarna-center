/**
 * Prostředí sestavy pro textové příkazy (`AsmEnv` z asm-agent.ts) nad pracovním prostorem a jádrem hostitele
 * (CAD-HEADLESS-NAVRH.md kap. 2.5) – totéž v aplikaci (mezipaměti `ws.asm` = mezipaměti aplikace) i v Node.
 *
 * * Díly komponent se staví v jádře jednou na klíč (`ws.asm.cache`); geometrie ploch a seznamy ploch v `ws.asm.geo` /
 *   `ws.asm.faceLists`.
 * * Generace jádra: mezipaměti platí pro jednu instanci jádra. Před každou operací sestavy se `ws.asm.generation`
 *   porovná s `kernel.generation()`; po restartu jádra se mezipaměti vyprázdní (ℹ `asm.kernel-restarted`).
 * * `mateFace` / `mateEnt` vrátí null u dílu, který mezipaměť zná, ale jádro ho už nemá (LRU 400 dílů, restart): díl
 *   se v jádře znovu postaví a dotaz zopakuje jednou; když se díl postavit nepodaří, zapíše se ✗ `asm.face-missing`.
 * * Záložky (`záložky`, `záložka`, `zavřít záložku`) přes `ws.tabs` / `ws.activate` / `ws.close`.
 */
import { fileShapes } from "./file-ready";
import type { AsmEnv } from "../asm-agent";
import { sourceKey } from "../assembly";
import { asmDocOf } from "../derived-part";
import { motionStoreOf } from "../motion-cache";
import type { CadDoc, ComponentSource } from "../types";
import type { KernelApi } from "./kernel";
import { syncKernelGeneration, type Workspace } from "./workspace";
import { noteBug, quiet } from "../w28hlaseni/quiet";

/** díl, jehož plochu jádro nemá a ani po novém postavení dílu nevrátilo */
export type FaceMissing = { key: string; index: number; name: string };

export type AsmEnvOptions = {
  /** zásobník úprav v kontextu sestavy (kopie `ws.asm.stack`; `applyAsmCmd` ho mění, engine ho pak zapíše zpět) */
  stack?: { asm: CadDoc; key: string }[];
  /** jádro se od posledních mezipamětí restartovalo – mezipaměti vyprázdněny (engine zapíše ℹ `asm.kernel-restarted`) */
  onRestart?: () => void;
  /** díl se nepodařilo v jádře znovu postavit pro dotaz na plochu (engine zapíše ✗ `asm.face-missing`) */
  onFaceMissing?: (m: FaceMissing) => void;
  /** nové výsledky stavby dílů v `ws.asm.cache` (aplikace překreslí 3D okno) */
  onParts?: () => void;
  /** díl má víc ploch, než se pro vazby načte (engine zapíše ⚠ `asm.faces-truncated`) */
  onFacesTruncated?: (name: string, limit: number) => void;
  /** klíč dokumentu, se kterým prostředí pracuje (výsledky pohybové studie podle dokumentu); výchozí = aktivní záložka */
  docKey?: string;
};

/** Porovná generaci mezipamětí s jádrem; true = jádro se restartovalo a mezipaměti s daty se vyprázdnily. */
export function checkKernelGeneration(ws: Workspace, kernel: Pick<KernelApi, "generation">): boolean {
  const a = ws.asm;
  const had = a.cache.size > 0 || a.geo.size > 0 || a.faceLists.size > 0;
  // generace 0 = mezipaměti ještě nikdy nepatřily žádnému jádru (nový pracovní prostor) – jen převzít
  const changed = syncKernelGeneration(a, kernel.generation());
  return changed && had;
}

/** Výsledek poslední stavby téže geometrie dílu v aktuální instanci jádra. */
export function cachedPartBuild(ws: Workspace, kernel: Pick<KernelApi, "generation">, doc: CadDoc, onRestart?: () => void) {
  if (checkKernelGeneration(ws, kernel)) onRestart?.();
  return ws.asm.cache.get(sourceKey({ kind: "part", doc: { ...doc, kind: "part" } }));
}

const sourceName = (s: ComponentSource | undefined, key: string) => (s?.kind === "part" || s?.kind === "asm" ? s.doc.name : s?.kind === "file" ? s.fileName : key);

/** `AsmEnv` nad `ws` a jádrem hostitele (viz hlavička modulu). */
export function makeAsmEnv(ws: Workspace, kernel: KernelApi, o: AsmEnvOptions = {}): AsmEnv {
  if (checkKernelGeneration(ws, kernel)) o.onRestart?.();
  const asm = ws.asm;
  /** zdroje dílů podle klíče (pro nové postavení dílu, který jádro vyřadilo) */
  const sources = new Map<string, ComponentSource>();
  const rebuild = async (key: string): Promise<boolean> => {
    const src = sources.get(key);
    if (!src) return false;
    try {
      const [r] = await kernel.asmParts([{ key, source: src }]);
      if (!r?.result) return false;
      asm.cache.set(key, r.result);
      return true;
    } catch (bug0) {
      noteBug(bug0, "asm-env.rebuild");
      return false;
    }
  };
  /** dotaz na entitu dílu s jedním opakováním po novém postavení dílu (kap. 2.5) */
  const retrying = async <T>(key: string, index: number, q: () => Promise<T | null>): Promise<T | null> => {
    const r = await q();
    if (r !== null || !asm.cache.has(key)) return r;
    if (!(await rebuild(key))) {
      o.onFaceMissing?.({ key, index, name: sourceName(sources.get(key), key) });
      return null;
    }
    return q();
  };
  return {
    parts: async (list) => {
      for (const p of list) sources.set(p.key, p.source);
      const need = list.filter((p) => !asm.cache.has(p.key));
      if (need.length) {
        const ready = await fileShapes(need, kernel, asm.cache);
        const rest = need.filter((p) => !ready.has(p.key));
        if (rest.length) for (const r of await kernel.asmParts(rest)) asm.cache.set(r.key, r.result);
        o.onParts?.();
      }
      return list.map((p) => ({ key: p.key, result: asm.cache.get(p.key) ?? null }));
    },
    mateFace: (key, i) => retrying(key, i, () => kernel.mateFace(key, i)),
    mateEnt: (key, i, e) => retrying(key, i, () => kernel.mateEnt(key, i, e)),
    interference: (d, o) => kernel.interference(d, o),
    clashDetail: (d, pairs) => kernel.clashDetail(d, pairs),
    // vůle a spojitá kontrola pohybu (vlna 22, bod 6); jádro bez operace (zkušební náhrada) = bez kontroly mezi kroky
    ...(typeof kernel.clearance === "function" ? { clearance: (req: Parameters<KernelApi["clearance"]>[0]) => kernel.clearance(req) } : {}),
    // procesní vrstva pohybové studie (vlna 22, bod 4 – střih / otisk); jádro bez operace = procesní operace se ohlásí jako nespočítané
    ...(typeof kernel.process === "function" ? { process: (req: Parameters<KernelApi["process"]>[0]) => kernel.process(req) } : {}),
    cylFace: (key, r) => kernel.cylFace(key, r),
    isCone: (key, i) => kernel.inspect({ kind: "comp", key, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }, { kind: "face", index: i }).then((e) => e.surface === "CONE", (bug0) => quiet(bug0, "asm-env.isCone", false)),
    geo: asm.geo,
    faceLists: asm.faceLists,
    stack: o.stack,
    // výsledky pohybové studie: úložiště tohoto pracovního prostoru, klíč dokumentu (nový dokument běhu má svůj – run-doc.ts docKeyOf)
    motion: { key: o.docKey ?? ws.docKey(), store: motionStoreOf(asm) },
    ...(o.onFacesTruncated ? { onFacesTruncated: (key: string, limit: number) => o.onFacesTruncated!(sourceName(sources.get(key), key), limit) } : {}),
    // díl záložky podle názvu: zastaralé kopie v kusovníku a `sestava obnovit` (cad/asm-refresh.ts, vlna 22 bod 22g)
    partOf: (name, want) => ws.findPart(name, want),
    // sestava záložky podle názvu: odvozený díl ze sestavy (GUI-B09) – nejnovější dokument toho názvu
    asmOf: (name) => asmDocOf(ws.listDocs().map((x) => x.doc), name),
    tabs: {
      list: () => ws.tabs(),
      activate: (id) => ws.activate(id),
      close: (id) => ws.close(id),
    },
  };
}
