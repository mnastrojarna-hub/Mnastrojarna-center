/**
 * `výkres qr` (vlna 25 a15b, A09 / A21) – nativní QR kód odkazu na listu výkresu (kreslí cad/drawing-qr.ts):
 *
 *  - `výkres qr` – QR posledního odkazu běhu (`sdílet výkres [úložiště]`, `výkres export pdf odkaz`);
 *  - `výkres qr odkaz "https://…"` – QR zadaného odkazu (GUI: dialog Sdílet → „QR na list“);
 *  - `výkres qr smazat` – QR z listu odebere.
 *
 * EN `drawing qr [link "…"|remove]`, DE `zeichnung qr [link "…"|entfernen]`.
 */
import { tr } from "./i18n";
import type { RawTok } from "./agent-drawing";

export type QrCmd = { k: "qr"; url?: string; off?: true };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w);
const QR_W = W("qr", "qr-kod", "qrkod", "qrcode", "qr-code");
const LINK_W = W("odkaz", "link", "url", "adresa");
const DEL_W = W("smazat", "odstranit", "ne", "delete", "remove", "off", "no", "loschen", "loeschen", "entfernen", "nein");

/** `qr …` za slovem výkres; null = jiný podpříkaz */
export function parseDrawingQr(rt: readonly RawTok[]): QrCmd | null {
  const head = rt[0];
  if (!head || head.q || head.key || !QR_W.has(fold(head.s))) return null;
  const rest = rt.slice(1);
  if (!rest.length) return { k: "qr" };
  if (rest.length === 1 && !rest[0].q && DEL_W.has(fold(rest[0].s))) return { k: "qr", off: true };
  const i = !rest[0].q && LINK_W.has(fold(rest[0].s)) ? 1 : 0;
  // odkaz bez uvozovek s „=“ (…#k=…) rozdělí tokenizér na klíč a hodnotu – složí se zpět
  const t = rest[i];
  const url = t ? (t.key !== undefined ? `${t.key}=${t.s}` : t.s) : "";
  if (rest.length === i + 1 && /^https?:\/\/\S+$/.test(url)) return { k: "qr", url };
  throw new Error(tr("výkres qr: nečekané „{0}“ – výkres qr (poslední odkaz běhu) · výkres qr odkaz \"https://…\" · výkres qr smazat", rest.map((t) => t.s).join(" ")));
}
