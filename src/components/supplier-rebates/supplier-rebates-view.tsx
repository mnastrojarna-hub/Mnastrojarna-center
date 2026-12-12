"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgePercent, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Lock, LockOpen, Pencil, Plus, Trash2, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { RebatesData } from "@/lib/data/supplier-rebates";
import {
  REBATE_BASE_LABEL, isFinishedQuarter, isFutureQuarter, quarterKey, quarterLabel, quarterOf, shiftQuarter, totalsOf,
  type Quarter, type RebateBase, type RebateLine, type SupplierRebate,
} from "@/lib/supplier-rebates/model";
import {
  closeRebateQuarter, deleteSupplierRebate, reopenRebateQuarter, saveSupplierRebate, setRebateViewers, settleRebateQuarter,
} from "@/app/actions/supplier-rebates";

const kc = (n: number) => `${n.toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Kč`;
const pct = (n: number) => `${n.toLocaleString("cs-CZ", { maximumFractionDigits: 3 })} %`;
const czDate = (iso: string | null | undefined) => {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return y && m && d ? `${d}. ${m}. ${y}` : iso;
};
const jobsWord = (n: number) => (n === 1 ? "zakázka" : n >= 2 && n <= 4 ? "zakázky" : "zakázek");
const SOURCE: Record<RebateLine["source"], string> = { faktury: "faktury dodavatele", objednavky: "objednávky", zakazka: "hodnota zakázky" };
const selectCls = "h-9 w-full rounded-md border bg-background px-2 text-sm";

type Result = { ok: true } | { ok: false; error: string };

interface FormState { supplierId: string; percent: string; base: RebateBase; validFrom: string; active: boolean; note: string; existing: boolean }
const EMPTY: FormState = { supplierId: "", percent: "", base: "nakup", validFrom: "", active: true, note: "", existing: false };

export function SupplierRebatesView({ data, quarter, today }: { data: RebatesData; quarter: Quarter; today: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<FormState | null>(null);
  const [open, setOpen] = React.useState<Set<string>>(new Set());
  const [showViewers, setShowViewers] = React.useState(false);
  const [viewerIds, setViewerIds] = React.useState<Set<string>>(new Set((data.viewers ?? []).filter((v) => v.viewer).map((v) => v.id)));

  const current = data.periods[0]?.items ?? [];
  const shown = current.filter((i) => i.jobsCount > 0 || i.closed);
  const idle = current.filter((i) => i.jobsCount === 0 && !i.closed);
  const totals = totalsOf(shown);
  const finished = isFinishedQuarter(quarter, today);
  const canClose = finished && shown.some((i) => !i.closed);
  const key = quarterKey(quarter);
  const href = (q: Quarter) => `/supplier-rebates?q=${quarterKey(q)}`;
  const withoutRebate = data.suppliers.filter((s) => !data.settings.some((x) => x.supplierId === s.id));

  const run = (fn: () => Promise<Result>, after?: () => void) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) { setError(res.error); return; }
      after?.();
      router.refresh();
    });
  };
  const toggle = (id: string) => setOpen((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const percent = Number(form.percent.replace(",", ".").replace(/\s/g, ""));
    if (!form.supplierId) { setError("Vyber dodavatele."); return; }
    if (!form.percent.trim() || !Number.isFinite(percent)) { setError("Zadej slevu v procentech."); return; }
    run(() => saveSupplierRebate({ supplierId: form.supplierId, percent, base: form.base, validFrom: form.validFrom || null, active: form.active, note: form.note || null }), () => setForm(null));
  };

  return (
    <div className="space-y-4" data-testid="supplier-rebates-page">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><BadgePercent className="h-5 w-5 text-emerald-600" /> Slevy dodavatelů</h1>
        <div className="ml-auto flex flex-wrap items-center gap-1 text-sm">
          <Link href={href(shiftQuarter(quarter, -1))} className="rounded-md border p-1.5 hover:bg-accent" aria-label="Předchozí čtvrtletí"><ChevronLeft className="h-4 w-4" /></Link>
          <span className="min-w-[9.5rem] text-center font-medium" data-testid="rebates-quarter">{quarterLabel(quarter)}</span>
          <Link href={href(shiftQuarter(quarter, 1))} className="rounded-md border p-1.5 hover:bg-accent" aria-label="Další čtvrtletí"><ChevronRight className="h-4 w-4" /></Link>
          <Link href={href(quarterOf(today))} className="rounded-md border px-2 py-1 text-xs hover:bg-accent">Aktuální</Link>
          <Link href={href(shiftQuarter(quarterOf(today), -1))} className="rounded-md border px-2 py-1 text-xs hover:bg-accent">Minulé</Link>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Zpětná sleva bez DPH z částky bez DPH. Počítají se zakázky, které jsou vyfakturované a zaplacené — do čtvrtletí patří podle dne zaplacení.
        {isFutureQuarter(quarter, today) ? " Toto čtvrtletí ještě nezačalo." : finished ? "" : " Čtvrtletí ještě běží — čísla jsou průběžná."}
      </p>

      {error && <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300" role="alert">{error}</p>}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4" data-testid="rebates-totals">
        <Card className="p-3"><div className="text-xs text-muted-foreground">Sleva celkem bez DPH</div><div className="text-lg font-semibold tabular-nums text-emerald-600" data-testid="rebates-total">{kc(totals.rebateAmount)}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">Základ bez DPH</div><div className="text-lg font-semibold tabular-nums">{kc(totals.baseAmount)}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">Dodavatelů / zakázek</div><div className="text-lg font-semibold tabular-nums">{totals.suppliers} / {totals.jobs}</div></Card>
        <Card className="p-3"><div className="text-xs text-muted-foreground">Zbývá vyúčtovat</div><div className="text-lg font-semibold tabular-nums">{kc(totals.open)}</div></Card>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <a href={`/api/supplier-rebates/export?q=${key}`} className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 hover:bg-accent" data-testid="rebates-export-quarter"><Download className="h-4 w-4" /> Přehled čtvrtletí (CSV)</a>
        <a href={`/api/supplier-rebates/export?rok=${quarter.year}`} className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 hover:bg-accent"><Download className="h-4 w-4" /> Celý rok {quarter.year} (CSV)</a>
        {canClose && (
          <Button size="sm" variant="outline" disabled={pending} data-testid="rebates-close-all"
            onClick={() => { if (window.confirm(`Uzavřít ${quarterLabel(quarter)}? Částky se zmrazí a přestanou se přepočítávat.`)) run(() => closeRebateQuarter(quarter)); }}>
            <Lock className="mr-1.5 h-4 w-4" /> Uzavřít čtvrtletí
          </Button>
        )}
      </div>

      {shown.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground" data-testid="rebates-empty">
          {data.settings.length === 0 ? "Zatím nemá slevu nastavenou žádný dodavatel — přidej ji níže." : "V tomto čtvrtletí není u dodavatelů se slevou žádná vyfakturovaná a zaplacená zakázka."}
        </Card>
      ) : (
        <div className="space-y-2">
          {shown.map((it) => (
            <RebateCard key={it.supplierId} it={it} quarter={quarter} today={today} expanded={open.has(it.supplierId)} pending={pending} finished={finished}
              onToggle={() => toggle(it.supplierId)} run={run} />
          ))}
        </div>
      )}
      {idle.length > 0 && (
        <p className="text-xs text-muted-foreground">Bez zakázky v tomto čtvrtletí: {idle.map((i) => `${i.supplierName} (${pct(i.percent)})`).join(", ")}.</p>
      )}

      <Card className="p-3" data-testid="rebates-settings">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold">Nastavení slev</h2>
          <span className="text-xs text-muted-foreground">Slevu má jen dodavatel uvedený zde.</span>
          <Button size="sm" className="ml-auto" onClick={() => { setError(null); setForm({ ...EMPTY, supplierId: withoutRebate[0]?.id ?? "" }); }} data-testid="rebates-add"><Plus className="mr-1 h-4 w-4" /> Přidat slevu</Button>
        </div>
        {form && (
          <form onSubmit={submit} className="mb-3 grid gap-2 rounded-lg border bg-muted/30 p-3 md:grid-cols-6" data-testid="rebates-form">
            <label className="text-xs md:col-span-2">Dodavatel
              {form.existing ? (
                <div className="mt-1 flex h-9 items-center rounded-md border bg-muted px-2 text-sm">{data.settings.find((s) => s.supplierId === form.supplierId)?.supplierName}</div>
              ) : (
                <select className={cn(selectCls, "mt-1")} value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} data-testid="rebates-form-supplier">
                  {withoutRebate.length === 0 && <option value="">— všichni dodavatelé už slevu mají —</option>}
                  {withoutRebate.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
            </label>
            <label className="text-xs">Sleva %
              <Input className="mt-1" inputMode="decimal" value={form.percent} onChange={(e) => setForm({ ...form, percent: e.target.value })} placeholder="např. 2" data-testid="rebates-form-percent" />
            </label>
            <label className="text-xs">Počítat
              <select className={cn(selectCls, "mt-1")} value={form.base} onChange={(e) => setForm({ ...form, base: e.target.value === "zakazka" ? "zakazka" : "nakup" })}>
                <option value="nakup">{REBATE_BASE_LABEL.nakup}</option>
                <option value="zakazka">{REBATE_BASE_LABEL.zakazka}</option>
              </select>
            </label>
            <label className="text-xs">Platí od (nepovinné)
              <Input className="mt-1" type="date" value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} />
            </label>
            <label className="flex items-end gap-2 pb-2 text-xs">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Aktivní
            </label>
            <label className="text-xs md:col-span-4">Poznámka
              <Input className="mt-1" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="např. dohoda z 1. 12. 2026" />
            </label>
            <div className="flex items-end gap-2 md:col-span-2">
              <Button type="submit" size="sm" disabled={pending} data-testid="rebates-form-save">Uložit</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setForm(null)}>Zrušit</Button>
            </div>
          </form>
        )}
        {data.settings.length === 0 ? (
          <p className="text-sm text-muted-foreground">Žádná sleva není nastavená.</p>
        ) : (
          <ul className="divide-y text-sm">
            {data.settings.map((s) => (
              <li key={s.supplierId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5" data-testid="rebates-setting-row">
                <span className={cn("font-medium", !s.active && "text-muted-foreground line-through")}>{s.supplierName}</span>
                <span className="tabular-nums text-emerald-600">{pct(s.percent)}</span>
                <span className="text-xs text-muted-foreground">{REBATE_BASE_LABEL[s.base]}{s.validFrom ? ` · od ${czDate(s.validFrom)}` : ""}{!s.active ? " · vypnuto" : ""}{s.note ? ` · ${s.note}` : ""}</span>
                <span className="ml-auto flex gap-1">
                  <button type="button" className="rounded-md border p-1.5 hover:bg-accent" aria-label={`Upravit slevu ${s.supplierName}`}
                    onClick={() => { setError(null); setForm({ supplierId: s.supplierId, percent: String(s.percent).replace(".", ","), base: s.base, validFrom: s.validFrom ?? "", active: s.active, note: s.note ?? "", existing: true }); }}><Pencil className="h-3.5 w-3.5" /></button>
                  <button type="button" className="rounded-md border p-1.5 text-red-600 hover:bg-accent" aria-label={`Zrušit slevu ${s.supplierName}`} disabled={pending}
                    onClick={() => { if (window.confirm(`Zrušit slevu dodavatele ${s.supplierName}? Uzavřená čtvrtletí zůstanou v historii.`)) run(() => deleteSupplierRebate(s.supplierId)); }}><Trash2 className="h-3.5 w-3.5" /></button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="overflow-hidden" data-testid="rebates-history">
        <div className="border-b bg-muted/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Historie čtvrtletí</div>
        <ul className="divide-y text-sm">
          {data.periods.map((p) => {
            const items = p.items.filter((i) => i.jobsCount > 0 || i.closed);
            const t = totalsOf(items);
            const state = items.length === 0 ? "—" : items.every((i) => i.settledAt) ? "vyúčtováno" : items.every((i) => i.closed) ? "uzavřeno" : items.some((i) => i.closed) ? "částečně uzavřeno" : "průběžně";
            return (
              <li key={quarterKey(p.quarter)}>
                <Link href={href(p.quarter)} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2 hover:bg-accent md:grid-cols-[11rem_minmax(0,1fr)_9rem_9rem_9rem]", quarterKey(p.quarter) === key && "bg-accent/60")}>
                  <span className="font-medium">{quarterLabel(p.quarter)}</span>
                  <span className="hidden text-xs text-muted-foreground md:block">{t.suppliers} dodavatelů · {t.jobs} {jobsWord(t.jobs)}</span>
                  <span className="hidden text-right tabular-nums text-muted-foreground md:block">{kc(t.baseAmount)}</span>
                  <span className="text-right font-medium tabular-nums">{kc(t.rebateAmount)}</span>
                  <span className="hidden text-right text-xs text-muted-foreground md:block">{state}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="border-t px-3 py-2 text-xs">
          <Link href={href(shiftQuarter(quarter, -data.periods.length))} className="text-muted-foreground underline-offset-2 hover:underline">Starší čtvrtletí →</Link>
        </div>
      </Card>

      {data.isOwner && data.viewers && (
        <Card className="p-3" data-testid="rebates-viewers">
          <button type="button" className="flex w-full items-center gap-2 text-sm font-semibold" onClick={() => setShowViewers((v) => !v)}>
            <Users className="h-4 w-4" /> Kdo slevy vidí
            <span className="text-xs font-normal text-muted-foreground">ty vždy{data.viewers.filter((v) => v.viewer).map((v) => `, ${v.name}`).join("")}</span>
            <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform", showViewers && "rotate-180")} />
          </button>
          {showViewers && (
            <div className="mt-2 space-y-1.5 text-sm">
              <p className="text-xs text-muted-foreground">Nikdo jiný stránku nevidí ani v menu — ani uživatel s plným přístupem.</p>
              {data.viewers.map((v) => (
                <label key={v.id} className="flex items-center gap-2">
                  <input type="checkbox" checked={viewerIds.has(v.id)} onChange={(e) => setViewerIds((prev) => { const n = new Set(prev); if (e.target.checked) n.add(v.id); else n.delete(v.id); return n; })} />
                  {v.name} <span className="text-xs text-muted-foreground">{v.email}</span>
                </label>
              ))}
              <Button size="sm" disabled={pending} onClick={() => run(() => setRebateViewers([...viewerIds]))} data-testid="rebates-viewers-save">Uložit</Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function RebateCard({ it, quarter, today, expanded, pending, finished, onToggle, run }: {
  it: SupplierRebate; quarter: Quarter; today: string; expanded: boolean; pending: boolean; finished: boolean;
  onToggle: () => void; run: (fn: () => Promise<Result>) => void;
}) {
  const warnings = it.lines.filter((l) => l.warning).length;
  return (
    <Card className="overflow-hidden" data-testid="rebate-card">
      <button type="button" onClick={onToggle} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left hover:bg-accent/50" aria-expanded={expanded}>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />
        <span className="font-medium">{it.supplierName}</span>
        <span className="text-xs text-muted-foreground">{pct(it.percent)} {REBATE_BASE_LABEL[it.base]} · {it.jobsCount} {jobsWord(it.jobsCount)}</span>
        {it.settledAt ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">vyúčtováno {czDate(it.settledAt)}</span>
          : it.closed ? <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:bg-sky-950 dark:text-sky-300">uzavřeno</span>
          : <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">průběžně</span>}
        {warnings > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800 dark:bg-amber-950 dark:text-amber-300">{warnings}× ke kontrole</span>}
        <span className="ml-auto text-right">
          <span className="block text-base font-semibold tabular-nums text-emerald-600" data-testid="rebate-amount">{kc(it.rebateAmount)}</span>
          <span className="block text-[11px] tabular-nums text-muted-foreground">ze základu {kc(it.baseAmount)}</span>
        </span>
      </button>
      {expanded && (
        <div className="border-t">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="rebate-lines">
              <thead className="bg-muted/40 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr><th className="px-3 py-1.5">Zakázka</th><th className="px-3 py-1.5">Zákazník</th><th className="px-3 py-1.5">Faktura</th><th className="px-3 py-1.5">Zaplaceno</th><th className="px-3 py-1.5 text-right">Základ bez DPH</th><th className="px-3 py-1.5 text-right">Sleva</th></tr>
              </thead>
              <tbody className="divide-y">
                {it.lines.map((l) => (
                  <tr key={l.jobId}>
                    <td className="px-3 py-1.5"><Link href={`/orders/${l.jobId}`} className="font-medium text-primary underline-offset-2 hover:underline">{l.jobNumber}</Link>{l.jobTitle ? <span className="ml-2 text-xs text-muted-foreground">{l.jobTitle}</span> : null}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{l.customerName ?? ""}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{l.invoiceNumber ?? ""}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-muted-foreground">{czDate(l.paidOn)}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{kc(l.baseAmount)}<span className="block text-[11px] text-muted-foreground">{l.warning ? <span className="text-amber-600">{l.warning}</span> : SOURCE[l.source]}</span></td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right tabular-nums">{kc(l.rebate)}</td>
                  </tr>
                ))}
                {it.lines.length === 0 && <tr><td colSpan={6} className="px-3 py-3 text-center text-muted-foreground">Bez zakázek.</td></tr>}
              </tbody>
              <tfoot className="border-t bg-muted/30 font-medium">
                <tr><td colSpan={4} className="px-3 py-1.5">Celkem ({it.jobsCount} {jobsWord(it.jobsCount)})</td><td className="px-3 py-1.5 text-right tabular-nums">{kc(it.baseAmount)}</td><td className="px-3 py-1.5 text-right tabular-nums text-emerald-600">{kc(it.rebateAmount)}</td></tr>
              </tfoot>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t px-3 py-2 text-sm">
            <a href={`/api/supplier-rebates/export?q=${quarterKey(quarter)}&dodavatel=${it.supplierId}`} className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs hover:bg-accent"><Download className="h-3.5 w-3.5" /> CSV dodavatele</a>
            {!it.closed && finished && (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => closeRebateQuarter(quarter, it.supplierId))}><Lock className="mr-1 h-3.5 w-3.5" /> Uzavřít</Button>
            )}
            {!it.closed && !finished && <span className="text-xs text-muted-foreground">Uzavřít a vyúčtovat půjde po konci čtvrtletí.</span>}
            {it.closed && !it.settledAt && (
              <>
                <Button size="sm" disabled={pending} data-testid="rebate-settle" onClick={() => {
                  const note = window.prompt("Vyúčtováno dnes. Poznámka (např. číslo dobropisu) — nepovinné:", "");
                  if (note !== null) run(() => settleRebateQuarter(quarter, it.supplierId, today, note));
                }}><Check className="mr-1 h-3.5 w-3.5" /> Označit jako vyúčtované</Button>
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => { if (window.confirm("Otevřít čtvrtletí znovu? Částka se začne zase přepočítávat.")) run(() => reopenRebateQuarter(quarter, it.supplierId)); }}><LockOpen className="mr-1 h-3.5 w-3.5" /> Otevřít znovu</Button>
              </>
            )}
            {it.settledAt && (
              <>
                <span className="text-xs text-muted-foreground">Vyúčtováno {czDate(it.settledAt)}{it.settledNote ? ` · ${it.settledNote}` : ""}</span>
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => settleRebateQuarter(quarter, it.supplierId, null))}>Zrušit vyúčtování</Button>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
