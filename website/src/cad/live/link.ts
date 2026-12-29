/**
 * Odkaz živé relace (vlna 24, kolo 5 – K13, L1): `https://mnastrojarna.cz/l#KÓD` – stejný tvar jako krátký sdílený odkaz
 * `/s#KÓD` (10 znaků base58), jen jiná cesta. `/l` přesměruje na `/cad?zive=1` (next.config.mjs → i .htaccess statického
 * exportu); část za # prohlížeč přesměrováním zachová. Skript stránky (share-code.ts) kód hned odloží do sessionStorage pod
 * `mn-cad-live` a z adresy ho odstraní. Stránka mimo /cad (vložení, CLI) dostane tvar `…#l=KÓD`.
 */
import { SHARE_CODE_CLASS, SHARE_CODE_LEN } from "../share-code";
import { shareShortBase } from "../share";
import { noteBug } from "../w28hlaseni/quiet";

export const LIVE_STASH_KEY = "mn-cad-live";
/** parametr adresy po přesměrování z `/l` (`/l` → `/cad?zive=1`) */
export const LIVE_PARAM = "zive";
/** stav zakladatele pro obnovení po F5 (jen tato karta) */
export const LIVE_HOST_KEY = "mn-cad-live-host";
/** jméno účastníka (zapamatuje se) */
export const LIVE_NAME_KEY = "mn-cad-live-name";

const CODE_RE = new RegExp(`^(${SHARE_CODE_CLASS}{${SHARE_CODE_LEN}})[^0-9A-Za-z]*$`);
const LHASH_RE = new RegExp(`^#?l=(${SHARE_CODE_CLASS}{${SHARE_CODE_LEN}})[^0-9A-Za-z]*$`);

/** Základ odkazu živé relace: `<původ>/l` (podle `/s` krátkého odkazu), jinak adresa stránky (pak `#l=KÓD`). */
export function liveShortBase(page?: string): string {
  const s = shareShortBase(page);
  return /\/s$/.test(s) ? s.replace(/\/s$/, "/l") : s;
}
/** odkaz pozvánky */
export function liveUrl(code: string, page?: string): string {
  const base = liveShortBase(page);
  return /\/l$/.test(base) ? `${base}#${code}` : `${base}#l=${code}`;
}
/** kód z textu (celý odkaz `…/l#KÓD`, `…#l=KÓD` nebo jen kód) */
export function liveCodeFrom(text: string): string | null {
  let t = text.trim();
  try {
    t = decodeURIComponent(t);
  } catch (bug0) {
    noteBug(bug0, "link.liveCodeFrom");
    /* ponechat */
  }
  const h = t.indexOf("#");
  const frag = h >= 0 ? t.slice(h + 1) : t;
  const m = LHASH_RE.exec(frag) ?? CODE_RE.exec(frag.replace(/[\s .·_-]+/g, (x, i: number) => (i < SHARE_CODE_LEN ? "" : x)));
  return m ? m[1] : null;
}

export type LiveEntry = { kind: "join"; code: string } | { kind: "ask" } | null;
/**
 * S čím stránka přišla: kód živé relace (odložený skriptem stránky / `#l=` v adrese) nebo `?zive=1` bez kódu (zeptat se).
 * Adresu uklidí (kód nezůstane v historii prohlížeče).
 */
export function readLiveEntry(): LiveEntry {
  if (typeof location === "undefined") return null;
  let code: string | null = null;
  try {
    const st = sessionStorage.getItem(LIVE_STASH_KEY);
    if (st) code = liveCodeFrom(st);
  } catch (bug0) {
    noteBug(bug0, "link.readLiveEntry");
    /* bez úložiště */
  }
  const m = LHASH_RE.exec(location.hash);
  if (m) code = m[1];
  const params = new URLSearchParams(location.search);
  const ask = params.get(LIVE_PARAM) === "1";
  if (m || ask) {
    params.delete(LIVE_PARAM);
    const q = params.toString();
    history.replaceState(null, "", location.pathname + (q ? `?${q}` : ""));
  }
  if (code) {
    stashLive(code);
    return { kind: "join", code };
  }
  return ask ? { kind: "ask" } : null;
}
export function stashLive(code: string | null) {
  try {
    if (code) sessionStorage.setItem(LIVE_STASH_KEY, `#${code}`);
    else sessionStorage.removeItem(LIVE_STASH_KEY);
  } catch (bug0) {
    noteBug(bug0, "link.stashLive");
    /* ignore */
  }
}
