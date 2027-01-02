/**
 * Vlna 26 (N22-08): výkresy dílů u sestavy. `partSheets` projde vyráběné díly včetně podsestav a řekne, jak je na tom výkres
 * každého z nich; `attachPartSheets` k dílům bez výkresu připojí listy dílu ze záložky – jen když je geometrie dílu v záložce
 * TOTOŽNÁ s kopií v sestavě a listy jsou z nynější revize dílu. Cizí nebo starší výkres se nepřipojí, jen se vypíše s příkazem
 * opravy. Čisté funkce (text `výkres připojit díly`, `výkres auto` sestavy i tlačítko dělají totéž).
 *
 * AU28-31: výkres dílu může ležet i jen uvnitř otevřené podsestavy (dílčí dokumenty otevřené nejsou) – převezme se odtud, do
 * libovolné hloubky a do všech výskytů; díl ve vlastní záložce má přednost, bližší podsestava před vzdálenější.
 */
import { copyOrigin, originName, type PartLookup } from "../asm-refresh";
import { sourceKey } from "../assembly";
import { compNumber, supplyOf } from "../bom-model";
import { sheetOutdated } from "../drawing-recompute";
import { tr } from "../i18n";
import type { AsmComponent, CadDoc } from "../types";
import type { SubLookup } from "../w26podsestavy/sub-sheets";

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

/** výkresy dílů uvnitř otevřených podsestav, pod které komponenta patří: otisk dílu → díl s listem */
type Nest = ReadonlyMap<string, CadDoc>;
const NONE: Nest = new Map();
const nestKey = (d: CadDoc, geo: string): string => `${d.name.trim().toLowerCase()}|${geo}`;

/** jedno hledání: podsestavy v záložkách a otisky dílů se počítají jednou */
function nester(subOf: SubLookup | undefined) {
  const geo = new WeakMap<CadDoc, string>();
  const keyOf = (c: AsmComponent, d: CadDoc): string => {
    let k = geo.get(d);
    if (k === undefined) geo.set(d, (k = sourceKey(c.source)));
    return nestKey(d, k);
  };
  const byName = new Map<string, Nest>();
  const ofTab = (name: string): Nest => {
    const known = byName.get(name);
    if (known) return known;
    const m = new Map<string, CadDoc>();
    const walk = (comps: readonly AsmComponent[], depth: number): void => {
      for (const c of comps) {
        if (c.source.kind === "asm") {
          if (depth < 16) walk(c.source.doc.components ?? [], depth + 1);
          continue;
        }
        const d = madePart(c);
        if (!d?.drawings?.length) continue;
        const k = keyOf(c, d);
        // z více kopií platí ta s nynějším výkresem
        if (!m.has(k) || (!sheetsCurrent(m.get(k)!) && sheetsCurrent(d))) m.set(k, d);
      }
    };
    walk(subOf?.(name)?.components ?? [], 0);
    byName.set(name, m);
    return m;
  };
  return {
    /** co platí uvnitř podsestavy `c` */
    into: (c: AsmComponent, outer: Nest): Nest => {
      if (!subOf || c.source.kind !== "asm") return outer;
      const own = ofTab(c.source.doc.name?.trim() || c.name);
      return own.size ? new Map([...outer, ...own]) : outer;
    },
    find: (c: AsmComponent, copy: CadDoc, n: Nest): CadDoc | undefined => (n.size ? n.get(keyOf(c, copy)) : undefined),
  };
}

function stateOf(c: AsmComponent, copy: CadDoc, partOf: PartLookup | undefined, nested?: CadDoc): { state: PartSheetState; part?: CadDoc } {
  const name = originName(c);
  const found = name ? partOf?.(name, c.origin) : null;
  const part = found && found.kind !== "assembly" && found.kind !== "draft" ? found : null;
  const same = !!part && sourceKey({ kind: "part", doc: part }) === sourceKey(c.source);
  // díl v záložce má přednost: jeho list je novější než kopie v sestavě
  if (part?.drawings?.length && same && copyOrigin(part).drw !== copyOrigin(copy).drw) return { state: sheetsCurrent(part) ? "ready" : "outdated", part };
  if (nested && !(part?.drawings?.length && same)) {
    const [from, own] = [copyOrigin(nested).drw, copyOrigin(copy).drw];
    // list upravený na kopii v celku se starším listem podsestavy nepřepíše
    const edited = !!own && !!c.origin?.drw && own !== c.origin.drw && from === c.origin.drw;
    if (from !== own && !edited && (sheetsCurrent(nested) || !own)) return { state: sheetsCurrent(nested) ? "ready" : "outdated", part: nested };
  }
  if (copy.drawings?.length) return { state: sheetsCurrent(copy) ? "ok" : "outdated" };
  if (part?.drawings?.length) return { state: "mismatch", part };
  return { state: "missing" };
}

/** stav výkresů vyráběných dílů sestavy (i v podsestavách), každý zdrojový díl jednou */
export function partSheets(asm: CadDoc, partOf?: PartLookup, subOf?: SubLookup): PartSheet[] {
  const out = new Map<string, PartSheet>();
  const nest = nester(subOf);
  const walk = (comps: readonly AsmComponent[], depth: number, near: Nest) => {
    for (const c of comps) {
      if (c.source.kind === "asm") {
        if (depth < 16) walk(c.source.doc.components ?? [], depth + 1, nest.into(c, near));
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
      out.set(key, { name: copy?.name || c.name, ...(number ? { number } : {}), qty: 1, state: copy ? stateOf(c, copy, partOf, nest.find(c, copy, near)).state : "missing", inSub: depth > 0 });
    }
  };
  walk(asm.components ?? [], 0, NONE);
  return [...out.values()];
}

/** připojí platné listy dílů ze záložek (i z podsestav v záložkách) ke kopiím v sestavě (i v podsestavách); `attached` = názvy dílů */
export function attachPartSheets(asm: CadDoc, partOf: PartLookup | undefined, subOf?: SubLookup): { components: AsmComponent[] | undefined; attached: string[] } {
  const attached = new Set<string>();
  const nest = nester(subOf);
  const walk = (comps: readonly AsmComponent[], depth: number, near: Nest): AsmComponent[] =>
    comps.map((c) => {
      if (c.source.kind === "asm") {
        if (depth >= 16) return c;
        const sub = c.source.doc.components ?? [];
        const next = walk(sub, depth + 1, nest.into(c, near));
        return next.some((x, i) => x !== sub[i]) ? { ...c, source: { ...c.source, doc: { ...c.source.doc, components: next } } } : c;
      }
      const copy = madePart(c);
      if (!copy) return c;
      const { state, part } = stateOf(c, copy, partOf, nest.find(c, copy, near));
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
  const components = walk(asm.components, 0, NONE);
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
