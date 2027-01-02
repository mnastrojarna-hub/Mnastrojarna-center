/**
 * Práva příjemce sdíleného odkazu (vlna 28, SO28). Kdo odkaz vytváří, vybere, co s ním příjemce smí; výchozí je vše (pak je to
 * obyčejný odkaz beze změny). Omezený odkaz:
 *  - nese veřejný klíč majitele (`ShareLimit.pub`) v zašifrovaném obsahu; majitel si nechá soukromý klíč a token smazání;
 *  - povolená práva drží úložiště u odkazu jako krátký podepsaný záznam `<pořadí>.<maska>.<podpis>` (store.php `?rights=`).
 *    Zapsat ho smí jen držitel tokenu, podpis ověří příjemce – server ani podvržené úložiště tedy práva přidat nemohou;
 *  - bez platného záznamu (úložiště neodpovídá, podpis nesedí) příjemce nesmí nic.
 * „Upravovat“ je vlastnost obsahu, ne zámek: bez ní odkaz nenese postup tvorby (freeze.ts), a dodatečně ho přidat nejde.
 */
import { tr } from "../i18n";
import { noteBug } from "../w28hlaseni/quiet";

export type Right = "save" | "export" | "print" | "share" | "edit";
export const RIGHTS: readonly Right[] = ["save", "export", "print", "share", "edit"];
/** práva, která jde měnit i po odeslání odkazu */
export const LIVE_RIGHTS: readonly Right[] = ["save", "export", "print", "share"];
const BIT: Record<Right, number> = { save: 1, export: 2, print: 4, share: 8, edit: 16 };

/** omezení uložené v zašifrovaném obsahu odkazu */
export type ShareLimit = { v: 1; /** veřejný klíč majitele (ECDSA P-256, base64url) */ pub: string; /** odkaz nese postup tvorby */ edit?: true; /** listy výkresu jako obraz */ sheets?: SheetImage[] };
export type SheetImage = { name: string; w: number; h: number; svg: string };

export const maskOf = (r: Iterable<Right>): number => [...r].reduce((m, x) => m | BIT[x], 0);
export const rightsOf = (mask: number): Right[] => RIGHTS.filter((r) => (mask & BIT[r]) !== 0);
export const allRights = (r: readonly Right[]): boolean => maskOf(r) === maskOf(RIGHTS);

/** název práva pro výpis a dialog */
export function rightLabel(r: Right): string {
  return { save: tr("uložit kopii"), export: tr("export souborů"), print: tr("tisk a PDF"), share: tr("sdílet dál"), edit: tr("upravovat (s postupem tvorby)") }[r];
}
export const rightsText = (r: readonly Right[]): string => (r.length ? r.map(rightLabel).join(", ") : tr("jen prohlížení"));

/** jediná poctivá věta k omezenému odkazu (dialog, protokol) */
export const honestNote = (): string => tr("snímku obrazovky zabránit nejde");

/* ───────────────────────── podepsaný záznam ───────────────────────── */

const ALG = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;
const b64u = (b: ArrayBuffer | Uint8Array): string => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const message = (id: string, seq: string, mask: number) => new TextEncoder().encode(`mncad-rights|${id}|${seq}|${mask}`);
export const RECORD_RE = /^(\d{13})\.(\d{1,3})\.([A-Za-z0-9_-]{86})$/;

/** klíče nového omezeného odkazu: `pub` do obsahu odkazu, `priv` zůstává majiteli */
export async function newOwnerKey(): Promise<{ pub: string; priv: string }> {
  const k = await crypto.subtle.generateKey(ALG, true, ["sign", "verify"]);
  return { pub: b64u(await crypto.subtle.exportKey("raw", k.publicKey)), priv: b64u(await crypto.subtle.exportKey("pkcs8", k.privateKey)) };
}
export async function signRights(id: string, rights: readonly Right[], priv: string, now = Date.now()): Promise<string> {
  const key = await crypto.subtle.importKey("pkcs8", unb64u(priv), ALG, false, ["sign"]);
  const seq = String(now).padStart(13, "0");
  const mask = maskOf(rights);
  return `${seq}.${mask}.${b64u(await crypto.subtle.sign(SIGN, key, message(id, seq, mask)))}`;
}
/** práva ze záznamu úložiště; neplatný nebo cizí záznam = null */
export async function readRecord(id: string, record: string, pub: string): Promise<Right[] | null> {
  const m = RECORD_RE.exec(record);
  if (!m) return null;
  try {
    const key = await crypto.subtle.importKey("raw", unb64u(pub), ALG, false, ["verify"]);
    const mask = Number(m[2]);
    return (await crypto.subtle.verify(SIGN, key, unb64u(m[3]), message(id, m[1], mask))) ? rightsOf(mask) : null;
  } catch (bug0) {
    noteBug(bug0, "rights.readRecord");
    return null;
  }
}

/* ───────────────────────── úložiště ───────────────────────── */

const limit = (ms: number): { signal?: AbortSignal } => (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(ms) } : {});
/** odpověď úložiště o právech: `rights` prázdné = jen prohlížení; `gone` = odkaz už neplatí; `silent` = úložiště neodpovědělo */
export type RightsAnswer = { rights: Right[]; gone?: true; silent?: true };

/** práva příjemce z úložiště `base`; cokoli jiného než platný podepsaný záznam = žádná práva */
export async function fetchRights(base: string | null, id: string, pub: string): Promise<RightsAnswer> {
  if (!base) return { rights: [], silent: true };
  try {
    const res = await fetch(`${base}?rights=${encodeURIComponent(id)}`, { cache: "no-store", credentials: "same-origin", ...limit(10_000) });
    if (res.status === 404 || res.status === 410) return { rights: [], gone: true };
    const j = res.ok ? ((await res.json()) as { r?: unknown }) : null;
    if (!j || typeof j.r !== "string") return { rights: [], silent: true };
    return { rights: j.r ? ((await readRecord(id, j.r, pub)) ?? []) : [] };
  } catch {
    return { rights: [], silent: true }; // síť nebo časový limit – běžný stav, omezení zůstává
  }
}

/** majitel zapíše nová práva; chyba = text pro uživatele */
export async function storeRights(base: string | null, o: { id: string; del: string; priv: string }, rights: readonly Right[]): Promise<void> {
  if (!base) throw new Error(tr("práva odkazu: úložiště odkazů není nastavené"));
  const body = await signRights(o.id, rights, o.priv);
  let res: Response;
  try {
    res = await fetch(`${base}?rights=${encodeURIComponent(o.id)}`, { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/octet-stream", "X-Delete-Token": o.del }, body, ...limit(15_000) });
  } catch {
    throw new Error(tr("práva odkazu: úložiště neodpovídá – práva zůstala, jak byla; zkuste to znovu"));
  }
  if (res.ok) return;
  if (res.status === 404 || res.status === 410) throw new Error(tr("práva odkazu: odkaz už neplatí"));
  if (res.status === 409) throw new Error(tr("práva odkazu: mezitím je změnilo jiné okno – otevřete seznam znovu"));
  throw new Error(tr("práva odkazu: úložiště změnu odmítlo ({0}) – práva zůstala, jak byla", res.status));
}
