/**
 * `odkaz qr` a `odkaz ověřit <odkaz na soubor>` (vlna 25, kolo 2 – A09; logika v cad/share-file-verify.ts). Volá je
 * engine/ops/out.ts (`linkCmd`, `verifyLinkCmd`) – tady jen protokol: ✓ / ✗ share.link-broken a výpis `= L<n> link …`.
 */
import { tr } from "../i18n";
import { directFileUrl, lastQrTarget, linkQr, rememberQrTarget, verifyFileLink } from "../share-file-verify";
import { encodeQr, QrTooLong } from "../qr";
import type { Code, CodeEntryInit } from "./codes";
import { coded, say, type OpCtx } from "./ops/util";
import { plainName } from "./files";
import { runOf } from "./run-doc";
import { linkFailCode } from "../w25drw5/link-unverified";

type Emit = { console(...lines: string[]): void; ok(text: string): void; code(code: Code, o?: CodeEntryInit & { indent?: string }): void };
type Deliver = (f: { name: string; mime: string; data: Uint8Array; format: string }, what: string, label: string) => Promise<{ name: string } | null>;

/** QR kód posledního odkazu běhu (sdílený dokument nebo soubor) jako soubor SVG – nativně v MNCADu, ne externí generátor */
export async function qrLinkCmd(ctx: OpCtx, e: Emit, deliver: Deliver): Promise<void> {
  const t = lastQrTarget();
  if (!t) throw new Error(tr("odkaz qr: zatím žádný odkaz – nejdřív „sdílet“ nebo „výkres export pdf odkaz“"));
  let q: ReturnType<typeof linkQr>;
  try {
    q = linkQr(t.url);
  } catch (err) {
    if (err instanceof QrTooLong) throw new Error(tr("odkaz qr: odkaz má {0} znaků – do QR kódu se nevejde (nejvýš 2 331); použijte krátký odkaz „sdílet úložiště“", t.url.length));
    throw err;
  }
  const name = `qr-${plainName(t.name || runOf(ctx).doc.name)}.svg`;
  const f = await deliver({ name, mime: "image/svg+xml", data: new TextEncoder().encode(q.svg), format: "svg" }, tr("QR kód odkazu"), tr("verze {0}, {1}×{1} modulů", q.version, q.modules));
  if (!f) return;
  // vlna 26 (M26-01 doplněk): i PNG – chat, e-mail a telefon SVG neukážou
  const { qrPng } = await import("../w26gui/image-file");
  await deliver({ name: name.replace(/svg$/, "png"), mime: "image/png", data: await qrPng(encodeQr(t.url), 12), format: "png" }, tr("QR kód odkazu (obrázek)"), tr("k poslání člověku"));
  ctx.report.measure(ctx.line, "link", `act=qr kind=${t.kind} version=${q.version} modules=${q.modules} chars=${t.url.length} file=${JSON.stringify(f.name)} url=${t.url}`, { doc: runOf(ctx).doc.name, data: { act: "qr", kind: t.kind, version: q.version, modules: q.modules, url: t.url, file: f.name } });
}

/** `odkaz ověřit` odkazu na soubor (PDF): anonymně jako příjemce – stažení, dešifrování, otisk, úplnost PDF */
export async function verifyFileLinkCmd(ctx: OpCtx, e: Emit, url: string): Promise<void> {
  const r = await verifyFileLink(url);
  if (r.ok) {
    const exp = r.exp ? new Date(r.exp).toISOString().slice(0, 10) : "-";
    const text = tr("odkaz na soubor se otevře anonymně: {0} ({1} B, {2}, SHA-256 souhlasí, platí do {3}){4}", r.name, r.bytes, r.mime, exp, r.pdf ? (r.direct ? tr(" – úplné PDF, přímý odkaz ho otevře rovnou") : tr(" – úplné PDF")) : "");
    e.console(`✓ ${text}`);
    e.ok(text);
    ctx.report.measure(ctx.line, "link", `ok=1 kind=file name=${JSON.stringify(r.name)} bytes=${r.bytes} mime=${r.mime} pdf=${r.pdf ? 1 : 0} direct=${r.direct ? 1 : 0} sha256=${r.sha256} exp=${exp} url=${r.url}`, { data: r });
  } else {
    e.code(linkFailCode(r.reason), { args: [r.reason, r.text] });
    ctx.report.measure(ctx.line, "link", `ok=0 kind=file reason=${r.reason} url=${r.url}`, { data: r });
  }
}

/**
 * Soubor příkazu 2D výkresu do úložiště odkazů (`2d tisk … odkaz`, `2d export-pdf odkaz` – vlna 25 A09: dřív „odkaz“ u 2D
 * tisku odmítnut): stejné šifrované úložiště jako `výkres export pdf odkaz`, řádky `URL:` a u PDF `PDF: …&open` (přímý odkaz),
 * výpis `= L<n> file … url=… pdf=…`; nedostupné úložiště ✗ share.store-unavailable, odmítnutí ✗ share.rejected.
 */
export async function deliverFileLink(ctx: OpCtx, f: { name: string; mime: string; data: Uint8Array; format: string }): Promise<string | null> {
  const { shareFile, FileStoreError } = await import("../share-file");
  const doc = runOf(ctx).doc.name;
  try {
    const hs = ctx.host.share;
    const r = await shareFile(f, hs ? { store: hs.store } : {});
    const pdf = f.mime === "application/pdf";
    const direct = pdf ? directFileUrl(r.url) : r.url;
    const exp = new Date(r.exp).toISOString().slice(0, 10);
    say(ctx, tr("✓ {0} ({1} B) – v úložišti, odkaz platí do {2}", f.name, f.data.length, exp), `URL: ${r.url}`, ...(pdf ? [`PDF: ${direct}`] : []));
    ctx.report.measure(ctx.line, "file", `name=${JSON.stringify(f.name)} format=${f.format} bytes=${f.data.length} url=${r.url}${pdf ? ` pdf=${direct}` : ""} exp=${exp}`, { doc, data: { name: f.name, mime: f.mime, bytes: f.data.length, url: r.url, exp: r.exp, ...(pdf ? { pdf: direct } : {}) } });
    rememberQrTarget({ url: direct, name: f.name.replace(/\.[^.]+$/, ""), kind: "file", mime: f.mime });
    return direct;
  } catch (err) {
    if (!(err instanceof FileStoreError)) throw err;
    if (err.unavailable) coded(ctx, "share.store-unavailable", { text: err.message });
    else coded(ctx, "share.rejected", { args: [err.message] });
    return null;
  }
}
