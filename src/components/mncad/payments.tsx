"use client";

import * as React from "react";
import { mncadAssign, mncadPayments, mncadUnassign } from "@/app/actions/mncad";
import { ErrorBox } from "@/components/jobs/detail/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { judge, readStatement, StatementError, type Move, type OpenRequest, type Statement } from "@/lib/mncad/bank";
import { dayText, moneyText, type Payment } from "@/lib/mncad/types";
import { cn } from "@/lib/utils";
import { selectCls, type Ctx } from "./mncad-admin";

/** Platby z výpisu banky: soubor se čte v prohlížeči, náhled před odesláním, nespárované se přiřadí ručně. */
export function Payments(c: Ctx) {
  const open: OpenRequest[] = c.data.firms.flatMap((f) => f.to_pay.map((r) => ({ symbol: r.symbol, total: r.total, firm: f.name })));
  const file = React.useRef<HTMLInputElement>(null);
  const [st, setSt] = React.useState<(Statement & { name: string }) | null>(null);
  const [pick, setPick] = React.useState<Set<string>>(new Set());
  const [all, setAll] = React.useState(false);
  const [done, setDone] = React.useState<{ matched: number; unmatched: number; known: number } | null>(null);
  const [bad, setBad] = React.useState<string | null>(null);

  const read = async (f: File) => {
    setSt(null);
    setDone(null);
    setAll(false);
    setBad(null);
    try {
      const s = readStatement(new Uint8Array(await f.arrayBuffer()));
      setSt({ ...s, name: f.name });
      setPick(new Set(s.moves.filter((m) => judge(m, open).kind !== "other").map((m) => m.ref)));
    } catch (e) {
      setBad(e instanceof StatementError ? "V souboru jsem nenašel platby. Stáhni z banky výpis nebo pohyby jako CSV nebo GPC (ABO)." : "Soubor nejde přečíst.");
    }
  };
  const send = async () => {
    const r = await c.run(() => mncadPayments(st!.moves.filter((m) => pick.has(m.ref))));
    if (!r) return;
    setDone(r);
    setSt(null);
  };
  const word = (m: Move) => {
    const v = judge(m, open);
    if (v.kind === "pays") return `zaplatí výzvu firmy ${v.request!.firm}`;
    if (v.kind === "amount") return `symbol patří firmě ${v.request!.firm}, ale částka má být ${moneyText(v.request!.total)}`;
    if (v.kind === "closed") return "výzva s tímto symbolem už není otevřená";
    if (v.kind === "guess") return `bez správného symbolu, částka sedí na firmu ${v.request!.firm}`;
    return "nejspíš k MNCADu nepatří";
  };
  const others = st ? st.moves.filter((m) => judge(m, open).kind === "other").length : 0;
  const shown = st ? st.moves.filter((m) => all || judge(m, open).kind !== "other") : [];
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-5">
        <h2 className="font-semibold">Výpis z banky</h2>
        <p className="text-sm text-muted-foreground">Vyber soubor s pohyby na účtu (CSV nebo GPC). Čte se jen ve tvém počítači; odejdou jen platby, které níže zaškrtneš: číslo pohybu, den, částka a symbol. Jména ani čísla účtů plátců ne.</p>
        <Button onClick={() => file.current?.click()}>Vybrat výpis…</Button>
        <input
          ref={file}
          type="file"
          accept=".csv,.txt,.gpc,.abo"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void read(f);
          }}
        />
        <ErrorBox error={bad} />
        {st && (
          <div className="space-y-2 rounded-md border p-3 text-sm" data-mncad-preview>
            <p className="break-words"><strong>{st.name}</strong>: příchozích plateb {st.moves.length}, odchozích a v cizí měně {st.skipped}{st.bad > 0 && <span className="text-destructive"> · nepřečtených řádků {st.bad}, zkontroluj je ve výpisu</span>}</p>
            {!shown.length && <p>Žádná z plateb nevypadá jako platba za MNCAD.</p>}
            <ul className="divide-y">
              {shown.map((m) => (
                <li key={m.ref}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5" data-mncad-move={judge(m, open).kind}>
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-current"
                      checked={pick.has(m.ref)}
                      onChange={(e) => {
                        const n = new Set(pick);
                        if (e.target.checked) n.add(m.ref);
                        else n.delete(m.ref);
                        setPick(n);
                      }}
                    />
                    <span className="min-w-0 flex-1"><strong className="tabular-nums">{moneyText(m.amount)}</strong> · {dayText(m.on)} · {m.symbol === null ? "bez symbolu" : `symbol ${m.symbol}`}<span className="block text-xs text-muted-foreground">{word(m)}</span></span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button disabled={c.busy || !pick.size} onClick={() => void send()}>Odeslat platby ({pick.size})</Button>
              {others > 0 && <Button variant="outline" onClick={() => setAll(!all)}>{all ? "Skrýt ostatní platby" : `Ukázat i ostatní platby (${others})`}</Button>}
              <Button variant="ghost" onClick={() => setSt(null)}>Zpět</Button>
            </div>
          </div>
        )}
        {done && <p role="status" className="rounded-md bg-success/10 px-3 py-2 text-sm text-success" data-mncad-done>Hotovo. Spárováno {done.matched}, k ručnímu přiřazení {done.unmatched}, nahráno už dřív {done.known}.</p>}
      </Card>
      <Card className="space-y-3 p-5" data-mncad-unmatched={c.data.unmatched.length}>
        <h2 className="font-semibold">Nespárované platby</h2>
        {c.data.unmatched.length ? c.data.unmatched.map((y) => <Unmatched key={y.ref} y={y} open={open} {...c} />) : <p className="text-sm text-muted-foreground">Žádná platba nečeká na přiřazení.</p>}
      </Card>
      {c.data.matched.length > 0 && (
        <Card className="space-y-3 p-5" data-mncad-matched={c.data.matched.length}>
          <h2 className="font-semibold">Přiřazené platby</h2>
          <ul className="divide-y text-sm">
            {c.data.matched.map((y) => (
              <li key={y.ref} className="flex min-h-11 flex-wrap items-center gap-2 py-1.5">
                <p className="min-w-[13rem] flex-1 break-words"><strong className="tabular-nums">{moneyText(y.amount)}</strong> · {dayText(y.received_on)} · {y.firm}<span className="block text-xs text-muted-foreground">výzva {y.symbol}</span></p>
                {y.last && (
                  <Button size="sm" variant="ghost" disabled={c.busy} onClick={() => c.ask({
                    title: `Vrátit přiřazení platby ${moneyText(y.amount)}?`, ok: "Vrátit", danger: true, run: () => mncadUnassign(y.ref),
                    body: `Firmě ${y.firm} se vrátí období, které měla před touto platbou, a výzva ${y.symbol} bude znovu nezaplacená. Platbu pak můžeš přiřadit jinam.`,
                  })}>Vrátit…</Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

const WHY: Record<Payment["problem"], string> = { symbol: "výzva s tímto symbolem není", castka: "částka nesedí s výzvou", zaplaceno: "výzva už byla zaplacená", zruseno: "výzva byla zrušená", vraceno: "přiřazení jsi vrátil" };

function Unmatched({ y, open, ...c }: Ctx & { y: Payment; open: OpenRequest[] }) {
  const guess = judge(y, open).request?.symbol;
  const [to, setTo] = React.useState(guess ? String(guess) : "");
  const assign = () => {
    const r = open.find((x) => String(x.symbol) === to)!;
    const save = () => mncadAssign(y.ref, r.symbol);
    if (r.total === y.amount) return void c.run(save);
    const diff = Math.abs(r.total - y.amount);
    c.ask({
      title: "Částka nesedí. Přesto přiřadit?", ok: "Přesto přiřadit", danger: true, run: save,
      body: `Přišlo ${moneyText(y.amount)}, výzva je na ${moneyText(r.total)}. ${y.amount < r.total ? "Chybí" : "Přebývá"} ${moneyText(diff)}. Výzva se i tak označí za celou zaplacenou.`,
    });
  };
  return (
    <div data-mncad-payment={y.amount} className="flex flex-wrap items-center gap-2 rounded-md border border-warning/40 px-3 py-2 text-sm">
      <p className="min-w-[13rem] flex-1"><strong className="tabular-nums">{moneyText(y.amount)}</strong> · {dayText(y.received_on)} · {y.symbol === null ? "bez symbolu" : `symbol ${y.symbol}`}<span className="block text-xs text-muted-foreground">{WHY[y.problem]}</span></p>
      <select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Výzva, kterou platba zaplatila" className={cn(selectCls, "sm:w-64")}>
        <option value="">{open.length ? "Vyber výzvu…" : "Žádná výzva není otevřená"}</option>
        {open.map((r) => <option key={r.symbol} value={r.symbol}>{r.firm} · {moneyText(r.total)} · {r.symbol}</option>)}
      </select>
      <Button size="sm" disabled={c.busy || !to} onClick={assign}>Přiřadit</Button>
      <Button size="sm" variant="ghost" disabled={c.busy} onClick={() => c.ask({ title: `Platba ${moneyText(y.amount)} k MNCADu nepatří?`, body: "Zmizí ze seznamu a příště se už nenabídne.", ok: "Nepatří sem", run: () => mncadAssign(y.ref, null) })}>Nepatří sem</Button>
    </div>
  );
}
