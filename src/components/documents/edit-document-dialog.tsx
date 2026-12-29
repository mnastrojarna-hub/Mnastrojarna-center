"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadDocumentEdit, saveDocumentEdit } from "@/app/actions/document-edits";
import { EDIT_KIND_LABEL, type DocEditState } from "@/lib/documents/doc-edit";

/**
 * „Upravit doklad" — drobná oprava vystavené faktury, dobropisu nebo dodacího listu beze změny čísla
 * (číslo objednávky zákazníka, data, položky, poznámka). Uložení vystaví nové PDF téhož čísla jako další verzi.
 */

interface Line { description: string; quantity: string; unit: string; unitPrice: string; vatRate: number; rest: Record<string, unknown> }

const num = (v: string) => Number(v.replace(/\s/g, "").replace(",", "."));
const show = (n: number) => String(n).replace(".", ",");
const money = (n: number, cur: string) => `${n.toLocaleString("cs-CZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur === "CZK" ? "Kč" : cur}`;

export function EditDocumentDialog({ target, onClose, onDone }: {
  target: { invoiceId?: string; fileId?: string };
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [state, setState] = React.useState<DocEditState | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [issueDate, setIssueDate] = React.useState("");
  const [taxableDate, setTaxableDate] = React.useState("");
  const [dueDate, setDueDate] = React.useState("");
  const [po, setPo] = React.useState("");
  const [note, setNote] = React.useState("");
  const [lines, setLines] = React.useState<Line[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const { invoiceId, fileId } = target;

  React.useEffect(() => {
    let alive = true;
    void loadDocumentEdit({ invoiceId, fileId }).then((r) => {
      if (!alive) return;
      if (!r.ok || !r.state) { setLoadError(r.error ?? "Doklad se nepodařilo načíst."); return; }
      const s = r.state;
      setState(s);
      setIssueDate(s.issueDate);
      setTaxableDate(s.taxableDate ?? "");
      setDueDate(s.dueDate ?? "");
      setPo(s.customerOrderNumber);
      setNote(s.note);
      setLines(s.items.map(({ description, quantity, unit, unitPrice, vatRate, ...rest }) => ({
        description, quantity: show(quantity), unit, unitPrice: show(unitPrice), vatRate, rest,
      })));
    });
    return () => { alive = false; };
  }, [invoiceId, fileId]);

  const kind = state?.kind ?? "faktura";
  const label = EDIT_KIND_LABEL[kind];
  const priced = kind !== "dodaci_list";
  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const net = lines.reduce((n, l) => n + (num(l.quantity) || 0) * (num(l.unitPrice) || 0), 0);
  const gross = lines.reduce((n, l) => n + (num(l.quantity) || 0) * (num(l.unitPrice) || 0) * (1 + l.vatRate / 100), 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state) return;
    setBusy(true);
    setError(null);
    const r = await saveDocumentEdit({ invoiceId, fileId }, {
      issueDate, taxableDate, dueDate, customerOrderNumber: po, note,
      items: lines.map((l) => ({ ...l.rest, description: l.description, quantity: num(l.quantity), unit: l.unit, unitPrice: priced ? num(l.unitPrice) : 0, vatRate: l.vatRate })),
    });
    setBusy(false);
    if (!r.ok) { setError(r.error ?? "Úpravu se nepodařilo uložit."); return; }
    onDone(`${label.nom} ${r.number} upraven${kind === "faktura" ? "a" : ""} — číslo zůstává, nové PDF je verze ${r.version}.${r.sent ? " Doklad už odešel zákazníkovi — pošli mu opravenou verzi." : ""}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label="Upravit doklad" data-testid="doc-edit-dialog">
      <form onSubmit={submit} className="flex max-h-[92vh] w-full max-w-3xl flex-col gap-3 overflow-y-auto rounded-2xl border bg-background p-4 shadow-xl">
        <div>
          <h2 className="text-base font-semibold">Upravit {label.acc}{state ? ` ${state.number}` : ""}</h2>
          <p className="text-xs text-muted-foreground">
            Číslo dokladu se nemění. Po uložení vznikne nové PDF jako další verze, původní zůstane v archivu dokumentů zakázky{state?.jobNumber ? ` ${state.jobNumber}` : ""}.
            {kind === "dobropis" && state?.ofNumber ? ` Dobropis k faktuře ${state.ofNumber}.` : ""}
          </p>
        </div>
        {loadError && <p className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300" role="alert" data-testid="doc-edit-load-error">{loadError}</p>}
        {!state && !loadError && <p className="py-6 text-center text-sm text-muted-foreground">Načítám doklad…</p>}
        {state && (
          <>
            {state.sent && (
              <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
                Tento doklad už odešel zákazníkovi — po úpravě mu pošli opravenou verzi.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className="col-span-2 block text-xs sm:col-span-1">Číslo objednávky zákazníka
                <Input className="mt-1" value={po} onChange={(e) => setPo(e.target.value)} placeholder="bez čísla" data-testid="doc-edit-po" />
              </label>
              <label className="block text-xs">Datum vystavení
                <Input className="mt-1" type="date" required value={issueDate} onChange={(e) => setIssueDate(e.target.value)} data-testid="doc-edit-issue" />
              </label>
              {kind === "faktura" && (
                <>
                  <label className="block text-xs">Zdanitelné plnění
                    <Input className="mt-1" type="date" required value={taxableDate} onChange={(e) => setTaxableDate(e.target.value)} data-testid="doc-edit-taxable" />
                  </label>
                  <label className="block text-xs">Splatnost
                    <Input className="mt-1" type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} data-testid="doc-edit-due" />
                  </label>
                </>
              )}
            </div>
            <div className="space-y-2">
              <div className="text-xs font-medium text-muted-foreground">Položky{!priced ? " — množství je zapsaná dodávka, měnit jde název" : ""}</div>
              {lines.map((l, i) => (
                <div key={i} className="grid grid-cols-12 items-end gap-2 rounded-lg border p-2" data-testid="doc-edit-line">
                  <label className={priced ? "col-span-12 block text-xs sm:col-span-6" : "col-span-12 block text-xs sm:col-span-9"}>Název
                    <Input className="mt-1" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} data-testid="doc-edit-desc" />
                  </label>
                  <label className="col-span-4 block text-xs sm:col-span-2">Množství
                    <Input className="mt-1" inputMode="decimal" value={l.quantity} disabled={!priced} onChange={(e) => setLine(i, { quantity: e.target.value })} data-testid="doc-edit-qty" />
                  </label>
                  <label className="col-span-3 block text-xs sm:col-span-1">MJ
                    <Input className="mt-1" value={l.unit} disabled={!priced} onChange={(e) => setLine(i, { unit: e.target.value })} />
                  </label>
                  {priced && (
                    <>
                      <label className="col-span-4 block text-xs sm:col-span-2">Cena / MJ bez DPH
                        <Input className="mt-1" inputMode="decimal" value={l.unitPrice} onChange={(e) => setLine(i, { unitPrice: e.target.value })} data-testid="doc-edit-price" />
                      </label>
                      <div className="col-span-1 flex justify-end">
                        <Button type="button" variant="ghost" size="icon-sm" disabled={lines.length < 2} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label={`Odebrat položku ${i + 1}`}>
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ))}
              {priced && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button type="button" variant="outline" size="sm" data-testid="doc-edit-add"
                    onClick={() => setLines((ls) => [...ls, { description: "", quantity: "1", unit: "ks", unitPrice: "0", vatRate: ls[ls.length - 1]?.vatRate ?? 21, rest: {} }])}>
                    <Plus className="h-4 w-4" /> Přidat položku
                  </Button>
                  <div className="text-sm tabular-nums" data-testid="doc-edit-total">
                    Celkem <strong>{money(net, state.currency)}</strong> bez DPH · {money(gross, state.currency)} s DPH
                  </div>
                </div>
              )}
            </div>
            <label className="block text-xs">{kind === "dobropis" ? "Důvod (je na dobropisu)" : "Poznámka na dokladu"}
              <Input className="mt-1" value={note} onChange={(e) => setNote(e.target.value)} data-testid="doc-edit-note" />
            </label>
          </>
        )}
        {error && <p className="rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300" role="alert" data-testid="doc-edit-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Zrušit</Button>
          <Button type="submit" disabled={busy || !state} data-testid="doc-edit-submit">{busy ? "Ukládám…" : "Uložit a vystavit nové PDF"}</Button>
        </div>
      </form>
    </div>
  );
}
