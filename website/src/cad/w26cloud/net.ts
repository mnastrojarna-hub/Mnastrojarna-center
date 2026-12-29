/** Spojení s cloudovou mezipamětí (vlna 26, C1): funkce databáze a soubory v úložišti. Posílá jen šifrované bajty a otisky. */
import { tr } from "../i18n";
import { CLOUD_BUCKET, cloudConfig, type CloudConfig } from "./config";

export type CloudReason = "off" | "full" | "too-big" | "too-many" | "traffic" | "cleanup" | "not-found" | "incomplete" | "network" | "damaged" | "version";
export function cloudText(r: CloudReason): string {
  switch (r) {
    case "off":
      return tr("Ukládání do cloudu teď není zapnuté.");
    case "full":
      return tr("Místo v cloudu je teď plné. Do cloudu se nic neuložilo.");
    case "too-big":
      return tr("Sestava je na uložení do cloudu příliš velká. Do cloudu se nic neuložilo.");
    case "too-many":
      return tr("Dnešní počet uložení nebo otevření z cloudu je vyčerpaný. Zkuste to zítra.");
    case "traffic":
      return tr("Měsíční objem stahování z cloudu je vyčerpaný. Otevřete původní soubor.");
    case "cleanup":
      return tr("Cloud teď nová data nepřijímá, čeká na smazání starých. Do cloudu se nic neuložilo.");
    case "not-found":
      return tr("Uložená sestava v cloudu už není: skončila její platnost, nebo ji někdo smazal.");
    case "incomplete":
      return tr("Data se do cloudu nepřenesla celá a server je smazal. Zkuste to znovu.");
    case "damaged":
      return tr("Uložená data jsou poškozená nebo k nim nepatří tento klíč. Otevřete původní soubor.");
    case "version":
      return tr("Uložená data jsou z jiné verze programu. Otevřete původní soubor.");
    default:
      return tr("Cloud neodpovídá. Zkontrolujte připojení a zkuste to znovu.");
  }
}
export class CloudError extends Error {
  constructor(readonly reason: CloudReason) {
    super(cloudText(reason));
  }
}
const REASONS: ReadonlySet<string> = new Set(["off", "full", "too-big", "too-many", "traffic", "cleanup", "not-found", "incomplete"]);

const need = (): CloudConfig => {
  const c = cloudConfig();
  if (!c) throw new CloudError("off");
  return c;
};
const auth = (c: CloudConfig) => ({ apikey: c.key, Authorization: `Bearer ${c.key}` });

/** požadavek s časovým limitem; zrušení volajícím projde ven beze změny */
async function ask<T>(url: string, init: RequestInit, ms: number, read: (r: Response) => Promise<T>, signal?: AbortSignal): Promise<T> {
  signal?.throwIfAborted();
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  signal?.addEventListener("abort", stop);
  const t = setTimeout(stop, ms);
  try {
    return await read(await fetch(url, { ...init, signal: ctl.signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" }));
  } catch (e) {
    signal?.throwIfAborted();
    throw e instanceof CloudError ? e : new CloudError("network");
  } finally {
    clearTimeout(t);
    signal?.removeEventListener("abort", stop);
  }
}

export type RpcAnswer = { ok: boolean; reason?: string } & Record<string, unknown>;
export async function rpc(fn: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<RpcAnswer> {
  const c = need();
  const r = await ask(`${c.url}/rest/v1/rpc/${fn}`, { method: "POST", headers: { ...auth(c), "Content-Type": "application/json" }, body: JSON.stringify(body) }, 20_000, async (x) => {
    // 404 = server funkci (ještě) nemá
    if (x.status === 404) throw new CloudError("off");
    if (!x.ok) throw new CloudError("network");
    return (await x.json()) as RpcAnswer;
  }, signal);
  if (!r?.ok) throw new CloudError(REASONS.has(String(r?.reason)) ? (r.reason as CloudReason) : "network");
  return r;
}

/** časový limit přenosu: 30 s a k tomu 20 kB/s */
const transferMs = (bytes: number) => 30_000 + bytes / 20;
const fileUrl = (c: CloudConfig, name: string, get = false) => `${c.url}/storage/v1/object/${get ? "authenticated/" : ""}${CLOUD_BUCKET}/${name}`;

/** nahraje soubor; výpadek zkusí jednou znovu. Odmítnutý opakovaný pokus nevadí – úplnost ověří server při potvrzení. */
export async function putFile(name: string, data: Uint8Array, signal?: AbortSignal): Promise<void> {
  const c = need();
  const once = () => ask(fileUrl(c, name), { method: "POST", headers: { ...auth(c), "Content-Type": "application/octet-stream", "x-upsert": "false" }, body: data as BodyInit }, transferMs(data.length), async (x) => (await x.arrayBuffer(), x.status), signal);
  let st: number;
  try {
    st = await once();
  } catch (e) {
    if (!(e instanceof CloudError)) throw e;
    st = await once();
    if (st < 500) return;
  }
  if (st >= 300) throw new CloudError("network");
}
export async function getFile(name: string, size: number, signal?: AbortSignal): Promise<Uint8Array> {
  const c = need();
  const once = () =>
    ask(fileUrl(c, name, true), { headers: auth(c) }, transferMs(size), async (x) => {
      if (x.status >= 400 && x.status < 500) throw new CloudError("not-found");
      if (!x.ok) throw new CloudError("network");
      const b = new Uint8Array(await x.arrayBuffer());
      if (b.length !== size) throw new CloudError(b.length < size ? "network" : "damaged");
      return b;
    }, signal);
  return once().catch((e) => {
    if (e instanceof CloudError && e.reason === "network") return once();
    throw e;
  });
}
