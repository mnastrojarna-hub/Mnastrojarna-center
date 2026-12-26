/** Data dílu velké sestavy z původního souboru na disku (vlna 26, A5): úseky blízko sebe se čtou najednou. */
import { backBlob } from "../blobs";
import { tr } from "../i18n";
import type { Vec3 } from "../types";
import { notePartSizes } from "./view-budget";
import { joinSlices, type ProductSlices } from "../formats/step-tree";

const GAP = 65536;

/** zpřístupní data dílů velké sestavy z původního souboru (čtou se až na vyžádání) */
export function backParts<R extends { parts: { id?: string; slices?: ProductSlices; box?: [Vec3, Vec3] | null }[] } | null>(file: Blob, split: R): R {
  for (const { id, slices } of split?.parts ?? []) if (id && slices) backBlob(id, slices.size, () => readSlices(file, slices));
  if (split) notePartSizes(split.parts);
  return split;
}

export async function readSlices(file: Blob, p: ProductSlices): Promise<Uint8Array> {
  const r = p.ranges;
  const blocks: { s: number; e: number; b: Uint8Array }[] = [];
  try {
    for (let i = 0; i < r.length; ) {
      const s = r[i];
      let e = r[i + 1];
      for (i += 2; i < r.length && r[i] >= e && r[i] - e <= GAP; i += 2) e = r[i + 1];
      blocks.push({ s, e, b: new Uint8Array(await file.slice(s, e).arrayBuffer()) });
    }
  } catch {
    // prohlížeč odmítne číst soubor, který se od výběru na disku změnil, přesunul nebo smazal
    throw new Error(tr("Původní soubor STEP se od otevření změnil, přesunul nebo smazal – data dílu z něj už nejdou přečíst. Otevřete sestavu znovu."));
  }
  let k = 0;
  return joinSlices(p, (s, e) => {
    while (!(blocks[k].s <= s && e <= blocks[k].e)) k++;
    return blocks[k].b.subarray(s - blocks[k].s, e - blocks[k].s);
  });
}
