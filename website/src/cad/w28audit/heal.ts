/**
 * AU28-27: přesná kontrola odmítá těleso, které je tvarem v pořádku, jen obraz hrany na ploše je mezi body o pár desetimilióntin
 * milimetru vedle (prstenec přeříznutý rovinou, válec přes prstenec). Zápis STEP to před výstupem opravuje od vlny 24; tady se
 * táž oprava použije už na hotový díl, aby se neplatným tělesem nezastavila práce. Plochy, jejich pořadí, rozměry a objem
 * zůstávají; použije se jen výsledek, který přesnou kontrolou projde. Opravené těleso se drží pro další stavby téhož dílu.
 */
import * as r from "replicad";
import { countSub, exactCheck, type ExactCheck } from "../check";
import { EXACT_AUTO_FACES } from "../validity";

type Shape = r.Shape3D;
type Handle = { IsSame(s: unknown): boolean };
const KEEP = 24;
let held: { oc: unknown; raw: Shape; sound: Shape | null }[] = [];

const find = (s: r.AnyShape) => {
  const oc = r.getOC();
  // tělesa předchozího jádra zanikla s ním
  held = held.filter((x) => x.oc === oc);
  return held.find((x) => (x.raw.wrapped as unknown as Handle).IsSame(s.wrapped));
};

/** opravená podoba tělesa `s` z dřívější kontroly (kopie patří volajícímu), jinak null */
export const soundOf = (s: r.AnyShape | null): Shape | null => (held.length && s ? ((find(s)?.sound?.clone() as Shape | undefined) ?? null) : null);

/** zapomene držená tělesa (vyprázdnění mezipaměti stavby) */
export function forgetSound(): void {
  if (!held.length) return; // vyprázdnění mezipaměti běží i před načtením jádra
  const oc = r.getOC();
  for (const x of held) if (x.oc === oc) [x.raw, x.sound].forEach((y) => y?.delete());
  held = [];
}

/** přesná kontrola tělesa; neplatné se zkusí opravit a oprava si drží místo pro `soundOf` */
export async function exactSound(s: r.AnyShape): Promise<ExactCheck> {
  const first = exactCheck(s);
  if (first.valid || first.faces > EXACT_AUTO_FACES || !countSub(s, "SOLID")) return first;
  const t0 = Date.now();
  let row = find(s);
  if (!row) {
    // zpřesnění je potřeba zřídka – do startu vlákna nepatří
    const { repair } = await import("./heal-repair");
    held.push((row = { oc: r.getOC(), raw: s.clone() as Shape, sound: repair(s) }));
    if (held.length > KEEP) for (const x of held.splice(0, held.length - KEEP)) [x.raw, x.sound].forEach((y) => y?.delete());
  }
  return row.sound ? { valid: true, faces: first.faces, badFaces: 0, ms: first.ms + Date.now() - t0 } : first;
}
