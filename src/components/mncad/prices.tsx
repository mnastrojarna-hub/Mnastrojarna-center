"use client";

import * as React from "react";
import { mncadAccount, mncadPrice } from "@/app/actions/mncad";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { accountText, toIban } from "@/lib/mncad/iban";
import { num, UNLIMITED } from "@/lib/mncad/types";
import type { Ctx } from "./mncad-admin";

const limit = (n: number | null, one: string) => (n === null ? `${one} bez omezení` : `${one} ${n.toLocaleString("cs-CZ")}`);

export function Prices({ data, busy, run }: Ctx) {
  const now = data.account ? accountText(data.account) : "";
  const [acc, setAcc] = React.useState(now);
  const [price, setPrice] = React.useState<Record<string, string>>({});
  const iban = toIban(acc);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Číslo účtu pro platby</h2>
        <p className="text-sm text-muted-foreground">Uvidí ho jen kontakt pro platby ve firmě, která má nezaplacenou výzvu.</p>
        <div className="flex gap-2">
          <Input value={acc} onChange={(e) => setAcc(e.target.value)} placeholder="000000-0000000000/0000" aria-label="Číslo účtu pro platby" data-f="account" />
          <Button disabled={busy || !iban || iban === data.account} onClick={() => void run(() => mncadAccount(iban!))}>Uložit</Button>
        </div>
        {acc.trim() && !iban && <p className="text-sm text-destructive" role="alert">Číslo účtu nesedí. Zapisuje se i s kódem banky za lomítkem.</p>}
      </Card>
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Ceny tarifů za měsíc bez DPH</h2>
        <p className="text-sm text-muted-foreground">Změna platí pro nové výzvy, vystavené se nemění.</p>
        {data.plans.filter((p) => p.code !== "zdarma" && p.code !== UNLIMITED).map((p) => {
          const was = p.month_price === null ? "" : String(p.month_price / 100).replace(".", ",");
          const text = price[p.code] ?? was;
          const v = num(text, 0, 10_000_000, 2);
          return (
            <div key={p.code} className="flex flex-wrap items-center gap-2" data-mncad-price={p.code}>
              <span className="min-w-[9rem] flex-1 text-sm">
                {p.name}
                <span className="block text-xs text-muted-foreground">{limit(p.members, "lidí")}, {limit(p.compute_minutes, "minut výpočtu")}</span>
              </span>
              <Input className="w-28 text-right" inputMode="decimal" value={text} onChange={(e) => setPrice({ ...price, [p.code]: e.target.value })} aria-label={`Cena tarifu ${p.name} v Kč`} />
              <span className="text-sm">Kč</span>
              <Button disabled={busy || text === was || (v === null && text.trim() !== "")} onClick={() => void run(() => mncadPrice(p.code, v === null ? null : Math.round(v * 100)))}>Uložit</Button>
            </div>
          );
        })}
      </Card>
    </div>
  );
}
