/**
 * Obrázky pro QR kód odkazu (vlna 26, M26-01): zápis PNG matice QR a čtení PNG / JPEG do pixelů bez prohlížeče (CLI, MCP).
 * PNG čte i píše vlastní kód (deflate dodá hostitel – CompressionStream je v prohlížeči i v Node), JPEG rozloží pdf.js
 * (`JpegImage` – základní i progresivní, tak posílá obrázky WhatsApp); knihovna se načte až při potřebě.
 */
import { tr } from "../i18n";
import type { QrCode } from "../qr";
import type { Pixels } from "./qr-image";

const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
let table: Uint32Array | null = null;
function crc(b: Uint8Array): number {
  table ??= Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  let c = 0xffffffff;
  for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function pump(bytes: Uint8Array, s: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(s as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());
}

/** QR kód jako PNG (1 bit na bod, tichá zóna 4 moduly) */
export async function qrPng(q: QrCode, scale = 10, border = 4): Promise<Uint8Array> {
  const px = (q.size + border * 2) * scale;
  const row = Math.ceil(px / 8);
  const raw = new Uint8Array((row + 1) * px);
  for (let y = 0; y < px; y++) {
    const my = Math.floor(y / scale) - border;
    for (let x = 0; x < px; x++) {
      const mx = Math.floor(x / scale) - border;
      const on = my >= 0 && mx >= 0 && my < q.size && mx < q.size && q.modules[my][mx];
      if (!on) raw[y * (row + 1) + 1 + (x >> 3)] |= 128 >> (x & 7);
    }
  }
  const parts: Uint8Array[] = [new Uint8Array(SIG)];
  const chunk = (type: string, data: Uint8Array) => {
    const b = new Uint8Array(12 + data.length);
    const v = new DataView(b.buffer);
    v.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) b[4 + i] = type.charCodeAt(i);
    b.set(data, 8);
    v.setUint32(8 + data.length, crc(b.subarray(4, 8 + data.length)));
    parts.push(b);
  };
  const ih = new Uint8Array(13);
  const v = new DataView(ih.buffer);
  v.setUint32(0, px);
  v.setUint32(4, px);
  ih[8] = 1;
  chunk("IHDR", ih);
  chunk("IDAT", await pump(raw, new CompressionStream("deflate")));
  chunk("IEND", new Uint8Array(0));
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const CH: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
export async function decodePng(b: Uint8Array): Promise<Pixels> {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let w = 0, h = 0, bits = 8, ct = 6, lace = 0;
  let pal: Uint8Array | null = null, trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  for (let o = 8; o + 12 <= b.length; ) {
    const len = dv.getUint32(o);
    const type = String.fromCharCode(...b.subarray(o + 4, o + 8));
    const d = b.subarray(o + 8, o + 8 + len);
    if (type === "IHDR") {
      w = dv.getUint32(o + 8);
      h = dv.getUint32(o + 12);
      bits = d[8];
      ct = d[9];
      lace = d[12];
    } else if (type === "PLTE") pal = d;
    else if (type === "tRNS") trns = d;
    else if (type === "IDAT") idat.push(d);
    else if (type === "IEND") break;
    o += 12 + len;
  }
  if (!w || !h || !CH[ct] || w * h > 100e6) throw new Error(tr("Obrázek PNG nejde přečíst (poškozený soubor)."));
  const all = new Uint8Array(idat.reduce((s, x) => s + x.length, 0));
  let k = 0;
  for (const x of idat) {
    all.set(x, k);
    k += x.length;
  }
  const raw = await pump(all, new DecompressionStream("deflate"));
  const out = new Uint8Array(w * h * 4);
  const ch = CH[ct];
  const bpp = Math.max(1, (ch * bits) >> 3);
  const passes = lace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
  let p = 0;
  for (const [x0, y0, dx, dy] of passes) {
    const pw = Math.ceil((w - x0) / dx), ph = Math.ceil((h - y0) / dy);
    if (pw <= 0 || ph <= 0) continue;
    const row = Math.ceil((pw * ch * bits) / 8);
    let prev = new Uint8Array(row);
    for (let y = 0; y < ph; y++) {
      const f = raw[p++];
      const cur = raw.slice(p, p + row);
      p += row;
      for (let i = 0; i < cur.length; i++) {
        const a = i >= bpp ? cur[i - bpp] : 0, u = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
        if (f === 1) cur[i] += a;
        else if (f === 2) cur[i] += u;
        else if (f === 3) cur[i] += (a + u) >> 1;
        else if (f === 4) {
          const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c);
          cur[i] += pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
        }
      }
      prev = cur;
      const v = (x: number, c: number) => {
        const i = x * ch + c;
        if (bits === 8) return cur[i];
        if (bits === 16) return cur[i * 2];
        return (cur[(i * bits) >> 3] >> (8 - bits - ((i * bits) & 7))) & ((1 << bits) - 1);
      };
      const sc = bits < 8 && ct !== 3 ? 255 / ((1 << bits) - 1) : 1;
      for (let x = 0; x < pw; x++) {
        const o = ((y0 + y * dy) * w + x0 + x * dx) * 4;
        if (ct === 3) {
          const i = v(x, 0);
          for (let c = 0; c < 3; c++) out[o + c] = pal?.[i * 3 + c] ?? 0;
          out[o + 3] = trns?.[i] ?? 255;
        } else {
          for (let c = 0; c < 3; c++) out[o + c] = v(x, ch >= 3 ? c : 0) * sc;
          out[o + 3] = ch === 4 ? v(x, 3) : ch === 2 ? v(x, 1) : 255;
        }
      }
    }
  }
  return { data: out, width: w, height: h };
}

export async function decodeJpeg(b: Uint8Array): Promise<Pixels> {
  // sestavení „legacy“: moderní potřebuje Chrome 119 (Promise.withResolvers)
  // @ts-expect-error – pdfjs-dist nemá k dekodérům obrázků deklarace typů
  const { JpegImage } = (await import("pdfjs-dist/legacy/image_decoders/pdf.image_decoders.mjs")) as { JpegImage: new () => { width: number; height: number; parse(d: Uint8Array): void; getData(o: Record<string, unknown>): Uint8ClampedArray } };
  const j = new JpegImage();
  j.parse(b);
  const rgb = j.getData({ width: j.width, height: j.height, forceRGB: true });
  const out = new Uint8Array(j.width * j.height * 4);
  for (let i = 0, k = 0; i < rgb.length; i += 3, k += 4) {
    out[k] = rgb[i];
    out[k + 1] = rgb[i + 1];
    out[k + 2] = rgb[i + 2];
    out[k + 3] = 255;
  }
  return { data: out, width: j.width, height: j.height };
}

/** druh obrázku podle začátku souboru (ne podle přípony) */
export function imageKind(b: Uint8Array): "png" | "jpeg" | "webp" | "gif" | "heic" | null {
  if (SIG.every((v, i) => b[i] === v)) return "png";
  if (b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  const s = String.fromCharCode(...b.subarray(0, 12));
  if (s.startsWith("RIFF") && s.endsWith("WEBP")) return "webp";
  if (s.startsWith("GIF8")) return "gif";
  if (/^....ftyp(heic|heix|mif1|avif)/s.test(s)) return "heic";
  return null;
}
/** pixely PNG / JPEG; jiný formát = srozumitelná chyba */
export async function imagePixels(b: Uint8Array): Promise<Pixels> {
  const k = imageKind(b);
  if (k === "png") return decodePng(b);
  if (k === "jpeg") return decodeJpeg(b);
  throw new Error(tr("Obrázek s QR kódem musí být PNG nebo JPG{0} – uložte ho v jednom z těchto formátů, nebo pošlete přímo odkaz.", k ? ` (${k.toUpperCase()})` : ""));
}
