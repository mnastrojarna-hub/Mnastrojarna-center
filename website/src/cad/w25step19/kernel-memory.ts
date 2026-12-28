/**
 * Vlna 25 kolo 19 (stopa step, N19-02): vyčerpaná paměť jádra se nesmí tvářit jako vada topologie.
 *
 * Zpráva agenta (neutrálně): STEP celé sestavy (stovky těles, tisíce ploch) – přesná kontrola všech těles OK, pak při zpětném
 * načtení souboru „Unsupported topology type: undefined“ a pád „table index is out of bounds“ při haldě WASM ~4083 MB
 * (strop 32bitové WebAssembly je 4096 MB). Obě hlášky jsou průvodní jevy vyčerpané paměti (alokace selže uprostřed čtečky,
 * tvar zůstane prázdný / tabulka funkcí poškozená) – ale protokol je vydával za chybu tvaru nebo obecný pád.
 *
 * Tady: (1) rozpoznání – zpráva o paměti, nebo průvodní hláška pádu při haldě nad `NEAR_LIMIT_MB`; (2) pravdivý text
 * s velikostí haldy a postupem (export po podsestavách / dílech, zavřít ostatní dokumenty, `--max-mem` hlídá limit procesu).
 * Text začíná „out of memory“, aby ho stávající rozpoznání (kernel-errors.ts `isOutOfMemory`) i hlídač CLI chápaly jako paměť.
 */
import * as r from "replicad";
import { tr } from "../i18n";
import { noteBug } from "../w28hlaseni/quiet";

/** strop haldy 32bitové WebAssembly (MB) */
export const WASM_MAX_MB = 4096;
/** nad kolik MB haldy se průvodní hlášky pádu považují za vyčerpanou paměť */
export const NEAR_LIMIT_MB = 3584;

/** hlášky, které při plné haldě provázejí selhanou alokaci (ne vadu tvaru) */
const SYMPTOM = /table index is out of bounds|memory access out of bounds|Unsupported topology type:\s*(?:undefined|null)|null function or function signature mismatch|Aborted\(\)/i;
const OOM = /out of memory|\bOOM\b|Cannot enlarge memory|allocation failed|could not allocate|Array buffer allocation failed/i;

/** začátek textu `kernelMemoryText` (stejný ve všech jazycích – čte ho `isOutOfMemory` i `fatalKernelText`) */
export const MARK = /^out of memory – /;

/** velikost haldy WASM jádra (MB); 0 = neznámá */
export function kernelHeapMB(): number {
  try {
    const oc = r.getOC() as unknown as { HEAPU8?: Uint8Array; wasmMemory?: { buffer: ArrayBuffer } } | undefined;
    return (oc?.HEAPU8?.length ?? oc?.wasmMemory?.buffer.byteLength ?? 0) / 1048576;
  } catch (bug0) {
    noteBug(bug0, "kernel-memory.kernelHeapMB");
    return 0;
  }
}

/** je chyba vyčerpáním paměti jádra? (`heapMB` = velikost haldy v okamžiku chyby) */
export function isKernelMemoryExhausted(message: string, heapMB: number): boolean {
  if (OOM.test(message)) return true;
  return heapMB >= NEAR_LIMIT_MB && SYMPTOM.test(message);
}

/** text chyby pro protokol: paměť jádra, ne topologie – s haldou a postupem */
export function kernelMemoryText(raw: string, heapMB: number): string {
  const heap = heapMB > 0 ? Math.round(heapMB) : null;
  const head = heap
    ? tr("out of memory – jádru CAD došla paměť (halda {0} MB z {1} MB); nejde o vadu topologie modelu", heap, WASM_MAX_MB)
    : tr("out of memory – jádru CAD došla paměť; nejde o vadu topologie modelu");
  const what = tr("Exportujte po podsestavách nebo dílech (otevřít podsestavu / díl a `export step` v něm), zavřete ostatní dokumenty a opakujte. Strop jádra je pevný (32bitová WebAssembly) – `--max-mem` hlídá paměť celého procesu a nezvýší ho.");
  return `${head}. ${what} (${raw.slice(0, 100)})`;
}

/**
 * Chyba operace jádra → je-li to vyčerpaná paměť, pád s pravdivým textem (instance WASM je po selhané alokaci nepoužitelná);
 * jinak null (běžné zpracování chyby).
 */
export function memoryFailure(err: unknown, heapMB = kernelHeapMB()): { fatal: true; message: string } | null {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err ?? "");
  if (!isKernelMemoryExhausted(msg, heapMB)) return null;
  if (MARK.test(err instanceof Error ? err.message : msg)) return { fatal: true, message: err instanceof Error ? err.message : msg };
  return { fatal: true, message: kernelMemoryText(err instanceof Error ? err.message : msg, heapMB) };
}
