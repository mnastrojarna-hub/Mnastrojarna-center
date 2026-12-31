/**
 * Otisky velké sestavy spočítané předem po krátkých kouscích (VE28-02). Stav sestavy, rodina výstupů, kolize i hlavička běhu je pak
 * vezmou z paměti; dřív je okno počítalo naráz uvnitř jednoho překreslení.
 */
import { clashSig } from "../clash-class";
import { modelId } from "../doc-outputs";
import { warmRev } from "../engine/result-key";
import type { CadDoc } from "../types";
import { bigAsm, warmAsm } from "./asm-memo";
import { breathe } from "./breathe";

export async function warmDoc(doc: CadDoc | null | undefined): Promise<void> {
  if (!doc || typeof document === "undefined" || !bigAsm(doc)) return;
  await warmAsm(doc);
  clashSig(doc);
  await warmRev(doc, () => breathe(12));
  modelId(doc);
  await breathe(8);
}
