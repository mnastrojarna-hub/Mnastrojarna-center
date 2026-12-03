import type { Metadata } from "next";
import { getAccess, requireFeature } from "@/lib/auth/session";
import { getSetting } from "@/lib/settings";
import { listSupplierInvoices, type InvoiceListView } from "@/lib/data/supplier-invoices";
import { InvoiceList, type ListView } from "@/components/supplier-invoices/invoice-list";
import { SupplierInvoiceTabs } from "@/components/supplier-invoices/invoice-tabs";
import { parseVisibility, VISIBILITY_SETTING_KEY } from "@/lib/supplier-invoices/access";
import { todayIso } from "@/lib/jobs/mapping";
import { parseListParams } from "@/lib/supplier-invoices/list-params";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Faktury dodavatelů" };

type Search = Promise<Record<string, string | string[] | undefined>>;

const VIEWS: InvoiceListView[] = ["vse", "ke_kontrole", "neprirazene", "nezaplacene", "po_splatnosti", "duplicity"];
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 120) : "");
const date = (v: string | string[] | undefined) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");


/** Faktury dodavatelů — zatím jen super admin (přepínač viditelnosti dole na stránce). */
export default async function SupplierInvoicesPage({ searchParams }: { searchParams: Search }) {
  await requireFeature("supplier_invoices");
  const sp = await searchParams;
  const today = todayIso();
  const parsed = parseListParams(sp, today);
  const { view, supplierId, jobId, q } = { ...parsed.filter, view: parsed.filter.view as ListView, supplierId: parsed.filter.supplierId ?? "", jobId: parsed.filter.jobId ?? "", q: parsed.filter.q ?? "" };
  const period = parsed.period;
  const range = { from: parsed.from, to: parsed.to };
  const data = await listSupplierInvoices(parsed.filter);
  const { can } = await getAccess();
  const visibility = can("supplier_invoices_paid") ? parseVisibility(await getSetting(VISIBILITY_SETTING_KEY)) : null;
  if (!data) {
    return <p className="rounded-xl border p-4 text-sm text-muted-foreground">Faktury se nepodařilo načíst.</p>;
  }
  const list = (
    <InvoiceList
      items={data.items}
      totals={data.totals}
      suppliers={data.suppliers}
      perms={data.perms}
      filter={{ view, supplierId, jobId, from: range.from, to: range.to, q, period }}
      visibility={visibility}
      today={today}
    />
  );
  // Platební plán vidí jen super admin (stejné právo jako zaplaceno / nezaplaceno)
  if (!data.perms.paid) return list;
  return (
    <div className="space-y-3">
      <SupplierInvoiceTabs active="faktury" />
      {list}
    </div>
  );
}
