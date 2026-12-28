/**
 * Filtr výběru (OK27-06) – čistý stav bez Reactu.
 *
 * `own` = filtr, který si zvolil člověk mimo příkaz. Příkaz (měření, vysunutí, vazba…) si filtr jen půjčí: co se při něm přepne,
 * je v `lent` a s koncem příkazu (OK, Esc, zavření) zmizí. Zámek „držet trvale“ to vypne: volba platí i po příkazu a pamatuje se.
 */
import type { SelFilter } from "@/components/cad/selection";
import { noteBug } from "../w28hlaseni/quiet";

export type FilterState = { own: SelFilter; lent: { by: string; f: SelFilter } | null; locked: boolean };

export const shownFilter = (s: FilterState): SelFilter => s.lent?.f ?? s.own;

/** výchozí filtr podle druhu dokumentu */
export const defaultFilter = (asm: boolean): SelFilter => (asm ? "component" : "all");
/** platí filtr v tomhle druhu dokumentu? (Prvek jen v dílu, Komponenta a Podsestava jen v sestavě) */
export const fits = (f: SelFilter, asm: boolean) => (asm ? f !== "feature" : f !== "component" && f !== "subasm");

/** volba filtru člověkem; `by` = běžící příkaz (null = žádný) */
export function choose(s: FilterState, f: SelFilter, by: string | null): FilterState {
  return by && !s.locked ? { ...s, lent: { by, f } } : { ...s, own: f, lent: null };
}
/** změna běžícího příkazu: půjčený filtr patří jen příkazu, který si ho půjčil */
export const onCommand = (s: FilterState, by: string | null): FilterState => (s.lent && s.lent.by !== by ? { ...s, lent: null } : s);
/** zámek: zapnutím se právě platný filtr stane trvalým, vypnutím zůstane, jen ho příště příkaz zase vrátí */
export const lock = (s: FilterState, on: boolean): FilterState => (on ? { own: shownFilter(s), lent: null, locked: true } : { ...s, locked: false });
/** jiný druh dokumentu: bez zámku výchozí filtr, se zámkem zůstává, pokud v něm dává smysl */
export const onDocKind = (s: FilterState, asm: boolean): FilterState => (s.locked && fits(s.own, asm) ? { ...s, lent: null } : { ...s, own: defaultFilter(asm), lent: null });

const KEYS: SelFilter[] = ["all", "feature", "face", "edge", "vertex", "body", "component", "subasm"];
const KEY = "mncad.w27.filter";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** zapamatovaný zámek (jen když je zamčeno) */
export function loadFilter(st: Store | null): SelFilter | null {
  try {
    const f = st?.getItem(KEY) as SelFilter | null;
    return f && KEYS.includes(f) ? f : null;
  } catch (bug0) {
    noteBug(bug0, "filter-state.loadFilter");
    return null;
  }
}
export function saveFilter(st: Store | null, s: FilterState) {
  try {
    if (s.locked) st?.setItem(KEY, s.own);
    else st?.removeItem(KEY);
  } catch (bug0) {
    noteBug(bug0, "filter-state.saveFilter");
    /* soukromé okno bez úložiště */
  }
}
