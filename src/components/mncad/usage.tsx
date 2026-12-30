"use client";

import { Card } from "@/components/ui/card";
import type { Usage, UsageCount } from "@/lib/mncad/types";

const ZERO: UsageCount = { lide: 0, agenti: 0, navstevy: 0 };
const DAY = 86_400_000;
/** poslední skončené období před tím nynějším */
const before = (m: Record<string, UsageCount>, now: string) => m[Object.keys(m).filter((k) => k < now).sort().at(-1) ?? ""] ?? ZERO;

/** Kdo MCAD opravdu používá: nakreslil, převedl nebo exportoval. Pouhé otevření webu je jen doplněk. */
export function UsageView({ usage: u }: { usage: Usage | { error: string } }) {
  if ("error" in u) return <p className="text-sm text-muted-foreground" data-mcad-usage="chyba">{u.error}</p>;
  const today = Date.parse(`${u.dnes.d}T00:00:00Z`);
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(today - (29 - i) * DAY);
    return { id: d.toISOString().slice(0, 10), label: `${d.getUTCDate()}. ${d.getUTCMonth() + 1}.` };
  }).map((d) => ({ ...d, v: u.d[d.id] ?? ZERO }));
  const top = Math.max(4, ...days.map((d) => d.v.lide + d.v.agenti));
  const cards = [
    { title: "Dnes", now: u.d[u.dnes.d] ?? ZERO, prev: days[28].v, note: "včera" },
    { title: "Tento týden", now: u.t[u.dnes.t] ?? ZERO, prev: before(u.t, u.dnes.t), note: "předtím" },
    { title: "Tento měsíc", now: u.m[u.dnes.m] ?? ZERO, prev: before(u.m, u.dnes.m), note: "předtím" },
  ];
  return (
    <div className="space-y-4" data-mcad-usage="ok">
      <p className="text-sm text-muted-foreground">
        Kdo v MCADu opravdu něco udělal: nakreslil, převedl nebo exportoval.{u.od && ` Počítá se od ${u.od.split("-").reverse().map(Number).join(". ")}.`}
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <Card key={c.title} className="space-y-3 p-5">
            <h2 className="font-semibold">{c.title}</h2>
            <div className="flex gap-8">
              {([["lidé", "lide"], ["agenti", "agenti"]] as const).map(([label, k]) => (
                <div key={k}>
                  <p className="text-3xl font-semibold tabular-nums">{c.now[k]}</p>
                  <p className="text-sm text-muted-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground">{c.note} {c.prev[k]}</p>
                </div>
              ))}
            </div>
            <p className="border-t pt-2 text-xs text-muted-foreground">Web jen otevřelo: {c.now.navstevy} ({c.note} {c.prev.navstevy})</p>
          </Card>
        ))}
      </div>
      <Card className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Posledních 30 dnů</h2>
          <p className="flex gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-primary" />lidé</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-foreground/40" />agenti</span>
          </p>
        </div>
        <div className="flex h-36 items-end gap-0.5 sm:gap-1" role="img" aria-label="Lidé a agenti po dnech">
          {days.map((d) => (
            <div key={d.id} title={`${d.label} lidé ${d.v.lide}, agenti ${d.v.agenti}, web otevřelo ${d.v.navstevy}`} className="flex h-full flex-1 flex-col items-center justify-end">
              <span className="text-[10px] tabular-nums text-muted-foreground">{d.v.lide + d.v.agenti || ""}</span>
              <div className="w-full rounded-t bg-foreground/40" style={{ height: `${(80 * d.v.agenti) / top}%` }} />
              <div className="w-full bg-primary" style={{ height: `${(80 * d.v.lide) / top}%`, minHeight: 2 }} />
            </div>
          ))}
        </div>
        <p className="flex justify-between text-xs text-muted-foreground"><span>{days[0].label}</span><span>{days[29].label}</span></p>
      </Card>
      <p className="text-xs text-muted-foreground">Počty jsou přibližné: lidé v jedné firmě se stejným prohlížečem se můžou sečíst do jednoho, člověk na mobilu i počítači se počítá dvakrát.</p>
    </div>
  );
}
