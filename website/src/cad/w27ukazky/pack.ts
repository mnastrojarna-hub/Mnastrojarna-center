/**
 * Soubor velké ukázky (vlna 27, UK27): dokument a předem spočítané sítě jeho dílů, aby se ukázka po stažení hned nakreslila.
 *
 * "MNU1" | u32 délka | zabalený dokument JSON | pro každý díl: u32 délka | blok MNL2 (w26vykon/lite.ts).
 * Otisk dílu v bloku = `sourceKey` zdroje: síť se použije jen pro díl s přesně tímto obsahem, jinak se díl spočítá.
 */
import { packPart, unpackPart } from "../w26vykon/lite";
import { deflate, inflate } from "../w26vykon/lite-codec";
import type { BuildResult, CadDoc } from "../types";

const MAGIC = 0x31554e4d; // "MNU1"

export async function packExample(doc: CadDoc, parts: { key: string; result: BuildResult }[], quality: string): Promise<Uint8Array> {
  const blocks = [await deflate(new TextEncoder().encode(JSON.stringify(doc)))];
  for (const p of parts) blocks.push(await packPart(p.result, { part: p.key, quality, kernel: "ukazka" }));
  const out = new Uint8Array(4 + blocks.reduce((s, b) => s + 4 + b.length, 0));
  const dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true);
  let o = 4;
  for (const b of blocks) {
    dv.setUint32(o, b.length, true);
    out.set(b, o + 4);
    o += 4 + b.length;
  }
  return out;
}

/** dokument a bloky sítí (rozbalí se, až na ně přijde řada) */
export async function openExample(b: Uint8Array): Promise<{ doc: CadDoc; blocks: Uint8Array[] }> {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 8 || dv.getUint32(0, true) !== MAGIC) throw new Error("bad example file");
  const blocks: Uint8Array[] = [];
  for (let o = 4; o < b.length; ) {
    const n = dv.getUint32(o, true);
    if (o + 4 + n > b.length) throw new Error("bad example file");
    blocks.push(b.subarray(o + 4, o + 4 + n));
    o += 4 + n;
  }
  return { doc: JSON.parse(new TextDecoder().decode(await inflate(blocks[0]))) as CadDoc, blocks: blocks.slice(1) };
}

/** díl z bloku: klíč zdroje a výsledek stavby */
export async function examplePart(block: Uint8Array): Promise<{ key: string; result: BuildResult } | null> {
  const u = await unpackPart(block);
  return u && u.level === "full" ? { key: u.head.part, result: u.result } : null;
}
