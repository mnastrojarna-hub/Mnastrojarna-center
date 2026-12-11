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

export type QrCmd = { k: "qr"; url?: string; off?: true; /** roh listu (vlna 25 kolo 4) – bez něj volné místo u razítka */ pos?: QrPos | "auto" };
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w);
/** roh listu pro QR: `výkres qr vpravo dole` (EN `bottom right`, DE `rechts unten`) */
export type QrPos = "bottom-right" | "bottom-left" | "top-right" | "top-left";
const H_W: Record<string, "left" | "right"> = { vpravo: "right", pravy: "right", pravo: "right", right: "right", rechts: "right", vlevo: "left", levy: "left", levo: "left", left: "left", links: "left" };
const V_W: Record<string, "top" | "bottom"> = { dole: "bottom", dolni: "bottom", dolu: "bottom", bottom: "bottom", unten: "bottom", nahore: "top", horni: "top", nahoru: "top", top: "top", oben: "top" };
/** výplňová slova polohy („do pravého dolního rohu“, „in the bottom right corner“, „in der Ecke rechts unten“) */
const FILL_W = W("v", "do", "na", "roh", "rohu", "in", "the", "corner", "at", "der", "die", "ecke", "im");
const AUTO_W = W("auto", "automaticky", "automatisch");
/** jazykové tvary „pravého“, „dolního“, „levého“, „horního“ → základ */
const stem = (w: string) => w.replace(/^(prav|lev|doln|horn)(eho|iho|em|im|ym|y|i|e)$/, (_m, b: string) => ({ prav: "pravy", lev: "levy", doln: "dolni", horn: "horni" })[b] ?? b);

const QR_W = W("qr", "qr-kod", "qrkod", "qrcode", "qr-code");
const LINK_W = W("odkaz", "link", "url", "adresa");
const DEL_W = W("smazat", "odstranit", "ne", "delete", "remove", "off", "no", "loschen", "loeschen", "entfernen", "nein");

/** `qr …` za slovem výkres; null = jiný podpříkaz */
export function parseDrawingQr(rt: readonly RawTok[]): QrCmd | null {
  const head = rt[0];
  if (!head || head.q || head.key || !QR_W.has(fold(head.s))) return null;
  let rest = rt.slice(1);
  // vlna 25 kolo 4: roh listu (výkres qr vpravo dole) – slova polohy kdekoli za „qr“, adresa zůstane
  let h: "left" | "right" | undefined;
  let v: "top" | "bottom" | undefined;
  let auto = false;
  const left: RawTok[] = [];
  for (const t of rest) {
    const f = t.q || t.key !== undefined ? "" : stem(fold(t.s));
    if (f && H_W[f] && !h) h = H_W[f];
    else if (f && V_W[f] && !v) v = V_W[f];
    else if (f && AUTO_W.has(f)) auto = true;
    else if (f && FILL_W.has(f) && rest.some((x) => !x.q && (H_W[stem(fold(x.s))] || V_W[stem(fold(x.s))]))) continue;
    else left.push(t);
  }
  if ((h && !v) || (v && !h)) throw new Error(tr("výkres qr: poloha potřebuje vodorovně i svisle – výkres qr vpravo dole · vlevo dole · vpravo nahoře · vlevo nahoře (auto = u razítka); odkaz: výkres qr odkaz \"https://…\""));
  const pos: QrPos | "auto" | undefined = h && v ? (`${v}-${h}` as QrPos) : auto ? "auto" : undefined;
  rest = left;
  const withPos = (c: QrCmd): QrCmd => (pos ? { ...c, pos } : c);
  if (!rest.length) return withPos({ k: "qr" });
  if (rest.length === 1 && !rest[0].q && DEL_W.has(fold(rest[0].s))) return { k: "qr", off: true };
  const i = !rest[0].q && LINK_W.has(fold(rest[0].s)) ? 1 : 0;
  // odkaz bez uvozovek s „=“ (…#k=…) rozdělí tokenizér na klíč a hodnotu – složí se zpět
  const t = rest[i];
  const url = t ? (t.key !== undefined ? `${t.key}=${t.s}` : t.s) : "";
  if (rest.length === i + 1 && /^https?:\/\/\S+$/.test(url)) return withPos({ k: "qr", url });
  throw new Error(tr("výkres qr: nečekané „{0}“ – výkres qr (poslední odkaz běhu) · výkres qr odkaz \"https://…\" · výkres qr vpravo dole (roh listu) · výkres qr smazat", rest.map((t) => t.s).join(" ")));
}
