/**
 * Dokument ke sdílení jen s vybranými položkami projektu (vlna 28, PR28-03). Nevybraná položka v něm nesmí být ani jménem:
 *  – nevybrané komponenty zmizí i se vším, co na ně ukazuje (vazby, svary, pohyb, pravidla kolizí),
 *  – nevybraná sestava, ze které je vybraný jen díl, zůstane jako bezejmenná skupina (drží polohu dílu),
 *  – deník zakázky, soupisy výstupů, předlohy a podklady se do výběru neposílají,
 *  – co přesto zbude v textech vybraného výkresu nebo sestavy, vypíše `leaks` a člověk to musí potvrdit.
 * Celý výběr vrací dokument beze změny.
 */
import { tr } from "../i18n";
import type { AsmComponent, CadDoc } from "../types";
import { componentDoc } from "../w26vykon/sub-export";
import type { ProjectItem } from "./base";
import { componentKey, projectItems } from "./inventory";

export type SharePick = {
  doc: CadDoc;
  /** díly přibrané proto, že je vybraný jejich výkres (výkres se kreslí z modelu) */
  added: string[];
  /** vybrané sestavy, které se pošlou bez některých svých dílů; `drawing` = jejich výkres se překreslí bez nich */
  partial: { name: string; missing: string[]; drawing: boolean }[];
  /** nevybrané položky, jejichž název nebo číslo zůstává v textech vybraných dokumentů */
  leaks: { item: string; where: string }[];
};

/** z výběru se neposílá: historie zakázky, záznamy výstupů a předlohy mluví o celém projektu */
const PRIVATE = ["outputs", "exportFailures", "calcs", "job", "autoJob", "reference", "refList", "underlays", "draftSource", "generator"] as const satisfies readonly (keyof CadDoc)[];
const bare = (d: CadDoc): CadDoc => {
  const o: CadDoc = { ...d };
  for (const k of PRIVATE) delete o[k];
  return o;
};
const group = (name: string, components: AsmComponent[], material: string): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name, material, kind: "assembly", features: [], components });
/** celé slovo (název „Čep“ není v „Čepel“) */
const hasWord = (text: string, w: string): boolean => {
  const letter = /[\p{L}\p{N}]/u;
  for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (!letter.test(text[i - 1] ?? "") && !letter.test(text[i + w.length] ?? "")) return true;
  return false;
};
/** texty dokumentu bez vložených dat a bez komponent (ty se prohledávají zvlášť) */
const textOf = (d: CadDoc): string => JSON.stringify({ ...d, components: undefined }, (_k, v: unknown) => (typeof v === "string" && v.length > 20000 ? "" : v)).replace(/\\[nrt"\\/]/g, " ");

export function sharePick(root: CadDoc, picked: ReadonlySet<string>, items: readonly ProjectItem[] = projectItems(root)): SharePick {
  if (items.every((x) => picked.has(x.key))) return { doc: root, added: [], partial: [], leaks: [] };
  const keep = new Set([...picked].filter((k) => items.some((x) => x.key === k)));
  if (!keep.size) throw new Error(tr("Není vybráno nic ke sdílení."));
  const added = items.filter((x) => x.type !== "drawing" && !keep.has(x.key) && keep.has(`${x.key}#v`));
  for (const x of added) keep.add(x.key);
  const partial: SharePick["partial"] = [];
  const nameless = new WeakSet<CadDoc>();
  const goneIds = new Set<string>();
  let groups = 0;

  const own = (d: CadDoc, key: string): CadDoc => {
    const o = bare(d);
    if (!keep.has(`${key}#v`)) {
      delete o.drawings;
      delete o.titleTemplates;
      delete o.dimSources; // u poslaného výkresu zůstává – příjemce musí vidět, že kóty čekají na potvrzení
    }
    return o;
  };
  const comps = (d: CadDoc): { kept: AsmComponent[]; gone: AsmComponent[] } => {
    const kept: AsmComponent[] = [];
    const gone: AsmComponent[] = [];
    for (const c of d.components ?? []) {
      const key = componentKey(c);
      const on = keep.has(key);
      if (c.source.kind === "asm") {
        const inner = assembly(c.source.doc, key, on);
        if (!inner) gone.push(c);
        else if (on) kept.push({ ...c, source: { kind: "asm", doc: inner } });
        else {
          // vlastní údaje nevybrané podsestavy (název, číslo, přezdívka…) se neposílají, jen její poloha
          kept.push({ id: c.id, name: inner.name, placement: c.placement, source: { kind: "asm", doc: inner }, ...(c.hidden ? { hidden: true } : {}), ...(c.fixed ? { fixed: true } : {}) });
          gone.push(c);
        }
      } else if (!on) gone.push(c);
      else kept.push(c.source.kind === "part" ? { ...c, source: { kind: "part", doc: own(c.source.doc, key) } } : c);
    }
    return { kept, gone };
  };
  /** sestava jen s vybraným; null = nic z ní vybrané není */
  function assembly(d: CadDoc, key: string, on: boolean): CadDoc | null {
    const { kept, gone } = comps(d);
    if (!on) {
      if (!kept.length) return null;
      const g = group(tr("Skupina {0}", ++groups), kept, d.material);
      nameless.add(g);
      return g;
    }
    const o: CadDoc = { ...own(d, key), components: kept };
    // i vazby na díl zmizelý uvnitř podsestavy (odkaz `leaf`) – vnořené sestavy už prošly dřív
    const missing = gone.filter((c) => !kept.some((x) => x.id === c.id));
    for (const c of missing) goneIds.add(c.id);
    if (goneIds.size) {
      const about = (x: unknown) => {
        const t = JSON.stringify(x);
        return [...goneIds].some((id) => hasWord(t, id));
      };
      if (o.mates) o.mates = o.mates.filter((m) => !about(m));
      if (o.asmWelds) o.asmWelds = o.asmWelds.filter((w) => !about(w));
      delete o.motion;
      delete o.clashRules;
      if (missing.length) partial.push({ name: d.name, missing: [...new Set(missing.map((c) => c.name))], drawing: !!o.drawings?.length });
    }
    return o;
  }

  const rootKey = items[0].key;
  let doc: CadDoc;
  if (root.kind !== "assembly") doc = own(root, rootKey);
  else {
    doc = assembly(root, rootKey, keep.has(rootKey)) ?? group("", [], root.material);
    if (!keep.has(rootKey)) {
      // jediná vybraná věc (i zanořená) se pošle rovnou jako dokument, ne ve skupinách
      let one: AsmComponent | undefined;
      for (let d = doc; !one && d.components?.length === 1; ) {
        const c = d.components[0];
        if (c.source.kind === "asm" && nameless.has(c.source.doc)) d = c.source.doc;
        else one = c;
      }
      doc = one ? { ...componentDoc(one), name: one.name } : { ...doc, name: tr("Výběr z projektu") };
    }
  }

  // poslední pojistka: žádný název ani číslo nevybrané položky v textech toho, co odejde
  const names = new Set(items.filter((x) => keep.has(x.key)).flatMap((x) => [x.name, x.number ?? ""]));
  const secret = new Map<string, string>();
  for (const x of items) if (!keep.has(x.key) && x.type !== "drawing") for (const w of [x.name, x.number ?? ""]) if (w.trim().length > 1 && !names.has(w)) secret.set(w, x.name);
  const leaks = new Map<string, SharePick["leaks"][number]>();
  const scan = (d: CadDoc) => {
    const t = textOf(d);
    for (const [w, item] of secret) if (hasWord(t, w)) leaks.set(`${item}|${d.name}`, { item, where: d.name });
    for (const c of d.components ?? []) {
      const own2 = JSON.stringify({ ...c, source: c.source.kind === "file" ? { ...c.source, data: "" } : null });
      for (const [w, item] of secret) if (hasWord(own2, w)) leaks.set(`${item}|${c.name}`, { item, where: c.name });
      if (c.source.kind !== "file") scan(c.source.doc);
    }
  };
  scan(doc);
  return { doc, added: added.map((x) => x.name), partial, leaks: [...leaks.values()] };
}

/** co člověk před sdílením výběru musí vědět – totéž v okně i v příkazu */
export const pickNotes = (p: SharePick): string[] => [
  ...(p.added.length ? [tr("S výkresem se pošle i model dílu: {0}", p.added.join(", "))] : []),
  ...p.partial.map((x) => (x.drawing ? tr("Sestava „{0}“ i její výkres se pošlou bez: {1}", x.name, x.missing.join(", ")) : tr("Sestava „{0}“ se pošle bez: {1}", x.name, x.missing.join(", ")))),
];
export const leakText = (p: SharePick): string => tr("Texty vybraných položek zmiňují i nevybrané: {0}", p.leaks.map((x) => tr("{0} (v položce {1})", x.item, x.where)).join(", "));
