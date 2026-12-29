/**
 * Vlna 28 (VE28-12): stejný díl je v souboru sestavy `.mcad` jen jednou. Kolo s 1 411 lopatkami a šrouby neslo postup každého kusu
 * znovu (11,7 MB místo 0,5 MB). Opakované zdroje komponent se přesunou do `sources` a komponenta na ně odkáže
 * `{ "kind": "ref", "ref": "1" }`; při otevření se vrátí na místo – dál v programu se nic nemění. Soubor zůstává čitelný JSON.
 */
import type { AsmComponent, CadDoc, ComponentSource } from "../types";

type Packed = { kind: "ref"; ref: string };
export type SharedSources = Record<string, ComponentSource>;
/** delší text projektu se píše bez odsazení – u sestavy zabíralo přes polovinu souboru */
const INDENT_MAX = 400_000;
export function projectText(file: unknown, space: number | undefined = 1): string {
  const json = JSON.stringify(file);
  return space && json.length < INDENT_MAX ? JSON.stringify(file, null, space) : json;
}
/** kratší zdroj se neodkazuje – odkaz by nic neušetřil */
const MIN = 200;

export function shareSources(doc: CadDoc): CadDoc & { sources?: SharedSources } {
  if (!doc.components?.length) return doc;
  const count = new Map<string, number>();
  const text = new Map<ComponentSource, string>();
  // totožný text i tehdy, když je díl v paměti ve více kopiích
  const visit = (list: readonly AsmComponent[]) => {
    for (const c of list) {
      let t = text.get(c.source);
      if (t === undefined) text.set(c.source, (t = JSON.stringify(c.source)));
      const n = (count.get(t) ?? 0) + 1;
      count.set(t, n);
      if (n === 1 && c.source.kind === "asm") visit(c.source.doc.components ?? []);
    }
  };
  visit(doc.components);
  const sources: SharedSources = {};
  const refs = new Map<string, Packed>();
  const pack = (list: readonly AsmComponent[]): AsmComponent[] =>
    list.map((c) => {
      const t = text.get(c.source)!;
      if (t.length < MIN || count.get(t)! < 2) return c.source.kind === "asm" ? { ...c, source: inside(c.source) } : c;
      let r = refs.get(t);
      if (!r) {
        r = { kind: "ref", ref: String(refs.size + 1) };
        refs.set(t, r);
        sources[r.ref] = inside(c.source);
      }
      return { ...c, source: r as unknown as ComponentSource };
    });
  const inside = (s: ComponentSource): ComponentSource => (s.kind === "asm" && s.doc.components ? { ...s, doc: { ...s.doc, components: pack(s.doc.components) } } : s);
  const components = pack(doc.components);
  return refs.size ? { ...doc, components, sources } : doc;
}

/** opak `shareSources`: komponenty dostanou své zdroje zpět (stejný díl je i v paměti jen jednou) */
export function restoreSources<T extends object>(raw: T): T {
  const { sources, ...doc } = raw as T & { sources?: SharedSources; components?: AsmComponent[] };
  if (!sources || typeof sources !== "object" || !Array.isArray(doc.components)) return raw;
  const done = new Map<string, ComponentSource>();
  const open = (list: AsmComponent[], way: readonly string[]): AsmComponent[] =>
    list.map((c) => {
      const s = c?.source as ComponentSource | Packed | undefined;
      return s ? { ...c, source: source(s, way) } : c;
    });
  const source = (s: ComponentSource | Packed, way: readonly string[]): ComponentSource => {
    if (s.kind !== "ref") return s.kind === "asm" && Array.isArray(s.doc?.components) ? { ...s, doc: { ...s.doc, components: open(s.doc.components, way) } } : s;
    const hit = done.get(s.ref);
    if (hit) return hit;
    if (way.includes(s.ref) || !Object.hasOwn(sources, s.ref)) throw new Error(`mcad: sources ${s.ref}`); // poškozený soubor
    const out = source(sources[s.ref], [...way, s.ref]);
    done.set(s.ref, out);
    return out;
  };
  return { ...doc, components: open(doc.components, []) } as unknown as T;
}
