/**
 * Vlna 26 (N22-08): výkresy dílů u sestavy. `partSheets` projde vyráběné díly včetně podsestav a řekne, jak je na tom výkres
 * každého z nich; `attachPartSheets` k dílům bez výkresu připojí listy dílu ze záložky – jen když je geometrie dílu v záložce
 * TOTOŽNÁ s kopií v sestavě a listy jsou z nynější revize dílu. Cizí nebo starší výkres se nepřipojí, jen se vypíše s příkazem
 * opravy. Čisté funkce (text `výkres připojit díly`, `výkres auto` sestavy i tlačítko dělají totéž).
 */
import { copyOrigin, originName, type PartLookup } from "../asm-refresh";
import { sourceKey } from "../assembly";
import { compNumber, supplyOf } from "../bom-model";
import { sheetOutdated } from "../drawing-recompute";
import { tr } from "../i18n";
import type { AsmComponent, CadDoc } from "../types";

export type PartSheetState =
  | "ok" // kopie v sestavě nese výkres nynější geometrie
  | "ready" // díl v záložce má platný výkres téže geometrie – jde připojit
  | "outdated" // výkres je starší než model dílu
  | "mismatch" // díl v záložce výkres má, ale jeho geometrie je jiná než kopie v sestavě
  | "missing"; // výkres nikde není
export type PartSheet = { name: string; number?: string; qty: number; state: PartSheetState; /** díly podsestav (sestava obnovit na ně nedosáhne) */ inSub: boolean };

const sheetsCurrent = (d: CadDoc): boolean => !(d.drawings ?? []).some((s) => sheetOutdated(d, s));
/** vyráběný díl s vlastním dokumentem (normálie, nákup a importovaný soubor výkres dílu nemají) */
const madePart = (c: AsmComponent): CadDoc | null => (c.source.kind === "part" && supplyOf(c).kind !== "standard" && supplyOf(c).kind !== "buy" ? c.source.doc : null);

function stateOf(c: AsmComponent, copy: CadDoc, partOf: PartLookup | undefined): { state: PartSheetState; part?: CadDoc } {
  const name = originName(c);
  const found = name ? partOf?.(name, c.origin) : null;
  const part = found && found.kind !== "assembly" && found.kind !== "draft" ? found : null;
  const same = !!part && sourceKey({ kind: "part", doc: part }) === sourceKey(c.source);
  // díl v záložce má přednost: jeho list je novější než kopie v sestavě
  if (part?.drawings?.length && same && copyOrigin(part).drw !== copyOrigin(copy).drw) return { state: sheetsCurrent(part) ? "ready" : "outdated", part };
  if (copy.drawings?.length) return { state: sheetsCurrent(copy) ? "ok" : "outdated" };
  if (part?.drawings?.length) return { state: "mismatch", part };
  return { state: "missing" };
}

/** stav výkresů vyráběných dílů sestavy (i v podsestavách), každý zdrojový díl jednou */
export function partSheets(asm: CadDoc, partOf?: PartLookup): PartSheet[] {
  const out = new Map<string, PartSheet>();
  const walk = (comps: readonly AsmComponent[], depth: number) => {
    for (const c of comps) {
      if (c.source.kind === "asm") {
        if (depth < 16) walk(c.source.doc.components ?? [], depth + 1);
        continue;
      }
      const copy = madePart(c);
      if (!copy && !(c.source.kind === "file" && supplyOf(c).kind !== "standard" && supplyOf(c).kind !== "buy")) continue;
      const number = compNumber(c);
      const key = `${sourceKey(c.source)}|${number ?? ""}`;
      const old = out.get(key);
      if (old) {
        old.qty++;
        old.inSub ||= depth > 0;
        continue;
      }
      out.set(key, { name: copy?.name || c.name, ...(number ? { number } : {}), qty: 1, state: copy ? stateOf(c, copy, partOf).state : "missing", inSub: depth > 0 });
    }
  };
  walk(asm.components ?? [], 0);
  return [...out.values()];
}

/** připojí platné listy dílů ze záložek ke kopiím v sestavě (i v podsestavách); `attached` = názvy dílů */
export function attachPartSheets(asm: CadDoc, partOf: PartLookup | undefined): { components: AsmComponent[] | undefined; attached: string[] } {
  const attached = new Set<string>();
  const walk = (comps: readonly AsmComponent[], depth: number): AsmComponent[] =>
    comps.map((c) => {
      if (c.source.kind === "asm") {
        if (depth >= 16) return c;
        const sub = c.source.doc.components ?? [];
        const next = walk(sub, depth + 1);
        return next.some((x, i) => x !== sub[i]) ? { ...c, source: { ...c.source, doc: { ...c.source.doc, components: next } } } : c;
      }
      const copy = madePart(c);
      if (!copy) return c;
      const { state, part } = stateOf(c, copy, partOf);
      if (state !== "ready" || !part) return c;
      attached.add(part.name);
      const number = part.props?.number?.trim();
      const doc: CadDoc = { ...copy, drawings: JSON.parse(JSON.stringify(part.drawings)) as CadDoc["drawings"], ...(number && !copy.props?.number?.trim() ? { props: { ...(copy.props ?? {}), number } } : {}) };
      const now = copyOrigin(part);
      // otisk původu: nově převzaté jsou jen listy (a chybějící číslo); jiná změna dílu zůstane vidět jako dřív
      const base = c.origin ?? copyOrigin(copy);
      const origin = { ...base, ...(now.drw ? { drw: now.drw } : {}), ...(doc.props?.number === number && number ? { number } : {}) };
      return { ...c, source: { kind: "part" as const, doc }, origin };
    });
  if (!asm.components) return { components: undefined, attached: [] };
  const components = walk(asm.components, 0);
  return { components: attached.size ? components : asm.components, attached: [...attached] };
}

const names = (l: readonly PartSheet[]) => l.slice(0, 8).map((x) => x.name).join(", ") + (l.length > 8 ? tr(" a dalších {0}", l.length - 8) : "");
export const sheetStateText = (s: PartSheet): string =>
  s.state === "ok" ? tr("výkres připojen") : s.state === "ready" ? tr("výkres má díl v záložce – připojit") : s.state === "outdated" ? tr("výkres je starší než model dílu") : s.state === "mismatch" ? tr("díl v záložce má jinou geometrii než sestava") : tr("výkres chybí");

/** řádky protokolu: co je připojené a co ne s příkazem opravy */
export function partSheetLines(list: readonly PartSheet[]): string[] {
  const of = (s: PartSheetState) => list.filter((x) => x.state === s);
  const L = [tr("· výkresy vyráběných dílů {0}/{1}", of("ok").length, list.length)];
  const [mis, out, no] = [of("mismatch"), of("outdated"), of("missing")];
  if (mis.length) L.push(tr("· nepřipojeno – díl v záložce má jinou geometrii než kopie v sestavě: {0} → {1}", names(mis), mis.some((x) => x.inSub) ? tr("sestava obnovit vše v záložce podsestavy, pak ji vložit znovu") : tr("sestava obnovit vše")));
  if (out.length) L.push(tr("· nepřipojeno – výkres je starší než model dílu: {0} → v záložce dílu výkres přepočítat", names(out)));
  if (no.length) L.push(tr("· bez výkresu: {0} → výkresy dílů, pak výkres připojit díly; přehled celku bez výkresů dílů (dispozice): výkres přehled ano", names(no)));
  return L;
}
