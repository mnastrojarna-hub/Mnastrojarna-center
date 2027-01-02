/**
 * Stroj textových příkazů v prohlížeči až na požádání (VE28-11): parser, příkazy, kontroly a závěr běhu jsou pětina programu
 * stránky a kdo jen kreslí myší, je nepotřebuje. Stáhne se s prvním během, při otevření konzole, nebo v klidu po startu.
 * Lehké volby běhu (kontrola protokolu) jsou v engine/run-options.ts – ty stránka drží od začátku.
 */
import { yieldNow } from "../yield-main";

type TextEngine = typeof import("../engine/run-protocol");
let running: Promise<TextEngine> | null = null;

/**
 * Spuštění celého stroje naráz zastavilo okno (na mobilu i přes vteřinu) – zrovna když člověk otevřel sestavu a chtěl s ní točit.
 * Moduly se proto spustí po částech od nejnižších a mezi nimi dostane slovo okno. Pořadí: kdo je vpředu, toho další jen použije.
 */
const PARTS: (() => Promise<unknown>)[] = [
  () => import("../library"),
  () => import("../drawing-overlaps"),
  () => import("../drawing"),
  () => import("../w27vykres/view-cmd"),
  () => import("../drawing-agent"),
  () => import("../agent-drawing-views"),
  () => import("../agent"),
  () => import("../w28provazani/report"),
  () => import("../engine/run"),
];

async function start(): Promise<TextEngine> {
  for (const part of PARTS) {
    await part();
    await yieldNow();
  }
  return import("../engine/run-protocol");
}

export function loadTextEngine(): Promise<TextEngine> {
  running ??= start().catch((e) => {
    running = null; // výpadek sítě: příště znovu
    throw e;
  });
  return running;
}
