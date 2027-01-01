/** Matice pro valivá ložiska KM a jejich pojistné podložky MB (LT28-19: náprava kola podvozku). */
import { tr } from "../i18n";
import { uid, type Feature, type Vec2 } from "../types";
import { has, nums } from "./parse-util";
import type { Family } from "./types";
import { box, cyl, part, revolveProfile, str, tube } from "./util";

/** DIN 981 / ISO 2982-2: označení, závit d×P, D3 (vnější), D4 (čelo), B (šířka), b (drážka), h (hloubka drážky). */
const KM_ROWS = `
0 10 0.75 18 13 4 3 2
1 12 1 22 17 4 3 2
2 15 1 25 21 5 4 2
3 17 1 28 24 5 4 2
4 20 1 32 26 6 4 2
5 25 1.5 38 32 7 5 2
6 30 1.5 45 38 7 5 2
7 35 1.5 52 44 8 5 2
8 40 1.5 58 50 9 6 2.5
9 45 1.5 65 56 10 6 2.5
10 50 1.5 70 61 11 6 2.5
11 55 2 75 67 11 7 3
12 60 2 80 73 11 7 3
13 65 2 85 79 12 7 3
14 70 2 92 85 12 8 3.5
15 75 2 98 90 13 8 3.5
16 80 2 105 95 15 8 3.5
17 85 2 110 102 16 8 3.5
18 90 2 120 108 16 10 4
19 95 2 125 113 17 10 4
20 100 2 130 120 18 10 4
21 105 2 140 126 18 12 5
22 110 2 145 133 19 12 5
23 115 2 150 137 19 12 5
24 120 2 155 138 20 12 5
25 125 2 160 148 21 12 5
26 130 2 165 149 21 12 5
27 135 2 175 160 22 14 6
28 140 2 180 160 22 14 6
29 145 2 190 171 24 14 6
30 150 2 195 171 24 14 6
31 155 3 200 182 25 16 7
32 160 3 210 182 25 16 7
33 165 3 210 193 26 16 7
34 170 3 220 193 26 16 7
36 180 3 230 203 27 18 8
38 190 3 240 214 28 18 8
40 200 3 250 226 29 18 8
`;
/** DIN 5406: označení, D1 (díra), K (jazýček – protější strana díry), E (šířka jazýčku), t, S (šířka zubu), D4, D5 (přes zuby), počet zubů. */
const MB_ROWS = `
0 10 8.5 3 1 3 13 21 9
1 12 10.5 3 1 3 17 25 9
2 15 13.5 4 1 4 21 28 13
3 17 15.5 4 1 4 24 32 13
4 20 18.5 4 1 4 26 36 13
5 25 23 5 1.2 5 32 42 13
6 30 27.5 5 1.2 5 38 49 13
7 35 32.5 6 1.2 5 44 57 15
8 40 37.5 6 1.2 6 50 62 15
9 45 42.5 6 1.2 6 56 69 17
10 50 47.5 6 1.2 6 61 74 17
11 55 52.5 8 1.2 7 67 81 17
12 60 57.5 8 1.5 7 73 86 17
13 65 62.5 8 1.5 7 79 92 19
14 70 66.5 8 1.5 8 85 98 19
15 75 71.5 8 1.5 8 90 104 19
16 80 76.5 10 1.8 8 95 112 19
17 85 81.5 10 1.8 8 102 119 19
18 90 86.5 10 1.8 10 108 126 19
19 95 91.5 10 1.8 10 113 133 19
20 100 96.5 12 1.8 10 120 142 19
21 105 100.5 12 1.8 12 126 145 19
22 110 105.5 12 2 12 133 154 19
23 115 110.5 12 2 12 137 159 19
24 120 115 14 2 12 138 164 19
25 125 120 14 2 12 148 170 19
26 130 125 14 2 12 149 175 19
27 135 130 14 2 14 160 185 19
28 140 135 16 2 14 160 192 19
29 145 140 16 2 14 171 202 19
30 150 145 16 2 14 171 205 19
31 155 147.5 16 2.5 16 182 212 19
32 160 154 18 2.5 16 182 217 19
33 165 157.5 18 2.5 16 193 222 19
34 170 164 18 2.5 16 193 232 19
36 180 174 20 2.5 18 203 242 19
38 190 184 20 2.5 18 214 252 19
40 200 194 20 2.5 18 226 262 19
`;
const rowsOf = <K extends string>(text: string, pre: string, keys: readonly K[]): Record<string, Record<K, number>> =>
  Object.fromEntries(text.trim().split("\n").map((l) => {
    const [no, ...v] = l.split(" ");
    return [pre + no, Object.fromEntries(keys.map((k, i) => [k, Number(v[i])])) as Record<K, number>];
  }));
export const KM = rowsOf(KM_ROWS, "KM", ["d", "P", "D3", "D4", "B", "b", "h"]);
export const MB = rowsOf(MB_ROWS, "MB", ["D1", "K", "E", "t", "S", "D4", "D5", "n"]);

const columns = (keys: string[]) => keys.map((k) => ({ key: k, label: k }));
/** „KM 28“, „KM28“, „matice KM 28“; velikost mimo řadu se nenabídne jako jiná */
const parse = (pre: string, table: Record<string, unknown>, words: string[]): Family["parse"] => (q) => {
  const no = q.match(new RegExp(`(?:^|[^a-z])${pre}[ -]?(\\d{1,2})(?!\\d)`))?.[1];
  const code = no && `${pre.toUpperCase()}${Number(no)}`;
  if (code) return table[code] ? { values: { code }, score: 1 } : null;
  return has(q, ...words) && !nums(q).length ? { values: {}, score: 0.6 } : null;
};

export const bearingNut: Family = {
  id: "din981",
  name: "Matice KM pro ložiska",
  group: "Ložiska",
  icon: "tube",
  standards: ["DIN 981", "ISO 2982-2"],
  keywords: ["matice km", "lozna matice", "loziskova matice", "kruhova matice s drazkami", "lock nut km", "bearing lock nut", "nutmutter", "din 981"],
  params: [{ key: "code", label: tr("Označení"), kind: "enum", options: Object.entries(KM).map(([v, r]) => ({ v, l: `${v} (M${r.d}×${r.P})` })), default: "KM5" }],
  sizes: { key: "code", columns: columns(["d", "P", "D3", "D4", "B", "b", "h"]), rows: Object.entries(KM).map(([code, v]) => ({ code, ...v })) },
  parse: parse("km", KM, ["matice km", "lozna matice", "loziskova matice", "nutmutter", "bearing lock nut", "din 981"]),
  describe: (v) => `DIN 981 – ${v.code} – M${KM[str(v.code)]?.d}×${KM[str(v.code)]?.P}`,
  make: (v) => {
    const code = KM[str(v.code)] ? str(v.code) : "KM5";
    const { d, P, D3, D4, B, b, h } = KM[code];
    const size = `M${d}x${P}`;
    const bore = d - 1.0825 * P;
    const c = ((D3 - D4) / 2) * Math.tan(Math.PI / 6); // sražení 30° k čelu D4
    const profile: Vec2[] = [[bore / 2, 0], [D3 / 2, 0], [D3 / 2, B - c], [D4 / 2, B], [bore / 2, B]];
    const slot: Feature = box(tr("Drážka"), [h + 1, b, B + 2], [(D3 - h + 1) / 2, 0, B / 2], "cut");
    const f: Feature[] = [
      ...revolveProfile("Matice", profile, "new"),
      slot,
      { id: uid(), name: tr("Drážky"), type: "pattern", featureId: slot.id, kind: "circular", count: 4, angle: 360, axis: "Z", center: [0, 0, 0] },
      { id: uid(), name: `Závit ${size}`, type: "thread", designation: size, position: [0, 0, 0], axis: "Z", length: B, modeled: false },
    ];
    return part(tr("Matice {0} DIN 981", code), "ocel", f, `DIN 981 – ${code} – M${d}×${P}`, "#3a3f45");
  },
};

export const bearingLockWasher: Family = {
  id: "din5406",
  name: "Pojistná podložka MB k matici KM",
  group: "Ložiska",
  icon: "tube",
  standards: ["DIN 5406", "ISO 2982-2"],
  keywords: ["podlozka mb", "pojistna podlozka mb", "lock washer mb", "tab washer", "sicherungsblech", "din 5406"],
  params: [{ key: "code", label: tr("Označení"), kind: "enum", options: Object.entries(MB).map(([v, r]) => ({ v, l: `${v} (Ø${r.D1})` })), default: "MB5" }],
  sizes: { key: "code", columns: columns(["D1", "K", "E", "t", "S", "D4", "D5", "n"]), rows: Object.entries(MB).map(([code, v]) => ({ code, ...v })) },
  parse: parse("mb", MB, ["podlozka mb", "pojistna podlozka mb", "sicherungsblech", "tab washer", "din 5406"]),
  describe: (v) => `DIN 5406 – ${v.code} – Ø${MB[str(v.code)]?.D1}`,
  make: (v) => {
    const code = MB[str(v.code)] ? str(v.code) : "MB5";
    const { D1, K, E, t, S, D4, D5, n } = MB[code];
    const tip = K - D1 / 2; // konec vnitřního jazýčku od osy
    const from = D4 / 2 - S / 4; // zub začíná uvnitř věnce, ať se spojí i v rozích
    const tooth: Feature = box(tr("Zub"), [D5 / 2 - from, S, t], [(D5 / 2 + from) / 2, 0, t / 2], "add");
    const f: Feature[] = [
      tube("Podložka", D4, D1, t, 0, "new"),
      tooth,
      { id: uid(), name: tr("Zuby"), type: "pattern", featureId: tooth.id, kind: "circular", count: n, angle: 360, axis: "Z", center: [0, 0, 0] },
      cyl(tr("Díra"), D1, t + 2, -1, "cut"),
      box(tr("Jazýček"), [D1 / 2 + E / 4 - tip, E, t], [-(D1 / 2 + E / 4 + tip) / 2, 0, t / 2], "add"),
    ];
    return part(tr("Podložka {0} DIN 5406", code), "ocel", f, `DIN 5406 – ${code}`, "#9aa4ae");
  },
};

export const LOCKNUTS: Family[] = [bearingNut, bearingLockWasher];
