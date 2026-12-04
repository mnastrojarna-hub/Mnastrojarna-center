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

export type RefState = { need: boolean; ok: boolean; why: string; source?: string };

/** stav ověření předlohy dokumentu: potřeba protokolu, platnost a důvod */
export function refState(doc: CadDoc): RefState {
  const source = refSource(doc);
  if (!source) return { need: false, ok: true, why: "" };
  const inv = doc.refList;
  if (!inv?.items.length) return { need: true, ok: false, source, why: tr("{0} nemá soupis – předloha soupis (DWG / DXF / PDF) nebo předloha položka … (fotografie, sken), pak předloha kontrolní výkres a předloha protokol", source) };
  const p = inv.protocol;
  if (!p) return { need: true, ok: false, source, why: tr("{0}: soupis {1} položek bez protokolu – předloha kontrolní výkres, předloha protokol", source, inv.items.length) };
  const stale = p.model !== modelPrint(doc) ? tr("model se od protokolu změnil") : p.inv !== invPrint(inv) ? tr("soupis se od protokolu změnil") : p.sheet !== sheetPrint(controlSheetOf(doc)) ? tr("kontrolní výkres se od protokolu změnil") : "";
  if (stale) return { need: true, ok: false, source, why: tr("{0}: protokol je zastaralý ({1}) – předloha protokol znovu", source, stale) };
  if (!protocolOk(p)) return { need: true, ok: false, source, why: tr("{0}: protokol – NESHODA {1}, CHYBÍ {2} ({3}) – opravte model / výkres, pak předloha protokol znovu", source, p.counts.mismatch, p.counts.missing, p.rows.filter((r) => r.status === "mismatch" || r.status === "missing").slice(0, 8).map((r) => r.id).join(", ")) };
  return { need: true, ok: true, source, why: "" };
}

/**
 * Brána exportu (všechny cesty agenta): list agenta dokumentu s předlohou bez platného úplného protokolu se neexportuje.
 * List člověka / ze souboru z disku projde (⚠ ukáže stav výkresu a panel). Kontrolní výkres se exportovat smí.
 */
export function refGate(doc: CadDoc, s: Pick<DrawingDoc, "id" | "by"> | undefined, sheetName: string, agent: boolean): void {
  if (!agent || isControlSheet(doc, s)) return;
  const st = refState(doc);
  if (!st.need || st.ok) return;
  throw new CodedError("drawing.ref-unverified", [sheetName, tr("export odmítnut – výkres podle předlohy není ověřený protokolem 1 : 1 (R12): {0}", st.why)], undefined, "error");
}

/** hlášení stavu listu: ✗ u listu agenta, ⚠ u člověka; null = bez předlohy nebo ověřeno */
export function refIssue(doc: CadDoc, s: Pick<DrawingDoc, "id"> | undefined, agent: boolean): DrawingIssue | null {
  if (isControlSheet(doc, s)) return null;
  const st = refState(doc);
  if (!st.need || st.ok) return null;
  return { level: agent ? "error" : "warn", code: "drawing.ref-unverified", kind: "ref-unverified", text: tr("výkres podle předlohy není ověřený (pracovní – neověřeno): {0}", st.why), ...(s ? { sheetId: s.id } : {}), data: { agent } };
}
