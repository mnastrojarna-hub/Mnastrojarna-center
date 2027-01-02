/**
 * Statický sdílený odkaz jako VSTUP (vlna 26, M26-01 doplněk – směr člověk → agent): `otevřít "https://…/s#KÓD"`,
 * `--open <odkaz|kód|qr.png>`, MCP `start` s `open`. Dřív agent odkaz uměl jen ověřit (`odkaz ověřit`), ne otevřít: člověk
 * mu musel posílat soubor. Bere i samotný obrázek QR kódu (PNG / JPG – fotka, snímek obrazovky). Odkaz se stáhne
 * z úložiště svého webu, dešifruje a vrátí plnohodnotný dokument (model, sestava, výkresy, zakázka).
 */
import { tr } from "../i18n";
import { gateOf, setGate } from "../w28omezeni/gate";
import { rightsText } from "../w28omezeni/rights";
import { isLiveUrl, stripQuotes as strip } from "./live-url";
import { openErrorText, openShareLink, parseShareInput, shareCodeProblem, type OpenLimit } from "../share";
import { isFileLink } from "../share-file-verify";
import { storeForLink } from "../share-verify";
import type { CadDoc } from "../types";
import { decodeQrImage } from "./qr-image";
import { imageKind, imagePixels } from "./image-file";

const PASS = /^(.*?)\s+(?:heslo|password|passwort|kennwort)\s+(.+)$/is;
/** text, který je odkazem (ne názvem souboru): adresa s částí za #, nebo samotný desetimístný kód bez přípony */
export function looksLikeLink(name: string): boolean {
  const t = strip(PASS.exec(name)?.[1] ?? name);
  if (/^https?:\/\//i.test(t) || /^[\w.-]+\.[a-z]{2,}\/[^\s]*#/i.test(t)) return true;
  return /^[1-9A-HJ-NP-Za-km-z]{10}$/.test(t) && /[0-9]/.test(t) && /[A-Za-z]/.test(t);
}
/**
 * Kód odkazu bez jediné číslice (asi každý šestý) vypadá jako název souboru – za odkaz se bere, až když takový soubor není.
 */
export const maybeCode = (name: string): boolean => /^[1-9A-HJ-NP-Za-km-z]{10}$/.test(strip(PASS.exec(name)?.[1] ?? name));
/** velké písmeno uvnitř slova za malým – náhodný kód, ne překlep v názvu (rozhoduje jen o hlášce) */
export const surelyCode = (name: string): boolean => maybeCode(name) && /[a-z][A-Z]/.test(name);
export const IMAGE_RE = /\.(png|jpe?g|webp|gif|heic)$/i;

/** odkaz z obrázku QR; chyba s návodem, když v obrázku žádný čitelný není */
export async function linkFromImage(bytes: Uint8Array, name: string): Promise<string> {
  const t = decodeQrImage(await imagePixels(bytes));
  if (!t) throw new Error(tr("V obrázku „{0}“ není čitelný QR kód – pošlete ostřejší nebo větší snímek (celý kód i s bílým okrajem), nebo přímo odkaz.", name));
  return t.trim();
}
export const isImage = (bytes: Uint8Array) => imageKind(bytes) !== null;

export type OpenedShare = { doc: CadDoc; url: string; exp: number | null; view: "model" | "drawing"; from?: string; /** omezený odkaz (SO28): co smí příjemce */ limit?: OpenLimit };

/** otevře odkaz / kód (volitelně `… heslo X`); chyba = text pro uživatele */
export async function openSharedDoc(text: string, o: { password?: string; store?: string | null } = {}): Promise<OpenedShare> {
  const m = PASS.exec(text.trim());
  const url = strip(m ? m[1] : text);
  const password = o.password ?? (m ? strip(m[2]) : undefined);
  if (isLiveUrl(url)) throw new Error(tr("„{0}“ je odkaz do ŽIVÉ relace, ne na uložený dokument – připojte se k ní: mcad live join <odkaz> (MCP nástroj live), v aplikaci Soubor › Připojit se k živé relaci.", url));
  if (isFileLink(url)) throw new Error(tr("„{0}“ je odkaz na soubor (např. PDF), ne na model – otevřete ho v prohlížeči; k modelu si vyžádejte odkaz z menu Sdílet.", url));
  const parsed = parseShareInput(url);
  if (!parsed) throw new Error(shareCodeProblem(url) ?? tr("„{0}“ není sdílený odkaz Mnástrojárna CAD ani kód odkazu.", url));
  const store = o.store !== undefined ? o.store : storeForLink(url);
  // omezený odkaz: v prohlížeči jen ve vlastním okně prohlížení (w28omezeni/viewer.ts), v běhu CLI a agenta zavře bránu
  const r = await openShareLink(parsed, password, { ...(store !== undefined ? { store } : {}), ...(typeof window === "undefined" ? { limited: true } : {}) });
  if (!r.ok) throw new Error(r.reason === "password" && !password ? tr("Odkaz je chráněný heslem – otevřete ho s heslem: otevřít \"<odkaz>\" heslo <heslo>") : openErrorText(r.reason, r.exp, parsed.kind, r));
  if (r.limit) setGate(gateOf(r.limit));
  if (r.payload.shapes) (await import("../w28rychlost/file-shapes")).noteShapes(r.payload); // hotové tvary dílů (VE28-17)
  return { doc: r.payload.doc, url, exp: r.payload.exp, view: r.payload.view ?? "model", ...(r.payload.from ? { from: r.payload.from } : {}), ...(r.limit ? { limit: r.limit } : {}) };
}
/** poznámka k otevření: odkud a do kdy (výpis protokolu) */
export const sharedNote = (s: OpenedShare): string =>
  tr("ze sdíleného odkazu {0}{1}{2} – snímek: další úpravy odesílatele se sem samy nepřenesou", s.url, s.from ? tr(", odesílatel {0}", s.from) : "", s.exp ? tr(", platí do {0}", new Date(s.exp).toISOString().slice(0, 10)) : "") + (s.limit ? ` – ${tr("omezený odkaz, příjemce smí: {0}", rightsText(s.limit.rights))}` : "");
