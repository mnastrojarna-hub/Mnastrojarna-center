/** Vlna 26 (V26-01): 30 syntetických dílů (hřídel, deska, příruba, pouzdro, drobný, dlouhý) – výchozí list musí vyjít na malý formát. */
export type SeriesPart = { id: string; model: string[] };

const shaft = (n: string, d: number[], l: number[]): SeriesPart => {
  let x = 0;
  const pts = ["0 0"];
  d.forEach((q, i) => {
    pts.push(`${x} ${q / 2}`);
    x += l[i];
    pts.push(`${x} ${q / 2}`);
  });
  pts.push(`${x} 0`, "0 0");
  return { id: `hridel-${n}`, model: [`nový díl "Hřídel ${n}"`, `skica XZ: čára ${pts.join(" ")}`, "rotovat 360 osa X", "materiál 1.0503"] };
};
const plate = (n: string, a: number, b: number, t: number, d: number, e: number, more: string[] = []): SeriesPart => ({
  id: `deska-${n}`,
  model: [`nový díl "Deska ${n}"`, `kvádr ${a} ${b} ${t}`, `díra ${d} skrz v ${e} ${e} v ${a - e} ${e} v ${e} ${b - e} v ${a - e} ${b - e}`, ...more, "materiál 1.0570"],
});
const flange = (n: string, D: number, t: number, d: number, k: number, h: number): SeriesPart => ({
  id: `priruba-${n}`,
  model: [`nový díl "Příruba ${n}"`, `válec ${D} ${t}`, `díra ${d} skrz v 0 0`, `díra ${h} skrz v ${k / 2} 0 v 0 ${k / 2} v ${-k / 2} 0 v 0 ${-k / 2}`, "materiál 1.0570"],
});
const bush = (n: string, D: number, d: number, l: number): SeriesPart => ({ id: `pouzdro-${n}`, model: [`nový díl "Pouzdro ${n}"`, `válec ${D} ${l}`, `díra ${d} skrz v 0 0`, "materiál 1.2842"] });
const tiny = (n: string, a: number, b: number, t: number, d: number): SeriesPart => ({ id: `drobny-${n}`, model: [`nový díl "Drobný ${n}"`, `kvádr ${a} ${b} ${t}`, `díra ${d} skrz v ${a / 2} ${b / 2}`, "materiál 1.2379"] });
const bar = (n: string, a: number, b: number, c: number, d: number, at: string): SeriesPart => ({ id: `dlouhy-${n}`, model: [`nový díl "Dlouhý ${n}"`, `kvádr ${a} ${b} ${c}`, `díra ${d} skrz ${at}`, "materiál 1.0503"] });

export const SERIES: SeriesPart[] = [
  shaft("a", [20, 30], [40, 60]), shaft("b", [15, 25, 18], [20, 50, 30]), shaft("c", [40, 60, 40], [60, 100, 60]), shaft("d", [8, 12], [10, 25]), shaft("e", [30, 45, 35, 25], [30, 40, 50, 30]),
  plate("a", 60, 40, 8, 6.6, 10), plate("b", 100, 100, 20, 11, 15), plate("c", 160, 100, 25, 13.5, 20, ["díra 40 skrz v 80 50"]), plate("d", 250, 180, 30, 17.5, 25), plate("e", 120, 40, 12, 9, 10),
  flange("a", 60, 10, 20, 44, 5.5), flange("b", 90, 12, 30, 70, 6.6), flange("c", 150, 18, 60, 120, 11), flange("d", 200, 20, 80, 165, 13.5), flange("e", 40, 6, 12, 28, 4.5),
  bush("a", 20, 12, 25), bush("b", 40, 25, 40), bush("c", 65, 50, 30), bush("d", 30, 20, 80), bush("e", 12, 6, 10),
  tiny("a", 12, 8, 3, 3), tiny("b", 20, 10, 5, 4), tiny("c", 8, 8, 4, 2.5), tiny("d", 25, 15, 6, 5), tiny("e", 15, 15, 10, 6),
  bar("a", 300, 30, 20, 9, "v 20 15 v 150 15 v 280 15"), bar("b", 20, 200, 10, 6.6, "v 10 20 v 10 180"), bar("c", 180, 25, 25, 8.5, "v 15 12.5 v 165 12.5"), bar("d", 25, 260, 25, 9, "v 12.5 20 v 12.5 240"), bar("e", 400, 40, 20, 11, "v 25 20 v 200 20 v 375 20"),
];
