/**
 * VE28-11: náhrada „../build“ na webu (scripts/rezy-startu.mjs). Stavba modelu z historie prvků.
 * Stránka tyhle funkce nikdy nevolá, jen je mají její moduly v importech – knihovnu geometrie si drží až výpočetní vlákno, které
 * jména při svém startu naplní (`fill`, cad.worker.ts). Chybějící jméno hlídá rezy.test.ts.
 */
import type * as M from "../build";

export let FONT_FAMILY: typeof M.FONT_FAMILY;
export let THREAD_HINT: typeof M.THREAD_HINT;
export let applyMode: typeof M.applyMode;
export let axisPlane: typeof M.axisPlane;
export let buildDoc: typeof M.buildDoc;
export let buildShape: typeof M.buildShape;
export let cachedSteps: typeof M.cachedSteps;
export let carryBuildCache: typeof M.carryBuildCache;
export let clearBuildCache: typeof M.clearBuildCache;
export let combine: typeof M.combine;
export let compoundOf: typeof M.compoundOf;
export let deepCopy: typeof M.deepCopy;
export let faceInfo: typeof M.faceInfo;
export let lastStep: typeof M.lastStep;
export let meshArrays: typeof M.meshArrays;
export let needSketch: typeof M.needSketch;
export let planeOf: typeof M.planeOf;
export let profileSketch: typeof M.profileSketch;
export let settleFinal: typeof M.settleFinal;
export let shapeResult: typeof M.shapeResult;
export let sketchDrawing: typeof M.sketchDrawing;
export let sketchPathWire: typeof M.sketchPathWire;
export let sketchWires: typeof M.sketchWires;
export let threadProfile: typeof M.threadProfile;

export function fill(m: typeof M): void {
  ({ FONT_FAMILY, THREAD_HINT, applyMode, axisPlane, buildDoc, buildShape, cachedSteps, carryBuildCache, clearBuildCache, combine, compoundOf, deepCopy, faceInfo, lastStep, meshArrays, needSketch, planeOf, profileSketch, settleFinal, shapeResult, sketchDrawing, sketchPathWire, sketchWires, threadProfile } = m);
}
