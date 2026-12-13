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

export type JobLinkOk = { urls: string[]; snap: ShareSnap; at: string };

type JobWithOk = CadJob & { shareOk?: JobLinkOk };

/** zápis ověření do zakázky (bez běžící zakázky dokument beze změny) */
export function withVerifiedLink(doc: CadDoc, urls: readonly string[], snap: ShareSnap, at: string): CadDoc {
  const job = activeJob(doc);
  if (!job) return doc;
  const u = [...new Set(urls.filter((x) => typeof x === "string" && x))];
  if (!u.length) return doc;
  return { ...doc, job: { ...(job as JobWithOk), shareOk: { urls: u, snap, at } } } as CadDoc;
}

/** odkaz ověřený dřív v zakázce a obsah dokumentu je od ověření stejný */
export async function verifiedEarlier(doc: CadDoc, url: string): Promise<boolean> {
  const ok = (jobOf(doc) as JobWithOk | null)?.shareOk;
  if (!ok || !Array.isArray(ok.urls) || !ok.urls.includes(url) || !ok.snap) return false;
  const { shareChanges } = await import("../share-stale");
  return shareChanges(ok.snap, doc).length === 0;
}

/** `odkaz ověřit` ✓: zapamatuje ověření v zakázce dokumentu běhu (zadaná i ověřená adresa) */
export async function rememberVerifiedLink(ctx: import("../engine/ops/util").OpCtx, urls: readonly string[]): Promise<void> {
  const { runOf } = await import("../engine/run-doc");
  const { shareSnap } = await import("../share-stale");
  const r = runOf(ctx);
  if (!activeJob(r.doc)) return;
  const at = new Date(ctx.host.now ? ctx.host.now() : Date.now()).toISOString();
  r.doc = withVerifiedLink(r.doc, urls, shareSnap(r.doc), at);
  r.changed = true;
}
