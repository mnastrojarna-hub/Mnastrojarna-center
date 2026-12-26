/**
 * Příprava importu v aplikaci: `prepareImport` s výchozím dělením velké sestavy STEP klientem jádra prohlížeče (`cad`).
 * Vše ostatní je v import-core.ts (načítá ho i engine v Node – bez `client.ts`, CAD-HEADLESS-NAVRH.md kap. 2.2, 2.5).
 */
import { BLOB_PREFIX, hasBlob, onBlobsLater } from "../blobs";
import { backParts } from "../w26vykon/read-slices";
import type { ProductSlices } from "./step-tree";
import { perfMark } from "../perf-log";
import { prepareImportWith, type ImportResult, type StepFileSplitter, type StepSplitter } from "./import-core";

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

/** úseky souboru v záznamu mezipaměti (JSON): hlavička a konec jako text, úseky jako čísla */
type SavedSlices = { h: string; r: number[]; t: string; n: number };
const packSlices = (s: ProductSlices): SavedSlices => ({ h: new TextDecoder().decode(s.head), r: [...s.ranges], t: new TextDecoder().decode(s.tail), n: s.size });
const openSlices = (s: SavedSlices): ProductSlices => ({ head: new TextEncoder().encode(s.h), ranges: Float64Array.from(s.r), tail: new TextEncoder().encode(s.t), size: s.n });

/** Velký soubor (A5) po blocích z disku; známá sestava se z mezipaměti otevře bez indexování – úseky dílů už zná. */
const bigSplitter: StepFileSplitter = async (file, fileName) => {
  const { cad } = await import("../client");
  const { liteCache } = await import("../w26vykon/lite-idb");
  const lite = liteCache();
  if (!lite) return backParts(file, await cad.stepSplitFile(file, fileName));
  type Split = NonNullable<Awaited<ReturnType<typeof cad.stepSplitFile>>>;
  type Saved = Omit<Split, "parts"> & { parts: (Omit<Split["parts"][number], "bytes" | "slices"> & { s: SavedSlices })[] };
  const { beginOpen } = await import("../w26vykon/open-progress");
  const { CadCancelled } = await import("../kernel-client");
  let stop = false;
  const run = beginOpen("stepSplit", Math.ceil(file.size / 1048576), () => (stop = true), "index");
  let fileSha: string;
  try {
    fileSha = await lite.blobSha(file, (n) => {
      if (stop) throw new CadCancelled();
      run.step(Math.floor(n / 1048576));
    });
  } finally {
    run.end();
  }
  const known = await lite.getAssembly<Saved>(fileSha).catch(() => null);
  if (known) {
    perfMark("ui.lite.assembly", 0, { parts: known.parts.length });
    return backParts(file, { ...known, parts: known.parts.map(({ s, ...p }) => ({ ...p, slices: openSlices(s), bytes: new Uint8Array(0) })) });
  }
  const split = backParts(file, await cad.stepSplitFile(file, fileName));
  if (split) {
    const slim: Saved = { ...split, parts: split.parts.map(({ bytes: _b, slices, ...p }) => (void _b, { ...p, s: packSlices(slices!) })) };
    // otisky dílů se počítají až při ukládání sítí – soubor se kvůli nim před prvním obrazem nečte podruhé
    lite.afterPut(() => lite.putAssembly(fileSha, slim, split.parts.map((p) => p.id)));
  }
  return split;
};

/** Rozpozná formát podle přípony i obsahu a připraví data pro jádro / skicu (sestavu STEP dělí klient jádra `cad`). */
export function prepareImport(file: File, splitter: StepSplitter = defaultSplitter): Promise<ImportResult> {
  return prepareImportWith(file, splitter, splitter === defaultSplitter ? bigSplitter : undefined);
}
