import { NextResponse } from "next/server";
import { zipSync, strToU8 } from "fflate";
import { apiRequire } from "@/lib/auth/session";
import { todayIso } from "@/lib/jobs/mapping";
import { invoiceSession, listSupplierInvoices } from "@/lib/data/supplier-invoices";
import { SUPPLIER_INVOICE_BUCKET } from "@/lib/supplier-invoices/service";
import { parseListParams } from "@/lib/supplier-invoices/list-params";
import { csvDate, csvNumber, dedupeEntryNames } from "@/lib/issued-invoices/model";
import { deliver } from "@/lib/issued-invoices/export";
import { logAudit } from "@/lib/audit";
import { userActor } from "@/lib/supabase/actor-headers";
import type { JobsDb } from "@/lib/jobs/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const FIXED_MTIME = new Date(Date.UTC(2020, 0, 1));
const MAX_FILES = 500;
const MAX_BYTES = 200 * 1024 * 1024;

const cell = (v: string) => (/[";\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const safe = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "").slice(0, 60);

/**
 * Faktury dodavatelů → export pro účetní (majitel 3. 12.): GET /api/supplier-invoices/export?format=zip|csv + stejné
 * parametry jako seznam (stav, dodavatel, zakazka, obdobi=RRRR-MM / mesic / …, od, do, q) = PŘESNĚ to, co je ve
 * filtru vidět. ZIP: originál každé faktury (PDF / fotky) „RRRR-MM-DD_cislo_dodavatel.pdf" + Prehled.csv (+ CHYBI.txt).
 * &ucetni=1 (majitel 16. 12.) = export jde účetní: exportovaným se zapíše „odesláno účetní" a ZAPLACENÉ se přesunou
 * do archivu (nezaplacené zůstávají v seznamu).
 * Jen kdo vidí částky faktur (stejné pravidlo jako soubor faktury).
 */
export async function GET(req: Request) {
  const guard = await apiRequire("supplier_invoices");
  if (guard instanceof NextResponse) return guard;
  const s = await invoiceSession();
  if (!s || !s.perms.amounts) return NextResponse.json({ error: "Bez oprávnění." }, { status: 403 });
  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "zip";
  const parsed = parseListParams(url.searchParams, todayIso());
  const data = await listSupplierInvoices(parsed.filter);
  if (!data) return NextResponse.json({ error: "Faktury se nepodařilo načíst." }, { status: 500 });
  const items = [...data.items].filter((x) => !x.duplicateOfId).sort((a, b) => String(a.issueDate ?? "").localeCompare(String(b.issueDate ?? "")) || String(a.number ?? "").localeCompare(String(b.number ?? ""), "cs"));
  const base = `Faktury_dodavatelu_${parsed.period && /^\d{4}-\d{2}$/.test(parsed.period) ? parsed.period : parsed.from && parsed.to ? `${parsed.from}_${parsed.to}` : "vse"}`;

  const header = ["Číslo faktury", "Dodavatel", "Datum vystavení", "Splatnost", "Základ bez DPH", "Celkem s DPH", "Měna", "Zakázky", "Zálohová", ...(data.perms.paid ? ["Úhrada", "Uhrazeno dne"] : [])];
  const rows = items.map((x) => [
    x.number ?? "", x.supplierName ?? "", csvDate(x.issueDate), csvDate(x.dueDate), csvNumber(x.totalNet), csvNumber(x.totalGross), x.currency ?? "",
    x.jobs.map((j) => j.number).filter(Boolean).join(", "), x.isProforma ? "ano" : "",
    ...(data.perms.paid ? [x.paymentStatus === "zaplaceno" ? "zaplaceno" : x.paymentStatus === "castecne" ? "částečně" : "nezaplaceno", csvDate(x.paidAt)] : []),
  ]);
  const csv = "﻿" + [header, ...rows].map((r) => r.map((v) => cell(String(v))).join(";")).join("\r\n") + "\r\n";
  const db = s.db as unknown as JobsDb;
  const actor = userActor(guard.user);
  const forAccountant = url.searchParams.get("ucetni") === "1";
  /** Po úspěšném sestavení exportu: zapsat „odesláno účetní" a zaplacené přesunout do archivu. */
  const afterExport = async (): Promise<{ exported: number; archived: number }> => {
    if (!forAccountant || !items.length) return { exported: 0, archived: 0 };
    const now = new Date().toISOString();
    let exported = 0, archived = 0;
    const allIds = items.map((x) => x.id);
    for (let i = 0; i < allIds.length; i += 200) {
      const chunk = allIds.slice(i, i + 200);
      const ex = await s.db.from("supplier_invoices").update({ exported_at: now, exported_by: guard.user.id } as never).in("id", chunk).select("id");
      exported += ((ex.data ?? []) as unknown[]).length;
      const ar = await s.db.from("supplier_invoices").update({ archived_at: now, archived_by: guard.user.id } as never)
        .in("id", chunk).eq("payment_status", "zaplaceno").is("archived_at", null).select("id");
      archived += ((ar.data ?? []) as unknown[]).length;
    }
    return { exported, archived };
  };

  if (format === "csv") {
    const done = await afterExport();
    await logAudit({ action: "supplier_invoices_export", entity: "supplier_invoices", diff: { format, count: items.length, filter: parsed.filter, forAccountant, ...done }, actor });
    return deliver({ db, user: guard.user }, strToU8(csv), { contentType: "text/csv; charset=utf-8", filename: `${base}.csv` });
  }

  const ids = items.map((x) => x.id);
  const { data: files } = ids.length
    ? await s.db.from("supplier_invoice_files").select("invoice_id, storage_path, filename, created_at").in("invoice_id", ids).order("created_at", { ascending: true }).limit(5000)
    : { data: [] };
  const byInvoice = new Map<string, { storage_path: string; filename: string }[]>();
  for (const f of (files ?? []) as { invoice_id: string; storage_path: string; filename: string }[]) {
    byInvoice.set(f.invoice_id, [...(byInvoice.get(f.invoice_id) ?? []), f]);
  }
  const entries: { name: string; bytes: Uint8Array }[] = [];
  const missing: string[] = [];
  let total = 0;
  for (const x of items.slice(0, MAX_FILES)) {
    const fs = byInvoice.get(x.id) ?? [];
    if (!fs.length) { missing.push(`${x.number ?? "(bez čísla)"} — ${x.supplierName ?? ""}: faktura nemá soubor`); continue; }
    for (const [i, f] of fs.entries()) {
      const { data: blob } = await s.db.storage.from(SUPPLIER_INVOICE_BUCKET).download(f.storage_path);
      if (!blob) { missing.push(`${x.number ?? "(bez čísla)"}: soubor ${f.filename} v úložišti nenalezen`); continue; }
      const bytes = new Uint8Array(await blob.arrayBuffer());
      total += bytes.length;
      if (total > MAX_BYTES) { missing.push(`${x.number ?? "(bez čísla)"}: export by byl větší než 200 MB`); continue; }
      const ext = /\.([A-Za-z0-9]{1,8})$/.exec(f.filename)?.[1]?.toLowerCase() ?? "pdf";
      const name = [x.issueDate ?? "bez-data", safe(x.number ?? "bez-cisla"), safe(x.supplierName ?? "")].filter(Boolean).join("_");
      entries.push({ name: `${name}${fs.length > 1 ? `_${i + 1}` : ""}.${ext}`, bytes });
    }
  }
  if (items.length > MAX_FILES) missing.push(`dalších ${items.length - MAX_FILES} faktur nad limit ${MAX_FILES} v jednom exportu`);
  const names = dedupeEntryNames(entries.map((e) => e.name));
  const input: Record<string, [Uint8Array, { mtime: Date; level?: 0 | 6 }]> = {};
  entries.forEach((e, i) => { input[names[i]] = [e.bytes, { mtime: FIXED_MTIME, level: 0 }]; });
  input[`Prehled_${base}.csv`] = [strToU8(csv), { mtime: FIXED_MTIME, level: 6 }];
  if (missing.length) input["CHYBI.txt"] = [strToU8(["Faktury bez souboru v tomto exportu:", "", ...missing, ""].join("\r\n")), { mtime: FIXED_MTIME, level: 6 }];
  const bytes = zipSync(input);
  const done = await afterExport();
  await logAudit({ action: "supplier_invoices_export", entity: "supplier_invoices", diff: { format, count: items.length, files: entries.length, missing: missing.length, filter: parsed.filter, forAccountant, ...done }, actor });
  return deliver({ db, user: guard.user }, bytes, { contentType: "application/zip", filename: `${base}.zip` });
}
