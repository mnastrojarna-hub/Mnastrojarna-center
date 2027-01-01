/**
 * Textový odkaz na komponentu sestavy (výběr `vyber` / `window.mcad.select` / `selection()` a `měřit`), který vede
 * vždy na tutéž instanci – i když sestava obsahuje víc stejně pojmenovaných komponent (dvakrát vložený díl):
 *
 *   Čep        název, je-li v sestavě jedinečný
 *   Rám/Čep    cesta podsestavou, je-li jedinečná
 *   #2 · #2/Čep  pořadí komponenty nejvyšší úrovně (jako `sestava … #2`), u dílu v podsestavě s cestou uvnitř
 *   #2/Čep#1 · #2/Čep#2  totéž, když je v podsestavě dílů s touž cestou víc: pořadí v ní; `#2/Čep` dál znamená první z nich
 *   K48        přezdívka instance (`vložit … jako "K48"`) – při čtení (`leafByRef`) jako #2
 *
 * Víceznačný název je chyba s výčtem odkazů – nikdy se tiše nevybere první instance.
 */
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import type { Leaf } from "./asm-flatten";

const low = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

type Index = { names: Map<string, number>; paths: Map<string, number>; /** komponenta nejvyšší úrovně + cesta uvnitř → listy v pořadí stromu */ inside: Map<string, Leaf[]> };
const inner = (l: Leaf) => low(l.path.slice(1).join("/"));
const insideKey = (topId: string, path: string) => `${topId}|${path}`;
const indexes = new WeakMap<Leaf[], Index>();
/** počty názvů a cest – jednou na seznam listů (chyba vyjmenuje všechny komponenty, u tisíců by se počítalo na druhou) */
function indexOf(leaves: Leaf[]): Index {
  let x = indexes.get(leaves);
  if (x) return x;
  x = { names: new Map(), paths: new Map(), inside: new Map() };
  const inc = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const l of leaves) {
    inc(x.names, low(l.comp.name));
    inc(x.paths, low(l.path.join("/")));
    const k = insideKey(l.topId, inner(l));
    const same = x.inside.get(k);
    if (same) same.push(l);
    else x.inside.set(k, [l]);
  }
  indexes.set(leaves, x);
  return x;
}
/** díl v podsestavě: cesta uvnitř, u více dílů s touž cestou i pořadí (`Čep#2`; `Čep##2`, když se tak už nějaký díl jmenuje) */
function insideRef(x: Index, l: Leaf): string {
  const path = l.path.slice(1).join("/");
  const same = x.inside.get(insideKey(l.topId, low(path))) ?? [];
  if (same.length < 2) return path;
  const n = same.findIndex((s) => s.id === l.id) + 1;
  let mark = "#";
  while (x.inside.has(insideKey(l.topId, low(`${path}${mark}${n}`)))) mark += "#";
  return `${path}${mark}${n}`;
}
/** popisek dílu uvnitř podsestavy do seznamů ploch a hran („Rám › Kostka#2“ – stejný jako v textu `F3@Kostka#2`); díl nejvyšší úrovně nemá */
export const partLabel = (leaves: Leaf[], l: Leaf): string | undefined => (l.path.length > 1 ? insideRef(indexOf(leaves), l).split("/").join(" › ") : undefined);
/** díl podle cesty uvnitř komponenty nejvyšší úrovně: celá cesta, pak cesta s pořadím */
function insideBy(x: Index, topId: string, rest: string): Leaf | undefined {
  const hit = x.inside.get(insideKey(topId, low(rest)))?.[0];
  if (hit) return hit;
  const m = /^(.*?)#+(\d+)$/.exec(rest.trim());
  return m ? x.inside.get(insideKey(topId, low(m[1])))?.[Number(m[2]) - 1] : undefined;
}

/** Odkaz na list sestavy (díl), který `leafByRef` přečte zpět na tentýž list. */
export function leafRef(doc: CadDoc, leaves: Leaf[], l: Leaf): string {
  const x = indexOf(leaves);
  if (x.names.get(low(l.comp.name)) === 1) return l.comp.name;
  const path = l.path.join("/");
  if (l.path.length > 1 && x.paths.get(low(path)) === 1) return path;
  const k = (doc.components ?? []).findIndex((c) => c.id === l.topId);
  return `#${k + 1}${l.path.length > 1 ? `/${insideRef(x, l)}` : ""}`;
}

/** Odkaz na komponentu podle id (list i podsestava nejvyšší úrovně); neznámé id vrátí beze změny. */
export function compRef(doc: CadDoc, leaves: Leaf[], id: string): string {
  const l = leaves.find((x) => x.id === id);
  if (l) return leafRef(doc, leaves, l);
  const comps = doc.components ?? [];
  const k = comps.findIndex((c) => c.id === id);
  if (k < 0) return id;
  const n = low(comps[k].name);
  return comps.filter((c) => low(c.name) === n).length > 1 ? `#${k + 1}` : comps[k].name;
}

/** List sestavy podle odkazu (`leafRef`, název, cesta, `#2`, `#2/Díl`); víceznačný název → chyba s výčtem odkazů. */
export function leafByRef(doc: CadDoc, leaves: Leaf[], ref: string): Leaf {
  const r = ref.trim();
  const all = () => leaves.map((l) => leafRef(doc, leaves, l)).join(", ") || "—";
  const m = /^#(\d+)(?:\/(.+))?$/.exec(r);
  if (m) {
    const top = (doc.components ?? [])[Number(m[1]) - 1];
    const hit = !top ? undefined : m[2] ? insideBy(indexOf(leaves), top.id, m[2]) : leaves.find((l) => l.id === top.id);
    if (!hit) throw new Error(tr("komponenta „{0}“ v sestavě není – komponenty: {1}", r, all()));
    return hit;
  }
  const q = low(r);
  // přezdívka instance (`vložit … jako "K48"`, vlna 15) – jednoznačná jako #k; u podsestavy její první díl
  const byAlias = leaves.filter((l) => {
    const top = (doc.components ?? []).find((c) => c.id === l.topId);
    return !!top?.alias && low(top.alias) === q;
  });
  if (byAlias.length && new Set(byAlias.map((l) => l.topId)).size === 1) return byAlias[0];
  for (const key of [(l: Leaf) => low(l.comp.name), (l: Leaf) => low(l.path.join("/"))]) {
    const hits = leaves.filter((l) => key(l) === q);
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) throw new Error(tr("„{0}“ je v sestavě {1}× – zadejte pořadí: {2}", r, hits.length, hits.map((l) => leafRef(doc, leaves, l)).join(", ")));
  }
  throw new Error(tr("komponenta „{0}“ v sestavě není – komponenty: {1}", r, all()));
}
