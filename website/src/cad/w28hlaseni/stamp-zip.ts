/**
 * Neodeslaná hlášení do projektu uvnitř balíku „celý projekt“ (HL28-04) – jen Node. Vymění se jediný soubor: projekt `.mcad` nejblíž
 * kořeni, ten člověk otevře. Ostatní soubory se přenesou beze změny tak, jak jsou zabalené.
 */
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { crc32 } from "../formats/zip";
import { projectFileBytes, projectFileText } from "../w28rychlost/pack-file-node";

type Row = { head: Buffer; name: string; at: number; end: number };

function rows(z: Buffer): { list: Row[]; tail: Buffer } | null {
  const eocd = z.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (eocd < 0) return null;
  const list: Row[] = [];
  let p = z.readUInt32LE(eocd + 16);
  for (let n = z.readUInt16LE(eocd + 10); n > 0; n--) {
    const len = 46 + z.readUInt16LE(p + 28) + z.readUInt16LE(p + 30) + z.readUInt16LE(p + 32);
    const head = Buffer.from(z.subarray(p, p + len));
    const at = head.readUInt32LE(42);
    list.push({ head, name: head.toString("utf8", 46, 46 + head.readUInt16LE(28)), at, end: at + 30 + z.readUInt16LE(at + 26) + z.readUInt16LE(at + 28) + head.readUInt32LE(20) });
    p += len;
  }
  return { list, tail: Buffer.from(z.subarray(eocd)) };
}

/** `edit` dostane text projektu a vrátí nový, nebo null = beze změny. Výsledek: nový archiv, null = beze změny, undefined = projekt v balíku není. */
export function stampZip(z: Buffer, edit: (text: string) => string | null): Buffer | null | undefined {
  const r = rows(z);
  const depth = (x: Row) => x.name.split("/").length;
  const hit = r?.list.filter((x) => /\.mn?cad$/i.test(x.name)).sort((a, b) => depth(a) - depth(b))[0];
  if (!r || !hit) return undefined;
  const raw = z.subarray(hit.end - hit.head.readUInt32LE(20), hit.end);
  const next = edit(projectFileText(hit.head.readUInt16LE(10) === 8 ? inflateRawSync(raw) : raw));
  if (next === null) return null;
  const data = projectFileBytes(next);
  const body = deflateRawSync(data);
  const parts: Buffer[] = [];
  let offset = 0;
  for (const x of r.list) {
    let part = z.subarray(x.at, x.end);
    if (x === hit) {
      const local = Buffer.from(z.subarray(x.at, x.end - raw.length));
      for (const [h, m] of [[local, 8], [x.head, 10]] as const) {
        h.writeUInt16LE(8, m);
        h.writeUInt32LE(crc32(data), m + 6);
        h.writeUInt32LE(body.length, m + 10);
        h.writeUInt32LE(data.length, m + 14);
      }
      part = Buffer.concat([local, body]);
    }
    x.head.writeUInt32LE(offset, 42);
    parts.push(part);
    offset += part.length;
  }
  r.tail.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...r.list.map((x) => x.head), r.tail]);
}
