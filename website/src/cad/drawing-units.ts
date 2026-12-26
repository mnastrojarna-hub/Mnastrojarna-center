/**
 * Jednotky obsahu listu (vlna 24, R19 – kontrola hotového výstupu): každá čára, ploška a text listu, který patří kótě,
 * popisu, značce, svaru nebo pozici, nese klíč své jednotky `u` („dim:a12“, „callout:a3“, „roughness:a5“, „weld:2“,
 * „pos:4“, „gen:dim:front:t“). Zpětné čtení exportu (cad/drawing-outcheck.ts) podle nich počítá kóty, popisy a značky –
 * jednotka je v souboru jen tehdy, když jsou v něm VŠECHNY její čáry, plošky (šipky) a texty. Zapisovače SVG / DXF / PDF /
 * DWG pole nečtou (soubor se nemění).
 *
 * Čistý modul bez závislostí (importuje ho drawing.ts, drawing-symbols.ts, drawing-welds.ts).
 */

/** Druh jednotky = první část klíče (`dim`, `callout`, `roughness`, `gdt`, `datum`, `note`, `text`, `centerline`, `weld`, `pos`, `gen`). */
export const unitKind = (u: string): string => {
  const i = u.indexOf(":");
  return i < 0 ? u : u.slice(0, i);
};

type Tagged = { u?: string };

/** Označí čáry `polys[p0…]` a texty `texts[t0…]` bez jednotky klíčem `u` (jednotka se nikdy nepřepisuje). */
export function tagUnit(u: string, polys: readonly Tagged[], p0: number, texts: readonly Tagged[], t0: number): void {
  for (let i = p0; i < polys.length; i++) if (!polys[i].u) (polys[i] as Tagged).u = u;
  for (let i = t0; i < texts.length; i++) if (!texts[i].u) (texts[i] as Tagged).u = u;
}
