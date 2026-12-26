/**
 * Vlna 26 (V26-11): úroveň kusovníku a pozic listu sestavy – po dílech (`parts`, i díly podsestav) nebo po podsestavách
 * (`subs`, podsestava = jeden řádek a jedna pozice). Volba `bomLevel` patří listu; bez ní platí přepínač okna (výchozí díly).
 * Doplňky (`DrawingExtras.atLevel`) umí spočítat obě úrovně, list si vybere svou – kusovník a pozice jsou vždy ze stejné.
 */
import type { DrawingExtras } from "../drawing-agent";
import type { BalloonItem, BomItem, DrawingOptions, GenEdit } from "../drawing";
import type { AsmComponent, CadDoc, DrawingDoc } from "../types";

export type BomLevel = "parts" | "subs";
export type LevelSet = { bom: BomItem[]; balloons: BalloonItem[] };

type Opts = Pick<Partial<DrawingOptions>, "bomLevel">;
const isLevel = (v: unknown): v is BomLevel => v === "parts" || v === "subs";

/** sestava má v nejvyšší úrovni podsestavu – jinak jsou obě úrovně totéž a volba se nenabízí */
export const hasSubs = (doc: Pick<CadDoc, "kind" | "components">): boolean => doc.kind === "assembly" && !!doc.components?.some((c) => c.source.kind === "asm");

/** platná úroveň listu: volba listu, jinak úroveň doplňků (přepínač okna), jinak díly */
export const levelOf = (o: Opts, fallback?: BomLevel): BomLevel => (isLevel(o.bomLevel) ? o.bomLevel : (fallback ?? "parts"));

/** kusovník a pozice pro list s volbami `o` */
export function levelExtras(x: Pick<DrawingExtras, "bom" | "balloons" | "level" | "atLevel"> | undefined, o: Opts): { bom?: BomItem[]; balloons?: BalloonItem[] } {
  if (!x) return {};
  if (!isLevel(o.bomLevel) || o.bomLevel === (x.level ?? "parts") || !x.atLevel) return { bom: x.bom, balloons: x.balloons };
  return x.atLevel(o.bomLevel);
}

/** úroveň výstupu mimo list (kusovník CSV, protokol, seznam náhledu): první list sestavy, který kusovník ukazuje */
export function docLevel(doc: Pick<CadDoc, "drawings">): Opts {
  const o = (doc.drawings ?? []).map((s) => s.options as Partial<DrawingOptions>).find((x) => x.bomTable !== false && isLevel(x.bomLevel));
  return o ? { bomLevel: o.bomLevel } : {};
}

const onlyPos = <T>(r: Record<string, T> | undefined): Record<string, T> | undefined => {
  if (!r) return r;
  const e = Object.entries(r).filter(([k]) => !k.startsWith("pos:"));
  return e.length ? Object.fromEntries(e) : undefined;
};

/**
 * Volby po změně úrovně: čísla pozic patří jiným položkám, proto ruční posuny, zámky, skrytí a přiřazení pozic pohledům zaniknou.
 * `dropped` = kolik úprav zaniklo (hláška). Shodná úroveň nic nezahodí.
 */
export function switchLevel<T extends Partial<DrawingOptions>>(o: T, level: BomLevel, fallback?: BomLevel): { options: T; dropped: number } {
  const next: T = { ...o, bomLevel: level };
  if (levelOf(o, fallback) === level) return { options: next, dropped: 0 };
  const g = o.genEdit;
  const keys = new Set([...(g?.off ?? []), ...Object.keys(g?.move ?? {}), ...Object.keys(g?.lock ?? {})].filter((k) => k.startsWith("pos:")));
  for (const p of Object.keys(o.balloonViews ?? {})) keys.add(`pos:${p}`);
  if (!keys.size) return { options: next, dropped: 0 };
  delete next.balloonViews;
  if (g) {
    const off = g.off?.filter((k) => !k.startsWith("pos:"));
    const [move, lock] = [onlyPos(g.move), onlyPos(g.lock)];
    const ng = { ...g } as Partial<GenEdit>;
    delete ng.off;
    delete ng.move;
    delete ng.lock;
    if (off?.length) ng.off = off;
    if (move) ng.move = move;
    if (lock) ng.lock = lock;
    if (Object.keys(ng).length) next.genEdit = ng as GenEdit;
    else delete next.genEdit;
  }
  return { options: next, dropped: keys.size };
}

/**
 * Úroveň platí pro celý výkres: list pohledů a list „Kusovník“ (`výkres kusovník list`) musí číslovat stejně. Vrátí listy
 * `ks` (indexy téhož výkresu) s novou úrovní a počet zaniklých úprav pozic.
 */
export function switchSheets(list: readonly DrawingDoc[], ks: readonly number[], level: BomLevel, fallback?: BomLevel): { list: DrawingDoc[]; dropped: number } {
  let dropped = 0;
  const out = list.map((s, i) => {
    if (!ks.includes(i)) return s;
    const r = switchLevel(s.options as Partial<DrawingOptions>, level, fallback);
    dropped += r.dropped;
    return { ...s, options: r.options as unknown as Record<string, unknown> };
  });
  return { list: out, dropped };
}

/** podsestavy sestavy (i zanořené, hlubší dřív) – každá různá jednou; `key` = otisk zdroje */
export function subAssemblies(asm: Pick<CadDoc, "components">, key: (c: AsmComponent) => string, topOnly = false): { name: string; doc: CadDoc; top: boolean }[] {
  const out = new Map<string, { name: string; doc: CadDoc; top: boolean }>();
  const walk = (comps: readonly AsmComponent[], depth: number) => {
    for (const c of comps) {
      if (c.source.kind !== "asm") continue;
      if (!topOnly && depth < 16) walk(c.source.doc.components ?? [], depth + 1);
      const name = c.source.doc.name?.trim() || c.name;
      const k = `${key(c)}|${name}`;
      const had = out.get(k);
      if (had) had.top ||= depth === 0;
      else out.set(k, { name, doc: c.source.doc, top: depth === 0 });
    }
  };
  walk(asm.components ?? [], 0);
  return [...out.values()];
}
