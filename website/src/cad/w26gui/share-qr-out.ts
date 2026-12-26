/**
 * QR kód ke KAŽDÉMU sdílenému odkazu běhu (vlna 26, M26-01 doplněk – směr agent → člověk): `mncad run` / MCP zapíše vedle
 * výstupů `qr-<název>.png` a řekne agentovi, co má člověku poslat; MCP obrázek vrátí i přímo v odpovědi (klient ho ukáže).
 * Dlouhý odkaz (`#s=` s celým dokumentem) se do QR nevejde – řekne se to a poradí krátký odkaz.
 */
import fs from "node:fs";
import path from "node:path";
import { recordOutput, sha256 } from "../w25hook2/out-ledger";
import { plainName } from "../engine/files";
import type { RunReport } from "../engine/protocol-types";
import { tr } from "../i18n";
import { encodeQr, QrTooLong, type QrCode } from "../qr";
import { qrPng } from "./image-file";

export type QrOut = { url: string; file: string; png: Uint8Array };
/** QR do textu (dvě řady modulů na řádek) – terminál a zpráva v pevném písmu; světlé moduly plné = čitelné na tmavém i světlém */
export function qrText(q: QrCode, border = 2): string {
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < q.size && y < q.size && q.modules[y][x];
  const out: string[] = [];
  for (let y = -border; y < q.size + border; y += 2) {
    let s = "";
    for (let x = -border; x < q.size + border; x++) s += on(x, y) ? (on(x, y + 1) ? " " : "▄") : on(x, y + 1) ? "▀" : "█";
    out.push(s);
  }
  return out.join("\n");
}
export async function writeQr(dir: string, name: string, url: string): Promise<QrOut> {
  const png = await qrPng(encodeQr(url), 12);
  const file = path.join(dir, `qr-${plainName(name)}.png`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, png);
  return { url, file, png };
}

/** soubory QR ke krátkým odkazům běhu + řádky pro výpis; nikdy nezmění výsledek běhu */
export async function shareQrs(report: RunReport, dir: string, cwd: string): Promise<{ lines: string[]; qrs: QrOut[] }> {
  const lines: string[] = [];
  const qrs: QrOut[] = [];
  const all = report.shares ?? (report.share ? [report.share] : []);
  const seen = new Set<string>();
  for (const s of all) {
    if (seen.has(s.url)) continue;
    seen.add(s.url);
    const base = report.entries.find((e) => e.doc && (e.data as { url?: string } | undefined)?.url === s.url)?.doc || report.docs.at(-1)?.name || "odkaz";
    const name = `${base}${seen.size > 1 ? `-${seen.size}` : ""}`;
    try {
      const q = await writeQr(dir, name, s.url);
      recordOutput(dir, q.file, sha256(q.png));
      qrs.push(q);
      lines.push(tr("QR kód odkazu: {0} – pošli člověku odkaz i tento obrázek; telefon po naskenování otevře model i výkresy", path.relative(cwd, q.file) || q.file));
    } catch (e) {
      lines.push(
        e instanceof QrTooLong
          ? tr("QR kód: dlouhý odkaz ({0} znaků) se do QR nevejde – krátký odkaz s QR dá úložiště: sdílet úložiště (dokument nad limitem úložiště pošli jako soubor .mncad)", s.url.length)
          : tr("QR kód odkazu se nepodařilo zapsat: {0}", (e as Error).message),
      );
    }
  }
  return { lines, qrs };
}
