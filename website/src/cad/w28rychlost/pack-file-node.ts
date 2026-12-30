/** Projekt `.mcad` na disku, zabalený i nezabalený (VE28-12, pack-file.ts) – souběžné čtení a zápis, jen Node. */
import { gunzipSync, gzipSync } from "node:zlib";
import { PACK_FROM } from "./pack-file";

const MAX_TEXT = 512 * 1048576; // delší text Node do jednoho řetězce nedá

export const projectFileText = (b: Buffer): string => (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b, { maxOutputLength: MAX_TEXT }) : b).toString("utf8");

/** bajty k zápisu; velký projekt zabalí, malý nechá čitelný */
export function projectFileBytes(text: string): Buffer {
  const b = Buffer.from(text, "utf8");
  return b.length < PACK_FROM ? b : gzipSync(b);
}
