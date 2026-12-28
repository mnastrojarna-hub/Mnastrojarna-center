/**
 * Štítek původu v dalších formátech 2D výkresu (vlna 27, N19-20). Místo je v každém takové, které formát pro údaje navíc má a
 * jiné programy ho přeskočí: SVG `<metadata>`, PNG textový blok `tEXt`, binární DXF skupina 999 (komentář) na začátku, DWG R2004
 * a novější vlastní vlastnost výkresu (DWGPROPS, zapisuje draft/io/files.ts). DWG R2000 souhrn vlastností nemá – štítek nenese.
 */
import { crc32 } from "../formats/zip";
import { originAscii, originMachine, parseOriginMachine, type Origin, type StampInfo } from "../provenance";

export const ORIGIN_PROP = "MCAD origin";
/** štítek ze souborů vydaných před přejmenováním programu */
export const OLD_ORIGIN_PROP = "MNCAD origin";
/** text štítku (jen ASCII); dlouhý seznam importů se zkrátí, ať se vejde do vlastností DWG */
export const originValue = (o: Origin): string => {
  const s = `${originAscii(o)}; ${originMachine(o)}`;
  return s.length <= 1500 ? s : s.slice(0, s.lastIndexOf(";", 1500));
};

const ascii = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);
const latin = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
function insert(b: Uint8Array, at: number, x: Uint8Array): Uint8Array {
  const out = new Uint8Array(b.length + x.length);
  out.set(b.subarray(0, at));
  out.set(x, at);
  out.set(b.subarray(at), at + x.length);
  return out;
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const SVG_RE = /\n<metadata id="mn?cad-origin">([^<]*)<\/metadata>/;

/** `extra` = zadání tisku, aby ověření vytisklo totéž */
export function stampSvg(b: Uint8Array, o: Origin, extra = ""): Uint8Array {
  const s = new TextDecoder().decode(b);
  const m = /<svg\b[^>]*>/.exec(s);
  if (!m || SVG_RE.test(s)) return b;
  const at = m.index + m[0].length;
  return new TextEncoder().encode(`${s.slice(0, at)}\n<metadata id="mcad-origin">${xml(`${ORIGIN_PROP}: ${originValue(o)} ${extra}`)}</metadata>${s.slice(at)}`);
}
/** soubor bez štítku – kresba k porovnání */
export const svgWithoutStamp = (b: Uint8Array): string => new TextDecoder().decode(b).replace(SVG_RE, "");

const isPng = (b: Uint8Array) => b.length > 33 && latin(b.subarray(1, 4)) === "PNG";
export function stampPng(b: Uint8Array, o: Origin, extra = ""): Uint8Array {
  if (!isPng(b) || fileOriginText("png", b)) return b;
  const body = ascii(`tEXt${ORIGIN_PROP}\0${originValue(o)} ${extra}`);
  const chunk = new Uint8Array(body.length + 8);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, body.length - 4);
  chunk.set(body, 4);
  dv.setUint32(4 + body.length, crc32(body));
  return insert(b, 33, chunk); // hned za IHDR (8 + 25 B)
}

const BIN = "AutoCAD Binary DXF\r\n\x1a\0";
export const isBinaryDxf = (b: Uint8Array) => latin(b.subarray(0, 18)) === "AutoCAD Binary DXF";
/** skupina 999 = 2 B kód (little endian) + text zakončený nulou; binární DXF zapisujeme jen R2000 a novější */
export function stampBinaryDxf(b: Uint8Array, o: Origin): Uint8Array {
  return !isBinaryDxf(b) || fileOriginText("dxf", b) ? b : insert(b, BIN.length, new Uint8Array([999 & 0xff, 999 >> 8, ...ascii(`${ORIGIN_PROP}: ${originValue(o)}`), 0]));
}

/** text štítku (i se zadáním tisku) ze souboru svg | png | binární dxf; "" = nemá */
export function fileOriginText(format: string, b: Uint8Array): string {
  if (format === "svg") return unxml(SVG_RE.exec(new TextDecoder().decode(b))?.[1] ?? "");
  if (format === "png") {
    if (!isPng(b)) return "";
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let at = 8; at + 12 <= b.length; ) {
      const n = dv.getUint32(at);
      const t = latin(b.subarray(at + 4, at + 8));
      if (t === "IDAT" || t === "IEND") return "";
      const s = t === "tEXt" ? latin(b.subarray(at + 8, at + 8 + n)) : "";
      const p = [ORIGIN_PROP, OLD_ORIGIN_PROP].find((x) => s.startsWith(`${x}\0`));
      if (p) return s.slice(p.length + 1);
      at += 12 + n;
    }
    return "";
  }
  if (format === "dxf" && isBinaryDxf(b) && b[BIN.length] === (999 & 0xff) && b[BIN.length + 1] === 999 >> 8) return latin(b.subarray(BIN.length + 2, BIN.length + 2 + 4096)).split("\0")[0];
  return "";
}
export const fileOriginOf = (format: string, b: Uint8Array): StampInfo | null => parseOriginMachine(fileOriginText(format, b));
