import { tr } from "@/cad/i18n";
import { containsAsm } from "@/cad/w25asm17/insert-asm";
import type { CadDoc } from "@/cad/types";
import type { RItem, RMenuEntry } from "../ribbon";

/** Otevřená záložka dokumentu (jen to, co nabídka potřebuje). */
export type OpenTab = { id: string; kind: string; title: string; hist: { present: CadDoc } };

/**
 * S17-14: „Vložit díl / model“ v sestavě nabídne i díly otevřené v ostatních záložkách (dřív jen soubor z disku –
 * otevřený díl šel vložit jen přes uložení a znovunačtení). Bez jiného otevřeného dílu zůstává tlačítko přímým výběrem souboru.
 *
 * Vrací rozbalovací nabídku (otevřené díly + „Ze souboru…“), nebo `undefined`, když žádný jiný díl otevřený není.
 */
export function insertOpenPartMenu(tabs: OpenTab[], activeId: string, pick: (d: CadDoc) => void, fromFile: () => void, atOrigin?: { on: boolean; set: (on: boolean) => void }): RMenuEntry[] | undefined {
  const parts = tabs.filter((t) => t.id !== activeId && t.kind === "part" && t.hist.present.kind !== "assembly" && t.hist.present.features?.length);
  // LT28-20: otevřená sestava jako podsestava, jako `vložit "sestava"` v textu; sestava, která obsahuje tuhle, se nenabídne
  const here = tabs.find((t) => t.id === activeId)?.hist.present.name;
  const asms = tabs.filter((t) => t.id !== activeId && t.hist.present.kind === "assembly" && t.hist.present.components?.length && (here === undefined || !containsAsm(t.hist.present, here)));
  if (!parts.length && !asms.length) return undefined;
  const items: RItem[] = parts.map((t) => ({
    id: `ins-open-${t.id}`,
    label: tr("Otevřený díl: {0}", t.hist.present.name || t.title),
    icon: "insertOpen",
    tone: "file",
    hint: tr("vloží díl z otevřené záložky jako komponentu (kopie – úprava v kontextu ji změní jen v sestavě)"),
    onClick: () => pick(structuredClone(t.hist.present)),
  }));
  const subs: RItem[] = asms.map((t) => ({
    id: `ins-open-${t.id}`,
    label: tr("Otevřená sestava: {0}", t.hist.present.name || t.title),
    icon: "insertOpen",
    tone: "file",
    hint: tr("vloží otevřenou sestavu jako podsestavu (kopie)"),
    onClick: () => pick(structuredClone(t.hist.present)),
  }));
  const origin: RMenuEntry[] = atOrigin
    ? [{ id: "ins-origin", label: tr("Vkládat na počátek sestavy"), icon: "pt-origin", tone: "file", active: atOrigin.on, keepOpen: true, hint: tr("díl kreslený na svém místě zůstane, kde je; jinak se odloží vedle"), onClick: () => atOrigin.set(!atOrigin.on) }]
    : [];
  return [...origin, ...(items.length ? [{ divider: true as const, label: tr("Otevřené díly") }, ...items] : []), ...(subs.length ? [{ divider: true as const, label: tr("Otevřené sestavy") }, ...subs] : []), { divider: true }, { id: "ins-file", label: tr("Ze souboru… (.mcad, STEP, IGES, STL)"), icon: "import", tone: "file", onClick: fromFile }];
}
