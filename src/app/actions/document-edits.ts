"use server";

import { revalidatePath } from "next/cache";
import { getAccess, getSessionUser } from "@/lib/auth/session";
import type { CurrentUser } from "@/lib/data/current-user";
import { createOperatorClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { userActor } from "@/lib/supabase/actor-headers";
import { logAudit } from "@/lib/audit";
import { logJobEvent, type JobsDb } from "@/lib/jobs/events";
import { getJob } from "@/lib/data/jobs";
import { isUuid, jobFilePath, translateDbError } from "@/lib/jobs/mapping";
import { registerJobFileCore } from "@/lib/jobs/job-files-store";
import { buildDeliveryDoc, buildInvoiceDoc, dateOnly, jobPaymentRows, pdfFileName, pickPricedItems } from "@/lib/pdf/job-docs";
import { invoicePaymentsFromRows } from "@/lib/pdf/invoice-payments";
import { renderDeliveryNotePdf, renderInvoicePdf } from "@/lib/pdf/render";
import { addDaysIso, computeTotals, type DocItem } from "@/lib/pdf/types";
import { deliveryNoteNumberOf, deliveryNoteTitle } from "@/lib/jobs/delivery-notes";
import { isIssuedPath, issuedDeliveryNotes, snapshotDescription } from "@/lib/jobs/delivery-notes-store";
import type { ActionResult, JobDetail } from "@/lib/jobs/types";
import {
  EDIT_KIND_LABEL, cleanDocEdit, describeDocEdit,
  type DocEditItem, type DocEditPatch, type DocEditState, type EditableDocKind,
} from "@/lib/documents/doc-edit";

/**
 * Úprava vystaveného dokladu beze změny čísla — faktura, dobropis, dodací list. Drobné opravy (číslo objednávky
 * zákazníka, data, název / množství / cena položky, poznámka) → nové PDF téhož čísla jako další verze dokumentu
 * zakázky (stará verze jde do archivu), evidence (Faktury vydané, dodací listy) se srovná. Zakázky samotné se
 * úprava nedotýká: co je opraveno na dokladu, drží doklad. U dodacího listu se nemění množství (to je zapsaná
 * dodávka).
 */

const BUCKET = "job-files";
type Row = Record<string, unknown>;
type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const str = (v: unknown) => (typeof v === "string" ? v : "");
const myName = (u: CurrentUser) => (u.fullName || "").trim() || (u.email || "").trim() || undefined;

function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.round((b - a) / 86_400_000)) : 0;
}

/** Faktury a dobropisy upravuje, kdo je smí vystavit (marže / Faktury vydané); dodací list, kdo má Doklady. */
async function guard(kind: EditableDocKind): Promise<{ db: JobsDb; user: CurrentUser } | Fail> {
  if (!isSupabaseConfigured()) return fail("Supabase není nakonfigurováno.");
  const user = await getSessionUser();
  if (!user) return fail("Nejsi přihlášen — přihlas se znovu.");
  if (!user.active) return fail("Účet není aktivní.");
  const { can } = await getAccess();
  const allowed = kind === "dodaci_list" ? can("documents") : can("issued_invoices") || (can("documents") && can("margins"));
  if (!allowed) return fail(kind === "dodaci_list" ? "K této akci nemáš oprávnění." : "Fakturu a dobropis upravuje obchodník nebo super admin.");
  return { db: await createOperatorClient({ actor: userActor(user) }), user };
}

const toEdit = (i: DocItem): DocEditItem => ({
  description: i.description, quantity: i.quantity, unit: i.unit || "ks", unitPrice: i.unitPrice, vatRate: i.vatRate,
  drawingNumber: i.drawingNumber, revision: i.revision, material: i.material, note: i.note,
});
const toDoc = (i: DocEditItem): DocItem => ({
  description: i.description, quantity: i.quantity, unit: i.unit, unitPrice: i.unitPrice, vatRate: i.vatRate,
  drawingNumber: i.drawingNumber, revision: i.revision, material: i.material, note: i.note,
});

const INVOICE_COLS = "id, number, order_id, customer_id, variable_symbol, issue_date, taxable_date, due_date, currency, subtotal, vat_rate, status, note, storage_path, credit_note_of, credit_reason, customer_order_number, doc_items";

interface Target { kind: EditableDocKind; id: string }

/** Doklad podle řádku evidence faktur, nebo podle dokumentu zakázky (PDF vystavené aplikací). */
async function resolveTarget(db: JobsDb, ref: { invoiceId?: string; fileId?: string }): Promise<Target | Fail> {
  if (ref.invoiceId) {
    if (!isUuid(ref.invoiceId)) return fail("Upravit jde jen faktura z evidence (vystavená aplikací).");
    const { data } = await db.from("invoices").select("id, credit_note_of").eq("id", ref.invoiceId).maybeSingle();
    const r = data as Row | null;
    return r ? { kind: r.credit_note_of ? "dobropis" : "faktura", id: str(r.id) } : fail("Doklad nenalezen — obnov stránku.");
  }
  if (!ref.fileId || !isUuid(ref.fileId)) return fail("Dokument nenalezen.");
  const { data } = await db.from("job_files").select("id, job_id, kind, filename, storage_path, origin").eq("id", ref.fileId).maybeSingle();
  const f = data as Row | null;
  if (!f) return fail("Dokument nenalezen.");
  if (f.origin !== "generated") return fail("Upravit jde jen doklad vystavený aplikací — nahraný soubor nahraď novou verzí.");
  if (f.kind === "faktura") {
    const { data: job } = await db.from("orders").select("invoice_number").eq("id", str(f.job_id)).maybeSingle();
    const number = str((job as Row | null)?.invoice_number).trim();
    const { data: inv } = number ? await db.from("invoices").select("id").eq("number", number).eq("order_id", str(f.job_id)).maybeSingle() : { data: null };
    return inv ? { kind: "faktura", id: str((inv as Row).id) } : fail("K tomuto PDF není faktura v evidenci.");
  }
  if (f.kind === "dobropis") {
    const { data: byPath } = await db.from("invoices").select("id").eq("storage_path", str(f.storage_path)).not("credit_note_of", "is", null).maybeSingle();
    if (byPath) return { kind: "dobropis", id: str((byPath as Row).id) };
    const m = /^Dobropis-(.+)\.pdf$/i.exec(str(f.filename));
    const { data: byNo } = m ? await db.from("invoices").select("id").eq("number", m[1]).eq("order_id", str(f.job_id)).not("credit_note_of", "is", null).maybeSingle() : { data: null };
    return byNo ? { kind: "dobropis", id: str((byNo as Row).id) } : fail("K tomuto PDF není dobropis v evidenci.");
  }
  if (f.kind === "dodaci_list") {
    const { data: byPath } = await db.from("delivery_notes").select("id").eq("storage_path", str(f.storage_path)).maybeSingle();
    if (byPath) return { kind: "dodaci_list", id: str((byPath as Row).id) };
    const no = deliveryNoteNumberOf(str(f.filename));
    const { data: byNo } = no ? await db.from("delivery_notes").select("id").eq("number", no).eq("order_id", str(f.job_id)).maybeSingle() : { data: null };
    return byNo ? { kind: "dodaci_list", id: str((byNo as Row).id) } : fail("K tomuto PDF není dodací list v evidenci.");
  }
  return fail("Tento druh dokladu upravit nejde.");
}

function savedItems(v: unknown): DocEditItem[] | null {
  if (!Array.isArray(v) || !v.length) return null;
  const r = cleanDocEdit("dobropis", { issueDate: "2000-01-01", items: v });
  return r.ok ? r.patch.items : null;
}

interface Loaded { state: DocEditState; job: JobDetail; row: Row; lines?: DnLine[] }
interface DnLine { id: string; description: string; quantity: number; unit: string; order_item_id: string | null }

async function loadTarget(db: JobsDb, t: Target): Promise<Loaded | Fail> {
  const label = EDIT_KIND_LABEL[t.kind];
  if (t.kind === "dodaci_list") {
    const { data } = await db.from("delivery_notes")
      .select("id, number, order_id, issue_date, note, storage_path, customer_order_number").eq("id", t.id).maybeSingle();
    const row = data as Row | null;
    if (!row || !row.order_id) return fail("Dodací list nenalezen.");
    if (!isIssuedPath(str(row.storage_path))) return fail("Dodací list zatím nemá vystavené PDF.");
    const job = await getJob(str(row.order_id));
    if (!job) return fail("Zakázka dodacího listu nenalezena.");
    const { data: its } = await db.from("delivery_note_items").select("id, description, quantity, unit, order_item_id, position")
      .eq("delivery_note_id", t.id).order("position", { ascending: true });
    const lines = ((its ?? []) as Row[]).map((r) => ({
      id: str(r.id), description: str(r.description), quantity: Number(r.quantity) || 0, unit: str(r.unit) || "ks",
      order_item_id: typeof r.order_item_id === "string" ? r.order_item_id : null,
    }));
    if (!lines.length) return fail("Dodací list nemá v evidenci položky — upravit ho nejde.");
    return {
      job, row, lines,
      state: {
        kind: t.kind, id: t.id, number: str(row.number), jobId: job.id, jobNumber: job.number ?? null, currency: job.currency || "CZK",
        issueDate: dateOnly(str(row.issue_date)) ?? "", taxableDate: null, dueDate: null,
        customerOrderNumber: typeof row.customer_order_number === "string" ? row.customer_order_number : (job.customerOrderNumber ?? "").trim(),
        note: str(row.note),
        items: lines.map((l) => ({ description: l.description, quantity: l.quantity, unit: l.unit, unitPrice: 0, vatRate: 0 })),
        sent: false,
      },
    };
  }
  const { data } = await db.from("invoices").select(INVOICE_COLS).eq("id", t.id).maybeSingle();
  const row = data as Row | null;
  if (!row) return fail(`${label.nom} nenalezen${t.kind === "faktura" ? "a" : ""} — obnov stránku.`);
  if (row.status === "stornovana") return fail("Stornovaný doklad upravit nejde.");
  if (!row.order_id) return fail("Upravit jde jen doklad, který patří zakázce.");
  if (!row.storage_path) return fail("Faktura je zapsaná jako vystavená mimo systém — PDF z aplikace nemá, upravit ji tu nejde.");
  const job = await getJob(str(row.order_id));
  if (!job) return fail("Zakázka dokladu nenalezena.");
  let items = savedItems(row.doc_items);
  let ofNumber: string | undefined;
  if (t.kind === "dobropis") {
    const { data: orig } = await db.from("invoices").select("number").eq("id", str(row.credit_note_of)).maybeSingle();
    ofNumber = str((orig as Row | null)?.number) || undefined;
  }
  if (!items && t.kind === "faktura") items = pickPricedItems(job).map(toEdit);
  if (!items || !items.length) {
    const { data: its } = await db.from("invoice_items").select("description, quantity, unit, unit_price, vat_rate, position").eq("invoice_id", t.id).order("position");
    items = ((its ?? []) as Row[]).map((r) => ({
      description: str(r.description), quantity: Number(r.quantity) || 0, unit: str(r.unit) || "ks",
      unitPrice: Number(r.unit_price) || 0, vatRate: Number(r.vat_rate) || 0,
    }));
  }
  if (!items.length) {
    items = [{ description: t.kind === "dobropis" ? `Dobropis faktury č. ${ofNumber ?? ""}`.trim() : "Položka", quantity: 1, unit: "ks", unitPrice: Number(row.subtotal) || 0, vatRate: Number(row.vat_rate) || 0 }];
  }
  const issueDate = dateOnly(str(row.issue_date)) ?? "";
  return {
    job, row,
    state: {
      kind: t.kind, id: t.id, number: str(row.number), jobId: job.id, jobNumber: job.number ?? null, currency: str(row.currency) || job.currency || "CZK",
      issueDate, taxableDate: t.kind === "faktura" ? dateOnly(str(row.taxable_date)) ?? issueDate : null,
      dueDate: t.kind === "faktura" ? dateOnly(str(row.due_date)) ?? issueDate : null,
      customerOrderNumber: typeof row.customer_order_number === "string" ? row.customer_order_number : (job.customerOrderNumber ?? "").trim(),
      note: t.kind === "dobropis" ? str(row.credit_reason) : str(row.note),
      items, sent: row.status === "odeslana", ofNumber,
    },
  };
}

/** Aktuální hodnoty dokladu do dialogu „Upravit". */
export async function loadDocumentEdit(ref: { invoiceId?: string; fileId?: string }): Promise<ActionResult<{ state: DocEditState }>> {
  try {
    // právo se řídí druhem dokladu — nejdřív zjistit druh (čtení evidence jen po přihlášení)
    const pre = await guard("dodaci_list");
    const first = "error" in pre ? await guard("faktura") : pre;
    if ("error" in first) return first;
    const t = await resolveTarget(first.db, ref);
    if ("error" in t) return t;
    const g = await guard(t.kind);
    if ("error" in g) return g;
    const l = await loadTarget(g.db, t);
    if ("error" in l) return l;
    return { ok: true, state: l.state };
  } catch (err) {
    return fail(err instanceof Error ? translateDbError(err.message) : "Neočekávaná chyba.");
  }
}

async function storePdf(db: JobsDb, user: CurrentUser, jobId: string, pdf: Buffer, f: { filename: string; kind: "faktura" | "dobropis" | "dodaci_list"; title: string; note?: string }) {
  const path = jobFilePath(jobId, crypto.randomUUID(), f.filename);
  const { error: upErr } = await db.storage.from(BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: false });
  if (upErr) throw new Error(`PDF se nepodařilo uložit: ${upErr.message}`);
  // stejný název = nová verze, dosavadní PDF jde do archivu
  const reg = await registerJobFileCore(db, user.id, {
    jobId, path, filename: f.filename, mimeType: "application/pdf", size: pdf.length, kind: f.kind, title: f.title,
    note: f.note, silent: true, origin: "generated", issuer: "my",
  });
  if (!reg.ok || !reg.file) {
    try { await db.storage.from(BUCKET).remove([path]); } catch { /* úklid je best-effort */ }
    throw new Error(reg.error ?? "Doklad se nepodařilo uložit k zakázce.");
  }
  return { path, file: reg.file };
}

export interface DocEditResult { number: string; fileId: string; version: number; changes: string[]; sent: boolean }

/** Uloží úpravu dokladu: nové PDF téhož čísla + srovnaná evidence. Beze změny nic nevzniká. */
export async function saveDocumentEdit(
  ref: { invoiceId?: string; fileId?: string }, input: unknown,
): Promise<ActionResult<DocEditResult>> {
  try {
    const pre = await guard("dodaci_list");
    const first = "error" in pre ? await guard("faktura") : pre;
    if ("error" in first) return first;
    const t = await resolveTarget(first.db, ref);
    if ("error" in t) return t;
    const g = await guard(t.kind);
    if ("error" in g) return g;
    const { db, user } = g;
    const l = await loadTarget(db, t);
    if ("error" in l) return l;
    const { state, job, row } = l;
    const cleaned = cleanDocEdit(t.kind, input);
    if (!cleaned.ok) return fail(cleaned.error);
    const patch = cleaned.patch;
    const label = EDIT_KIND_LABEL[t.kind];
    const number = state.number;

    if (t.kind === "dodaci_list") {
      const lines = l.lines ?? [];
      if (patch.items.length !== lines.length) return fail("Na dodacím listu nejde přidávat ani ubírat položky — množství je zapsaná dodávka.");
      // množství a jednotka dodacího listu zůstávají (zapsaná dodávka), mění se jen názvy
      patch.items = patch.items.map((it, i) => ({ ...it, quantity: lines[i].quantity, unit: lines[i].unit }));
    }
    const before: DocEditPatch = {
      issueDate: state.issueDate, taxableDate: state.taxableDate, dueDate: state.dueDate,
      customerOrderNumber: state.customerOrderNumber, note: state.note, items: state.items,
    };
    const changes = describeDocEdit(before, patch, t.kind);
    if (!changes.length) return fail("Nic se nezměnilo — doklad zůstává, jak je.");
    const preparedBy = myName(user);
    const poNumber = patch.customerOrderNumber || undefined;
    let stored: Awaited<ReturnType<typeof storePdf>>;

    if (t.kind === "dodaci_list") {
      const lines = l.lines ?? [];
      const { data: cur } = await db.from("job_files").select("title").eq("job_id", job.id).eq("storage_path", str(row.storage_path)).maybeSingle();
      const title = str((cur as Row | null)?.title) || deliveryNoteTitle(number);
      const labelPart = title.includes(" · ") ? title.slice(title.lastIndexOf(" · ") + 3) : "";
      const data = await buildDeliveryDoc(job, {
        number, issueDate: patch.issueDate, note: patch.note || undefined, preparedBy,
        deliveryLabel: labelPart && labelPart !== "dodávka" ? labelPart : undefined,
        lines: lines.map((ln, i) => {
          const it = ln.order_item_id ? job.items.find((x) => x.id === ln.order_item_id) : undefined;
          // název beze změny proti zakázce → řádek s výkresem a materiálem; přepsaný název → přesně, jak je napsaný
          return it && patch.items[i].description === snapshotDescription(it)
            ? { itemId: it.id, quantity: ln.quantity, ordered: it.quantity }
            : { quantity: ln.quantity, description: patch.items[i].description, unit: ln.unit, ordered: it?.quantity };
        }),
      });
      data.customerOrderNumber = poNumber;
      stored = await storePdf(db, user, job.id, await renderDeliveryNotePdf(data), { filename: pdfFileName("dodaci_list", number), kind: "dodaci_list", title, note: patch.note || undefined });
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].description === patch.items[i].description) continue;
        const { error } = await db.from("delivery_note_items").update({ description: patch.items[i].description } as never).eq("id", lines[i].id);
        if (error) console.error(`[document-edits] Řádek DL ${number} se neuložil: ${error.message}`);
      }
      const { error } = await db.from("delivery_notes").update({
        issue_date: patch.issueDate, note: patch.note || null, customer_order_number: patch.customerOrderNumber,
        storage_path: stored.path, edited_at: new Date().toISOString(), edited_by: user.id,
      } as never).eq("id", t.id);
      if (error) return fail(translateDbError(error.message));
    } else {
      const items = patch.items.map(toDoc);
      const totals = computeTotals(items);
      const credit = t.kind === "dobropis";
      if (credit) {
        const { data: orig } = await db.from("invoices").select("id, number, issue_date, subtotal").eq("id", str(row.credit_note_of)).maybeSingle();
        const o = orig as Row | null;
        const { data: others } = await db.from("invoices").select("subtotal").eq("credit_note_of", str(row.credit_note_of)).neq("id", t.id);
        const credited = ((others ?? []) as Row[]).reduce((n, r) => n + (Number(r.subtotal) || 0), 0);
        const limit = Number(o?.subtotal) || 0;
        if (o && credited + totals.subtotal > limit + 0.005) {
          return fail(`Dobropis by přesáhl fakturu: faktura ${limit.toFixed(2)} bez DPH, ostatní dobropisy ${credited.toFixed(2)}.`);
        }
        const doc = await buildInvoiceDoc(job, { number, issueDate: patch.issueDate, taxableDate: patch.issueDate, dueDays: 14, preparedBy, payments: null });
        const pdf = await renderInvoicePdf({
          ...doc, items, payments: undefined, settled: undefined, note: undefined, deliveryNoteNumber: undefined, customerOrderNumber: poNumber,
          variableSymbol: str(row.variable_symbol) || doc.variableSymbol, currency: state.currency,
          creditNote: { ofNumber: str(o?.number) || state.ofNumber || "", ofIssueDate: dateOnly(str(o?.issue_date)) ?? undefined, reason: patch.note || undefined },
        });
        stored = await storePdf(db, user, job.id, pdf, {
          filename: `Dobropis-${number}.pdf`, kind: "dobropis", title: `Dobropis ${number} k faktuře ${str(o?.number) || state.ofNumber || ""}`.trim(), note: patch.note || undefined,
        });
      } else {
        const { data: notes } = await db.from("invoices").select("subtotal").eq("credit_note_of", t.id);
        const credited = ((notes ?? []) as Row[]).reduce((n, r) => n + (Number(r.subtotal) || 0), 0);
        if (credited > totals.subtotal + 0.005) return fail(`Faktura má dobropisy na ${credited.toFixed(2)} bez DPH — nemůže být nižší.`);
        const dueDate = patch.dueDate ?? addDaysIso(patch.issueDate, 14);
        const doc = await buildInvoiceDoc(job, {
          number, issueDate: patch.issueDate, taxableDate: patch.taxableDate ?? patch.issueDate, dueDays: daysBetween(patch.issueDate, dueDate),
          preparedBy, note: patch.note || undefined, payments: null,
        });
        const { payments, settled } = invoicePaymentsFromRows(await jobPaymentRows(db, job.id), items, patch.issueDate);
        const dls = await issuedDeliveryNotes(db, job.id).catch(() => []);
        const pdf = await renderInvoicePdf({
          ...doc, items, customerOrderNumber: poNumber, currency: state.currency,
          variableSymbol: str(row.variable_symbol) || doc.variableSymbol,
          ...(dls.length ? { deliveryNoteNumber: dls.map((n) => n.number).join(", ") } : {}),
          ...(payments.length || settled ? { payments, settled } : { payments: undefined, settled: undefined }),
        });
        stored = await storePdf(db, user, job.id, pdf, { filename: pdfFileName("faktura", number), kind: "faktura", title: `Faktura ${number}`, note: patch.note || undefined });
      }
      const main = [...totals.breakdown].sort((a, b) => b.base - a.base)[0];
      const dueDate = credit ? addDaysIso(patch.issueDate, 14) : patch.dueDate ?? addDaysIso(patch.issueDate, 14);
      const { error } = await db.from("invoices").update({
        issue_date: patch.issueDate, taxable_date: credit ? patch.issueDate : patch.taxableDate ?? patch.issueDate, due_date: dueDate,
        subtotal: totals.subtotal, vat_rate: main?.rate ?? 0, vat_amount: totals.vatTotal, total: totals.total,
        note: patch.note || null, ...(credit ? { credit_reason: patch.note || null } : {}),
        storage_path: stored.path, customer_order_number: patch.customerOrderNumber, doc_items: patch.items,
        edited_at: new Date().toISOString(), edited_by: user.id,
      } as never).eq("id", t.id);
      if (error) return fail(translateDbError(error.message));
      await db.from("invoice_items").delete().eq("invoice_id", t.id);
      const { error: itErr } = await db.from("invoice_items").insert(items.map((it, i) => ({
        invoice_id: t.id, description: it.drawingNumber && !it.description.includes(it.drawingNumber) ? `${it.description} (výkres ${it.drawingNumber})` : it.description,
        quantity: it.quantity, unit: it.unit || "ks", unit_price: it.unitPrice, vat_rate: it.vatRate, position: i,
      })) as never);
      if (itErr) console.error(`[document-edits] Položky dokladu ${number} se nepodařilo uložit: ${itErr.message}`);
      if (!credit) {
        // jednotný archiv dokladů + zrcadlo data a splatnosti na zakázce (Kniha, „po splatnosti")
        const { error: docErr } = await db.from("documents").update({ storage_path: stored.path, total: totals.total } as never).eq("invoice_id", t.id).eq("doc_type", "faktura");
        if (docErr) console.error(`[document-edits] Archiv dokladů se nesrovnal: ${docErr.message}`);
        const { error: oErr } = await db.from("orders").update({ invoice_date: patch.issueDate, invoice_due_date: dueDate } as never).eq("id", job.id);
        if (oErr) console.error(`[document-edits] Datum a splatnost faktury se na zakázku nezapsaly: ${oErr.message}`);
      }
    }

    await logJobEvent(db, {
      jobId: job.id, type: "file", entity: "file", entityId: stored.file.id, actorId: user.id,
      message: `${label.nom} ${number} upraven${t.kind === "faktura" ? "a" : ""} (verze ${stored.file.version}): ${changes.join(", ")}`,
      data: { fileId: stored.file.id, kind: t.kind, number, version: stored.file.version, action: "edited", changes },
    });
    await logAudit({
      action: "document_edited", entity: t.kind === "dodaci_list" ? "delivery_notes" : "invoices", entityId: t.id,
      diff: { jobId: job.id, kind: t.kind, number, version: stored.file.version, changes, before: { ...before, items: before.items.length }, after: { ...patch, items: patch.items.length } },
      actor: userActor(user),
    });
    for (const p of ["/orders", "/documents", "/issued-invoices"]) revalidatePath(p);
    revalidatePath(`/orders/${job.id}`);
    return { ok: true, number, fileId: stored.file.id, version: stored.file.version, changes, sent: state.sent };
  } catch (err) {
    return fail(err instanceof Error ? translateDbError(err.message) : "Neočekávaná chyba.");
  }
}
