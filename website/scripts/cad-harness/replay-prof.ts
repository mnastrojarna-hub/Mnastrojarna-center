/** Měření (VE28): jak dlouho se rozmisťují popisky na listu ukázky z hotových pohledů – `replayOf(web, "postupovy-nastroj")` vrátí ms pro 1. a další běh. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { bomOf, flattenLeaves } from "@/cad/asm-flatten";
import { sheetMeta, sheetOptions } from "@/cad/drawing-agent";
import { bomItemOf, partInfo } from "@/cad/engine/asm-status";
import { balloonItemsOf } from "@/cad/w26vykres/asm-items";
import type { BomLevel, LevelSet } from "@/cad/w26podsestavy/bom-level";
import { examplePart, openExample } from "@/cad/w27ukazky/pack";
import { openSheets, replaySheet } from "@/cad/w27ukazky/sheets";

export async function replayOf(web: string, name: string, times = 2): Promise<{ ms: number[]; svg: string }> {
  const at = (ext: string) => new Uint8Array(readFileSync(path.join(web, "public/cad/ukazky", `${name}.${ext}`)));
  const { doc, blocks } = await openExample(at("mnu"));
  const cache = new Map((await Promise.all(blocks.map(examplePart))).map((p) => [p!.key, p!.result]));
  const leaves = flattenLeaves(doc);
  const set = (l: BomLevel): LevelSet => {
    const b = bomOf(doc, l === "parts", (c) => partInfo(cache, c));
    return { bom: b.map(bomItemOf), balloons: balloonItemsOf(doc, b, leaves, (k) => cache.get(k)?.metrics?.bbox) };
  };
  const file = await openSheets(at("mnv"));
  const meta = sheetMeta(doc, doc.drawings![0], 0, { ...set("parts"), level: "parts", atLevel: set });
  const ms: number[] = [];
  let svg = "";
  for (let i = 0; i < times; i++) {
    const t = performance.now();
    const r = replaySheet(file, doc, meta, sheetOptions(doc.drawings![0]));
    ms.push(Math.round(performance.now() - t));
    svg = JSON.stringify(r);
  }
  return { ms, svg };
}
