/**
 * Seznam odkazů, které odeslal tento počítač (SO28-03): majitel v něm mění práva příjemce nebo odkaz zneplatní. Klíče majitele
 * (token smazání, podpisový klíč) zná jen tenhle seznam – v prohlížeči localStorage, v CLI `~/.mcad/links.json` (jen pro
 * vlastníka). Na jiném počítači nebo po vymazání dat prohlížeče práva změnit nejde; odkaz pak doběhne podle své platnosti.
 */
import { tr } from "../i18n";
import { revokeShare } from "../share";
import { noteBug } from "../w28hlaseni/quiet";
import { LIVE_RIGHTS, storeRights, type Right } from "./rights";

export type SentLink = {
  id: string;
  /** úložiště, ve kterém odkaz je */
  store: string;
  del: string;
  url: string;
  code: string;
  name: string;
  at: number;
  exp: number | null;
  password?: true;
  /** podpisový klíč majitele – jen u omezeného odkazu; obyčejnému odkazu práva dodatečně změnit nejde */
  priv?: string;
  rights?: Right[];
};
export type SentStore = { read(): string | null; write(s: string): void };
const KEY = "mn-cad-sent-links-v1";
const KEEP = 200;
const browser: SentStore = {
  read: () => (typeof localStorage === "undefined" ? null : localStorage.getItem(KEY)),
  write: (s) => void (typeof localStorage !== "undefined" && localStorage.setItem(KEY, s)),
};
let store = browser;
export const setSentStore = (s: SentStore | null) => void (store = s ?? browser);
const subs = new Set<() => void>();
export const onSentLinks = (f: () => void): (() => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

const ok = (x: SentLink) => !!x && [x.id, x.del, x.url, x.store, x.name, x.code].every((v) => typeof v === "string");
/** platné odkazy od nejnovějšího */
export function sentLinks(now = Date.now()): SentLink[] {
  try {
    const v = JSON.parse(store.read() ?? "[]") as SentLink[];
    return (Array.isArray(v) ? v : []).filter((x) => ok(x) && (!x.exp || x.exp > now));
  } catch (bug0) {
    noteBug(bug0, "sent-links.sentLinks");
    return [];
  }
}
function save(list: SentLink[]): void {
  try {
    store.write(JSON.stringify(list.slice(0, KEEP)));
  } catch (bug0) {
    noteBug(bug0, "sent-links.save"); // plné nebo vypnuté úložiště – odkaz funguje, jen se práva nezmění
  }
  subs.forEach((f) => f());
}
export const rememberSent = (l: SentLink): void => save([l, ...sentLinks().filter((x) => x.id !== l.id)]);

export function forgetSent(id: string): void {
  const list = sentLinks();
  if (list.some((x) => x.id === id)) save(list.filter((x) => x.id !== id));
}

/** odkaz ze seznamu podle kódu nebo celé adresy; bez zadání poslední omezený */
export function findSent(what?: string): SentLink | null {
  const list = sentLinks();
  const t = what?.replace(/^.*#/, "").replace(/[\s .·_-]+/g, "");
  return (t ? list.find((x) => x.code === t) : list.find((x) => x.priv)) ?? null;
}

/** změní práva odeslaného odkazu; chyba = text pro uživatele a seznam zůstane beze změny */
export async function changeRights(l: SentLink, rights: readonly Right[]): Promise<SentLink> {
  if (!l.priv) throw new Error(tr("práva odkazu: odkaz „{0}“ byl odeslán bez omezení – příjemce už model má celý; omezit jde jen nový odkaz", l.name));
  const had = l.rights?.includes("edit");
  if (rights.includes("edit") && !had) throw new Error(tr("práva odkazu: odkaz „{0}“ nenese postup tvorby, úpravy dodatečně povolit nejde – pošlete nový odkaz", l.name));
  const live = LIVE_RIGHTS.filter((r) => rights.includes(r));
  await storeRights(l.store, { id: l.id, del: l.del, priv: l.priv }, live);
  const next: SentLink = { ...l, rights: had ? [...live, "edit"] : live };
  save(sentLinks().map((x) => (x.id === l.id ? next : x)));
  return next;
}
export async function revokeSent(l: SentLink): Promise<void> {
  if (!(await revokeShare({ mode: "self", id: l.id, del: l.del, store: l.store }))) throw new Error(tr("odkaz zneplatnit: úložiště neodpovědělo – zkuste to znovu (odkaz zatím platí)"));
}
