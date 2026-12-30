/**
 * Tabulka děr výkresu (vlna 15, B12 – tabulka je místem poloh děr: `kótovat díry tabulka`, automatika u desek s mnoha
 * dírami, listy s tabulkou děr). Čisté funkce bez jádra:
 * - `holeTableRows`: řádky z kružnic válcových ploch pohledu (drawing.ts `holeRowsOf`, jeden řádek na válec) se sloučí
 *   podle středu – souosé válce téže díry (zahloubení nad vrtákem) jsou JEDEN řádek „Ø8 ⌴Ø14“, ne další díra na téže
 *   poloze; závitová díra (vrták podle závitů dílu – `DrawingMeta.threads`, jako popisy děr ve výkresu) nese označení závitu
 *   „M8“ místo průměru vrtáku. Značky po druzích popisu (A1, A2 … B1 …), počet kusů podle popisu. Řádky, které už sloučil
 *   výtah děr (`steps` = větší souosé průměry, `thread` = závit – balík díry), se berou tak, jak jsou.
 * - velká deska (víc než HOLE_SPLIT děr): `holeKinds` = popis každého druhu jednou u písmene, `holeTableColumns` = polohy (značka,
 *   X, Y) v pěti skupinách sloupců v šířce razítka.
 */
import type { HoleRow } from "./drawing";
import type { Vec2, Vec3 } from "./types";

/** nad tolik děr má tabulka popis druhů děr zvlášť a polohy ve skupinách sloupců */
export const HOLE_SPLIT = 16;
const GROUPS = 5;
/** od tolika děr je deska „velká“ (RZ28-08): `výkres auto` jde rovnou na tabulku děr a tabulka smí mít bloky vedle razítka */
export const HOLE_MANY = 60;

/** díra modelu: bod na ose, směr vrtání, úplný popis; `sided` = záleží, z které strany (slepá, zahloubená) */
export type HoleText = { p: Vec3; dir: Vec3; text: string; sided: boolean };

/** písmeno druhu díry: A … Z, AA, AB … */
export const kindLetter = (i: number): string => (i >= 26 ? kindLetter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
/** označení závitu bez délky („M8 hl. 12“ → „M8“) */
const threadName = (label: string) => label.replace(/\s+(hl|dl)\..*$/u, "").trim();

/** Řádky tabulky: jeden na polohu díry (souosé válce = zahloubení), závit označením, značky a pořadí podle popisu. */
/** řádek výtahu děr – případně už sloučený (souosé průměry `steps`, závit `thread`) */
type RowIn = HoleRow & { steps?: number[]; thread?: string };

export function holeTableRows(rows: readonly RowIn[], threads: readonly { r: number; label: string }[] = [], textAt?: (c: Vec2) => string | undefined): HoleRow[] {
  const groups: RowIn[][] = [];
  // mřížka po 1 mm – stovky děr bez porovnávání každé s každou (RZ28-08)
  const cells = new Map<string, RowIn[][]>();
  for (const r of rows) {
    const [cx, cy] = [Math.floor(r.c[0]), Math.floor(r.c[1])];
    const same = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => cells.get(`${cx + i},${cy + j}`) ?? []));
    const g = same.find((x) => Math.hypot(x[0].c[0] - r.c[0], x[0].c[1] - r.c[1]) < 1e-2);
    if (g) g.push(r);
    else {
      const n = [r];
      groups.push(n);
      const k = `${cx},${cy}`;
      cells.set(k, [...(cells.get(k) ?? []), n]);
    }
  }
  const merged = groups.map((g) => {
    const ds = [...new Set(g.flatMap((r) => [r.d, ...(r.steps ?? [])]))].sort((a, b) => a - b);
    const d = ds[0];
    const th = threads.find((t) => Math.abs(t.r - d / 2) < 0.03);
    const given = g.find((r) => r.thread)?.thread;
    const name = given ?? (th ? threadName(th.label) : `Ø${fmt(d)}`);
    const cb = ds.length > 1 ? ds[ds.length - 1] : 0;
    const label = cb ? `${name} ⌴Ø${fmt(cb)}` : name;
    const text = textAt?.(g[0].c);
    return { ...g[0], d, label, cb, ...(text ? { text } : {}), kind: `${label}|${text ?? ""}` };
  });
  // druhy popisu podle průměru vrtáku (pak zahloubení, pak text) – značka A pro nejmenší jako dřív
  const kinds = [...new Map(merged.map((m) => [m.kind, m])).values()].sort((a, b) => a.d - b.d || a.cb - b.cb || a.kind.localeCompare(b.kind)).map((m) => m.kind);
  const order = new Map(kinds.map((k, i) => [k, i]));
  const list = merged.sort((a, b) => order.get(a.kind)! - order.get(b.kind)! || a.c[1] - b.c[1] || a.c[0] - b.c[0]);
  const counters: Record<string, number> = {};
  return list.map(({ cb: _cb, kind, ...m }) => {
    void _cb;
    const letter = kindLetter(order.get(kind)!);
    counters[letter] = (counters[letter] ?? 0) + 1;
    return { ...m, tag: `${letter}${counters[letter]}` };
  });
}

/** Rozdělení poloh do skupin sloupců (1, nebo 5 nad HOLE_SPLIT děr); první je nejdelší. */
export function holeTableColumns<T>(rows: readonly T[], split = HOLE_SPLIT): T[][] {
  if (rows.length <= split) return [rows.slice()];
  const per = Math.ceil(rows.length / GROUPS);
  return Array.from({ length: GROUPS }, (_, i) => rows.slice(i * per, (i + 1) * per));
}

/** druhy děr: písmeno, celý popis a počet */
export function holeKinds(rows: readonly HoleRow[]): { letter: string; text: string; n: number }[] {
  const m = new Map<string, { letter: string; text: string; n: number }>();
  for (const r of rows) {
    const letter = r.tag.replace(/\d+$/, "");
    const k = m.get(letter);
    if (k) k.n++;
    else m.set(letter, { letter, text: r.text ?? r.label ?? `Ø${fmt(r.d)}`, n: 1 });
  }
  return [...m.values()];
}

/** počet řádků celé tabulky i se záhlavím */
export const holeTableLines = (rows: readonly HoleRow[]): number => (rows.length > HOLE_SPLIT ? holeKinds(rows).length + 1 : 0) + holeTableColumns(rows)[0].length + 1;

/** tabulka rozdělená do bloků: 0 = nad razítkem (s druhy děr), další vlevo od razítka; `lines` = řádků bloku 0 i se záhlavím */
export type HoleTablePlan = { blocks: HoleRow[][]; lines: number; hidden: number };

/**
 * Tabulka děr velké desky na formát listu (RZ28-08): dokud se vejde nad razítko (`max` řádků), jeden blok; jinak co nejméně
 * bloků vlevo od razítka (`side(řádků bloku 0)` = řádků vedlejšího bloku) a z nich ten nejnižší. Polohy se čtou zleva doprava,
 * poslední jsou nad razítkem. Co se nevejde, je v `hidden` – list to ohlásí.
 */
export function holeTablePlan(rows: readonly HoleRow[], max: number, side: (lines: number) => number, maxSide: number): HoleTablePlan {
  const lines = rows.length ? holeTableLines(rows) : 0;
  if (rows.length < HOLE_MANY || lines <= max) return { blocks: [rows.slice()], lines, hidden: 0 };
  const head = holeKinds(rows).length + 2;
  const cap = (l: number, n: number) => (Math.max(0, l - head) + n * Math.max(0, side(l) - 1)) * GROUPS;
  let n = 1;
  while (n < maxSide && cap(max, n) < rows.length) n++;
  if (maxSide < 1) n = 0;
  let l = max;
  while (l - 1 > head && cap(l - 1, n) >= rows.length) l--;
  const per = Math.max(0, side(l) - 1) * GROUPS;
  const shown = rows.slice(0, cap(l, n));
  // blok nad razítkem je plný, kratší je poslední blok vedle něj
  const cut = shown.length - (l - head) * GROUPS;
  const left = Array.from({ length: n }, (_, i) => shown.slice(i * per, Math.min(cut, (i + 1) * per))).reverse();
  return { blocks: [shown.slice(cut), ...left], lines: l, hidden: rows.length - shown.length };
}

/**
 * Počet kusů řádku (sloupec „Ks“) podle značky: řádek = jedna poloha díry, takže pole 2×2 = 4 řádky po 1 ks (Q-B04 –
 * dřív každý řádek nesl počet všech děr stejného popisu „4×“ a tabulka se četla jako 16 děr). Dva řádky se stejnou značkou
 * (stejná poloha z různých zdrojů) se sečtou.
 */
export function holeTableCounts(rows: readonly HoleRow[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = holeTableKey(r);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}
/** klíč řádku pro holeTableCounts */
export const holeTableKey = (r: HoleRow) => r.tag;
