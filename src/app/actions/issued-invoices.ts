"use server";

import { revalidatePath } from "next/cache";
import { checkFeature, getAccess } from "@/lib/auth/session";
import { createOperatorClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { userActor } from "@/lib/supabase/actor-headers";
import { logAudit } from "@/lib/audit";
import { isUuid, translateDbError } from "@/lib/jobs/mapping";
import { pdfFileName } from "@/lib/pdf/job-docs";
import { isInvoiceRelease, releaseJobInvoiceCore } from "@/lib/jobs/invoice-release";
import { jobOnlyId } from "@/lib/issued-invoices/model";
import type { ActionResult } from "@/lib/jobs/types";
import { deleteJobFile } from "./job-files";
import { getJob } from "@/lib/data/jobs";
import { buildInvoiceDoc } from "@/lib/pdf/job-docs";
import { renderInvoicePdf } from "@/lib/pdf/render";
import { addDaysIso, computeTotals, todayIso, type DocItem } from "@/lib/pdf/types";
import { jobFilePath } from "@/lib/jobs/mapping";
import { registerJobFileCore } from "@/lib/jobs/job-files-store";

/**
 * Faktury vydané — smazání faktury. Stejná cesta jako smazání PDF faktury v Dokumentech: smažou se PDF faktury
 * z aplikace u zakázky (i starší verze), poslední smazání zruší vystavení (release_job_invoice — číslo, datum,
 * evidence, čítač FV, stav „Vyfakturováno" → „Dodáno zákazníkovi"). Faktura bez PDF z aplikace (vystavená mimo
 * systém) se zruší tímtéž RPC rovnou. Nahrané / vyfocené doklady zakázky zůstávají. Uhrazenou fakturu
 * (invoices.status = uhrazena) smazat nejde. Jen super admin / plný přístup (issued_invoices + delete).
 */

export interface IssuedInvoiceDeleteResult {
  number: string;
  /** Číslo bylo v řadě poslední — nová faktura dostane totéž. */
  numberFree: boolean;
  /** Stav zakázky vrácen na „Dodáno zákazníkovi". */
  stageReturned: boolean;
  /** Smazaná PDF faktury (všechny verze). */
  filesDeleted: number;
  jobId: string | null;
}

const NOT_FOUND = "Faktura nenalezena — možná už byla smazaná. Obnov stránku.";
const PAID = "Fakturu označenou jako uhrazenou smazat nejde.";

type Row = Record<string, unknown>;

export async function deleteIssuedInvoice(id: string): Promise<ActionResult<IssuedInvoiceDeleteResult>> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase není nakonfigurováno." };
  const access = await checkFeature("issued_invoices");
  if ("error" in access) return { ok: false, error: access.error };
  if (!(await getAccess()).can("delete")) return { ok: false, error: "K mazání faktur nemáš oprávnění." };
  const user = access.user;
  const jobOnly = typeof id === "string" ? jobOnlyId(id) : null;
  if (!(jobOnly ? isUuid(jobOnly) : isUuid(id))) return { ok: false, error: NOT_FOUND };

  try {
    const db = await createOperatorClient({ actor: userActor(user) });
    let number = "";
    let jobId: string | null = null;
    let invoiceId: string | null = null;
    if (jobOnly) {
      // faktura zapsaná jen na zakázce (bez evidence)
      const { data } = await db.from("orders").select("id, invoice_number").eq("id", jobOnly).maybeSingle();
      const o = data as Row | null;
      number = String(o?.invoice_number ?? "").trim();
      if (!o || !number) return { ok: false, error: NOT_FOUND };
      jobId = jobOnly;
    } else {
      const { data } = await db.from("invoices").select("id, number, order_id, status, credit_note_of, storage_path").eq("id", id).maybeSingle();
      const inv = data as Row | null;
      if (!inv) return { ok: false, error: NOT_FOUND };
      number = String(inv.number ?? "").trim();
      invoiceId = String(inv.id);
      if (inv.credit_note_of) {
        // dobropis: jen řádek evidence + jeho PDF (zakázky ani číselné řady FV se netýká)
        const { error } = await db.from("invoices").delete().eq("id", invoiceId);
        if (error) return { ok: false, error: translateDbError(error.message) };
        if (typeof inv.storage_path === "string" && inv.storage_path) {
          // dokument dobropisu u zakázky mizí spolu s ním — i starší verze po úpravách (document-edits)
          const paths = new Set<string>([inv.storage_path]);
          if (typeof inv.order_id === "string") {
            const { data: vers } = await db.from("job_files").select("id, storage_path")
              .eq("job_id", inv.order_id).eq("kind", "dobropis" as never).eq("filename", `Dobropis-${number}.pdf`);
            const rows = (vers ?? []) as { id: string; storage_path: string | null }[];
            for (const v of rows) if (v.storage_path) paths.add(v.storage_path);
            if (rows.length) {
              // nejdřív vazby verzí, pak řádky (replaced_by)
              await db.from("job_files").update({ replaced_by: null } as never).in("id", rows.map((v) => v.id));
              const { error: jfErr } = await db.from("job_files").delete().in("id", rows.map((v) => v.id));
              if (jfErr) console.error(`[issued-invoices] Dokument dobropisu se nepodařilo smazat: ${jfErr.message}`);
            }
          }
          const { error: jfErr } = await db.from("job_files").delete().eq("storage_path", inv.storage_path).eq("kind", "dobropis" as never);
          if (jfErr) console.error(`[issued-invoices] Dokument dobropisu se nepodařilo smazat: ${jfErr.message}`);
          try { await db.storage.from("job-files").remove([...paths]); } catch { /* úklid je best-effort */ }
        }
        await logAudit({ action: "credit_note_deleted", entity: "invoices", entityId: invoiceId, diff: { number, creditNoteOf: inv.credit_note_of }, actor: userActor(user) });
        revalidatePath("/issued-invoices");
        return { ok: true, number, numberFree: false, stageReturned: false, filesDeleted: 1, jobId: null };
      }
      if (inv.status === "uhrazena") return { ok: false, error: PAID };
      const { data: credits } = await db.from("invoices").select("number").eq("credit_note_of", invoiceId).limit(5);
      if ((credits ?? []).length) {
        return { ok: false, error: `Faktura má dobropis ${((credits ?? []) as { number: string }[]).map((c) => c.number).join(", ")} — nejdřív smaž dobropis.` };
      }
      jobId = typeof inv.order_id === "string" ? inv.order_id : null;
    }

    // zakázka, které faktura (pořád) patří
    let jobHasNumber = false;
    if (jobId) {
      const { data } = await db.from("orders").select("invoice_number").eq("id", jobId).maybeSingle();
      jobHasNumber = String((data as Row | null)?.invoice_number ?? "").trim() === number && Boolean(number);
    }

    if (!jobId || !jobHasNumber) {
      // evidence bez zakázky (nebo zakázka má už jiné číslo) → jen řádek evidence (+ archiv dokladů)
      if (!invoiceId) return { ok: false, error: NOT_FOUND };
      await db.from("documents").delete().eq("invoice_id", invoiceId).eq("doc_type", "faktura");
      const { error } = await db.from("invoices").delete().eq("id", invoiceId);
      if (error) return { ok: false, error: translateDbError(error.message) };
      const numberFree = await freeLastNumber(db, number);
      await logAudit({ action: "issued_invoice_deleted", entity: "invoices", entityId: invoiceId, diff: { number, numberFree, orphan: true }, actor: userActor(user) });
      revalidatePath("/issued-invoices");
      return { ok: true, number, numberFree, stageReturned: false, filesDeleted: 0, jobId: null };
    }

    // PDF faktury z aplikace (všechny verze): starší nejdřív, aktuální naposled → poslední smazání fakturu zruší
    const name = pdfFileName("faktura", number);
    const { data: fileData } = await db.from("job_files")
      .select("id, filename, archived, version, storage_path, origin, issuer")
      .eq("job_id", jobId).eq("kind", "faktura").eq("origin", "generated");
    let invoicePath: string | null = null;
    if (invoiceId) {
      const { data } = await db.from("invoices").select("storage_path").eq("id", invoiceId).maybeSingle();
      invoicePath = ((data as Row | null)?.storage_path as string | null) ?? null;
    }
    const files = ((fileData ?? []) as { id: string; filename: string; archived: boolean; version: number | null; storage_path: string | null; issuer: string | null }[])
      .filter((f) => f.issuer !== "dodavatel" && (f.filename === name || (invoicePath && f.storage_path === invoicePath)))
      .sort((a, b) => Number(b.archived) - Number(a.archived) || (a.version ?? 1) - (b.version ?? 1));

    let released: { numberFree: boolean; stageReturned: boolean } | null = null;
    let filesDeleted = 0;
    for (const f of files) {
      const r = await deleteJobFile(f.id);
      if (!r.ok) {
        return { ok: false, error: `${r.error ?? "PDF faktury se nepodařilo smazat."}${filesDeleted ? ` (smazáno ${filesDeleted} z ${files.length} PDF)` : ""}` };
      }
      filesDeleted++;
      if (r.invoiceReleased) released = r.invoiceReleased;
    }

    if (!released) {
      // bez PDF z aplikace, nebo u zakázky zůstal jiný doklad „faktura" (sken, faktura dodavatele) → zrušit přímo
      const { data } = await db.from("orders").select("invoice_number").eq("id", jobId).maybeSingle();
      if (String((data as Row | null)?.invoice_number ?? "").trim() === number) {
        const r = await releaseJobInvoiceCore(db, jobId, number, user.id, filesDeleted ? "smazáno ve Fakturách vydaných" : "smazáno ve Fakturách vydaných, bez PDF z aplikace");
        if (!isInvoiceRelease(r)) {
          if (r.reason === "paid") return { ok: false, error: PAID };
          return { ok: false, error: r.error ? translateDbError(r.error) : "Fakturu se nepodařilo zrušit." };
        }
        released = r;
      }
    }

    await logAudit({
      action: "issued_invoice_deleted", entity: "invoices", entityId: invoiceId ?? jobId,
      diff: { number, jobId, filesDeleted, numberFree: released?.numberFree ?? false, stageReturned: released?.stageReturned ?? false },
      actor: userActor(user),
    });
    revalidatePath("/issued-invoices");
    revalidatePath("/orders");
    revalidatePath(`/orders/${jobId}`);
    revalidatePath("/documents");
    return {
      ok: true, number, jobId, filesDeleted,
      numberFree: released?.numberFree ?? false, stageReturned: released?.stageReturned ?? false,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? translateDbError(err.message) : "Neočekávaná chyba." };
  }
}

/** Číslo FV bylo v řadě poslední a nikdo jiný ho nemá → čítač zpět (nová faktura dostane totéž číslo). */
async function freeLastNumber(db: Awaited<ReturnType<typeof createOperatorClient>>, number: string): Promise<boolean> {
  const m = /^FV-(\d{4})-(\d+)$/.exec(number);
  if (!m) return false;
  const { data: other } = await db.from("orders").select("id").eq("invoice_number", number).limit(1);
  if ((other ?? []).length) return false;
  const year = Number(m[1]);
  const n = Number(m[2]);
  const { data } = await db.from("doc_counters").update({ counter: n - 1 } as never)
    .eq("doc_type", "FV").eq("year", year).eq("counter", n).select("doc_type");
  return ((data ?? []) as unknown[]).length > 0;
}

// ── Dobropis k vydané faktuře (majitel 16. 12.) ──────────────

export interface CreditNoteResult {
  id: string;
  number: string;
  net: number;
  gross: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Vystaví dobropis (opravný daňový doklad) k faktuře z evidence. Číslo = „D-<číslo faktury>" (další k téže
 * faktuře D2-, D3-…), aby bylo vidět, kterou fakturu opravuje. Bez částky = dobropis na celou fakturu (položky
 * se převezmou); s částkou bez DPH = částečný dobropis jednou řádkou. Částky se vedou kladně (kolik se vrací),
 * doklad je všude označený jako dobropis a leží mezi Fakturami vydanými (jde s nimi do exportu pro účetní).
 * Stavu zakázky, plateb ani číselné řady FV se nedotýká.
 */
export async function issueCreditNote(
  invoiceId: string,
  input: { amountNet?: number | null; reason?: string | null; issueDate?: string | null } = {},
): Promise<ActionResult<CreditNoteResult>> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase není nakonfigurováno." };
  const access = await checkFeature("issued_invoices");
  if ("error" in access) return { ok: false, error: access.error };
  const user = access.user;
  if (!isUuid(invoiceId)) return { ok: false, error: "Dobropis jde vystavit jen k faktuře z evidence (s částkami)." };
  const reason = String(input.reason ?? "").trim().slice(0, 500);
  const issueDate = /^\d{4}-\d{2}-\d{2}$/.test(String(input.issueDate ?? "")) ? String(input.issueDate) : todayIso();
  try {
    const db = await createOperatorClient({ actor: userActor(user) });
    const { data } = await db.from("invoices")
      .select("id, number, order_id, customer_id, variable_symbol, issue_date, currency, subtotal, vat_rate, vat_amount, total, status, credit_note_of, owner_id, customer_order_number")
      .eq("id", invoiceId).maybeSingle();
    const inv = data as Row | null;
    if (!inv) return { ok: false, error: NOT_FOUND };
    if (inv.credit_note_of) return { ok: false, error: "K dobropisu další dobropis nevzniká." };
    if (inv.status === "stornovana") return { ok: false, error: "Faktura je stornovaná." };
    const origNumber = String(inv.number ?? "").trim();
    const jobId = typeof inv.order_id === "string" ? inv.order_id : null;
    if (!origNumber || !jobId) return { ok: false, error: "Dobropis jde vystavit jen k faktuře, která patří zakázce." };
    const job = await getJob(jobId);
    if (!job) return { ok: false, error: "Zakázka faktury nenalezena." };

    const subtotal = Number(inv.subtotal) || 0;
    const rate = Number(inv.vat_rate) || 0;
    const full = input.amountNet === null || input.amountNet === undefined;
    const amountNet = full ? subtotal : round2(Number(input.amountNet));
    if (!Number.isFinite(amountNet) || amountNet <= 0) return { ok: false, error: "Zadej částku dobropisu bez DPH (větší než 0)." };
    // dosud dobropisováno → dohromady nejvýš částka faktury
    const { data: prev } = await db.from("invoices").select("number, subtotal").eq("credit_note_of", invoiceId);
    const prevRows = (prev ?? []) as { number: string; subtotal: unknown }[];
    const credited = round2(prevRows.reduce((n, r) => n + (Number(r.subtotal) || 0), 0));
    if (round2(credited + amountNet) > subtotal + 0.005) {
      return { ok: false, error: `Dobropis by přesáhl fakturu: faktura ${subtotal.toFixed(2)} bez DPH, už dobropisováno ${credited.toFixed(2)}.` };
    }

    let items: DocItem[];
    if (full && credited === 0) {
      const { data: its } = await db.from("invoice_items").select("description, quantity, unit, unit_price, vat_rate, position").eq("invoice_id", invoiceId).order("position");
      items = ((its ?? []) as Row[]).map((it) => ({
        description: String(it.description ?? ""), quantity: Number(it.quantity) || 0, unit: String(it.unit ?? "ks"),
        unitPrice: Number(it.unit_price) || 0, vatRate: Number(it.vat_rate) || 0,
      }));
      // faktura bez položek v evidenci (mimo systém) nebo položky nesedí na částku → jedna řádka na celou částku
      if (!items.length || Math.abs(computeTotals(items).subtotal - subtotal) > 0.05) {
        items = [{ description: `Dobropis faktury č. ${origNumber}`, quantity: 1, unit: "ks", unitPrice: subtotal, vatRate: rate }];
      }
    } else {
      items = [{ description: `${full ? "Dobropis" : "Částečný dobropis"} faktury č. ${origNumber}${reason ? ` — ${reason}` : ""}`.slice(0, 300), quantity: 1, unit: "ks", unitPrice: amountNet, vatRate: rate }];
    }

    // číslo: D-<faktura>, další D2-<faktura>…
    const taken = new Set(prevRows.map((r) => r.number));
    let number = `D-${origNumber}`;
    for (let i = 2; taken.has(number) && i < 50; i++) number = `D${i}-${origNumber}`;
    const { data: clash } = await db.from("invoices").select("id").eq("number", number).maybeSingle();
    if (clash) return { ok: false, error: `Doklad ${number} už existuje — obnov stránku.` };

    const dueDate = addDaysIso(issueDate, 14);
    const doc = await buildInvoiceDoc(job, { number, issueDate, taxableDate: issueDate, dueDays: 14, preparedBy: (user.fullName || "").trim() || undefined, payments: null });
    const origIssue = typeof inv.issue_date === "string" ? inv.issue_date.slice(0, 10) : undefined;
    const pdf = await renderInvoicePdf({
      ...doc, items, payments: undefined, settled: undefined, note: undefined, deliveryNoteNumber: undefined,
      // číslo objednávky opravené přímo na faktuře (document-edits) platí i pro její dobropis
      ...(typeof inv.customer_order_number === "string" ? { customerOrderNumber: inv.customer_order_number || undefined } : {}),
      variableSymbol: String(inv.variable_symbol ?? doc.variableSymbol),
      currency: String(inv.currency ?? doc.currency ?? "CZK"),
      creditNote: { ofNumber: origNumber, ofIssueDate: origIssue, reason: reason || undefined },
    });
    const path = jobFilePath(jobId, crypto.randomUUID(), `Dobropis-${number}.pdf`);
    const { error: upErr } = await db.storage.from("job-files").upload(path, pdf, { contentType: "application/pdf", upsert: false });
    if (upErr) return { ok: false, error: `PDF dobropisu se nepodařilo uložit: ${upErr.message}` };

    const totals = computeTotals(items);
    const { data: created, error } = await db.from("invoices").insert({
      number, order_id: jobId, customer_id: inv.customer_id ?? null, variable_symbol: inv.variable_symbol ?? null,
      issue_date: issueDate, taxable_date: issueDate, due_date: dueDate, currency: inv.currency ?? "CZK",
      subtotal: totals.subtotal, vat_rate: rate, vat_amount: totals.vatTotal, total: totals.total, status: "vystavena",
      note: reason || null, storage_path: path, owner_id: inv.owner_id ?? user.id, credit_note_of: invoiceId, credit_reason: reason || null,
      ...(typeof inv.customer_order_number === "string" ? { customer_order_number: inv.customer_order_number } : {}),
    } as never).select("id").single();
    if (error || !created) {
      try { await db.storage.from("job-files").remove([path]); } catch { /* úklid je best-effort */ }
      return { ok: false, error: translateDbError(error?.message ?? "Dobropis se nepodařilo zapsat.") };
    }
    const id = (created as { id: string }).id;
    const { error: itErr } = await db.from("invoice_items").insert(items.map((it, i) => ({
      invoice_id: id, description: it.description, quantity: it.quantity, unit: it.unit || "ks", unit_price: it.unitPrice, vat_rate: it.vatRate, position: i,
    })) as never);
    if (itErr) console.error(`[issued-invoices] Položky dobropisu se nepodařilo uložit: ${itErr.message}`);
    // dobropis patří i mezi dokumenty své zakázky (druh „Dobropis" — logiku faktur nespouští)
    const reg = await registerJobFileCore(db, user.id, {
      jobId, path, filename: `Dobropis-${number}.pdf`, mimeType: "application/pdf", size: pdf.byteLength,
      kind: "dobropis", title: `Dobropis ${number} k faktuře ${origNumber}`, note: reason || undefined,
      origin: "generated", issuer: "my",
    });
    if (!reg.ok) console.error(`[issued-invoices] Dobropis ${number} se nepodařilo zařadit do dokumentů zakázky: ${reg.error}`);
    await logAudit({
      action: "credit_note_issued", entity: "invoices", entityId: id,
      diff: { number, invoice: origNumber, jobId, net: totals.subtotal, gross: totals.total, full: full && credited === 0, reason: reason || null },
      actor: userActor(user),
    });
    revalidatePath("/issued-invoices");
    revalidatePath(`/orders/${jobId}`);
    return { ok: true, id, number, net: totals.subtotal, gross: totals.total };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? translateDbError(err.message) : "Neočekávaná chyba." };
  }
}
