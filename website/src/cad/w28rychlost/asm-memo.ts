/**
 * Rozklad velké sestavy na díly a otisky z něj jednou pro nezměněný obsah (VE28-02). Otisk kolizí, revizi, otisk výstupů i stav
 * sestavy dřív každý počítal znovu: 30 000 výskytů = 8× za jeden příkaz a okno pokaždé stálo stovky milisekund.
 *
 * Kus = komponenta nejvyšší úrovně. Platí, jen dokud má tytéž odkazy a hodnoty (`seal`) – engine mění dokument běhu na místě, takže
 * samotný objekt nestačí. Díly v komponentách se na místě neměnily nikdy (clone-doc.ts), hlídají se proto jen odkazem a tvarem.
 * Změna jedné komponenty přepočítá jen ji. Kopie dokumentu (`cloneDoc`) si hotové kusy převezme.
 */
import type { Leaf } from "../asm-flatten";
import type { KeyMemo } from "../assembly";
import type { AsmComponent, CadDoc } from "../types";
import { breathe } from "./breathe";

/** od kolika komponent (i vnořených) se rozklad pamatuje; menší sestava se rozloží hned */
export const MEMO_MIN = 300;

type Piece = { seal: unknown[]; leaves: Leaf[] };
/** hotové výsledky celé sestavy; platí pro tytéž kusy */
type Whole = { pieces: Piece[]; leaves: Leaf[]; sig?: string; short?: string };

const pieces = new WeakMap<AsmComponent, Piece>();
const wholes = new WeakMap<CadDoc, Whole>();
/** matice listu v otisku; list se po vzniku nemění */
const rows = new WeakMap<Leaf, string>();

/** na čem závisí rozklad komponenty; false = kus se pamatovat nesmí (pružina mění díl podle délky) */
const sealOf = (c: AsmComponent, out: unknown[]): boolean => walk(c, (v) => (out.push(v), true));
/** platí pečeť dosud? (porovná se bez nového pole – 30 000 pečetí na každý dotaz jen plnilo paměť) */
function holds(c: AsmComponent, seal: readonly unknown[]): boolean {
  let i = 0;
  return walk(c, (v) => i < seal.length && Object.is(seal[i++], v)) && i === seal.length;
}
function walk(c: AsmComponent, see: (v: unknown) => boolean): boolean {
  const { position: p, rotation: r } = c.placement;
  const s = c.source;
  if (c.spring) return false;
  if (!(see(c) && see(c.id) && see(c.name) && see(!!c.hidden) && see(s) && see(s.kind) && see(p[0]) && see(p[1]) && see(p[2]) && see(r[0]) && see(r[1]) && see(r[2]))) return false;
  if (s.kind === "file") return see(s.format) && see(s.data);
  const d = s.doc;
  if (!see(d)) return false;
  if (s.kind === "part") return see(d.features) && see(d.features?.length) && see(d.features?.[d.features.length - 1]) && see(d.variables) && see(d.bindings) && see(d.activeConfig) && see(d.configs);
  const list = d.components ?? [];
  return see(list.length) && list.every((x) => walk(x, see));
}
const same = (a: readonly unknown[], b: readonly unknown[]) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
  return true;
};

function pieceOf(c: AsmComponent, flat: (c: AsmComponent) => Leaf[]): Piece {
  const hit = pieces.get(c);
  if (hit && holds(c, hit.seal)) return hit;
  const seal: unknown[] = [];
  const ok = sealOf(c, seal);
  const p: Piece = { seal, leaves: flat(c) };
  if (ok) pieces.set(c, p);
  else pieces.delete(c);
  return p;
}

const big = (comps: readonly AsmComponent[], left = { n: MEMO_MIN }): boolean => {
  left.n -= comps.length;
  return left.n < 0 || comps.some((c) => c.source.kind === "asm" && big(c.source.doc.components ?? [], left));
};
/** má sestava tolik komponent, že se vyplatí pamatovat a dělit práci? */
export const bigAsm = (doc: CadDoc): boolean => doc.kind === "assembly" && big(doc.components ?? []);

type Flat = (comps: AsmComponent[], seen: KeyMemo) => Leaf[];
let flatten: Flat = () => [];
/** rozklad dodá asm-flatten.ts (vzájemný import by při načtení modulů selhal) */
export const setFlatten = (f: Flat): void => void (flatten = f);

function join(doc: CadDoc, list: Piece[]): Whole {
  const was = wholes.get(doc);
  if (was && same(was.pieces, list)) return was;
  const leaves: Leaf[] = [];
  for (const p of list) for (const l of p.leaves) leaves.push(l);
  const w: Whole = { pieces: list, leaves };
  wholes.set(doc, w);
  return w;
}
function wholeOf(doc: CadDoc): Whole | null {
  if (!bigAsm(doc)) return null;
  const seen: KeyMemo = new Map();
  return join(doc, doc.components!.map((c) => pieceOf(c, (x) => flatten([x], seen))));
}

/** listy velké sestavy z paměti (nové pole, listy společné); null = malá sestava nebo díl */
export const memoLeaves = (doc: CadDoc): Leaf[] | null => wholeOf(doc)?.leaves.slice() ?? null;
/** otisk nebo revize celé sestavy; malá sestava ho počítá pokaždé */
export function memoText(doc: CadDoc, what: "sig" | "short", make: () => string): string {
  const w = wholeOf(doc);
  return w ? (w[what] ??= make()) : make();
}

const q = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
/** matice listu zaokrouhlená na 1e-6 jako JSON */
export function matrixJson(l: Pick<Leaf, "matrix">): string {
  let s = rows.get(l as Leaf);
  if (s === undefined) rows.set(l as Leaf, (s = JSON.stringify(l.matrix.map(q))));
  return s;
}

/** kopie dokumentu má stejný obsah: hotové kusy se přenesou, jen listy ukazují na komponenty kopie */
export function carryAsm(from: CadDoc, to: CadDoc): void {
  const w = wholes.get(from);
  const [a, b] = [from.components ?? [], to.components ?? []];
  if (!w || a.length !== b.length || !same(w.pieces, a.map((c) => pieces.get(c)))) return;
  const next: Piece[] = [];
  for (let i = 0; i < a.length; i++) {
    const old = w.pieces[i];
    const was: unknown[] = [];
    if (!sealOf(a[i], was) || !same(old.seal, was)) return; // předloha se od rozkladu změnila
    const seal: unknown[] = [];
    if (!sealOf(b[i], seal)) return;
    const comps: AsmComponent[] = [];
    partsOf(b[i], comps);
    if (comps.length !== old.leaves.length) return;
    const leaves = old.leaves.map((l, k): Leaf => {
      const n = { ...l, comp: comps[k] };
      const m = rows.get(l);
      if (m !== undefined) rows.set(n, m);
      return n;
    });
    const p: Piece = { seal, leaves };
    pieces.set(b[i], p);
    next.push(p);
  }
  const { sig, short } = w;
  Object.assign(join(to, next), { sig, short });
}
function partsOf(c: AsmComponent, out: AsmComponent[]): void {
  if (c.source.kind !== "asm") out.push(c);
  else for (const x of c.source.doc.components ?? []) partsOf(x, out);
}

/**
 * Připraví rozklad a matice velké sestavy po krátkých kouscích. Kdo ho zavolá předem, tomu `flattenLeaves`, `clashSig` a `modelRev`
 * odpoví z paměti. Bez účinku na výsledek; malá sestava a Node nic nečekají.
 */
export async function warmAsm(doc: CadDoc | null | undefined): Promise<void> {
  if (!doc || typeof document === "undefined" || !bigAsm(doc)) return;
  const seen: KeyMemo = new Map();
  for (const c of [...doc.components!]) {
    const p = pieceOf(c, (x) => flatten([x], seen));
    for (let i = 0; i < p.leaves.length; i++) {
      matrixJson(p.leaves[i]);
      if (i % 64 === 0) await breathe(12);
    }
    await breathe(12);
  }
}
