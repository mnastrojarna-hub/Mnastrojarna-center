import { gcFunction } from "./w25gui18/mem-relief";

/** o kolik smí halda WASM narůst uvnitř jednoho požadavku, než dostane úklid prostor */
const BREATHE_STEP = 96 * 1048576;
let base = 0;

/**
 * Oddech uvnitř dlouhého požadavku (vlna 27): mrtvé objekty OCCT maže replicad až v úklidu `FinalizationRegistry` a ten běží
 * jen mezi makroúlohami. Díl s desítkami prvků, přesná stavba stovky dílů nebo tisíce průniků jsou ale JEDEN požadavek bez
 * makroúlohy – halda rostla až ke stropu 4 GB a výpočet spadl. Po každém nárůstu haldy se proto počká na makroúlohu (v Node
 * i s úplným úklidem V8). `heap` = halda WASM v bajtech.
 */
export async function breatheAt(heap: number): Promise<void> {
  if (heap < base) base = heap; // nová instance jádra
  if (heap - base < BREATHE_STEP) return;
  await breatheNow();
  base = heap;
}

/** Oddech hned (průměty dílů: haldu jádra skoro nezvětší, ale nechají desetitisíce drobných objektů). */
export async function breatheNow(): Promise<void> {
  gcFunction()?.();
  for (let i = 0; i < 2; i++) await new Promise<void>((ok) => setTimeout(ok, 0));
}
