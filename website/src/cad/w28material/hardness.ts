/**
 * NM28-01: převod tvrdosti a pevnosti nelegovaných a nízkolegovaných ocelí podle tabulky EN ISO 18265 (dříve DIN 50150),
 * v podobě otištěné v de.wikipedia.org/wiki/Härte (čteno 1. 1. 2027; celá čísla HRC, proto přesnost ±1 HRC).
 * Mimo tabulku se nic neodhaduje. Pro nerezy, nástrojové oceli, hliník a měď tabulka neplatí.
 * U HV 300, 380 a 485 zdroj tiskne HB 276, 376 a 451, mimo řadu sousedů i mimo HB = 0,95 · HV – hodnoty HB těch řádků se nepřebírají.
 */
export type HardnessScale = "HV" | "HB" | "HRB" | "HRC" | "HRA" | "Rm";
const COLS: HardnessScale[] = ["Rm", "HV", "HB", "HRB", "HRC", "HRA"];
const CSV = `,940,,,68,86
,920,,,67,85
,880,,,66,85
,840,,,65,84
,800,,,64,83
,760,,,63,83
,740,,,62,83
,720,,,61,82
,690,,,60,81
,670,,,59,81
2180,650,618,,58,80
2105,630,599,,57,80
2030,610,580,,56,79
1955,590,561,,55,78
1880,570,542,,54,78
1850,560,532,,53,77
1810,550,523,,52,77
1740,530,504,,51,76
1665,510,485,,50,76
1635,500,473,,49,76
1595,490,466,,48,75
1540,485,,,47,75
1485,460,437,,46,74
1420,440,418,,45,73
1350,420,399,,43,72
1290,400,380,,41,71
1250,390,370,,40,71
1220,380,,,39,70
1155,360,342,,37,69
1095,340,323,,34,68
1030,320,304,,32,66
965,300,,,30,65
930,290,276,105,29,65
900,280,266,104,27,64
865,270,257,102,26,63
835,260,247,101,24,62
800,250,238,100,22,62
770,240,228,98,20,61
740,230,219,97,,
705,220,209,95,,
675,210,199,94,,
640,200,190,92,,
610,190,181,90,,
575,180,171,87,,
545,170,162,85,,
510,160,152,82,,
480,150,143,79,,
450,140,133,75,,
415,130,124,71,,
385,120,114,67,,
350,110,105,62,,
320,100,95,56,,
285,90,86,48,,
255,80,76,,,`;
type Row = Partial<Record<HardnessScale, number>>;
/** vzestupně podle HV */
const ROWS: Row[] = CSV.split("\n").reverse().map((l) => Object.fromEntries(l.split(",").flatMap((x, i) => (x ? [[COLS[i], Number(x)]] : []))));

/** hodnota `want` na místě, kde stupnice `by` má hodnotu `v`; stejné sousední hodnoty (HRA po celých) se průměrují; mimo tabulku undefined */
function at(by: HardnessScale, v: number, want: HardnessScale): number | undefined {
  const pts = ROWS.flatMap((r) => (r[by] !== undefined && r[want] !== undefined ? [[r[by] as number, r[want] as number]] : []));
  const same = pts.filter((p) => p[0] === v);
  if (same.length) return same.reduce((s, p) => s + p[1], 0) / same.length;
  const i = pts.findIndex((p) => p[0] > v);
  if (i <= 0) return undefined;
  const [a, b] = [pts[i - 1], pts[i]];
  return a[1] + ((v - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
}

/** rozsah, ve kterém tabulka stupnici zná */
export const hardnessRange = (s: HardnessScale): [number, number] => {
  const v = ROWS.flatMap((r) => r[s] ?? []);
  return [Math.min(...v), Math.max(...v)];
};

/** Převod na všechny stupnice, které tabulka v tom místě má. null = zadaná hodnota leží mimo tabulku. */
export function convertHardness(scale: HardnessScale, value: number): Partial<Record<HardnessScale, number>> | null {
  const [lo, hi] = hardnessRange(scale);
  if (!(value >= lo && value <= hi)) return null;
  const out: Partial<Record<HardnessScale, number>> = {};
  for (const s of COLS) {
    const x = s === scale ? value : at(scale, value, s);
    if (x !== undefined) out[s] = s === scale ? value : Math.round(x);
  }
  return out;
}

/** materiály, pro které tabulka nelegovaných a nízkolegovaných ocelí neplatí (převod se odmítne) */
export const HARDNESS_CLASSES = ["ocel"] as const;
/** smí se pro druh materiálu převádět podle tabulky? Druh podle agent-strict.ts; nástrojové a cementační oceli třídy 1.2xxx mají v normě vlastní tabulky */
export const hardnessApplies = (cls: string | undefined, grade?: string): boolean => (cls === undefined || (HARDNESS_CLASSES as readonly string[]).includes(cls)) && !/^1\.2\d{3}$/.test(grade ?? "");
