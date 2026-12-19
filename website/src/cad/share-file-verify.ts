/**
 * Přímý odkaz na PDF a nativní QR (vlna 25, kolo 2 – A09). Agent nesmí odkaz ani QR obcházet (externí generátor QR, ruční
 * zápis souboru – AGENTS.md / agent-strict-policy.ts), proto MNCAD dává obojí sám a umí to ověřit jako příjemce:
 *
 *  - `výkres export pdf … odkaz` nahraje zašifrované PDF do úložiště (share-file.ts) a vypíše vedle `URL:` i řádek `PDF:` –
 *    PŘÍMÝ odkaz `…/cad/soubor/index.html#f=<id>.<klíč>&open`: stránka PDF stáhne, dešifruje, ověří otisk a rovnou ho otevře
 *    v prohlížeči (bez tlačítka Stáhnout);
 *  - `odkaz qr [soubor "název"]` = QR kód (vlastní kodér cad/qr.ts, úroveň M) posledního odkazu běhu – sdíleného dokumentu
 *    nebo souboru (PDF) – jako soubor SVG; výpis `= L<n> link act=qr version=… modules=… url=…`;
 *  - `odkaz ověřit <odkaz na soubor>` otevře odkaz na soubor anonymně jako příjemce: stáhne obsah z úložiště odkazu (bez
 *    přihlášení a cookies), dešifruje klíčem z části za #, ověří SHA-256 a u PDF hlavičku `%PDF-` a konec `%%EOF`.
 */
import { decryptSharedFile, parseFileHash } from "./share-file";
import { encodeQr, qrSvg } from "./qr";
import { tr } from "./i18n";

/** přímý odkaz: stránka souboru otevře PDF rovnou (příznak `&open` za klíčem – na server se nikdy neposílá) */
export const directFileUrl = (url: string): string => (/[#&]open(?:&|$)/.test(url) ? url : `${url}&open`);

/** poslední odkaz běhu pro `odkaz qr` – sdílený dokument (`sdílet`) i soubor (`… odkaz`) */
export type QrTarget = { url: string; name: string; kind: "doc" | "file"; mime?: string; /** vlna 25 kolo 8: co sdílený dokument ukazuje (popisek QR) */ view?: "model" | "drawing" };
let qrTarget: QrTarget | null = null;
export const rememberQrTarget = (t: QrTarget) => void (qrTarget = t);
export const lastQrTarget = () => qrTarget;
export const forgetQrTarget = () => void (qrTarget = null);

/** QR kód odkazu jako SVG (úroveň opravy M, tichá zóna 4 moduly, 10 px na modul) */
export function linkQr(url: string): { svg: string; version: number; modules: number } {
  const q = encodeQr(url, "M");
  return { svg: qrSvg(q, { px: (q.size + 8) * 10 }), version: q.version, modules: q.size };
}

export type FileVerify =
  | { ok: true; url: string; name: string; mime: string; bytes: number; sha256: string; exp: number; pdf: boolean; direct: boolean }
  | { ok: false; url: string; reason: "unrecognized" | "not-found" | "expired" | "network" | "broken" | "not-pdf"; text: string };

/** odkaz vede na soubor z úložiště (`…#f=<id>.<klíč>`) */
export const isFileLink = (url: string): boolean => url.includes("#") && !!parseFileHash(url.slice(url.indexOf("#")));

/** adresa obsahu v úložišti: stránka `<web>/cad/soubor/index.html` → `<web>/cad/share/?id=<id>` (jako stránka sama) */
export function fileStoreUrl(url: string, id: string): string {
  return new URL(`../share/?id=${encodeURIComponent(id)}`, url.slice(0, url.indexOf("#"))).href;
}

/**
 * Otevře odkaz na soubor jako anonymní příjemce: GET bez cookies a přihlášení, dešifrování, otisk. `fetchFn` = testy.
 * PDF navíc musí začínat `%PDF-` a končit `%%EOF` (zkrácený zápis = poškozený soubor).
 */
export async function verifyFileLink(text: string, o: { fetchFn?: typeof fetch; now?: number } = {}): Promise<FileVerify> {
  const url = String(text ?? "").trim();
  const h = url.includes("#") ? parseFileHash(url.slice(url.indexOf("#"))) : null;
  if (!h) return { ok: false, url, reason: "unrecognized", text: tr("Text není odkaz na soubor Mnástrojárna CAD (čeká se …/cad/soubor/index.html#f=<id>.<klíč>).") };
  // vlna 25 kolo 14 (drw5, bod 5): neplatná adresa není nedostupné úložiště – `network` znamená jen „neověřeno“ (⚠), vadný odkaz je ✗
  let target: string;
  try {
    target = fileStoreUrl(url, h.id);
    new URL(target);
  } catch {
    return { ok: false, url, reason: "unrecognized", text: tr("Text není odkaz na soubor Mnástrojárna CAD (čeká se …/cad/soubor/index.html#f=<id>.<klíč>).") };
  }
  const f = o.fetchFn ?? fetch;
  let res: Response;
  try {
    res = await f(target, { credentials: "omit", cache: "no-store" });
  } catch (e) {
    return { ok: false, url, reason: "network", text: tr("Úložiště odkazu neodpovídá: {0}", (e as Error).message) };
  }
  if (res.status === 410) return { ok: false, url, reason: "expired", text: tr("Platnost odkazu vypršela.") };
  if (res.status === 404 || res.status === 400) return { ok: false, url, reason: "not-found", text: tr("Soubor v úložišti není (smazán nebo vypršel).") };
  if (!res.ok) return { ok: false, url, reason: "network", text: tr("Úložiště odkazu odpovědělo chybou HTTP {0}.", res.status) };
  let file;
  try {
    file = await decryptSharedFile(new Uint8Array(await res.arrayBuffer()), h.key);
  } catch (e) {
    return { ok: false, url, reason: "broken", text: tr("Soubor nejde dešifrovat nebo je poškozený: {0}", (e as Error).message) };
  }
  const m = file.meta;
  if (m.exp && (o.now ?? Date.now()) > m.exp) return { ok: false, url, reason: "expired", text: tr("Platnost odkazu vypršela.") };
  const pdf = m.mime === "application/pdf" || /\.pdf$/i.test(m.name);
  if (pdf) {
    const head = new TextDecoder().decode(file.data.subarray(0, 5));
    const tail = new TextDecoder().decode(file.data.subarray(Math.max(0, file.data.length - 32)));
    if (head !== "%PDF-" || !tail.includes("%%EOF")) return { ok: false, url, reason: "not-pdf", text: tr("Soubor „{0}“ není úplné PDF (chybí hlavička %PDF- nebo konec %%EOF).", m.name) };
  }
  return { ok: true, url, name: m.name, mime: m.mime, bytes: m.bytes, sha256: m.sha256, exp: m.exp, pdf, direct: /[#&]open(?:&|$)/.test(url) };
}
