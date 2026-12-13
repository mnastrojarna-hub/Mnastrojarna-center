import type { Metadata } from "next";
import { requireFeature } from "@/lib/auth/session";
import { getRebatesData } from "@/lib/data/customer-rebates";
import { todayIso } from "@/lib/jobs/mapping";
import { parseQuarter, shiftQuarter } from "@/lib/customer-rebates/model";
import { CustomerRebatesView } from "@/components/customer-rebates/customer-rebates-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Slevy zákazníkům" };

type Search = Promise<Record<string, string | string[] | undefined>>;
const HISTORY = 8;

/**
 * Slevy zákazníkům (majitel 11. 12. 2026): čtvrtletní zpětná sleva vybraným zákazníkům z hodnoty vyfakturovaných
 * a zaplacených zakázek. ?q=2026-Q4 = čtvrtletí; pod ním historie posledních čtvrtletí.
 */
export default async function CustomerRebatesPage({ searchParams }: { searchParams: Search }) {
  await requireFeature("customer_rebates");
  const sp = await searchParams;
  const today = todayIso();
  const quarter = parseQuarter(typeof sp.q === "string" ? sp.q : null, today);
  // vybrané čtvrtletí + historie (HISTORY čtvrtletí končících vybraným)
  const quarters = Array.from({ length: HISTORY }, (_, i) => shiftQuarter(quarter, -i));
  const data = await getRebatesData(quarters);
  if (!data) return <p className="rounded-xl border p-4 text-sm text-muted-foreground">Slevy zákazníkům se nepodařilo načíst.</p>;
  return <CustomerRebatesView data={data} quarter={quarter} today={today} />;
}
