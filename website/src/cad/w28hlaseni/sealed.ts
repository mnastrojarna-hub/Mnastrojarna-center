/**
 * Zašifrovaná hlášení z projektu `.mncad` (HL28-02): prohlížeč je číst neumí a nepotřebuje, jen je předá příjmu. Co neodešlo,
 * čeká v úložišti prohlížeče a jde znovu po návratu připojení nebo při dalším otevření. Bez DOM.
 */
export type SealedReport = { v: 1; id: string; k: string; e: string; i: string; d: string; m: string };
export type SealedBox = { info: string; reports: SealedReport[] };

/** čitelné vysvětlení v souboru – co je uvnitř, kdo to čte a kdy se to odešle */
export const SEALED_INFO =
  "Unsent MNCAD error reports (error code, command line, program version; never the model or drawings), encrypted for Mnastrojarna s.r.o. They are sent when this project is opened at https://www.mnastrojarna.cz/cad/. Details: https://www.mnastrojarna.cz/cad/report-api.md";
const MAX = 50;
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

function sane(v: unknown): v is SealedReport {
  const q = v as Record<string, unknown> | null;
  if (!q || typeof q !== "object" || q.v !== 1 || typeof q.id !== "string" || !ID.test(q.id) || typeof q.k !== "string" || !/^[0-9a-f]{16}$/.test(q.k)) return false;
  return (["e", "i", "d", "m"] as const).every((n) => typeof q[n] === "string" && (q[n] as string).length <= 40_000 && B64.test(q[n] as string));
}
export function saneSealed(list: unknown): SealedReport[] {
  if (!Array.isArray(list)) return [];
  const out = new Map<string, SealedReport>();
  for (const x of list) if (out.size < MAX && sane(x)) out.set(x.id, { v: 1, id: x.id, k: x.k, e: x.e, i: x.i, d: x.d, m: x.m });
  return [...out.values()];
}
/** zašifrovaná hlášení ze souboru projektu (cizí data) */
export function sealedIn(raw: unknown): SealedReport[] {
  const u = raw && typeof raw === "object" ? (raw as { unsentReports?: unknown }).unsentReports : undefined;
  return u && typeof u === "object" && !Array.isArray(u) ? saneSealed((u as { reports?: unknown }).reports) : [];
}

export type SealedStore = { read(): unknown; write(v: { wait: SealedReport[]; done: string[] }): void };
/** `post` vrací stav odpovědi příjmu, nebo vyhodí při výpadku sítě */
export async function deliverSealed(fresh: readonly SealedReport[], store: SealedStore, post: ((r: SealedReport) => Promise<number>) | null): Promise<{ sent: number; left: number }> {
  const s = store.read() as { wait?: unknown; done?: unknown } | null;
  const done = new Set(Array.isArray(s?.done) ? s.done.filter((x): x is string => typeof x === "string") : []);
  const wait = new Map([...saneSealed(s?.wait), ...fresh].filter((r) => !done.has(r.id)).map((r) => [r.id, r]));
  const save = () => store.write({ wait: [...wait.values()].slice(-MAX), done: [...done].slice(-300) });
  save(); // nejdřív uložit: zavření karty během odesílání nesmí hlášení ztratit
  let sent = 0;
  for (const r of post ? [...wait.values()] : []) {
    let status = 0;
    try {
      status = await post!(r);
    } catch {
      break; // výpadek sítě: ostatní by dopadla stejně
    }
    if (status === 200) sent++;
    else if (status !== 422 && status !== 400 && status !== 409) break; // přetížení, mez počtu, výpadek příjmu: později
    wait.delete(r.id); // 4xx = poškozené, cizí klíč nebo už přijaté – opakování by nic nezměnilo
    done.add(r.id);
    save();
  }
  return { sent, left: wait.size };
}
