/**
 * Vynucení R12 (vlna 24, balík K2-7): dokument s předlohou – připojený výkres zákazníka (`předloha …`), soupis předlohy
 * (i ruční z fotografie) nebo podklad skici (obrázek / PDF) – není hotový bez protokolu 1 : 1, ve kterém je každá položka
 * SHODA nebo NEČITELNÉ a který platí pro nynější model, soupis a kontrolní výkres. List agenta se jinak neexportuje
 * (✗ drawing.ref-unverified – všechny cesty agenta procházejí `renderSheet(…, { agent: true })`); člověk dostane ⚠ a panel
 * „Kontrola podle předlohy“, nástroj mu nic nezakazuje. Kontrolní výkres sám se exportovat smí (příloha protokolu).
 */
import { CodedError } from "../engine/codes";
import type { DrawingIssue } from "../drawing-issues";
import { tr } from "../i18n";
import type { CadDoc, DrawingDoc } from "../types";
import { protocolOk } from "./protocol";
import { controlSheetOf, isControlSheet, jsonPrint, modelPrint, sheetPrint } from "./print";
import type { RefInventory } from "./inventory";

/** otisk soupisu (bez protokolu) – protokol platí jen pro nezměněný soupis */
export const invPrint = (inv: RefInventory): string => jsonPrint([inv.source, inv.items, inv.sheet ?? ""]);

/** odkud dokument předlohu má (null = nemá): připojený výkres, soupis, podklad skici */
export function refSource(doc: Pick<CadDoc, "reference" | "refList" | "underlays">): string | null {
  if (doc.reference) return tr("předloha „{0}“", doc.reference.name);
  if (doc.refList) return tr("soupis předlohy „{0}“", doc.refList.source);
  const n = Object.keys(doc.underlays ?? {}).length;
  return n ? tr("podklad skici (obrázek / PDF, {0}×)", n) : null;
}

export type RefState = { need: boolean; ok: boolean; why: string; source?: string; /** zastaralý jen otiskem kontrolního listu (přepočet rozhodne) */ sheetOnly?: boolean };

/** stav ověření předlohy dokumentu: potřeba protokolu, platnost a důvod */
export function refState(doc: CadDoc): RefState {
  const source = refSource(doc);
  if (!source) return { need: false, ok: true, why: "" };
  const inv = doc.refList;
  if (!inv?.items.length) return { need: true, ok: false, source, why: tr("{0} nemá soupis – předloha soupis (DWG / DXF / PDF) nebo předloha položka … (fotografie, sken), pak předloha kontrolní výkres a předloha protokol", source) };
  const p = inv.protocol;
  if (!p) return { need: true, ok: false, source, why: tr("{0}: soupis {1} položek bez protokolu – předloha kontrolní výkres, předloha protokol", source, inv.items.length) };
  const stale = p.model !== modelPrint(doc) ? tr("model se od protokolu změnil") : p.inv !== invPrint(inv) ? tr("soupis se od protokolu změnil") : p.sheet !== sheetPrint(controlSheetOf(doc)) ? tr("kontrolní výkres se od protokolu změnil") : "";
  if (stale) return { need: true, ok: false, source, why: tr("{0}: protokol je zastaralý ({1}) – předloha protokol znovu", source, stale), ...(p.model === modelPrint(doc) && p.inv === invPrint(inv) ? { sheetOnly: true } : {}) };
  if (!protocolOk(p)) return { need: true, ok: false, source, why: tr("{0}: protokol – NESHODA {1}, CHYBÍ {2} ({3}) – opravte model / výkres, pak předloha protokol znovu", source, p.counts.mismatch, p.counts.missing, p.rows.filter((r) => r.status === "mismatch" || r.status === "missing" || r.status === "unpaired").slice(0, 8).map((r) => r.id).join(", ")) + (p.counts.unpaired ? tr(" (NESPÁROVÁNO {0})", p.counts.unpaired) : "") };
  return { need: true, ok: true, source, why: "" };
}

/**
 * Stav ověření předlohy s přepočtem protokolu z dokumentu (kolo 4, OPP2-8): uložený protokol (počty, stavy položek), který
 * platí podle otisků, se přepočítá ze soupisu, kontrolního výkresu (jádro – `compute`) a modelu; jiný výsledek = neověřeno
 * („uložený protokol neodpovídá dokumentu“) – podvržené počty v .mncad / JSON výstup jako hotový neuvolní.
 */
export async function refStateDeep(doc: CadDoc, compute: (doc: CadDoc, meta: never, opts: never) => Promise<unknown>, extras?: { massKg?: number; bom?: { pos: number; name: string; qty: number; material?: string }[] }): Promise<RefState> {
  const st = refState(doc);
  // kolo 4 (OPP2-16): změněný jen otisk kontrolního listu (soubor uložený starší verzí, značky původu, posunutý popisek) –
  // rozhodne přepočet: stejné stavy všech položek a vše SHODA / NEČITELNÉ = ověřeno
  const sheetOnly = st.need && !st.ok && !!st.sheetOnly && protocolOk(doc.refList!.protocol!);
  if (!sheetOnly && (!st.need || !st.ok)) return st;
  const stored = doc.refList!.protocol!;
  const { docProtocol, protocolDiff } = await import("./proto-doc");
  const now = (await docProtocol(doc, compute as never, extras ?? {})).p;
  const diff = protocolDiff(stored, now);
  if (!diff.length && protocolOk(now)) return { need: true, ok: true, source: st.source, why: "" };
  return { ...st, ok: false, why: tr("{0}: uložený protokol neodpovídá dokumentu – přepočet: SHODA {1}, NESHODA {2}, CHYBÍ {3}, NEČITELNÉ {4} ({5}) – předloha protokol znovu", st.source ?? "", now.counts.match, now.counts.mismatch, now.counts.missing, now.counts.illegible, diff.slice(0, 6).join("; ") || tr("počty")) };
}

/**
 * Stav pro hlášení během práce (`výkres stav`, konec bloku, konec běhu): uložené otisky; jen když je zastaralý samotný otisk
 * kontrolního listu, rozhodne přepočet (`refStateDeep`) – soubor uložený starší verzí / se značkami původu (kolo 4, OPP2-16).
 */
export async function refStateQuick(doc: CadDoc, compute: (doc: CadDoc, meta: never, opts: never) => Promise<unknown>, extras?: () => Promise<{ massKg?: number; bom?: { pos: number; name: string; qty: number; material?: string }[] } | undefined>): Promise<RefState> {
  const st = refState(doc);
  return st.sheetOnly ? refStateDeep(doc, compute, await extras?.()) : st;
}

/**
 * Brána exportu (všechny cesty agenta): list agenta dokumentu s předlohou bez platného úplného protokolu se neexportuje.
 * List člověka / ze souboru z disku projde (⚠ ukáže stav výkresu a panel; stav výstupu je „pracovní“ – drawing-openpoints.ts).
 * Kontrolní výkres se exportovat smí. `st` = stav s přepočtem protokolu (`refStateDeep`), jinak jen uložené otisky.
 */
export function refGate(doc: CadDoc, s: Pick<DrawingDoc, "id" | "by"> | undefined, sheetName: string, agent: boolean, st0?: RefState): void {
  if (!agent || isControlSheet(doc, s)) return;
  const st = st0 ?? refState(doc);
  if (!st.need || st.ok) return;
  throw new CodedError("drawing.ref-unverified", [sheetName, tr("export odmítnut – výkres podle předlohy není ověřený protokolem 1 : 1 (R12): {0}", st.why)], undefined, "error");
}

/**
 * hlášení stavu listu během práce: ℹ u listu agenta (rozpracovaný postup R12 – soupis, kontrolní výkres, protokol – přísný
 * režim nezastaví; export listu agenta odmítne ✗ `refGate`, kolo 4 OPP2-17), ⚠ u člověka (export mu nic nezakáže); null =
 * bez předlohy, ověřeno nebo kontrolní výkres
 */
export function refIssue(doc: CadDoc, s: Pick<DrawingDoc, "id"> | undefined, agent: boolean, st0?: RefState): DrawingIssue | null {
  if (isControlSheet(doc, s)) return null;
  const st = st0 ?? refState(doc);
  if (!st.need || st.ok) return null;
  return { level: agent ? "note" : "warn", code: "drawing.ref-unverified", kind: "ref-unverified", text: tr("výkres podle předlohy není ověřený (pracovní – neověřeno): {0}", st.why), ...(s ? { sheetId: s.id } : {}), data: { agent } };
}
