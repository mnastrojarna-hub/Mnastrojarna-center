/**
 * Vlna 25 kolo 19 (stopa step, N19-21): mezipaměť výsledku přesné kontroly platnosti (BRepCheck přesnou metodou).
 *
 * Příčina: přesná kontrola téhož tělesa proběhla při jednom exportu dvakrát (`kontrola přesně` / automatická kontrola před
 * exportem a znovu nad modelem v kontrole souboru `exportStats`) a znovu při každém dalším exportu – i když se změnil jen
 * název výstupu. U velkého dílu to jsou minuty (zpráva agenta: 348,9 s na jednu kontrolu).
 *
 * Klíč = otisk geometrie + verze jádra + metoda kontroly:
 *  - otisk geometrie = text BREP tělesa (`BRepToolsWrapper.Write` – plochy, křivky, p-křivky, tolerance, orientace; přesně to,
 *    co BRepCheck čte) zahašovaný dvěma nezávislými FNV-1a (64 bitů) + délka textu;
 *  - verze jádra = `KERNEL_ID` (balík OCCT ve WebAssembly; test hlídá shodu s nainstalovanou verzí);
 *  - metoda = `exact` celého tvaru, nebo `solid:<limit ploch na těleso>` (kontrola po tělesech).
 * Výsledek se nikdy neodvozuje z textu dokumentu ani z názvu: jiná geometrie = jiný text BREP = nový výpočet. Malá tělesa
 * (do `CACHE_MIN_FACES` ploch) se nehašují – jejich kontrola je rychlejší než zápis BREP.
 */
import * as r from "replicad";
import type { ExactBySolid, ExactCheck } from "../check";
import { noteBug } from "../w28hlaseni/quiet";

/** verze jádra, ke které výsledek patří (replicad-opencascadejs); změna verze = jiný klíč */
export const KERNEL_ID = "replicad-opencascadejs@1.2.1";
/** od kolika ploch se výsledek ukládá (menší tělesa se zkontrolují rychleji, než se zapíše a zahašuje BREP) */
export const CACHE_MIN_FACES = 64;
const MAX_ENTRIES = 48;

type Entry = { key: string; value: ExactCheck | ExactBySolid };
const entries: Entry[] = [];
let hits = 0;

function fnv(s: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/**
 * text BREP bez sítě zobrazení (mnohoúhelníky, trojúhelníky a odkazy na ně). Síť těleso dostane až při zobrazení, takže táž
 * geometrie měla před ním a po něm jiný otisk a přesná kontrola proběhla dvakrát (VE28-13).
 */
export function withoutMesh(text: string): string {
  const at = (name: string, from: number) => {
    const i = text.indexOf(`\n${name} `, from);
    return i < 0 ? -1 : i + 1;
  };
  const p = at("Polygon3D", 0);
  const s = p < 0 ? -1 : at("Surfaces", p);
  const t = s < 0 ? -1 : at("Triangulations", s);
  const ts = t < 0 ? -1 : at("TShapes", t);
  if (ts < 0) return text;
  // hrana: záznamy 5–7 (mnohoúhelník), plocha: „2 číslo sítě“, prázdné řádky a příznak „zkontrolováno“ (třetí číslice)
  const topo = text.slice(ts).replace(/^(?:5 +\d+ +\d+|6 +\d+ +\d+ +\d+|7 +\d+ +\d+ +\d+ +\d+|2 +\d+)? *\n/gm, "").replace(/^([01]{2})[01]([01]{4})$/gm, "$10$2");
  return text.slice(0, p) + text.slice(s, t) + topo;
}

/** otisk geometrie tělesa (text BREP); null = nejde zapsat (pak se nekešuje) */
export function geometryPrint(shape: r.AnyShape): string | null {
  try {
    const o = r.getOC() as unknown as { BRepToolsWrapper: { Write(s: unknown): string } };
    const raw = o.BRepToolsWrapper.Write(shape.wrapped);
    if (!raw) return null;
    const text = withoutMesh(raw);
    return `${fnv(text, 0x811c9dc5)}${fnv(text, 0x050c5d1f)}:${text.length}`;
  } catch (bug0) {
    noteBug(bug0, "exact-cache.geometryPrint");
    return null;
  }
}

const keyOf = (print: string, method: string) => `${KERNEL_ID}|${method}|${print}`;

/**
 * Přesná kontrola s mezipamětí: `run` se zavolá jen tehdy, když pro tutéž geometrii, jádro a metodu výsledek ještě není.
 * Vrácený výsledek z mezipaměti nese `cached: true` (hláška to řekne) a původní čas výpočtu `ms`.
 */
export function cachedExact<T extends ExactCheck | ExactBySolid>(shape: r.AnyShape, faces: number, method: string, run: () => T): T & { cached?: true } {
  if (faces < CACHE_MIN_FACES) return run();
  const print = geometryPrint(shape);
  if (!print) return run();
  const key = keyOf(print, method);
  const i = entries.findIndex((e) => e.key === key);
  if (i >= 0) {
    const [e] = entries.splice(i, 1);
    entries.push(e);
    hits++;
    return { ...(e.value as T), cached: true };
  }
  const value = run();
  entries.push({ key, value: { ...value } });
  while (entries.length > MAX_ENTRIES) entries.shift();
  return value;
}

/** zapomene uložené výsledky (testy, nová instance jádra) */
export function clearExactCache(): void {
  entries.length = 0;
  hits = 0;
}

/** počet uložených výsledků a zásahů (testy, diagnostika) */
export const exactCacheStats = () => ({ size: entries.length, hits });
