/**
 * Stav předání v odkazu (vlna 25 a15b, A21): příjemce odkazu (stránka sdíleného dokumentu, `odkaz ověřit`) i ten, kdo
 * naskenuje QR na listu, vidí, že výkres je K POTVRZENÍ (kóty „?“ – odhad / dodá zákazník, R23) – nikdy jako hotový.
 * Zdroj: kóty čekající na potvrzení v dokumentu (pendingDims) a poslední protokol předání (`předat`, dimSources.handover).
 * Čistý modul (bez jádra a Reactu).
 */
import { tr } from "./i18n";
import { dimSourcesOf, pendingDims, stateName, type HandoverState } from "./dim-source";
import type { CadDoc } from "./types";

export type SharedHandover = { state: HandoverState; pending: number; at?: string };

/** stav předání dokumentu z odkazu; null = dokument se nepředával a nemá kóty k potvrzení */
export function sharedHandover(doc: Pick<CadDoc, "dimSources" | "drawings"> | null | undefined): SharedHandover | null {
  const pending = pendingDims(doc).length;
  const rec = dimSourcesOf(doc).handover;
  const at = rec?.at ? { at: rec.at } : {};
  // kóta „?“ = nikdy HOTOVO, i když starší protokol předání byl zelený (kóta se označila až po něm)
  if (pending) return { state: rec?.state === "blokovano" ? "blokovano" : "k-potvrzeni", pending, ...at };
  return rec ? { state: rec.state, pending: 0, ...at } : null;
}

/** řádek pro příjemce: „stav předání: K POTVRZENÍ – kót k potvrzení zákazníkem 2“ */
export function sharedHandoverText(h: SharedHandover): string {
  if (h.state === "k-potvrzeni") return tr("stav předání: {0} – kót k potvrzení zákazníkem {1} (na výkresu s „?“); není to hotový výkres", stateName(h.state), h.pending);
  if (h.state === "blokovano") return tr("stav předání: {0} – výsledek se neodevzdává (otevřené body)", stateName(h.state));
  return tr("stav předání: {0}", stateName(h.state));
}
