/** Vlna 27: míry a platnost dílů velké sestavy z dřívějšího běhu (export STEP a jeho kontrola) – klíč obsahu dílu a nastavení kontroly. */
import { hashPair } from "../assembly";
import type { KernelShapeStats } from "../export-verify";
import type { ComponentSource } from "../types";
import { stablePartKey } from "../w26pohyb/part-key";

export type StatsStore = { get(key: string): KernelShapeStats | undefined; put(key: string, v: KernelShapeStats): void };

const mode = (exactMax: number, full: boolean) => `${exactMax}${full ? "f" : ""}`;

/** klíč dílu ze zdroje; null = zdroj se mezi běhy poznat nedá */
export function modelStatsKey(s: ComponentSource, exactMax: number, full: boolean): string | null {
  if (s.kind === "part") return `m:${stablePartKey(s.doc)}:${mode(exactMax, full)}`;
  // odkaz do úložiště nese otisk obsahu; odkaz do cloudu ne
  if (s.kind !== "file" || s.data.startsWith("mnblob:cloud")) return null;
  const [a, b] = hashPair(s.data);
  return `m:${s.format}${a.toString(36)}${b.toString(36)}${s.data.length.toString(36)}:${mode(exactMax, full)}`;
}

/** klíč dílu zapsaného v souboru STEP (celý obsah) */
export function fileStatsKey(d: Uint8Array, exactMax: number, full: boolean): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < d.length; i++) {
    a = Math.imul(a ^ d[i], 0x01000193);
    b = Math.imul(b ^ d[i], 0x5bd1e995);
    b ^= b >>> 15;
  }
  return `f:${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${d.length.toString(36)}:${mode(exactMax, full)}`;
}
