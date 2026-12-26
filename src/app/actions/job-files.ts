"use server";

import { revalidatePath } from "next/cache";
import { createOperatorClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { checkFeature, getAccess } from "@/lib/auth/session";
import { assertJobFileAccess, fileLock, FILE_PRICE_KIND, FILE_PRICE_VIEW } from "@/lib/jobs/job-file-access";
import { userActor } from "@/lib/supabase/actor-headers";
import type { Feature } from "@/lib/auth/permissions";
import type { CurrentUser } from "@/lib/data/current-user";
import { logAudit } from "@/lib/audit";
import { logJobEvent, type JobsDb } from "@/lib/jobs/events";
import { isInvoiceRelease, releaseJobInvoiceCore, type InvoiceRelease } from "@/lib/jobs/invoice-release";
import { FILE_KINDS, isJobFileKind, JOB_FILE_MAX_BYTES } from "@/lib/jobs/file-kinds";
import {
  isUuid, jobFilePath, jobMasterPath, cleanText, cleanNumber, JOB_FILE_SELECT, translateDbError, type FileRow,
} from "@/lib/jobs/mapping";
import { masterUploadAllowed, storageHas } from "@/lib/anonymize/master";
import type { DocIssuerKey, JobFileKind, JobFileOrigin } from "@/lib/supabase/database.types";
import type { ActionResult, JobFile } from "@/lib/jobs/types";
import { registerJobFileCore } from "@/lib/jobs/job-files-store";
import { kickInBackground } from "@/lib/anonymize/queue";
import { isOurQuotePdf, quotePdfSentBlock } from "@/lib/jobs/quote-files";
import { deleteQuoteWithPdfs, loadQuoteForSync, quoteDeleteBlock, quotePdfRows, syncQuoteStoragePath } from "@/lib/jobs/quote-file-sync";

/**
 * Dokumenty zakázky. Soubor jde z prohlížeče PŘÍMO do Supabase Storage
 * (Vercel omezuje tělo požadavku na 4,5 MB — fotky z mobilu a 3D modely jsou větší):
 * 1) createJobFileUpload → podepsaná URL pro nahrání, 2) upload z prohlížeče,
 * 3) registerJobFile → záznam v job_files (verze, archiv, historie).
 */

const BUCKET = "job-files";
const FILE_NOT_FOUND = "Dokument nenalezen.";

interface Ctx {
  db: JobsDb;
  user: CurrentUser;
}

async function begin(feature: Feature = "orders"): Promise<Ctx | { error: string }> {
  if (!isSupabaseConfigured()) return { error: "Supabase není nakonfigurováno." };
  const access = await checkFeature(feature);
  if ("error" in access) return { error: access.error };
  const db = await createOperatorClient({ actor: userActor(access.user) });
  return { db, user: access.user };
}

function fail(err: unknown): { ok: false; error: string } {
  if (typeof err === "string") return { ok: false, error: translateDbError(err) };
  return { ok: false, error: err instanceof Error ? translateDbError(err.message) : "Neočekávaná chyba." };
}

function revalidateFiles(jobId: string) {
  revalidatePath("/orders");
  revalidatePath(`/orders/${jobId}`);
  revalidatePath("/documents");
}

function kindLabel(kind: JobFileKind): string {
  return (FILE_KINDS[kind] ?? FILE_KINDS.ostatni).label;
}

async function jobExists(db: JobsDb, jobId: string): Promise<boolean> {
  const { data } = await db.from("orders").select("id").eq("id", jobId).maybeSingle();
  return Boolean(data);
}

async function loadFile(db: JobsDb, fileId: string): Promise<FileRow | null> {
  const { data, error } = await db.from("job_files").select(JOB_FILE_SELECT).eq("id", fileId).maybeSingle();
  if (error) console.error(`[job-files] Načtení dokumentu selhalo: ${error.message}`);
  return (data as FileRow | null) ?? null;
}

const MAX_NAME = 255;

export async function createJobFileUpload(input: {
  jobId: string;
  filename: string;
  size: number;
  mimeType?: string;
  /** Zmenšená fotka: i podepsaná URL pro master v plném rozlišení (originál z fotoaparátu → anonymizace). */
  master?: { size: number; mimeType: string } | null;
}): Promise<ActionResult<{ path: string; token: string; bucket: string; masterPath?: string; masterToken?: string }>> {
  const c = await begin();
  if ("error" in c) return fail(c.error);
  if (!input || !isUuid(input.jobId)) return fail("Neplatná zakázka.");
  const filename = cleanText(input.filename, MAX_NAME);
  if (!filename) return fail("Chybí název souboru.");
  const size = cleanNumber(input.size);
  if (size === null || size <= 0) return fail("Soubor je prázdný.");
  if (size > JOB_FILE_MAX_BYTES) {
    return fail(`Soubor je příliš velký (max. ${Math.round(JOB_FILE_MAX_BYTES / 1024 / 1024)} MB).`);
  }
  try {
    if (!(await jobExists(c.db, input.jobId))) return fail("Zakázka nenalezena.");
    const path = jobFilePath(input.jobId, crypto.randomUUID(), filename);
    const { data, error } = await c.db.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !data?.token) return fail(error?.message ?? "Nepodařilo se připravit nahrání souboru.");
    const out: { path: string; token: string; bucket: string; masterPath?: string; masterToken?: string } = {
      path: (data.path as string | undefined) ?? path, token: data.token as string, bucket: BUCKET,
    };
    const masterPath = input.master ? jobMasterPath(out.path) : null;
    if (masterPath && (await masterUploadAllowed(c.db, input.master?.mimeType, cleanNumber(input.master?.size)))) {
      // master je jen pomůcka anonymizace — když URL nevznikne, nahraje se jen zmenšená fotka (jako dřív)
      const m = await c.db.storage.from(BUCKET).createSignedUploadUrl(masterPath);
      if (!m.error && m.data?.token) {
        out.masterPath = (m.data.path as string | undefined) ?? masterPath;
        out.masterToken = m.data.token as string;
      }
    }
    return { ok: true, ...out };
  } catch (err) {
    return fail(err);
  }
}

export async function registerJobFile(input: {
  jobId: string;
  path: string;
  filename: string;
  mimeType?: string;
  size?: number;
  kind?: JobFileKind;
  title?: string;
  quoteId?: string;
  note?: string;
  replaceFileId?: string;
  aiExtracted?: Record<string, unknown> | null;
  aiConfidence?: number | null;
  /** Bez vlastní události v historii (volající zapíše jednu souhrnnou — např. foto dokladu). */
  silent?: boolean;
  /** Bez automatické nové verze podle stejného názvu (stránky dokladu, „scan.pdf" ze skeneru). */
  noAutoVersion?: boolean;
  /** Odkud dokument je — „generated“ (náš vystavený doklad) smí jen server (job-documents), ne prohlížeč. */
  origin?: Exclude<JobFileOrigin, "generated"> | null;
  /** Kdo doklad vystavil (my / zákazník / dodavatel). */
  issuer?: DocIssuerKey | null;
  /** Revize objednávky, ke které doklad patří. */
  orderRevision?: number | null;
  /** Fotka: master v plném rozlišení nahraný na podepsanou URL z createJobFileUpload (zdroj anonymizace). */
  master?: boolean;
  /** Fotka: hlavní soubor je nezmenšený originál (zdroj anonymizace = on sám). */
  original?: boolean;
}): Promise<ActionResult<{ file: JobFile }>> {
  const c = await begin();
  if ("error" in c) return fail(c.error);
  if (!input || typeof input !== "object") return fail("Neplatná zakázka.");
  // master: cesta pevně odvozená od hlavního souboru a jen když v úložišti opravdu je
  const master = input.master === true ? jobMasterPath(String(input.path ?? "")) : null;
  const masterOk = master ? await storageHas(c.db, BUCKET, master) : false;
  const image = String(input.mimeType ?? "").toLowerCase().startsWith("image/");
  // náš vystavený doklad (potvrzení → „vystaveno“) zapisuje jen generateJobDocument přímo jádrem
  if ((input.origin as string | null | undefined) === "generated") return fail("Neplatný původ dokumentu.");
  // #25: doklad dodavatele k naší nabídce nepatří (jinak by se poslal jako „naše nabídka“ mimo schválení)
  if (input.issuer === "dodavatel" && input.quoteId) return fail("Nabídka dodavatele nepatří k naší nabídce.");
  // #25: nahradit (= archivovat) smí jen dokument, jehož obsah smí upravit (nákupní doklad jen s „margins")
  const access = await getAccess();
  if (input.replaceFileId) {
    const checked = await assertJobFileAccess(c.db, input.replaceFileId, access, "edit");
    if (!checked.ok) return fail(checked.error);
  }
  const replaceBlock = async (file: FileRow): Promise<string | null> => {
    const lock = await fileLock(c.db, {
      id: file.id, kind: file.kind, issuer: file.issuer ?? null, origin: file.origin ?? null,
      quoteId: file.quote_id ?? null, createdAt: file.created_at,
    }, access);
    return lock === "price" ? FILE_PRICE_VIEW : null;
  };
  // jádro (lib/jobs/job-files-store) — nové volby (vazba položky, relace focení) jen pro serverový kód
  const res = await registerJobFileCore(c.db, c.user.id, {
    replaceBlock, dupOnlyOwn: true,
    jobId: input.jobId, path: input.path, filename: input.filename, mimeType: input.mimeType, size: input.size,
    kind: input.kind, title: input.title, quoteId: input.quoteId, note: input.note, replaceFileId: input.replaceFileId,
    aiExtracted: input.aiExtracted, aiConfidence: input.aiConfidence, silent: input.silent, noAutoVersion: input.noAutoVersion,
    origin: input.origin ?? null, issuer: input.issuer ?? null, orderRevision: input.orderRevision ?? null,
    ...(masterOk && master ? { anonSourcePath: master } : image && input.original === true ? { anonSourceIsMain: true } : {}),
  });
  // výkres čeká na anonymizaci: akce nevykresluje — prohlížeč hned volá /api/drawings/anonymize/process
  // (upload-client), tohle je jen druhá šance (šťouchnutí po odpovědi), kdyby se prohlížeč zavřel
  if (res.ok && res.file?.anon?.status === "pending") kickInBackground({ table: "job_files", ids: [res.file.id] });
  return res;
}

export async function setJobFileArchived(fileId: string, archived: boolean): Promise<ActionResult> {
  const c = await begin();
  if ("error" in c) return fail(c.error);
  if (!isUuid(fileId)) return fail(FILE_NOT_FOUND);
  try {
    const checked = await assertJobFileAccess(c.db, fileId, await getAccess(), "edit");
    if (!checked.ok) return fail(checked.error);
    const file = await loadFile(c.db, fileId);
    if (!file) return fail(FILE_NOT_FOUND);
    const { error } = await c.db.from("job_files").update({ archived: Boolean(archived) } as never).eq("id", fileId);
    if (error) return fail(error.message);
    const kind = isJobFileKind(file.kind) ? file.kind : "ostatni";
    await logJobEvent(c.db, {
      jobId: file.job_id, type: "file",
      message: `${archived ? "Dokument archivován" : "Dokument obnoven z archivu"}: ${kindLabel(kind)} — ${file.filename}`,
      data: { fileId, action: archived ? "archived" : "unarchived" }, actorId: c.user.id,
    });
    revalidateFiles(file.job_id);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function updateJobFile(
  fileId: string,
  patch: { kind?: JobFileKind; title?: string; note?: string; orderItemId?: string | null },
): Promise<ActionResult> {
  const c = await begin();
  if ("error" in c) return fail(c.error);
  if (!isUuid(fileId)) return fail(FILE_NOT_FOUND);
  if (!patch || typeof patch !== "object") return fail("Chybí změny.");
  if (patch.kind !== undefined && !isJobFileKind(patch.kind)) return fail("Neznámý druh dokumentu.");
  try {
    const access = await getAccess();
    const checked = await assertJobFileAccess(c.db, fileId, access, "edit");
    if (!checked.ok) return fail(checked.error);
    const file = await loadFile(c.db, fileId);
    if (!file) return fail(FILE_NOT_FOUND);
    const update: Record<string, unknown> = {};
    if (patch.kind !== undefined && patch.kind !== file.kind) {
      // #25: druh vystaveného dokladu (náš PDF) se nemění; nabídka / objednávka dodavateli = nákupní strana
      if (file.origin === "generated") return fail("Druh vystaveného dokladu nejde změnit.");
      const sensitive: string[] = ["nabidka", "objednavka_vydana"];
      if (!access.can("margins") && (sensitive.includes(file.kind) || sensitive.includes(patch.kind))) return fail(FILE_PRICE_KIND);
      update.kind = patch.kind;
    }
    if (patch.title !== undefined && cleanText(patch.title, 300) !== (file.title ?? null)) update.title = cleanText(patch.title, 300);
    if (patch.note !== undefined && cleanText(patch.note, 2000) !== (file.note ?? null)) update.note = cleanText(patch.note, 2000);
    // ruční přiřazení výkresu / modelu k položce zakázky (páruje přílohy objednávek dodavatelům; 16. 11.)
    let itemLabel: string | null = null;
    if (patch.orderItemId !== undefined) {
      const next = patch.orderItemId === null || patch.orderItemId === "" ? null : String(patch.orderItemId);
      if (next !== null && !isUuid(next)) return fail("Položka nenalezena.");
      const cur = ((file as unknown as { order_item_id?: string | null }).order_item_id) ?? null;
      if (next !== cur) {
        if (next) {
          const { data: it } = await c.db.from("order_items").select("id, order_id, drawing_number, name").eq("id", next).maybeSingle();
          const row = it as { order_id: string; drawing_number: string | null; name: string | null } | null;
          if (!row || row.order_id !== file.job_id) return fail("Položka nepatří k této zakázce.");
          itemLabel = (row.drawing_number ?? "").trim() || (row.name ?? "").trim() || "položka";
        }
        update.order_item_id = next;
      }
    }
    if (!Object.keys(update).length) return { ok: true };
    const { error } = await c.db.from("job_files").update(update as never).eq("id", fileId);
    if (error) return fail(error.message);

    const parts: string[] = [];
    if (update.kind) {
      const from = isJobFileKind(file.kind) ? file.kind : "ostatni";
      parts.push(`druh ${kindLabel(from)} → ${kindLabel(update.kind as JobFileKind)}`);
    }
    if ("title" in update) parts.push("název");
    if ("note" in update) parts.push("poznámka");
    if ("order_item_id" in update) parts.push(update.order_item_id ? `přiřazen k položce ${itemLabel}` : "bez položky");
    await logJobEvent(c.db, {
      jobId: file.job_id, type: "file",
      message: `Dokument ${file.filename} upraven: ${parts.join(", ")}`,
      data: { fileId, action: "updated", ...update }, actorId: c.user.id,
    });
    revalidateFiles(file.job_id);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export type { InvoiceRelease };

/**
 * Po smazání posledního PDF faktury z aplikace: zrušit vystavení faktury u zakázky (releaseJobInvoiceCore — RPC
 * release_job_invoice: číslo, datum, splatnost, záznam v knize faktur; čítač řady FV zpět, když bylo číslo poslední)
 * a vrátit stav „Vyfakturováno" na „Dodáno zákazníkovi". Jiná zbylá PDF faktury / uhrazená faktura → nic.
 */
async function releaseInvoiceAfterDelete(db: JobsDb, jobId: string, actorId: string, filename: string): Promise<InvoiceRelease | null> {
  const { count } = await db.from("job_files").select("id", { count: "exact", head: true })
    .eq("job_id", jobId).eq("kind", "faktura").eq("archived", false);
  if ((count ?? 0) > 0) return null;
  const { data: job } = await db.from("orders").select("invoice_number").eq("id", jobId).maybeSingle();
  const j = (job ?? {}) as { invoice_number?: string | null };
  const number = (j.invoice_number ?? "").trim();
  if (!number) return null;
  const r = await releaseJobInvoiceCore(db, jobId, number, actorId, `smazáno PDF ${filename}`);
  return isInvoiceRelease(r) ? r : null;
}

/**
 * Smazání dokumentu. Naše vystavené PDF nabídky je s nabídkou svázané (lib/jobs/quote-files):
 * PDF odeslané nabídky smazat nejde; poslední PDF nabídky bere nabídku s sebou (`quoteDeleted`),
 * starší / jiná verze nabídku nechá (jen srovná quotes.storage_path).
 */
export async function deleteJobFile(fileId: string): Promise<ActionResult<{ quoteDeleted: { id: string; number: string | null } | null; invoiceReleased: InvoiceRelease | null }>> {
  const c = await begin("delete");
  if ("error" in c) return fail(c.error);
  if (!isUuid(fileId)) return fail(FILE_NOT_FOUND);
  try {
    const { db, user } = c;
    const file = await loadFile(db, fileId);
    if (!file) return fail(FILE_NOT_FOUND);

    // nabídka ↔ PDF: zámek odeslané nabídky rozhoduje DB (ne stav z prohlížeče)
    const quote = file.quote_id && isOurQuotePdf({ kind: file.kind as JobFileKind, origin: (file.origin ?? null) as JobFileOrigin | null, quoteId: file.quote_id })
      ? await loadQuoteForSync(db, file.quote_id)
      : null;
    if (quote && quoteDeleteBlock(quote)) return fail(quotePdfSentBlock(quote.number));

    // smazání nejnovější verze → předchozí verze se zase stane aktuální
    const { data: prev } = file.archived
      ? { data: [] }
      : await db.from("job_files").select("id").eq("replaced_by", fileId);
    const prevIds = ((prev ?? []) as { id: string }[]).map((r) => r.id);
    // master fotky v plném rozlišení (zakazky/<zakázka>/master/…) patří jen tomuto dokumentu
    const { data: src } = await db.from("job_files").select("anon_source_path").eq("id", fileId).maybeSingle();
    const masterPath = (src as { anon_source_path: string | null } | null)?.anon_source_path ?? null;
    const ownMaster = masterPath && file.storage_path && masterPath === jobMasterPath(file.storage_path) ? masterPath : null;

    const { error } = await db.from("job_files").delete().eq("id", fileId);
    if (error) return fail(error.message);
    if (prevIds.length) {
      const { error: restErr } = await db.from("job_files").update({ archived: false, replaced_by: null } as never).in("id", prevIds);
      if (restErr) console.error(`[job-files] Obnovení předchozí verze selhalo: ${restErr.message}`);
    }

    if (file.storage_path) {
      try {
        const { error: stErr } = await db.storage.from(BUCKET).remove([file.storage_path, ...(ownMaster ? [ownMaster] : [])]);
        if (stErr) console.error(`[job-files] Mazání z úložiště selhalo: ${stErr.message}`);
      } catch (e) {
        console.error(`[job-files] Mazání z úložiště selhalo: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    const kind = isJobFileKind(file.kind) ? file.kind : "ostatni";
    await logAudit({
      action: "job_file_deleted", entity: "job_files", entityId: fileId,
      diff: { jobId: file.job_id, filename: file.filename, kind, version: file.version ?? 1 },
    });
    await logJobEvent(db, {
      jobId: file.job_id, type: "file",
      message: `Dokument smazán: ${kindLabel(kind)} — ${file.filename}`,
      data: { fileId, action: "deleted", ...(quote ? { quoteId: quote.id } : {}) }, actorId: user.id,
    });

    // faktura (6. 11.): smazání posledního PDF faktury z aplikace = zrušení vystavení — číslo, datum a záznam
    // faktury se uvolní, „Vyfakturováno" se vrátí na „Dodáno" a hned jde vystavit novou fakturu (stejné číslo,
    // když bylo v řadě poslední)
    const invoiceReleased = kind === "faktura" && file.origin === "generated" && !prevIds.length
      ? await releaseInvoiceAfterDelete(db, file.job_id, user.id, file.filename)
      : null;

    // dobropis: dokument a záznam ve Fakturách vydaných jsou jedno — smazáním PDF mizí i z evidence
    if (kind === "dobropis" && file.origin === "generated" && file.storage_path && prevIds.length) {
      // smazána jen poslední verze (po úpravě dobropisu) → evidence ukáže na předchozí PDF
      const { data: back } = await db.from("job_files").select("storage_path").in("id", prevIds).limit(1);
      const prevPath = ((back ?? []) as { storage_path: string | null }[])[0]?.storage_path ?? null;
      if (prevPath) {
        const { error: cnErr } = await db.from("invoices").update({ storage_path: prevPath } as never).eq("storage_path", file.storage_path).not("credit_note_of", "is", null);
        if (cnErr) console.error(`[job-files] Odkaz dobropisu na předchozí PDF se nesrovnal: ${cnErr.message}`);
      }
    } else if (kind === "dobropis" && file.origin === "generated" && file.storage_path) {
      const { error: cnErr } = await db.from("invoices").delete().eq("storage_path", file.storage_path).not("credit_note_of", "is", null);
      if (cnErr) console.error(`[job-files] Smazání dobropisu z evidence selhalo: ${cnErr.message}`);
      else revalidatePath("/issued-invoices");
    }

    // nabídka ↔ PDF: bez dalšího PDF nabídka zmizí i z Nabídek; jinak jen srovnat odkaz na aktuální PDF
    let quoteDeleted: { id: string; number: string | null } | null = null;
    if (quote) {
      const rest = await quotePdfRows(db, quote.id);
      if (!rest.length) {
        const r = await deleteQuoteWithPdfs(db, quote, user.id, { cause: "file", filename: file.filename });
        if (r.ok) quoteDeleted = { id: quote.id, number: quote.number };
        else console.error(`[job-files] Smazání nabídky k PDF selhalo: ${r.error}`);
      } else {
        await syncQuoteStoragePath(db, quote, file.storage_path ?? null, rest);
      }
    }
    revalidateFiles(file.job_id);
    if (invoiceReleased) revalidatePath("/", "layout");
    return { ok: true, quoteDeleted, invoiceReleased };
  } catch (err) {
    return fail(err);
  }
}

export async function getJobFileUrl(
  fileId: string,
  opts: { download?: boolean } = {},
): Promise<ActionResult<{ url: string }>> {
  const c = await begin();
  if ("error" in c) return fail(c.error);
  if (!isUuid(fileId)) return fail(FILE_NOT_FOUND);
  try {
    // #25: nákupní doklad / neschválená či zastaralá nabídka — obsah zamčený
    const checked = await assertJobFileAccess(c.db, fileId, await getAccess(), "view");
    if (!checked.ok) return fail(checked.error);
    const file = checked.file;
    if (!file?.storage_path) return fail(FILE_NOT_FOUND);
    const { data, error } = await c.db.storage
      .from(BUCKET)
      .createSignedUrl(file.storage_path, 300, opts.download ? { download: file.filename } : undefined);
    if (error || !data?.signedUrl) return fail(error?.message ?? "Odkaz na soubor se nepodařilo vytvořit.");
    return { ok: true, url: data.signedUrl as string };
  } catch (err) {
    return fail(err);
  }
}
