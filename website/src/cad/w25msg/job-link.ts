/**
 * Vlna 25 kolo 9 (stopa msg, ver8 P3): poslední sdílený odkaz zakázky přežije proces.
 *
 * Odkaz `sdílet` si dřív pamatoval jen proces (`lastShareLink`, engine/share-out.ts). Další proces (`mncad run --resume`,
 * nový MCP server) ho neznal: `odkaz ověřit` bez adresy hlásil „chybí odkaz“, i když zakázka odkaz měla, a `předat … odkaz`
 * vytvořil nový odkaz s výchozí platností místo platnosti zvolené dřív (`sdílet výkres dní 14`). Teď se odkaz zapíše do
 * zakázky dokumentu (`CadJob.share`, nese ho `.mncad` i relace) – adresa, zvolená platnost ve dnech a pohled.
 *
 * Zakázka není obsah odkazu (share-stale.ts ji z otisku vynechává), takže zápis odkaz nezastará.
 */
import { activeJob, jobOf, type CadJob } from "../job";
import type { CadDoc } from "../types";

export type JobLink = {
  url: string;
  /** platnost zvolená při sdílení (dny; null = bez omezení / odkaz v adrese) */
  days: number | null;
  view: "model" | "drawing";
  /** název dokumentu, který odkaz nese */
  name: string;
  at: string;
};

/** poslední odkaz zakázky dokumentu (i ukončené); null = žádný */
export function jobLinkOf(doc: { job?: unknown } | null | undefined): JobLink | null {
  const l = (jobOf(doc) as (CadJob & { share?: JobLink }) | null)?.share;
  return l && typeof l.url === "string" && l.url ? l : null;
}

/** dokument s odkazem zakázky (jen běžící zakázka; jinak beze změny) */
export function withJobLink(doc: CadDoc, l: JobLink | null): CadDoc {
  const job = activeJob(doc);
  if (!job) return doc;
  const { share: _old, ...rest } = job as CadJob & { share?: JobLink };
  void _old;
  return { ...doc, job: l ? { ...rest, share: l } : rest } as CadDoc;
}

/** `sdílet`: zapíše odkaz do běžící zakázky dokumentu běhu (bez zakázky nic) */
export async function rememberJobLink(ctx: import("../engine/ops/util").OpCtx, l: Omit<JobLink, "at">): Promise<void> {
  const { runOf } = await import("../engine/run-doc");
  const r = runOf(ctx);
  if (!activeJob(r.doc)) return;
  const at = new Date(ctx.host.now ? ctx.host.now() : Date.now()).toISOString();
  r.doc = withJobLink(r.doc, { ...l, at });
  r.changed = true;
}

/** QR kód odkazu na listech dokumentu (`výkres qr`, meta.qr; jen odkaz na dokument, ne na soubor PDF) */
export function sheetQrUrls(doc: Pick<CadDoc, "drawings"> | null | undefined): string[] {
  const out: string[] = [];
  for (const s of doc?.drawings ?? []) {
    const q = (s.meta as { qr?: { url?: unknown; kind?: unknown } } | undefined)?.qr;
    if (q && typeof q.url === "string" && q.url && q.kind !== "file" && !out.includes(q.url)) out.push(q.url);
  }
  return out;
}

/** odkaz dokumentu, který zná i nový proces: odkaz zakázky téhož dokumentu, jinak QR na listu; null = žádný */
export function persistedLinkUrl(doc: CadDoc | null | undefined): string | null {
  const l = jobLinkOf(doc);
  if (l && (!doc || l.name === doc.name)) return l.url;
  return sheetQrUrls(doc)[0] ?? null;
}
