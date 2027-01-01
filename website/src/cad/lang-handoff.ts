import { noteBug } from "./w28hlaseni/quiet";
import { keepsWork } from "./w28omezeni/gate";

/**
 * QA3-B117 (vlna 24, kolo 2): přepnutí jazyka znovu načte aplikaci na jiné adrese (/en/cad/…). V režimu „Neukládat“
 * se dokumenty do úložiště prohlížeče nezapisují, takže by se po načtení ztratily. Otevřené záložky se proto těsně před
 * přechodem předají přes sessionStorage TÉTO karty (zanikne se zavřením karty) a nová stránka si je hned při startu
 * převezme a záznam smaže – nic nezůstane uložené déle než po dobu přechodu.
 */
export const LANG_HANDOFF_KEY = "mn-cad-lang-handoff";

export type HandoffTab = { id: string; kind: "part" | "assembly" | "drawing" | "draft"; title: string; srcTabId?: string; doc?: unknown };
export type LangHandoff = { v: 1; at: number; active: string; tabs: HandoffTab[] };

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Uloží předávku; false = nevešla se (kvóta) nebo úložiště není – volající se pak zeptá na zahození. */
export function writeHandoff(store: Store | null, active: string, tabs: HandoffTab[], now = Date.now()): boolean {
  if (!keepsWork()) return false; // omezený odkaz (SO28): nová stránka ho otevře znovu z odkazu
  if (!store || !tabs.length) return false;
  try {
    store.setItem(LANG_HANDOFF_KEY, JSON.stringify({ v: 1, at: now, active, tabs } satisfies LangHandoff));
    return true;
  } catch {
    try {
      store.removeItem(LANG_HANDOFF_KEY);
    } catch (bug0) {
      noteBug(bug0, "lang-handoff.writeHandoff");
      /* nic */
    }
    return false;
  }
}

/** Převezme a smaže předávku (platí 2 minuty – starší záznam z přerušeného přechodu se zahodí). */
export function takeHandoff(store: Store | null, now = Date.now()): LangHandoff | null {
  if (!store) return null;
  let raw: string | null = null;
  try {
    raw = store.getItem(LANG_HANDOFF_KEY);
    store.removeItem(LANG_HANDOFF_KEY);
  } catch (bug0) {
    noteBug(bug0, "lang-handoff.takeHandoff");
    return null;
  }
  if (!raw) return null;
  try {
    const h = JSON.parse(raw) as LangHandoff;
    if (h?.v !== 1 || !Array.isArray(h.tabs) || !h.tabs.length || !(now - h.at < 120_000)) return null;
    return h;
  } catch (bug0) {
    noteBug(bug0, "lang-handoff.takeHandoff.2");
    return null;
  }
}
