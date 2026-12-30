/** Nese list nynější tolerance modelu? (BD28-15) – lehký modul i pro okno výkresu. */
import type { CadDoc, DrawingDoc } from "../types";
import { tolSig } from "./sig";

/** list se starším otiskem tolerancí (nebo bez něj), než má model; null = nic k aktualizaci */
export function sheetBehind(doc: CadDoc, s: Pick<DrawingDoc, "basis"> | undefined): "older" | "none" | null {
  if (!s || doc.kind === "assembly" || doc.kind === "draft") return null;
  const now = tolSig(doc);
  const had = s.basis?.spec;
  if ((had ?? "") === now) return null;
  return had ? "older" : "none";
}
/** listy k aktualizaci (index v `doc.drawings`); pomocné listy bez kót se nepočítají */
export const sheetsBehind = (doc: CadDoc): number[] => (doc.drawings ?? []).flatMap((s, i) => (sheetBehind(doc, s) ? [i] : []));
