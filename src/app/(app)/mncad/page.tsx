import { AlertCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { MncadAdmin } from "@/components/mncad/mncad-admin";
import { requireFeature } from "@/lib/auth/session";
import { mncadReady, mncadRpc } from "@/lib/mncad/server";
import { mcadUsage } from "@/lib/mncad/usage";
import type { Health, Overview } from "@/lib/mncad/types";

export const dynamic = "force-dynamic";

/** Licence, firmy, platby a hlavní vypínač MCADu — jen super admin. Data jsou v databázi MCADu, ne v CRM. */
export default async function MncadPage() {
  const me = await requireFeature("mncad");
  const who = me.email || me.id;
  const [data, health, usage] = await Promise.all([mncadRpc<Overview>(who, "cad_billing_admin_overview"), mncadRpc<Health>(who, "cad_billing_admin_health"), mcadUsage()]);
  return (
    <div className="space-y-6">
      <PageHeader title="MCAD" description="Licence firem, platby a hlavní vypínač placené verze." />
      {data.ok ? (
        <MncadAdmin data={data.data} health={health.ok ? health.data : null} usage={usage} />
      ) : (
        <div className="flex items-start gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm" data-mncad-error>
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div>
            <p>{data.error}</p>
            {!mncadReady() && <p className="mt-1 text-muted-foreground">Postup krok za krokem je v souboru supabase-cad/TARIFY-NASAZENI.md. Do té doby se na MCADu nic nemění.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
