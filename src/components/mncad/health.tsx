"use client";

import { Card } from "@/components/ui/card";
import { dayText, moneyText, type Health, type LogRow } from "@/lib/mncad/types";

const Tile = ({ n, label }: { n: number | string; label: string }) => (
  <Card className="p-4">
    <p className="text-2xl font-semibold tabular-nums">{n}</p>
    <p className="text-sm text-muted-foreground">{label}</p>
  </Card>
);

/** Provoz MNCADu: hlášení chyb a výpočet. Počty bez obsahu modelů. */
export function HealthView({ health: h }: { health: Health | null }) {
  if (!h) return <p className="text-sm text-muted-foreground">Provozní údaje se nepodařilo načíst.</p>;
  const top = Math.max(1, ...(h.reports?.days ?? []).map((d) => d.n));
  return (
    <div className="space-y-4" data-mncad-health>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile n={h.reports?.open ?? "–"} label="nevyřešených hlášení chyb" />
        <Tile n={h.reports?.week ?? "–"} label="hlášení za 7 dní" />
        <Tile n={h.accounts} label="založených účtů" />
        <Tile n={h.in_firms} label="lidí ve firmách" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">Hlášení chyb po dnech</h2>
          {h.reports ? (
            <>
              <div className="flex h-28 items-end gap-1">
                {h.reports.days.map((d) => (
                  <div key={d.day} title={`${dayText(d.day)}: ${d.n}`} className="flex h-full flex-1 flex-col items-center justify-end">
                    <span className="text-xs tabular-nums text-muted-foreground">{d.n || ""}</span>
                    <div className="w-full rounded-t bg-foreground/60" style={{ height: `${(70 * d.n) / top}%`, minHeight: 2 }} />
                  </div>
                ))}
              </div>
              <p className="flex justify-between text-xs text-muted-foreground">
                <span>{dayText(h.reports.days[0]?.day)}</span>
                <span>{dayText(h.reports.days.at(-1)?.day)}</span>
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Tabulka hlášení v databázi MNCADu není.</p>
          )}
        </Card>
        <Card className="space-y-3 p-5">
          <h2 className="font-semibold">Výpočet na serveru</h2>
          {h.compute.length ? (
            <ul className="divide-y text-sm">
              {h.compute.map((c) => (
                <li key={c.month} className="flex justify-between py-1.5"><span>{+c.month.slice(5, 7)}/{c.month.slice(0, 4)}</span><span className="tabular-nums">{c.minutes.toLocaleString("cs-CZ")} minut</span></li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Výpočetní server zatím neběží. Zatížení (lidé současně, fronta, procesor, paměť) se tu ukáže po jeho spuštění.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

const WHAT: Record<string, string> = {
  enable: "hlavní vypínač", "firm.create": "nová firma", licence: "licence", key: "vydaný klíč", "key.revoke": "zrušený klíč", trial: "zkušební doba",
  account: "číslo účtu", "plan.price": "cena tarifu", block: "zablokování", unblock: "odblokování", request: "výzva k platbě", "request.void": "zrušená výzva",
  paid: "zaplaceno", assign: "ruční přiřazení platby", unassign: "vrácené přiřazení platby", "member.join": "připojení k firmě", "member.leave": "odchod z firmy", "member.admin": "změna člověka", "account.delete": "zrušený účet",
};
function detail(l: LogRow): string {
  const d = l.data;
  if (l.what === "enable") return d.on ? "zapnuto" : "vypnuto";
  if (l.what === "account") return "";
  if (l.what === "plan.price") return `${String(d.plan)}: ${typeof d.month_price === "number" ? moneyText(d.month_price) : "bez ceny"}`;
  return [
    d.plan && `tarif ${String(d.plan)}`, d.months && `měsíců ${String(d.months)}`, d.symbol && `symbol ${String(d.symbol)}`, d.days && `dní ${String(d.days)}`,
    d.seats && `lidí ${String(d.seats)}`, d.until && (d.until === "infinity" ? "bez konce" : `do ${dayText(String(d.until))}`), d.on && dayText(String(d.on)), typeof d.amount === "number" && moneyText(d.amount), d.reason && String(d.reason),
  ].filter(Boolean).join(", ");
}

export function LogView({ log }: { log: LogRow[] }) {
  if (!log.length) return <p className="text-sm text-muted-foreground">Zatím se nic nezměnilo.</p>;
  return (
    <Card data-mncad-log>
      <ul className="divide-y text-sm">
        {log.map((l) => (
          <li key={l.id} className="grid gap-x-4 px-4 py-2 sm:grid-cols-[10rem_1fr_1fr]">
            <span className="tabular-nums text-muted-foreground">{new Date(l.at).toLocaleString("cs-CZ", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Prague" })}</span>
            <span>{WHAT[l.what] ?? l.what}{l.firm && ` · ${l.firm}`}<span className="block text-xs text-muted-foreground">{detail(l)}</span></span>
            <span className="break-all text-muted-foreground">{l.email ?? (l.who && !/^[0-9a-f-]{36}$/.test(l.who) ? l.who : l.who ? "zrušený účet" : "databáze")}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
