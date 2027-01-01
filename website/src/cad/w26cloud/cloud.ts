/**
 * Uložení, otevření a smazání sestavy v cloudové mezipaměti (vlna 26, C1). Společné pro prohlížeč i CLI.
 *
 * Klíč se na druhé zařízení dostane jen odkazem nebo QR kódem `/cad#c=<sada>.<klíč>`: část za # prohlížeč serveru neposílá
 * a stránka ji hned po načtení z adresy odstraní. Odkaz otevře tuto jednu sestavu ke čtení; smazat ji umí jen zařízení,
 * které ji uložilo (mazací token v odkazu není).
 */
import { b64u, unb64u } from "../live/crypto";
import type { BuildResult, CadDoc } from "../types";
import { asmFind, CloudDamaged, FILE_MAX, openManifest, openParts, randomToken, readToken, sealSet, sha256, type CloudPart, type Manifest } from "./format";
import { clampDays, type CloudRecord } from "./state";
import { CloudError, getFile, putFile, rpc } from "./net";
import { quiet } from "../w28hlaseni/quiet";
import { demand } from "../w28omezeni/gate";

/** strop jedné sestavy (stejný je na serveru) */
export const SET_MAX = 40 * 1048576;
const LANES = 3;

/** úkoly po `LANES` najednou; první chyba zastaví ostatní */
async function lanes(n: number, one: (i: number) => Promise<void>): Promise<void> {
  let next = 0;
  let failed = false;
  const run = async (): Promise<void> => {
    while (!failed && next < n) {
      try {
        await one(next++);
      } catch (e) {
        failed = true;
        throw e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(LANES, n) }, run));
}

export type SaveProgress = { phase: "seal" | "send"; done: number; total: number };

/** Zašifruje sestavu a uloží ji na `days` dní. Nic neposílá dřív, než je hotové šifrování a sestava se vejde do stropu. */
export async function saveSet(doc: CadDoc, parts: CloudPart[], app: string, o: { days: number; missing?: string[]; signal?: AbortSignal; onProgress?: (p: SaveProgress) => void }): Promise<CloudRecord> {
  demand("save"); // model z omezeného odkazu do sítě neodchází (SO28)
  const key = crypto.getRandomValues(new Uint8Array(32));
  const files = await sealSet(doc, parts, key, app, {
    missing: o.missing,
    each: async (n) => {
      o.signal?.throwIfAborted();
      o.onProgress?.({ phase: "seal", done: n, total: parts.length });
      await new Promise((r) => setTimeout(r));
    },
  });
  const bytes = files.reduce((s, f) => s + f.length, 0);
  if (bytes > SET_MAX) throw new CloudError("too-big");
  const del = randomToken();
  const b = await rpc("cad_cloud_begin", { p_sizes: files.map((f) => f.length), p_days: clampDays(o.days), p_read: await sha256(await readToken(key)), p_delete: await sha256(del) }, o.signal);
  const id = String(b.id);
  const names = b.names as string[];
  try {
    let sent = 0;
    await lanes(files.length, async (i) => {
      await putFile(names[i], files[i], o.signal);
      o.onProgress?.({ phase: "send", done: (sent += files[i].length), total: bytes });
    });
    const c = await rpc("cad_cloud_commit", { p_id: id, p_delete: del }, o.signal);
    return { id, key: b64u(key), del, at: Date.now(), exp: Date.parse(String(c.expires_at)), parts: parts.length, bytes, find: await asmFind([...parts.map((p) => p.sha), ...(o.missing ?? [])]), app };
  } catch (e) {
    // nedokončené nahrávání hned uklidit (kdyby to nešlo, server ho smaže sám do hodiny)
    await rpc("cad_cloud_delete", { p_id: id, p_delete: del }).catch((bug0) => quiet(bug0, "cloud.saveSet", undefined));
    throw e;
  }
}

export type OpenedSet = { manifest: Manifest; exp: number; bytes: number; parts: AsyncGenerator<{ i: number; result: BuildResult }[]> };
/** Stáhne a rozšifruje sadu; díly předává průběžně, soubory stahuje napřed. */
export async function openSet(id: string, key: string, o: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {}): Promise<OpenedSet> {
  const raw = unb64u(key);
  const a = await rpc("cad_cloud_open", { p_id: id, p_read: await readToken(raw) }, o.signal);
  const files = a.files as { name: string; size: number }[];
  const total = files.reduce((s, f) => s + f.size, 0);
  if (!files.length || total > SET_MAX || files.some((f) => f.size > FILE_MAX)) throw new CloudError("damaged");
  let done = 0;
  const jobs = new Map<number, Promise<Uint8Array>>();
  const fetchFile = (i: number) => {
    let p = jobs.get(i);
    if (!p) {
      p = getFile(files[i].name, files[i].size, o.signal).then((b) => (o.onProgress?.((done += b.length), total), b));
      p.catch((bug0) => quiet(bug0, "cloud.fetchFile", undefined)); // chybu ohlásí ten, kdo na soubor čeká
      jobs.set(i, p);
    }
    return p;
  };
  const damaged = (e: unknown): never => {
    throw e instanceof CloudDamaged ? new CloudError("damaged") : e;
  };
  for (let i = 0; i < Math.min(LANES, files.length); i++) void fetchFile(i);
  const manifest = await openManifest(raw, await fetchFile(0), files.length).catch(damaged);
  async function* parts() {
    try {
      yield* openParts(raw, manifest, (i) => {
        for (let k = i; k < Math.min(files.length, i + LANES); k++) void fetchFile(k);
        const p = fetchFile(i);
        void p.finally(() => jobs.delete(i)).catch((bug0) => quiet(bug0, "cloud.parts", undefined));
        return p;
      });
    } catch (e) {
      damaged(e);
    }
  }
  return { manifest, exp: Date.parse(String(a.expires_at)), bytes: total, parts: parts() };
}

/** Smaže sadu na serveru; `false` = toto zařízení mazací token nemá. */
export async function deleteSet(r: Pick<CloudRecord, "id" | "del">): Promise<boolean> {
  if (!r.del) return false;
  await rpc("cad_cloud_delete", { p_id: r.id, p_delete: r.del });
  return true;
}

/* ───────── odkaz s klíčem ───────── */
const LINK = /#c=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})(?![A-Za-z0-9_-])/;
export type CloudLink = { id: string; key: string };
export function cloudLink(r: CloudLink, base = "https://mnastrojarna.cz/cad"): string {
  const hex = r.id.replace(/-/g, "");
  return `${base}#c=${b64u(Uint8Array.from({ length: 16 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16)))}.${r.key}`;
}
export function parseCloudLink(text: string): CloudLink | null {
  const m = LINK.exec(text);
  if (!m) return null;
  const h = Array.from(unb64u(m[1]), (x) => x.toString(16).padStart(2, "0")).join("");
  return { id: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`, key: m[2] };
}
export const linkHash = (r: CloudLink) => cloudLink(r, "");
