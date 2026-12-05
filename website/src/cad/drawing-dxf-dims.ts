/**
 * Kóty DXF jako entity DIMENSION (TXT-08, kolo 4): toDxf (cad/drawing.ts) zapíše kótu s definicí jako DIMENSION, jejíž
 * geometrie (čáry, šipky, text) leží v anonymním bloku *Dn oddílu BLOCKS – jako AutoCAD. Čtečky listu, které berou jen
 * oddíl ENTITIES (zpětné čtení R19 – cad/drawing-readback.ts), dostanou soubor, kde je každá DIMENSION nahrazená
 * entitami svého bloku (souřadnice bloku kóty jsou souřadnice výkresu, bod vložení 0,0).
 */

type Pair = [string, string];

/**
 * DXF (ASCII) → týž DXF, v ENTITIES místo každé DIMENSION s blokem entity tohoto bloku; bez DIMENSION beze změny.
 * Jako v CADu: kóta na skryté hladině (`hiddenLayer`) nebo neviditelná (60 = 1) se nevykreslí vůbec; entity bloku na
 * hladině „0“ převezmou hladinu kóty.
 */
export function inlineDimBlocks(dxf: string, hiddenLayer?: (layer: string) => boolean): string {
  if (!/\r?\nDIMENSION\r?\n/.test(dxf) || !/\r?\nBLOCKS\r?\n/.test(dxf)) return dxf;
  const L = dxf.split(/\r?\n/);
  const pairs: Pair[] = [];
  for (let i = 0; i + 1 < L.length; i += 2) pairs.push([L[i].trim(), L[i + 1]]);
  const is0 = (p: Pair | undefined, v: string) => !!p && p[0] === "0" && p[1].trim() === v;
  // bloky: název → páry entit mezi hlavičkou BLOCK a ENDBLK
  const blocks = new Map<string, Pair[]>();
  const bs = pairs.findIndex((p, i) => p[0] === "2" && p[1].trim() === "BLOCKS" && is0(pairs[i - 1], "SECTION"));
  if (bs < 0) return dxf;
  for (let i = bs + 1; i < pairs.length && !is0(pairs[i], "ENDSEC"); i++) {
    if (!is0(pairs[i], "BLOCK")) continue;
    let name = "";
    let j = i + 1;
    for (; j < pairs.length && pairs[j][0] !== "0"; j++) if (pairs[j][0] === "2") name = pairs[j][1].trim();
    const ents: Pair[] = [];
    for (; j < pairs.length && !is0(pairs[j], "ENDBLK"); j++) ents.push(pairs[j]);
    if (name) blocks.set(name, ents);
    i = j;
  }
  const es = pairs.findIndex((p, i) => p[0] === "2" && p[1].trim() === "ENTITIES" && is0(pairs[i - 1], "SECTION"));
  if (es < 0 || !blocks.size) return dxf;
  const out: Pair[] = pairs.slice(0, es + 1);
  let i = es + 1;
  for (; i < pairs.length && !is0(pairs[i], "ENDSEC"); ) {
    let j = i + 1;
    for (; j < pairs.length && pairs[j][0] !== "0"; j++);
    const ent = pairs.slice(i, j);
    const blk = is0(ent[0], "DIMENSION") ? blocks.get(ent.find((p) => p[0] === "2")?.[1].trim() ?? "") : undefined;
    if (blk) {
      const layer = ent.find((p) => p[0] === "8")?.[1].trim() ?? "0";
      const off = ent.some((p) => p[0] === "60" && p[1].trim() === "1") || !!hiddenLayer?.(layer);
      if (!off) out.push(...blk.map((p): Pair => (p[0] === "8" && p[1].trim() === "0" ? ["8", layer] : p)));
    } else out.push(...ent);
    i = j;
  }
  out.push(...pairs.slice(i));
  return out.map(([c, v]) => `${c}\n${v}`).join("\n") + "\n";
}
