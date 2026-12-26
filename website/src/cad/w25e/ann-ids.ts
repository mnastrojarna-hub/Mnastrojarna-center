/**
 * Stálá id poznámek listu (a1, a2 …) – vlna 25 kolo 5, stopa job (nález cizího agenta T02 Z4): agent na id kót odkazuje
 * (`kóta a13 doplní zákazník`, `výkres smazat a1`), ale id byla jen pořadím v seznamu – po `výkres smazat` se další id
 * posunula a po `--open` (přegenerování Chytrých kót) se vlastní kóty přesunuly na začátek.
 *
 * Pravidlo: dokud se na listu nic nesmazalo, id = pořadí (a1 = první – beze změny proti dřívějšku, zlaté snímky platí).
 * Smazáním poznámky se číslování listu „zmrazí“: každá poznámka dostane trvalé číslo `no` = své dosavadní id a nová
 * poznámka dostane další volné číslo (největší + 1). Id smazané poznámky se znovu nepoužije, ostatní se nemění.
 * Přegenerování Chytrých kót zachová pořadí i čísla (drawing-agent.ts `mergeSmart`).
 */
import type { DrawingAnnotation } from "../types";

type Numbered = Pick<DrawingAnnotation, "no">;

/** čísla id poznámek v pořadí seznamu (a<číslo>); duplicitní / chybějící `no` na zmrazeném listu = další volné číslo */
export function annNos(anns: readonly Numbered[]): number[] {
  if (!anns.some((a) => typeof a.no === "number")) return anns.map((_, i) => i + 1);
  const seen = new Set<number>();
  let max = 0;
  for (const a of anns) if (typeof a.no === "number" && a.no > max) max = a.no;
  return anns.map((a) => {
    if (typeof a.no === "number" && a.no > 0 && Number.isInteger(a.no) && !seen.has(a.no)) {
      seen.add(a.no);
      return a.no;
    }
    return ++max;
  });
}

/** krátké id poznámky `i` seznamu `anns` */
export const annRef = (anns: readonly Numbered[], i: number): string => `a${annNos(anns)[i] ?? i + 1}`;

/** index poznámky s id `aN` (nebo -1) */
export function annIndexOf(anns: readonly Numbered[], ref: string): number {
  const m = /^a(\d+)$/i.exec(ref.trim());
  if (!m) return -1;
  return annNos(anns).indexOf(Number(m[1]));
}

/** zmrazí čísla id (před smazáním): každá poznámka dostane trvalé `no` = své dosavadní id */
export function freezeAnnNos<T extends Numbered>(anns: readonly T[]): T[] {
  const n = annNos(anns);
  return anns.map((a, i) => (a.no === n[i] ? a : { ...a, no: n[i] }));
}

/** nejvyšší id listu (pro hlášku „id jsou a1…aN“) */
export const annMaxNo = (anns: readonly Numbered[]): number => Math.max(0, ...annNos(anns));

/**
 * Pořadí po přegenerování Chytrých kót (`mergeSmart`): poznámky, které byly na listu, zůstanou na svém místě (dřív šly vlastní
 * kóty uživatele na začátek a vygenerované za ně – po `--open` se id přečíslovala). Vygenerovaná kóta s novým klíčem (změna
 * hodnoty modelu Ø120 → Ø140) zaujme místo i id zmizelé vygenerované kóty téhož druhu ve stejném pohledu; ostatní nové jdou
 * na konec. Zmizí-li poznámka bez náhrady (kóta se po změně měřítka nevešla), čísla se zmrazí – id ostatních se neposunou.
 * Vygenerované kóty se párují podle klíče `auto`, ostatní podle `id`.
 */
export function keepOrder<T extends Pick<DrawingAnnotation, "id" | "auto" | "no">>(before: readonly T[], after: readonly T[], keepIds = false): T[] {
  const key = (a: T) => (a.auto ? `auto:${a.auto}` : `id:${a.id}`);
  const pos = new Map<string, number>();
  before.forEach((a, i) => {
    if (!pos.has(key(a))) pos.set(key(a), i);
  });
  const slot: (T | null)[] = before.map(() => null);
  const fresh: T[] = [];
  for (const a of after) {
    const i = pos.get(key(a));
    if (i !== undefined && !slot[i]) slot[i] = a;
    else fresh.push(a);
  }
  // náhrada zmizelé vygenerované kóty: týž druh značky (a kóty) ve stejném pohledu
  const sig = (a: T) => {
    const x = a as unknown as { type?: string; kind?: string; view?: string };
    return `${x.type ?? ""}|${x.kind ?? ""}|${x.view ?? ""}`;
  };
  const rest: T[] = [];
  for (const a of fresh) {
    const i = a.auto ? before.findIndex((b, j) => !slot[j] && !!b.auto && sig(b) === sig(a)) : -1;
    if (i >= 0) slot[i] = a;
    else rest.push(a);
  }
  const out = [...slot.filter((a): a is T => !!a), ...rest];
  if (!keepIds) return out;
  const frozen = before.some((a) => typeof a.no === "number");
  if (!frozen && slot.every(Boolean)) return out;
  // poznámka zmizela bez náhrady nebo je list zmrazený → čísla podle místa ve starém seznamu (přegenerované kóty jsou nové
  // objekty bez `no`), nové na konci dostanou další volné číslo
  const nos = annNos(before);
  const map = new Map<T, number>();
  slot.forEach((a, i) => {
    if (a) map.set(a, nos[i]);
  });
  return out.map((a) => (map.has(a) && a.no !== map.get(a) ? { ...a, no: map.get(a) } : a));
}
