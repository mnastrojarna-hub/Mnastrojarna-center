"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, MonitorCog, TriangleAlert } from "lucide-react";
import { mncadEnable } from "@/app/actions/mncad";
import { ConfirmDialog, ErrorBox } from "@/components/jobs/detail/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UNLIMITED, type Health, type Overview, type Result, type Usage } from "@/lib/mncad/types";
import { Firms } from "./firms";
import { HealthView, LogView } from "./health";
import { UsageView } from "./usage";
import { Payments } from "./payments";
import { Prices } from "./prices";

/** otázka před zásahem; `reason` = popisek povinného textu */
export type Ask = { title: string; body: React.ReactNode; ok: string; danger?: boolean; reason?: string; run: (reason: string) => Promise<Result<unknown>> };
export interface Ctx {
  data: Overview;
  busy: boolean;
  /** zásah do databáze; po úspěchu se stránka načte znovu */
  run: <T>(p: () => Promise<Result<T>>) => Promise<T | undefined>;
  ask: (a: Ask) => void;
}

export function MncadAdmin({ data, health, usage }: { data: Overview; health: Health | null; usage: Usage | { error: string } }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [ask, setAsk] = React.useState<Ask | null>(null);
  const [reason, setReason] = React.useState("");
  const run: Ctx["run"] = async (p) => {
    setBusy(true);
    setError(null);
    try {
      const r = await p();
      if (r.ok) {
        router.refresh();
        return r.data;
      }
      setError(r.error);
    } catch {
      setError("Spojení se nepovedlo — zkus to znovu.");
    } finally {
      setBusy(false);
    }
  };
  const ctx: Ctx = {
    data, busy, run,
    ask: (a) => {
      setReason("");
      setError(null);
      setAsk(a);
    },
  };
  return (
    <div className="space-y-4" data-mncad>
      <MainSwitch {...ctx} />
      <ErrorBox error={error} />
      <Tabs defaultValue="firms">
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="firms">Firmy</TabsTrigger>
            <TabsTrigger value="payments">Platby{data.unmatched.length > 0 && ` (${data.unmatched.length})`}</TabsTrigger>
            <TabsTrigger value="prices">Ceny</TabsTrigger>
            <TabsTrigger value="usage">Kdo používá</TabsTrigger>
            <TabsTrigger value="health">Provoz</TabsTrigger>
            <TabsTrigger value="log">Záznam</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="firms"><Firms {...ctx} /></TabsContent>
        <TabsContent value="payments"><Payments {...ctx} /></TabsContent>
        <TabsContent value="prices"><Prices {...ctx} /></TabsContent>
        <TabsContent value="usage"><UsageView usage={usage} /></TabsContent>
        <TabsContent value="health"><HealthView health={health} /></TabsContent>
        <TabsContent value="log"><LogView log={data.log} /></TabsContent>
      </Tabs>
      {ask && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setAsk(null)}
          icon={ask.danger ? TriangleAlert : MonitorCog}
          tone={ask.danger ? "bg-destructive/10 text-destructive" : "bg-muted text-foreground"}
          title={ask.title}
          confirmLabel={ask.ok}
          confirmVariant={ask.danger ? "destructive" : "default"}
          onConfirm={async () => {
            if (ask.reason && !reason.trim()) return "Napiš důvod.";
            const r = await ask.run(reason.trim());
            if (r.ok) router.refresh();
            return r.ok ? null : r.error;
          }}
        >
          {ask.body}
          {ask.reason && <Input value={reason} onChange={(e) => setReason(e.target.value)} aria-label={ask.reason} placeholder={ask.reason} className="mt-3 text-foreground" />}
        </ConfirmDialog>
      )}
    </div>
  );
}

function MainSwitch({ data, ask }: Ctx) {
  const on = data.enabled;
  const missing = [
    !data.account && "číslo účtu pro platby",
    !data.plans.some((p) => p.month_price && p.code !== UNLIMITED) && "cena aspoň jednoho tarifu",
  ].filter(Boolean).join(" a ");
  return (
    <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center" data-mncad-switch={on ? "on" : "off"}>
      <div className="flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Placená verze MCADu</h2>
          <Badge variant={on ? "success" : "muted"}>{on ? "Zapnuto" : "Vypnuto"}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {on ? "Firmy se přihlašují a licence platí. Program zdarma běží dál bez přihlášení." : "MCAD funguje jako dosud: nikdo se nepřihlašuje a o licencích nikde není zmínka. Firmy, klíče a ceny si tu můžeš v klidu připravit."}
        </p>
      </div>
      <Button
        variant={on ? "outline" : "default"}
        onClick={() =>
          ask(
            on
              ? {
                  title: "Vypnout placenou verzi?", ok: "Vypnout", danger: true, run: () => mncadEnable(false),
                  body: "Do minuty zmizí přihlášení i na otevřených stránkách a placený výpočet se zastaví všem, i firmám, které mají zaplaceno. Práce ani údaje se neztratí.",
                }
              : {
                  title: "Zapnout placenou verzi?", ok: "Zapnout", run: () => mncadEnable(true),
                  body: <>Do minuty se v MCADu objeví přihlášení. Rozdělanou práci to nikomu nepřeruší a co je zdarma, zůstává zdarma.{missing && <strong className="mt-2 block text-foreground">Ještě chybí: {missing}.</strong>}</>,
                },
          )
        }
      >
        {on ? "Vypnout…" : "Zapnout…"}
      </Button>
    </Card>
  );
}

/** Klíč databáze podruhé neukáže, proto zůstane na obrazovce, dokud ho člověk nezavře. */
export function NewKey({ firm, k, onClose }: { firm: string; k: string; onClose: () => void }) {
  const text = [
    `Přístup do programu MCAD pro firmu ${firm}`,
    "1. Otevřete https://www.mnastrojarna.cz/cad?ucet=1",
    `2. Založte si účet a zadejte firemní klíč: ${k}`,
    "Klíč zadáte jen jednou, potom se přihlašujete e-mailem a heslem. Neposílejte ho nikomu mimo firmu.",
  ].join("\n");
  return (
    <div className="space-y-3 rounded-lg border border-success/30 bg-success/10 p-4 text-sm" data-mncad-key={k}>
      <p className="flex items-center gap-2 font-semibold"><KeyRound className="h-4 w-4 shrink-0" /> Firemní klíč pro {firm}</p>
      <p className="select-all break-words rounded-md border bg-background px-3 py-2 text-center font-mono font-semibold">{k}</p>
      <p>Ulož si ho teď, znovu ho neukážeme. Každý z firmy ho zadá jednou při zakládání účtu.</p>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={text} label="Kopírovat klíč s návodem" />
        <Button size="sm" variant="outline" onClick={onClose}>Mám uloženo, zavřít</Button>
      </div>
    </div>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = React.useState<"" | "ok" | "bad">("");
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(text).then(() => setState("ok"), () => setState("bad"))}>
        {state === "ok" ? <Check /> : <Copy />} {state === "ok" ? "Zkopírováno" : label}
      </Button>
      {/* bez práva na schránku: text k označení rukou */}
      {state === "bad" && <pre className="w-full select-all whitespace-pre-wrap rounded-md border bg-background p-2 text-xs">{text}</pre>}
    </>
  );
}

export const selectCls = "h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
export const Field = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <label className="block space-y-1 text-sm">
    <span className="font-medium">{label}</span>
    {hint && <span className="ml-2 text-xs text-muted-foreground">{hint}</span>}
    {children}
  </label>
);
