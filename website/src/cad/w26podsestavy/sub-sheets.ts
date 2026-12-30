/**
 * Vlna 26 (V26-11): výkresy podsestav u sestavy. `sestava obnovit vše` podsestavy nemění (obnovuje jen díly), proto listy
 * podsestavy ze záložky ke kopii v sestavě připojí `výkres připojit díly` – jen když je geometrie podsestavy v záložce
 * TOTOŽNÁ s kopií (stejné díly na stejných místech) a listy jsou z nynější revize. Čisté funkce.
 */
import { copyOrigin } from "../asm-refresh";
import { sourceKey } from "../assembly";
import { sheetOutdated } from "../w28start/sheet-outdated";
import { tr } from "../i18n";
import type { AsmComponent, CadDoc } from "../types";
import type { PartSheetState } from "../w26vykres/attach";
import { subAssemblies } from "./bom-level";

/** sestava v záložce podle názvu; mezi stejnojmennými ta s otiskem `key` */
export type SubLookup = (name: string, key?: string) => CadDoc | null;
const fold = (s: string) => s.trim().toLowerCase();
export const asmKey = (d: CadDoc): string => sourceKey({ kind: "asm", doc: d });

export const subLookup =
  (docs: () => readonly CadDoc[]): SubLookup =>
  (name, key) => {
    const all = docs().filter((d) => d.kind === "assembly" && fold(d.name) === fold(name));
    return (key && all.length > 1 ? all.find((d) => asmKey(d) === key) : undefined) ?? all[0] ?? null;
  };

const sheetsCurrent = (d: CadDoc): boolean => !(d.drawings ?? []).some((s) => sheetOutdated(d, s));

/** kopie s listy ze záložky (a číslem z jejích vlastností, když kopie číslo nemá) */
const withSheets = (copy: CadDoc, tab: CadDoc): CadDoc => {
  const number = tab.props?.number?.trim();
  return { ...copy, drawings: JSON.parse(JSON.stringify(tab.drawings)) as CadDoc["drawings"], ...(number && !copy.props?.number?.trim() ? { props: { ...(copy.props ?? {}), number } } : {}) };
};

function stateOf(copy: CadDoc, name: string, subOf: SubLookup | undefined): { state: PartSheetState; tab?: CadDoc } {
  const key = asmKey(copy);
  const tab = subOf?.(name, key) ?? null;
  if (tab?.drawings?.length && asmKey(tab) === key && copyOrigin(tab).drw !== copyOrigin(copy).drw) return { state: sheetsCurrent(withSheets(copy, tab)) ? "ready" : "outdated", tab };
  if (copy.drawings?.length) return { state: sheetsCurrent(copy) ? "ok" : "outdated" };
  return tab?.drawings?.length ? { state: "mismatch", tab } : { state: "missing" };
}

export type SubSheet = { name: string; state: PartSheetState; top: boolean };
/** stav výkresů podsestav (každá různá jednou); `topOnly` = jen řádky kusovníku hlavní sestavy */
export const subSheets = (asm: CadDoc, subOf?: SubLookup, topOnly = false): SubSheet[] => subAssemblies(asm, (c) => sourceKey(c.source), topOnly).map((x) => ({ name: x.name, top: x.top, state: stateOf(x.doc, x.name, subOf).state }));

/** připojí platné listy podsestav ze záložek ke kopiím v sestavě (i zanořeným); `attached` = názvy podsestav */
export function attachSubSheets(asm: CadDoc, subOf: SubLookup | undefined): { components: AsmComponent[] | undefined; attached: string[] } {
  const attached = new Set<string>();
  const walk = (comps: readonly AsmComponent[], depth: number): AsmComponent[] =>
    comps.map((c) => {
      if (c.source.kind !== "asm" || depth >= 16) return c;
      const sub = c.source.doc.components ?? [];
      const inner = walk(sub, depth + 1);
      const base: CadDoc = inner.some((x, i) => x !== sub[i]) ? { ...c.source.doc, components: inner } : c.source.doc;
      const { state, tab } = stateOf(base, base.name?.trim() || c.name, subOf);
      const doc = state === "ready" && tab ? withSheets(base, tab) : base;
      if (doc !== base) attached.add(base.name?.trim() || c.name);
      return doc === c.source.doc ? c : { ...c, source: { ...c.source, doc } };
    });
  if (!asm.components) return { components: undefined, attached: [] };
  const components = walk(asm.components, 0);
  return { components: attached.size ? components : asm.components, attached: [...attached] };
}

const names = (l: readonly { name: string }[]) => l.slice(0, 8).map((x) => x.name).join(", ") + (l.length > 8 ? tr(" a dalších {0}", l.length - 8) : "");

/** řádky protokolu o výkresech podsestav (bez podsestav nic) */
export function subSheetLines(asm: CadDoc, subOf: SubLookup | undefined): string[] {
  const list = subSheets(asm, subOf);
  if (!list.length) return [];
  const of = (s: PartSheetState) => list.filter((x) => x.state === s);
  const L = [tr("· výkresy podsestav {0}/{1}", of("ok").length, list.length)];
  const [mis, old, no] = [of("mismatch"), of("outdated"), of("missing")];
  if (mis.length) L.push(tr("· nepřipojeno – podsestava v záložce se liší od kopie v sestavě: {0} → vložit ji znovu", names(mis)));
  if (old.length) L.push(tr("· nepřipojeno – výkres je starší než podsestava: {0} → v její záložce výkres přepočítat", names(old)));
  if (no.length) L.push(tr("· podsestavy bez výkresu: {0} → výkresy dílů, pak výkres připojit díly", names(no)));
  return L;
}
