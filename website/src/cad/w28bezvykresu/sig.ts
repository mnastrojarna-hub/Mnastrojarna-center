/** Otisk tolerancí a barevné tabulky (BD28-15) – lehký modul: čte ho i revize výstupů (doc-outputs.ts). */
import { hashPair } from "../assembly";
import type { CadDoc } from "../types";
import { template, type ColorTable } from "./table";

const hash = (x: unknown) => {
  const [a, b] = hashPair(JSON.stringify(x));
  return a.toString(36) + b.toString(36);
};
type Mark = NonNullable<CadDoc["functional"]>[number];
const sigOf = (doc: CadDoc, use: (m: Mark) => boolean): string => {
  const l = (doc.functional ?? [])
    .filter(use)
    .map((m) => [m.id, m.kind, m.feature ?? m.profile ?? "", m.tol ?? "", m.ra ?? "", m.gtol ?? 0, m.seat ? 1 : 0, m.label ?? "", m.text ?? "", m.what ?? "", m.from ?? "", m.to ?? ""]);
  return l.length ? hash(l) : "";
};
/**
 * Otisk tolerancí modelu (bez barev): z něj se pozná list, který nese starší tolerance; "" = model žádné nemá.
 * Jen údaje, které na list převezme `výkres aktualizovat tolerance` (sheet.ts). Popis plochy a oblastní úpravu kreslí
 * výkres z modelu vždy znovu, takže jejich změna list nezestará.
 */
export const tolSig = (doc: CadDoc): string => sigOf(doc, (m) => m.kind === "spec" || m.kind === "datum" || (m.kind === "functional" && !!m.tol));
/** tabulka dokumentu; bez ní předloha nástrojárny (označená jako předloha) */
export const tableOf = (doc: Pick<CadDoc, "mbd">): ColorTable => doc.mbd?.table ?? template("toolshop");
/** otisk tolerancí a barevné tabulky (soubor STEP); "" = díl nic z toho nemá */
export function specSig(doc: CadDoc): string {
  const t = sigOf(doc, (m) => m.kind !== "condition" && (m.kind !== "functional" || !!m.tol));
  const on = doc.mbd?.on ? tableOf(doc).rows.map((r) => [r.when, r.color, r.text ?? ""]) : null;
  const g = doc.mbd?.general;
  return t || on || g ? hash(g ? [t, on, g.tol ?? "", g.ra ?? ""] : [t, on]) : "";
}
