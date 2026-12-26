/**
 * Vlna 25, kolo 12 (mcpx) – T03/T04 cizího agenta: odkaz ověřený v předchozím běhu (`odkaz ověřit`, ✓ ok=1) uváděla
 * předávací zpráva BLOKOVÁNO po `--resume` jako „neověřen jako příjemce“ – ověření znal jen protokol procesu, který ho udělal.
 *
 * Teď `odkaz ověřit` s výsledkem ✓ (bez ⚠ share.stale) zapíše do běžící zakázky dokumentu adresu a snímek obsahu
 * (`CadJob.shareOk`, nese ho `.mncad` i relace). Zpráva dalšího procesu odkaz uvede jako ověřený, jen když se obsah
 * dokumentu od ověření nezměnil (share-stale.ts `shareChanges` – zakázka není obsah odkazu, zápis ho tedy nezastará).
 */
import { activeJob, jobOf, type CadJob } from "../job";
import type { ShareSnap } from "../share-stale";
import type { CadDoc } from "../types";

export type JobLinkOk = { urls: string[]; snap: ShareSnap; at: string; /** kolo 15 (drw6): úložiště běhu při ověření (`null` = vypnuté, chybí = starý záznam) */ store?: string | null };
/** kolo 15 (drw6): POSLEDNÍ výsledek `odkaz ověřit` (i neúspěšný) – s časem, obsahem a úložištěm (w25drw6/link-last.ts) */
export type JobLinkLast = JobLinkOk & { ok: boolean; reason?: string };

type JobWithOk = CadJob & { shareOk?: JobLinkOk; shareLast?: JobLinkLast };

/** zápis ověření do zakázky (bez běžící zakázky dokument beze změny) */
export function withVerifiedLink(doc: CadDoc, urls: readonly string[], snap: ShareSnap, at: string, o: { store?: string | null; ok?: boolean; reason?: string } = {}): CadDoc {
  const job = activeJob(doc);
  if (!job) return doc;
  const u = [...new Set(urls.filter((x) => typeof x === "string" && x))];
  if (!u.length) return doc;
  const st = o.store !== undefined ? { store: o.store } : {};
  const ok = o.ok !== false;
  // kolo 15 (drw6): poslední výsledek ověření se zapisuje vždy (i ⚠ / ✗), shareOk jen při úspěchu
  const last: JobLinkLast = { urls: u, snap, at, ...st, ok, ...(o.reason ? { reason: o.reason } : {}) };
  return { ...doc, job: { ...(job as JobWithOk), ...(ok ? { shareOk: { urls: u, snap, at, ...st } } : {}), shareLast: last } } as CadDoc;
}

/**
 * odkaz ověřený dřív v zakázce, obsah dokumentu je od ověření stejný, POSLEDNÍ ověření téže adresy nedopadlo jinak
 * a úložiště běhu odpovídá úložišti při ověření (kolo 15 drw6 – pravidlo v w25drw6/link-last.ts)
 */
export async function verifiedEarlier(doc: CadDoc, url: string, store?: string | null): Promise<boolean> {
  return (await import("../w25drw6/link-last")).carriedVerification(jobOf(doc) as JobWithOk | null, doc, url, store);
}

/** `odkaz ověřit` ✓ (nebo kolo 15: ⚠ / ✗ s `fail`): zapamatuje výsledek v zakázce dokumentu běhu (zadaná i ověřená adresa) */
export async function rememberVerifiedLink(ctx: import("../engine/ops/util").OpCtx, urls: readonly string[], fail?: string): Promise<void> {
  const { runOf } = await import("../engine/run-doc");
  const { shareSnap } = await import("../share-stale");
  const r = runOf(ctx);
  if (!activeJob(r.doc)) return;
  const at = new Date(ctx.host.now ? ctx.host.now() : Date.now()).toISOString();
  r.doc = withVerifiedLink(r.doc, urls, shareSnap(r.doc), at, { store: ctx.host.share?.store ?? null, ...(fail ? { ok: false, reason: fail } : {}) });
  r.changed = true;
}
