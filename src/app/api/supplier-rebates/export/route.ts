import { NextResponse } from "next/server";
import { strToU8 } from "fflate";
import { apiRequire } from "@/lib/auth/session";
import { todayIso } from "@/lib/jobs/mapping";
import { createOperatorClient } from "@/lib/supabase/server";
import { userActor } from "@/lib/supabase/actor-headers";
import { getRebatesData } from "@/lib/data/supplier-rebates";
import { parseQuarter, quarterKey, rebatesCsv, type Quarter } from "@/lib/supplier-rebates/model";
import { deliver } from "@/lib/issued-invoices/export";
import { logAudit } from "@/lib/audit";
import type { JobsDb } from "@/lib/jobs/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Slevy dodavatelů → přehled CSV: GET ?q=RRRR-Qn (čtvrtletí) nebo ?rok=RRRR (celý rok), volitelně &dodavatel=<id>. */
export async function GET(req: Request) {
  const guard = await apiRequire("supplier_rebates");
  if (guard instanceof NextResponse) return guard;
  const url = new URL(req.url);
  const yearRaw = url.searchParams.get("rok");
  const year = yearRaw && /^\d{4}$/.test(yearRaw) ? Number(yearRaw) : null;
  const quarters: Quarter[] = year ? [1, 2, 3, 4].map((quarter) => ({ year, quarter })) : [parseQuarter(url.searchParams.get("q"), todayIso())];
  const supplier = url.searchParams.get("dodavatel");
  const data = await getRebatesData(quarters);
  if (!data) return NextResponse.json({ error: "Slevy se nepodařilo načíst." }, { status: 500 });
  const periods = data.periods.map((p) => ({ quarter: p.quarter, items: p.items.filter((i) => (!supplier || i.supplierId === supplier) && (i.jobsCount > 0 || i.closed)) }));
  const label = year ? String(year) : quarterKey(quarters[0]);
  await logAudit({ action: "supplier_rebates_export", entity: "supplier_rebates", diff: { period: label, supplier, rows: periods.reduce((n, p) => n + p.items.length, 0) }, actor: userActor(guard.user) });
  const db = (await createOperatorClient({ actor: userActor(guard.user) })) as unknown as JobsDb;
  return deliver({ db, user: guard.user }, strToU8(rebatesCsv(periods)), { contentType: "text/csv; charset=utf-8", filename: `Slevy_dodavatelu_${label}.csv` });
}
