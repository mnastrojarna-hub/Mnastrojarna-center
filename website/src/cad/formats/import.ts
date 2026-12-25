/**
 * Příprava importu v aplikaci: `prepareImport` s výchozím dělením velké sestavy STEP klientem jádra prohlížeče (`cad`).
 * Vše ostatní je v import-core.ts (načítá ho i engine v Node – bez `client.ts`, CAD-HEADLESS-NAVRH.md kap. 2.2, 2.5).
 */
import { BLOB_PREFIX, hasBlob, onBlobsLater } from "../blobs";
import { perfMark } from "../perf-log";
import { prepareImportWith, type ImportResult, type StepSplitter } from "./import-core";

export * from "./import-core";

/**
 * Vlna 26 (A1): sestava, kterou už mezipaměť zná (stejný obsah souboru), se nedělí – strom výrobku je z mezipaměti a data dílů
 * se dotáhnou na pozadí pomocným jádrem (`onBlobsLater`), aby hlavní jádro zůstalo volné.
 */
const defaultSplitter: StepSplitter = async (bytes, fileName) => {
  const { cad, makeMeshHelper } = await import("../client");
  const { liteCache } = await import("../w26vykon/lite-idb");
  const lite = liteCache();
  if (!lite) return cad.stepSplit(bytes, fileName);
  type Split = NonNullable<Awaited<ReturnType<typeof cad.stepSplit>>>;
  const fileSha = await lite.fileSha(bytes);
  const known = await lite.getAssembly<Split>(fileSha).catch(() => null);
  if (known) {
    const ids = known.parts.map((p) => p.id);
    onBlobsLater(ids, async () => {
      if (ids.every((id) => hasBlob(BLOB_PREFIX + id))) return;
      const k = makeMeshHelper();
      try {
        await k.stepSplit(bytes, fileName);
      } finally {
        k.shutdown();
      }
    });
    perfMark("ui.lite.assembly", 0, { parts: known.parts.length });
    return { ...known, parts: known.parts.map((p) => ({ ...p, bytes: new Uint8Array(0) })) };
  }
  const split = await cad.stepSplit(bytes, fileName);
  if (split) {
    const slim = { ...split, parts: split.parts.map(({ bytes: _b, ...p }) => (void _b, p)) };
    void lite.putAssembly(fileSha, slim, split.parts.map((p) => p.id)).catch(() => undefined);
  }
  return split;
};

/** Rozpozná formát podle přípony i obsahu a připraví data pro jádro / skicu (sestavu STEP dělí klient jádra `cad`). */
export function prepareImport(file: File, splitter: StepSplitter = defaultSplitter): Promise<ImportResult> {
  return prepareImportWith(file, splitter);
}
