import { NextResponse } from "next/server";
import { zipSync, strToU8 } from "fflate";
import { apiRequire } from "@/lib/auth/session";
import { todayIso } from "@/lib/jobs/mapping";
import { createOperatorClient } from "@/lib/supabase/server";
import { userActor } from "@/lib/supabase/actor-headers";
import { listSupplierDeliveryNotes } from "@/lib/data/supplier-delivery-notes";
import { inPeriod, matchesDl, parseDlPeriod, periodKey } from "@/lib/supplier-delivery-notes/model";
import { csvDate, dedupeEntryNames } from "@/lib/issued-invoices/model";
import { deliver } from "@/lib/issued-invoices/export";
import { logAudit } from "@/lib/audit";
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
 * Dodací listy dodavatelů → export pro účetní (majitel 3. 12.): GET ?format=zip|csv&obdobi=RRRR-MM|RRRR|vse&q=…
 * = přesně to, co je v knize vidět (hledání jde přes všechna období jako v knize).
 */
export async function GET(req: Request) {
  const guard = await apiRequire("workflow");
  if (guard instanceof NextResponse) return guard;
  const url = new URL(req.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "zip";
  const period = parseDlPeriod(url.searchParams.get("obdobi"), todayIso());
  const q = (url.searchParams.get("q") ?? "").slice(0, 120);
  const rows = await listSupplierDeliveryNotes();
  if (!rows) return NextResponse.json({ error: "Dodací listy se nepodařilo načíst." }, { status: 500 });
  const items = rows.filter((r) => (q.trim() ? matchesDl(r, q) : inPeriod(r.date, period)))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.number ?? "").localeCompare(String(b.number ?? ""), "cs"));
  const base = `Dodaci_listy_dodavatelu_${q.trim() ? "hledani" : periodKey(period)}`;
  const header = ["Číslo DL", "Dodavatel", "Datum", "Naše objednávka", "Zakázka", "Název zakázky", "Zákazník", "Soubor"];
  const csv = "﻿" + [header, ...items.map((r) => [
    r.number ?? "", r.supplierName ?? "", csvDate(r.date), r.purchaseOrderNumber ?? "", r.jobNumber, r.jobTitle, r.customerName ?? "", r.filename,
  ])].map((r) => r.map((v) => cell(String(v))).join(";")).join("\r\n") + "\r\n";
  const db = (await createOperatorClient({ actor: userActor(guard.user) })) as unknown as JobsDb;
  const audit = (extra: Record<string, unknown> = {}) => logAudit({
    action: "supplier_delivery_notes_export", entity: "job_files", diff: { format, period: periodKey(period), q, count: items.length, ...extra }, actor: userActor(guard.user),
  });
  if (format === "csv") {
    await audit();
    return deliver({ db, user: guard.user }, strToU8(csv), { contentType: "text/csv; charset=utf-8", filename: `${base}.csv` });
  }

  const ids = items.slice(0, MAX_FILES).map((r) => r.fileId);
  const paths = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from("job_files").select("id, storage_path").in("id", ids.slice(i, i + 200));
    for (const f of (data ?? []) as { id: string; storage_path: string | null }[]) if (f.storage_path) paths.set(f.id, f.storage_path);
  }
  const entries: { name: string; bytes: Uint8Array }[] = [];
  const missing: string[] = items.slice(MAX_FILES).map((r) => `${r.number ?? r.filename}: nad limit ${MAX_FILES} souborů`);
  let total = 0;
  for (const r of items.slice(0, MAX_FILES)) {
    const label = `${r.number ?? r.filename}${r.supplierName ? ` (${r.supplierName})` : ""}`;
    const path = paths.get(r.fileId);
    if (!path) { missing.push(`${label}: soubor nenalezen`); continue; }
    const { data: blob } = await db.storage.from("job-files").download(path);
    if (!blob) { missing.push(`${label}: soubor v úložišti nenalezen`); continue; }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    total += bytes.length;
    if (total > MAX_BYTES) { missing.push(`${label}: export by byl větší než 200 MB`); continue; }
    const ext = /\.([A-Za-z0-9]{1,8})$/.exec(r.filename)?.[1]?.toLowerCase() ?? "pdf";
    entries.push({ name: `${[r.date, safe(r.number ?? "bez-cisla"), safe(r.supplierName ?? ""), safe(r.jobNumber)].filter(Boolean).join("_")}.${ext}`, bytes });
  }
  const names = dedupeEntryNames(entries.map((e) => e.name));
  const input: Record<string, [Uint8Array, { mtime: Date; level?: 0 | 6 }]> = {};
  entries.forEach((e, i) => { input[names[i]] = [e.bytes, { mtime: FIXED_MTIME, level: e.name.endsWith(".pdf") ? 0 : 6 }]; });
  input[`Prehled_${base}.csv`] = [strToU8(csv), { mtime: FIXED_MTIME, level: 6 }];
  if (missing.length) input["CHYBI.txt"] = [strToU8(["Dodací listy bez souboru v tomto exportu:", "", ...missing, ""].join("\r\n")), { mtime: FIXED_MTIME, level: 6 }];
  await audit({ included: entries.length, missing: missing.length });
  return deliver({ db, user: guard.user }, zipSync(input), { contentType: "application/zip", filename: `${base}.zip` });
}
