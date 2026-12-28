/**
 * Soupis projektu (vlna 28, PR28-01): sestava → podsestava → díl → výkres, jak k sobě v dokumentu patří. Týž soupis používá okno,
 * textový příkaz i příkazová řádka. Opakovaný díl je v každé větvi, ale má jeden `key` – vybírá a exportuje se jednou. Bez DOM.
 */
import { sourceKey } from "../assembly";
import { outdatedSheets } from "../drawing-recompute";
import type { AsmComponent, CadDoc } from "../types";
import { componentDoc } from "../w26vykon/sub-export";

export type ItemType = "assembly" | "part" | "drawing" | "draft";
export type ProjectItem = {
  /** klíč výběru; stejný díl ve více větvích má tentýž */
  key: string;
  /** místo ve stromu, jedinečné */
  path: string;
  parent: string | null;
  depth: number;
  name: string;
  type: ItemType;
  number?: string;
  /** kusů v nadřazené sestavě */
  count: number;
  /** poslední známá změna (vydání nebo přepočet výkresu, export modelu); chybí = dokument ji nenese */
  changed?: number;
  /** listů výkresu */
  sheets?: number;
  /** výkres je starší než model */
  stale?: boolean;
  /** normálie nebo nakupovaný díl */
  bought?: boolean;
  /** dokument položky – až když je potřeba (převod souboru na díl) */
  doc: () => CadDoc;
};

const MAX_DEPTH = 24;
const time = (v: unknown): number | undefined => {
  const t = typeof v === "number" ? v : typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(t) && t > 0 ? t : undefined;
};
const latest = (xs: (number | undefined)[]): number | undefined => {
  const l = xs.filter((x): x is number => x !== undefined);
  return l.length ? Math.max(...l) : undefined;
};
const typeOf = (d: CadDoc): ItemType => (d.kind === "assembly" ? "assembly" : d.kind === "draft" ? "draft" : "part");
const boughtOf = (c: AsmComponent): boolean => {
  const k = c.supply?.kind ?? (c.source.kind === "file" ? undefined : c.source.doc.supply?.kind);
  return k === "standard" || k === "buy";
};

/** celý projekt dokumentu `root` v pořadí stromu */
export function projectItems(root: CadDoc): ProjectItem[] {
  const out: ProjectItem[] = [];
  const add = (doc: () => CadDoc, shown: CadDoc | null, o: { key: string; name: string; parent: ProjectItem | null; count: number; type: ItemType; number?: string; bought?: boolean }) => {
    const path = o.parent ? `${o.parent.path}/${out.length}` : "0";
    const item: ProjectItem = { key: o.key, path, parent: o.parent?.path ?? null, depth: o.parent ? o.parent.depth + 1 : 0, name: o.name, type: o.type, count: o.count, doc };
    const number = o.number ?? shown?.props?.number;
    if (number) item.number = number;
    if (o.bought) item.bought = true;
    const changed = latest((shown?.outputs ?? []).map((x) => time((x as { at?: unknown }).at)));
    if (changed) item.changed = changed;
    out.push(item);
    if (shown && shown.kind !== "draft" && shown.drawings?.length) {
      const own = shown.drawings;
      const d: ProjectItem = { key: `${o.key}#v`, path: `${path}/v`, parent: path, depth: item.depth + 1, name: own.length === 1 ? own[0].name || o.name : o.name, type: "drawing", count: 1, sheets: own.length, doc };
      const at = latest(own.flatMap((s) => [time((s.issued as { at?: unknown } | undefined)?.at)]));
      if (at) d.changed = at;
      if (outdatedSheets(shown).length) d.stale = true;
      out.push(d);
    }
    return item;
  };
  const walk = (d: CadDoc, parent: ProjectItem, depth: number) => {
    if (d.kind !== "assembly" || depth > MAX_DEPTH) return;
    const seen = new Map<string, { c: AsmComponent; n: number }>();
    for (const c of d.components ?? []) {
      const key = `${sourceKey(c.source)}|${c.name}`;
      const hit = seen.get(key);
      if (hit) hit.n++;
      else seen.set(key, { c, n: 1 });
    }
    for (const [key, { c, n }] of seen) {
      const src = c.source;
      const shown = src.kind === "file" ? null : src.doc;
      const item = add(() => componentDoc(c), shown, { key: short(key), name: c.name, parent, count: n, type: src.kind === "asm" ? "assembly" : "part", ...(c.number ? { number: c.number } : {}), ...(boughtOf(c) ? { bought: true } : {}) });
      if (src.kind === "asm") walk(src.doc, item, depth + 1);
    }
  };
  walk(root, add(() => root, root, { key: "root", name: root.name, parent: null, count: 1, type: typeOf(root) }), 1);
  return out;
}

/** krátký stálý otisk klíče (klíč zdroje dílu má i stovky kB) */
function short(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}${s.length.toString(36)}`;
}

/** položka a celá větev pod ní */
export const branchKeys = (items: readonly ProjectItem[], path: string): string[] => items.filter((x) => x.path === path || x.path.startsWith(`${path}/`)).map((x) => x.key);

export type SortBy = "tree" | "name" | "type" | "changed";
const TYPE_ORDER: ItemType[] = ["assembly", "part", "drawing", "draft"];
/** řádky okna: hledání podle názvu a čísla, řazení po sloupcích (mimo strom je každá položka jednou) */
export function projectRows(items: readonly ProjectItem[], o: { find?: string; sort?: SortBy; desc?: boolean; types?: readonly ItemType[] } = {}): ProjectItem[] {
  const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = plain(o.find?.trim() ?? "");
  let rows = items.filter((x) => (!o.types?.length || o.types.includes(x.type)) && (!q || plain(`${x.name} ${x.number ?? ""}`).includes(q)));
  const sort = o.sort ?? "tree";
  if (sort !== "tree") {
    const once = new Map(rows.map((x) => [x.key, x] as const).reverse());
    const cmp = (a: ProjectItem, b: ProjectItem) => (sort === "changed" ? (a.changed ?? 0) - (b.changed ?? 0) : sort === "type" ? TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) : 0) || a.name.localeCompare(b.name, undefined, { numeric: true });
    rows = [...once.values()].sort(cmp);
    if (o.desc) rows.reverse();
  }
  return rows;
}
