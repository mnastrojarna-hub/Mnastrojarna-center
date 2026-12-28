"use client";
/** Platby z výpisu banky (vlna 28, TA28-05): náhled před odesláním a ruční přiřazení nespárovaných. */
import { useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import { rpc, type Payment } from "@/cad/w28tarify/api";
import { judge, readStatement, StatementError, type Move, type OpenRequest, type Statement } from "@/cad/w28tarify/bank";
import { dayText, moneyText } from "@/cad/w28tarify/state";
import { askConfirm } from "../ask-dialog";
import { Btn } from "../ui";
import type { AdminCtx } from "./admin";
import { Err, poleCls, useAct } from "./parts";

type Done = { matched: number; unmatched: number; known: number };

export function Payments(c: AdminCtx) {
  const open: OpenRequest[] = c.data.firms.flatMap((f) => f.to_pay.map((r) => ({ symbol: r.symbol, total: r.total, firm: f.name })));
  const file = useRef<HTMLInputElement>(null);
  const [st, setSt] = useState<(Statement & { name: string }) | null>(null);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [all, setAll] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const { err, setErr, act } = useAct();

  const read = async (f: File) => {
    setSt(null);
    setDone(null);
    setAll(false);
    setErr(null);
    try {
      const s = readStatement(new Uint8Array(await f.arrayBuffer()));
      setSt({ ...s, name: f.name });
      setPick(new Set(s.moves.filter((m) => judge(m, open).kind !== "other").map((m) => m.ref)));
    } catch (e) {
      setErr(e instanceof StatementError ? tr("V souboru jsem nenašel platby. Stáhněte si z banky výpis nebo pohyby jako CSV nebo GPC (ABO).") : tr("Soubor nejde přečíst."));
    }
  };
  const send = async () => {
    const rows = st!.moves.filter((m) => pick.has(m.ref));
    await act(async () => {
      setDone(await rpc<Done>("cad_billing_admin_payments", { p_rows: rows }));
      setSt(null);
    });
    await c.run("cad_billing_admin_overview", {});
  };
  const word = (m: Move) => {
    const v = judge(m, open);
    if (v.kind === "pays") return tr("zaplatí výzvu firmy {0}", v.request!.firm);
    if (v.kind === "amount") return tr("symbol patří firmě {0}, ale částka má být {1}", v.request!.firm, moneyText(v.request!.total));
    if (v.kind === "closed") return tr("výzva s tímto symbolem už není otevřená");
    if (v.kind === "guess") return tr("bez správného symbolu, částka sedí na firmu {0}", v.request!.firm);
    return tr("nejspíš k tarifům nepatří");
  };
  const shown = st ? st.moves.filter((m) => all || judge(m, open).kind !== "other") : [];
  const others = st ? st.moves.filter((m) => judge(m, open).kind === "other").length : 0;
  return (
    <>
      <section>
        <p>{tr("Stáhněte z banky pohyby na účtu (CSV nebo GPC) a vyberte soubor. Čte se jen ve vašem počítači; na server jdou jen platby, které níže zaškrtnete: číslo pohybu, den, částka a symbol. Jména ani čísla účtů plátců ne.")}</p>
        <div className="mt-2">
          <Btn primary onClick={() => file.current?.click()}>
            {tr("Vybrat výpis…")}
          </Btn>
          <input
            ref={file}
            type="file"
            accept=".csv,.txt,.gpc,.abo"
            className="hidden"
            data-billing-statement
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void read(f);
            }}
          />
        </div>
      </section>
      <Err>{err}</Err>
      {st && (
        <section data-billing-preview className="rounded-lg border border-[#d5dbe2] p-3">
          <p className="break-words">
            <strong>{st.name}</strong>: {tr("příchozích plateb {0}, odchozích a v cizí měně {1}", st.moves.length, st.skipped)}
            {st.bad > 0 && <span className="text-[#b42318]"> · {tr("nepřečtených řádků {0}, zkontrolujte je ve výpisu", st.bad)}</span>}
          </p>
          {!shown.length && <p className="mt-2">{tr("Žádná z plateb nevypadá jako platba tarifu.")}</p>}
          <ul className="mt-2 divide-y divide-[#e3e8ee]">
            {shown.map((m) => (
              <li key={m.ref}>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 py-1.5" data-billing-move={judge(m, open).kind}>
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 accent-[#E03930]"
                    checked={pick.has(m.ref)}
                    onChange={(e) => {
                      const n = new Set(pick);
                      if (e.target.checked) n.add(m.ref);
                      else n.delete(m.ref);
                      setPick(n);
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <strong className="tabular-nums">{moneyText(m.amount)}</strong> · {dayText(m.on)} · {m.symbol === null ? tr("bez symbolu") : tr("symbol {0}", m.symbol)}
                    <span className="block text-[12px] text-[#6b7785]">{word(m)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn primary disabled={c.busy || !pick.size} onClick={() => void send()}>
              {tr("Odeslat platby ({0})", pick.size)}
            </Btn>
            {others > 0 && <Btn onClick={() => setAll(!all)}>{all ? tr("Skrýt ostatní platby") : tr("Ukázat i ostatní platby ({0})", others)}</Btn>}
            <Btn onClick={() => setSt(null)}>{tr("Storno")}</Btn>
          </div>
        </section>
      )}
      {done && (
        <p role="status" data-billing-done className="rounded border border-[#b7dfc3] bg-[#effaf2] px-2.5 py-1.5 text-[#1e6b3a]">
          {tr("Hotovo. Spárováno {0}, k ručnímu přiřazení {1}, nahráno už dřív {2}.", done.matched, done.unmatched, done.known)}
        </p>
      )}
      <section data-billing-unmatched={c.data.unmatched.length}>
        <h3 className="font-semibold">{tr("Nespárované platby")}</h3>
        {!c.data.unmatched.length && <p>{tr("Žádná platba nečeká na přiřazení.")}</p>}
        <ul className="mt-1 space-y-2">
          {c.data.unmatched.map((y) => (
            <Unmatched key={y.ref} y={y} open={open} {...c} />
          ))}
        </ul>
      </section>
    </>
  );
}

function Unmatched({ y, open, ...c }: AdminCtx & { y: Payment; open: OpenRequest[] }) {
  const guess = judge(y, open).request?.symbol;
  const [to, setTo] = useState(guess ? String(guess) : "");
  const why = { symbol: tr("výzva s tímto symbolem není"), castka: tr("částka nesedí s výzvou"), zaplaceno: tr("výzva už byla zaplacená"), zruseno: tr("výzva byla zrušená") }[y.problem];
  const assign = async () => {
    const r = open.find((x) => String(x.symbol) === to);
    if (!r) return;
    if (r.total !== y.amount) {
      const body = `${tr("Přišlo {0}, výzva je na {1}.", moneyText(y.amount), moneyText(r.total))} ${y.amount < r.total ? tr("Chybí {0}.", moneyText(r.total - y.amount)) : tr("Přebývá {0}.", moneyText(y.amount - r.total))} ${tr("Výzva se i tak označí za celou zaplacenou a zpět to nejde.")}`;
      if (!(await askConfirm(tr("Částka nesedí. Přesto přiřadit?"), { body, ok: tr("Přesto přiřadit"), danger: true }))) return;
    }
    await c.run("cad_billing_admin_assign", { p_ref: y.ref, p_symbol: r.symbol });
  };
  const drop = async () => {
    if (await askConfirm(tr("Platba {0} k tarifům nepatří?", moneyText(y.amount)), { body: tr("Zmizí ze seznamu a příště se už nenabídne."), ok: tr("Nepatří sem") })) await c.run("cad_billing_admin_assign", { p_ref: y.ref, p_symbol: null });
  };
  return (
    <li data-billing-payment={y.amount} className="flex flex-wrap items-center gap-2 rounded-lg border border-[#f1d9a7] px-3 py-2">
      <p className="min-w-[13rem] flex-1">
        <strong className="tabular-nums">{moneyText(y.amount)}</strong> · {dayText(y.received_on)} · {y.symbol === null ? tr("bez symbolu") : tr("symbol {0}", y.symbol)}
        <span className="block text-[12px] text-[#6b7785]">{why}</span>
      </p>
      <select value={to} onChange={(e) => setTo(e.target.value)} aria-label={tr("Výzva, kterou platba zaplatila")} className={`${poleCls} sm:!w-64`}>
        <option value="">{open.length ? tr("Vyberte výzvu…") : tr("Žádná výzva není otevřená")}</option>
        {open.map((r) => (
          <option key={r.symbol} value={r.symbol}>
            {r.firm} · {moneyText(r.total)} · {r.symbol}
          </option>
        ))}
      </select>
      <Btn primary disabled={c.busy || !to} onClick={() => void assign()}>
        {tr("Přiřadit")}
      </Btn>
      <Btn disabled={c.busy} onClick={() => void drop()}>
        {tr("Nepatří sem")}
      </Btn>
    </li>
  );
}
