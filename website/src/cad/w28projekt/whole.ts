/**
 * Celá hierarchie sestavy (KT28-19): do odkazu i do balíku jdou i výkresy dílů a podsestav nakreslené v záložkách až po vložení do
 * sestavy, a k nim počty, kolik dílů, podsestav a listů má být. Připojuje se týmiž pravidly jako `výkres připojit díly` (jen shodná
 * geometrie a platný výkres); otevřený dokument se nemění. Bez DOM.
 */
import type { Workspace } from "../engine/workspace";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { asmOccurrences } from "../asm-counts";
import { attachSubSheets, subLookup, subSheets } from "../w26podsestavy/sub-sheets";
import { attachPartSheets, partSheets } from "../w26vykres/attach";
import { projectItems, type ProjectItem } from "./inventory";

export type ProjectTabs = Pick<Workspace, "findPart" | "listDocs">;
/** různé díly, různé podsestavy (všech úrovní), listy výkresů (hlavní sestava, podsestavy i díly) a výskyty dílů */
export type ProjectCount = { parts: number; subs: number; sheets: number; occ: number };
export type WholeProject = {
  doc: CadDoc;
  /** díly a podsestavy, ke kterým se připojil výkres ze záložky */
  attached: string[];
  /** výkres v záložce je, ale nepatří k téhle geometrii nebo je zastaralý – do projektu nejde */
  lost: string[];
  /** vyráběné díly a podsestavy bez výkresu */
  bare: string[];
};

export function wholeProject(d: CadDoc, ws: ProjectTabs): WholeProject {
  if (d.kind !== "assembly") return { doc: d, attached: [], lost: [], bare: [] };
  const partOf = (n: string, w?: Parameters<ProjectTabs["findPart"]>[1]) => ws.findPart(n, w);
  const subOf = subLookup(() => ws.listDocs().map((x) => x.doc));
  const a = attachPartSheets(d, partOf, subOf);
  const b = attachSubSheets({ ...d, components: a.components }, subOf);
  const attached = [...a.attached, ...b.attached];
  const doc = attached.length ? { ...d, components: b.components } : d;
  const drawn = new Set(projectItems(doc).filter((x) => x.type === "drawing").map((x) => x.name));
  const states = [...partSheets(doc, partOf, subOf), ...subSheets(doc, subOf)].filter((x) => x.state !== "ok" && !drawn.has(x.name));
  const names = (missing: boolean) => [...new Set(states.filter((x) => (x.state === "missing") === missing).map((x) => x.name))];
  return { doc, attached, lost: names(false), bare: names(true) };
}

/** počty z položek soupisu; každá položka jednou */
export function countItems(items: Iterable<Pick<ProjectItem, "key" | "type" | "sheets" | "depth">>): Omit<ProjectCount, "occ"> {
  const n = { parts: 0, subs: 0, sheets: 0 };
  for (const x of new Map([...items].map((i) => [i.key, i])).values()) {
    if (x.type === "part") n.parts++;
    else if (x.type === "assembly" && x.depth) n.subs++;
    n.sheets += x.sheets ?? 0;
  }
  return n;
}
export const projectCount = (d: CadDoc): ProjectCount => ({ ...countItems(projectItems(d)), occ: d.kind === "assembly" ? asmOccurrences(d).occ : 1 });

export const sameCount = (a: Partial<ProjectCount>, b: Partial<ProjectCount>): boolean => a.parts === b.parts && a.subs === b.subs && a.sheets === b.sheets && a.occ === b.occ;
/** „různých dílů 5, podsestav 2, listů výkresů 7“ */
export const countText = (n: Omit<ProjectCount, "occ">): string => tr("různých dílů {0}, podsestav {1}, listů výkresů {2}", n.parts, n.subs, n.sheets);
export const countKv = (n: Omit<ProjectCount, "occ">): string => `parts:${n.parts},subs:${n.subs},sheets:${n.sheets}`;

const list = (l: readonly string[]) => l.slice(0, 8).join(", ") + (l.length > 8 ? tr(" a dalších {0}", l.length - 8) : "");
/** co člověk o úplnosti musí vědět – totéž v okně i v příkazu */
export const lostText = (w: WholeProject): string => (w.lost.length ? tr("Výkres z otevřené záložky se nepřipojil, je starší nebo patří k jiné geometrii: {0}", list(w.lost)) : "");
export const bareText = (w: WholeProject): string => (w.bare.length ? tr("Bez výkresu: {0}", list(w.bare)) : "");
export const attachedText = (w: WholeProject): string => (w.attached.length ? tr("Připojeny výkresy ze záložek: {0}", list(w.attached)) : "");
