/**
 * Stroj textových příkazů v prohlížeči až na požádání (VE28-11): parser, příkazy, kontroly a závěr běhu jsou pětina programu
 * stránky a kdo jen kreslí myší, je nepotřebuje. Stáhne se s prvním během, při otevření konzole, nebo v klidu po startu.
 * Lehké volby běhu (kontrola protokolu) jsou v engine/run-options.ts – ty stránka drží od začátku.
 */
type TextEngine = typeof import("../engine/run-protocol");
let running: Promise<TextEngine> | null = null;

export function loadTextEngine(): Promise<TextEngine> {
  running ??= import("../engine/run-protocol").catch((e) => {
    running = null; // výpadek sítě: příště znovu
    throw e;
  });
  return running;
}
