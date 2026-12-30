/**
 * Změny tolerancí proti revizi, kterou má dílna (BD28-12). Při předání souboru pro dílnu se uloží seznam údajů ploch; nynější model
 * se s ním porovná: co přibylo, co se změnilo a co zmizelo – v seznamu, barvou ve 3D a na legendě.
 */
import type { FaceLite } from "../agent";
import { modelId } from "../doc-outputs";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import type { Sent, SentItem } from "./measured";
import { specSig } from "./sig";
import { factsOf, holeFaces } from "./spec";
import { tagsOf } from "./tags";
import { withoutLook } from "./tech";

export type Change = { kind: "new" | "changed" | "gone"; faces: number[]; name: string; was?: string; now?: string };
export const CHANGE_COLOR: Record<Change["kind"], string> = { new: "#1f6fd1", changed: "#f08a24", gone: "#8e44ad" };

const generalText = (doc: CadDoc): string => [doc.mbd?.general?.tol, doc.mbd?.general?.ra].filter(Boolean).join(", ");
function itemsOf(doc: CadDoc, faces: readonly FaceLite[]): SentItem[] {
  const { facts } = factsOf(doc, faces);
  const holes = holeFaces(doc, faces);
  return tagsOf(doc, faces).map((t) => {
    const h = holes.get(t.faces[0]);
    return { faces: t.faces, name: h ? h.name : t.faces.map((f) => `F${f + 1}`).join(", "), text: t.lines.join(" · "), ids: h ? [h.id] : [...new Set(t.faces.flatMap((f) => facts.get(f)?.marks.map((m) => m.id) ?? []))] };
  });
}
/** zapamatuje si údaje, které dílna dostala */
export function withSent(doc: CadDoc, faces: readonly FaceLite[]): CadDoc {
  const id = modelId(doc);
  const general = generalText(doc);
  return { ...doc, mbd: { ...doc.mbd, sent: { sig: id.sig, rev: id.rev, items: itemsOf(doc, faces), ...(general ? { general } : {}) } } };
}

/** rozdíl nynějších údajů proti předaným; `shape` = díl mezitím změnil i tvar */
export function changesOf(doc: CadDoc, faces: readonly FaceLite[]): { list: Change[]; shape: boolean; rev: string } | null {
  const sent = doc.mbd?.sent;
  if (!sent) return null;
  const shape = sent.sig !== modelId(doc).sig;
  const now = itemsOf(doc, faces);
  const left = new Set(sent.items);
  // na stejném tvaru rozhoduje plocha; po změně tvaru prvek díry nebo značka údaje
  const same = (a: SentItem, b: SentItem) => (shape ? a.ids.some((x) => b.ids.includes(x)) : a.faces.some((x) => b.faces.includes(x)));
  const list: Change[] = [];
  for (const n of now) {
    const was = [...left].find((o) => same(o, n));
    if (was) left.delete(was);
    if (!was) list.push({ kind: "new", faces: n.faces, name: n.name, now: n.text });
    else if (was.text !== n.text) list.push({ kind: "changed", faces: n.faces, name: n.name, was: was.text, now: n.text });
  }
  for (const o of left) list.push({ kind: "gone", faces: shape ? [] : o.faces, name: o.name, was: o.text });
  const [g0, g1] = [sent.general ?? "", generalText(doc)];
  if (g0 !== g1) list.push({ kind: g0 && g1 ? "changed" : g1 ? "new" : "gone", faces: [], name: tr("Plochy bez údaje"), ...(g0 ? { was: g0 } : {}), ...(g1 ? { now: g1 } : {}) });
  return { list, shape, rev: sent.rev };
}
export const changeLine = (c: Change): string => (c.kind === "changed" ? `${c.name}: ${c.was} → ${c.now}` : c.kind === "new" ? tr("{0}: nově {1}", c.name, c.now!) : tr("{0}: zrušeno {1}", c.name, c.was!));

/** barvy změn pro 3D okno; nezměněné plochy zůstanou bez barvy */
export function withRevLook(doc: CadDoc, list: readonly Change[]): CadDoc {
  const d = withoutLook(doc);
  const m = d.mbd?.measured;
  const colors = Object.fromEntries(list.flatMap((c) => c.faces.map((f) => [f, CHANGE_COLOR[c.kind]])));
  return { ...d, mbd: { ...d.mbd, ...(m ? { measured: { ...m, show: undefined } } : {}), look: { kind: "rev", sig: modelId(d).sig, spec: specSig(d), colors } } };
}
