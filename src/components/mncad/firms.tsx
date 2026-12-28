"use client";
/** Správa tarifů pro majitele (vlna 28, TA28-04): kdo platí a kdo ne, firmy, výzvy, blokování, ceny a zapnutí. */
import { useCallback, useEffect, useState } from "react";
import { tr } from "@/cad/i18n";
import { loadMe, rpc, type BillingState, type Firm, type Member, type Overview, type PayRequest } from "@/cad/w28tarify/api";
import { accountText, toIban } from "@/cad/w28tarify/spayd";
import { dayText, moneyText, stateLabel, STATES } from "@/cad/w28tarify/state";
import { cn } from "@/lib/cn";
import { askConfirm, askNotice, askText } from "../ask-dialog";
import { CadIcon } from "../cad-icons";
import { Btn, Field, Modal, Segmented, Toggle } from "../ui";
import { NumField } from "../w25gui18/num-field";
import { Err, NewKey, poleCls, StateBadge, TONE, useAct } from "./parts";
import { Payments } from "./payments";

export type AdminCtx = { data: Overview; busy: boolean; /** zápis na server a nové načtení přehledu */ run: (fn: string, args: Record<string, unknown>, onResult?: (r: never) => void) => Promise<boolean> };
type View = "firms" | "payments" | "setup";

export function BillingAdmin({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [view, setView] = useState<View>("firms");
  const { busy, err, act } = useAct();
  const load = useCallback(async () => setData(await rpc<Overview>("cad_billing_admin_overview")), []);
  useEffect(() => void act(load), [act, load]);
  const run: AdminCtx["run"] = (fn, args, onResult) =>
    act(async () => {
      const r = await rpc<never>(fn, args);
      onResult?.(r);
      await load();
      void loadMe(); // štítek a pruh v aplikaci
    });
  const ctx = data && { data, busy, run };
  return (
    <Modal title={tr("Správa tarifů")} icon="configs" onClose={onClose} width="max-w-4xl" footer={<Btn onClick={onClose}>{tr("Zavřít")}</Btn>}>
      <div data-billing-admin className="space-y-3 text-[13px] leading-relaxed text-[#1f2933]">
        <Segmented
          value={view}
          options={[
            { v: "firms", l: tr("Firmy") },
            { v: "payments", l: data?.unmatched.length ? tr("Platby ({0})", data.unmatched.length) : tr("Platby") },
            { v: "setup", l: tr("Ceny a zapnutí") },
          ]}
          onChange={setView}
        />
        <Err>{err}</Err>
        {!ctx && !err && <p>{tr("Načítám…")}</p>}
        {ctx && !ctx.data.enabled && view !== "setup" && (
          <p data-billing-off className="rounded border border-[#f1d9a7] bg-[#fff8e6] px-2.5 py-1.5 text-[#7a5600]">
            {tr("Tarify jsou vypnuté. Firmy, výzvy i ceny si tu můžete v klidu připravit, nikdo jiný je nevidí. Zapnou se v části Ceny a zapnutí.")}
          </p>
        )}
        {ctx && view === "firms" && <Firms {...ctx} />}
        {ctx && view === "payments" && <Payments {...ctx} />}
        {ctx && view === "setup" && <Setup {...ctx} />}
      </div>
    </Modal>
  );
}

function Firms(c: AdminCtx) {
  const [only, setOnly] = useState<BillingState | null>(null);
  const [add, setAdd] = useState(false);
  const [key, setKey] = useState<{ firm: string; k: string } | null>(null);
  const { firms } = c.data;
  const owed = firms.reduce((s, f) => s + f.overdue, 0);
  const list = firms.filter((f) => !only || f.state === only).sort((a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state) || b.overdue - a.overdue || a.name.localeCompare(b.name, "cs"));
  return (
    <>
      <div className="flex flex-wrap gap-2" data-billing-counts>
        {STATES.map((s) => {
          const n = firms.filter((f) => f.state === s).length;
          return (
            <button key={s} type="button" data-count={s} disabled={!n} aria-pressed={only === s} onClick={() => setOnly(only === s ? null : s)} className={cn("min-w-[92px] flex-1 rounded-lg border px-2 py-1 text-left disabled:opacity-40", TONE[s], only === s && "ring-2 ring-brand/50")}>
              <span className="block text-[17px] font-bold leading-tight tabular-nums">{n}</span>
              <span className="block text-[11.5px]">{stateLabel(s)}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-[12rem] flex-1" data-billing-owed={owed}>
          {owed ? tr("Po splatnosti celkem {0}.", moneyText(owed)) : tr("Po splatnosti není nic.")}
        </p>
        <Btn primary={!add} onClick={() => setAdd(!add)}>
          {add ? tr("Zavřít novou firmu") : tr("Nová firma")}
        </Btn>
      </div>
      {add && <NewFirm {...c} onDone={() => setAdd(false)} onKey={(firm, k) => setKey({ firm, k })} />}
      {key && <NewKey key={key.k} firm={key.firm} k={key.k} onClose={() => setKey(null)} />}
      {!firms.length && !add && <p>{tr("Zatím tu není žádná firma.")}</p>}
      <ul className="space-y-2">
        {list.map((f) => (
          <FirmRow key={f.id} f={f} onKey={(k) => setKey({ firm: f.name, k })} {...c} />
        ))}
      </ul>
    </>
  );
}

const planOptions = (c: AdminCtx, paid: boolean) => c.data.plans.filter((p) => !paid || p.code !== "zdarma").map((p) => <option key={p.code} value={p.code}>{tr(p.name)}</option>);
const days = (iso: string | null) => (iso ? dayText(iso) : "");

function NewFirm({ onDone, onKey, ...c }: AdminCtx & { onDone: () => void; onKey: (firm: string, k: string) => void }) {
  const [v, setV] = useState({ name: "", email: "", ico: "", plan: "firma", trial: 14 });
  const set = (p: Partial<typeof v>) => setV({ ...v, ...p });
  const ok = v.name.trim().length > 1 && v.email.includes("@") && (!v.ico.trim() || /^\d{8}$/.test(v.ico.trim()));
  return (
    <section data-billing-new className="rounded-lg border border-[#d5dbe2] bg-[#f7f9fb] p-3">
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Field label={tr("Název firmy")}>
          <input value={v.name} onChange={(e) => set({ name: e.target.value })} className={poleCls} data-f="name" />
        </Field>
        <Field label={tr("E-mail firmy")} hint={tr("kam psát kvůli platbám")}>
          <input type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} className={poleCls} data-f="email" />
        </Field>
        <Field label={tr("IČO")} hint={tr("8 číslic, nepovinné")}>
          <input value={v.ico} onChange={(e) => set({ ico: e.target.value })} className={poleCls} data-f="ico" />
        </Field>
        <Field label={tr("Tarif")}>
          <select value={v.plan} onChange={(e) => set({ plan: e.target.value })} className={poleCls} data-f="plan">
            {planOptions(c, true)}
          </select>
        </Field>
        <Field label={tr("Zkušební doba (dní)")} hint={tr("0 = bez zkoušky, nejvýš 90")}>
          <NumField value={v.trial} min={0} max={90} integer onValue={(trial) => set({ trial })} className={poleCls} data-f="trial" />
        </Field>
      </div>
      <div className="mt-2">
        <Btn primary disabled={c.busy || !ok} onClick={() => void c.run("cad_billing_admin_firm", { p_name: v.name, p_email: v.email, p_ico: v.ico, p_plan: v.plan, p_trial_days: v.trial }, (r: { key: string }) => onKey(v.name.trim(), r.key)).then((done) => done && onDone())}>
          {tr("Založit firmu")}
        </Btn>
      </div>
    </section>
  );
}

const line = (f: Firm): string => {
  if (f.state === "active") return tr("zaplaceno do {0}", days(f.paid_until));
  if (f.state === "trial") return tr("zkouší do {0}", days(f.trial_until));
  if (f.state === "grace") return tr("období skončilo {0}, ještě běží", days(f.paid_until));
  if (f.state === "blocked") return tr("důvod: {0}", f.blocked_reason);
  if (f.state === "unpaid") return f.paid_until ? tr("nezaplaceno od {0}", days(f.paid_until)) : tr("zatím nezaplatila");
  return "";
};
const requestText = (r: PayRequest, account: string | null) =>
  [
    tr("Výzva k platbě za MNCAD, tarif {0}, měsíců: {1}", tr(r.plan), r.months),
    tr("Částka: {0}", moneyText(r.total)),
    ...(account ? [tr("Číslo účtu: {0}", accountText(account))] : []),
    tr("Variabilní symbol: {0}", r.symbol),
    tr("Splatnost: {0}", dayText(r.due_on)),
    tr("QR kód k platbě najdete po přihlášení: {0}", "https://www.mnastrojarna.cz/cad?tarif=1"),
  ].join("\n");

function FirmRow({ f, onKey, ...c }: AdminCtx & { f: Firm; onKey: (k: string) => void }) {
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState(f.plan === "zdarma" ? "firma" : f.plan);
  const [months, setMonths] = useState(1);
  const [vat, setVat] = useState(21);
  const [trial, setTrial] = useState(14);
  const [copied, setCopied] = useState(0);
  const price = c.data.plans.find((p) => p.code === plan)?.month_price ?? 0;
  const total = Math.round((price * months * (100 + vat)) / 100);
  const waits = f.to_pay.reduce((s, r) => s + r.total, 0);
  const block = async () => {
    const why = await askText(tr("Zablokovat firmu {0}? Napište důvod:", f.name), "", { hint: tr("Placené věci se jí hned vypnou, data zůstanou. Důvod firma uvidí."), check: (v) => (v.trim() ? null : tr("Napište důvod.")) });
    if (why) await c.run("cad_billing_admin_block", { p_firm: f.id, p_reason: why.trim() });
  };
  const unblock = async () => {
    if (await askConfirm(tr("Odblokovat firmu {0}?", f.name), { body: tr("Bude jí zase platit to, co má zaplacené."), ok: tr("Odblokovat") })) await c.run("cad_billing_admin_block", { p_firm: f.id, p_reason: null });
  };
  const renew = async () => {
    if (await askConfirm(tr("Vydat nový firemní klíč?"), { body: tr("Dosavadní klíč hned přestane platit. Kdo už je připojený, zůstává."), ok: tr("Vydat klíč") })) await c.run("cad_billing_admin_key", { p_firm: f.id }, onKey);
  };
  const cancel = async (r: PayRequest) => {
    if (await askConfirm(tr("Zrušit výzvu {0} na {1}?", r.symbol, moneyText(r.total)), { body: tr("Firma ji přestane vidět. Když na ni přesto zaplatí, platba se nespáruje sama."), ok: tr("Zrušit výzvu"), danger: true })) await c.run("cad_billing_admin_void", { p_symbol: r.symbol });
  };
  return (
    <li data-billing-firm={f.name} data-state={f.state} className="rounded-lg border border-[#d5dbe2]">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[48px] w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-left hover:bg-[#f7f9fb]">
        <span className="min-w-[10rem] flex-1">
          <span className="block break-words font-semibold">{f.name}</span>
          <span className="block text-[12px] text-[#6b7785]">{[tr(c.data.plans.find((p) => p.code === f.plan)?.name ?? f.plan), line(f)].filter(Boolean).join(" · ")}</span>
        </span>
        {f.overdue > 0 ? <span className="font-bold text-[#b42318]" data-owes={f.overdue}>{tr("dluží {0}", moneyText(f.overdue))}</span> : waits > 0 && <span className="text-[#4a5664]">{tr("čeká {0}", moneyText(waits))}</span>}
        <StateBadge s={f.state} />
        <CadIcon name="chevronDown" className={cn("h-4 w-4 shrink-0 transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-4 border-t border-[#e3e8ee] p-3">
          <p className="break-words text-[#4a5664]">{[f.email, f.ico && `${tr("IČO")} ${f.ico}`, tr("lidí: {0}", f.people.length)].filter(Boolean).join(" · ")}</p>
          {f.to_pay.map((r) => (
            <div key={r.symbol} data-billing-request={r.symbol} className="flex flex-wrap items-center gap-2 rounded border border-[#e3e8ee] px-2.5 py-1.5">
              <p className="min-w-[14rem] flex-1">
                {tr("Výzva {0}", r.symbol)} · {tr(r.plan)}, {tr("měsíců: {0}", r.months)} · <strong>{moneyText(r.total)}</strong> · <span className={r.overdue ? "font-semibold text-[#b42318]" : undefined}>{r.overdue ? tr("splatnost byla {0}", dayText(r.due_on)) : tr("splatnost {0}", dayText(r.due_on))}</span>
              </p>
              <Btn onClick={() => void navigator.clipboard.writeText(requestText(r, c.data.account)).then(() => setCopied(r.symbol), () => askNotice(tr("Výzva k platbě"), requestText(r, c.data.account)))} title={tr("Text s platebními údaji, vložte ho do e-mailu firmě")}>
                {copied === r.symbol ? tr("Zkopírováno") : tr("Kopírovat pro e-mail")}
              </Btn>
              <Btn danger disabled={c.busy} onClick={() => void cancel(r)}>
                {tr("Zrušit výzvu")}
              </Btn>
            </div>
          ))}
          <section data-billing-request-form>
            <div className="grid grid-cols-2 gap-x-3 sm:grid-cols-[2fr_1fr_1fr]">
              <div className="max-sm:col-span-2">
                <Field label={tr("Tarif")}>
                  <select value={plan} onChange={(e) => setPlan(e.target.value)} className={poleCls} data-f="plan">
                    {planOptions(c, true)}
                  </select>
                </Field>
              </div>
              <Field label={tr("Měsíců")}>
                <NumField value={months} min={1} max={24} integer onValue={setMonths} className={poleCls} data-f="months" />
              </Field>
              <Field label={tr("DPH %")}>
                <NumField value={vat} min={0} max={30} onValue={setVat} className={poleCls} data-f="vat" />
              </Field>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <Btn primary disabled={c.busy || !price} onClick={() => void c.run("cad_billing_admin_request", { p_firm: f.id, p_plan: plan, p_months: months, p_vat: vat })}>
                {tr("Vystavit výzvu")}
              </Btn>
              <p>{price ? tr("K úhradě {0} včetně DPH", moneyText(total)) : tr("Tarif ještě nemá cenu. Zadejte ji v části Ceny a zapnutí.")}</p>
            </div>
          </section>
          <section className="border-t border-[#e3e8ee] pt-3">
            {f.people.map((m) => (
              <PersonRow key={m.id} m={m} f={f} {...c} />
            ))}
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Btn disabled={c.busy} onClick={() => void renew()}>
                {tr("Vydat nový klíč…")}
              </Btn>
              <p className="min-w-[12rem] flex-1 text-[#6b7785]">{f.people.length ? tr("Klíč platí od {0}.", dayText(f.key_at)) : tr("Zatím se nikdo nepřipojil. Kdo zadá klíč první, bude správcem firmy.")}</p>
            </div>
          </section>
          <div className="flex flex-wrap items-end gap-3 border-t border-[#e3e8ee] pt-3">
            {f.state !== "active" && (
              <>
                <div className="w-28">
                  <Field label={tr("Zkouška, dní")}>
                    <NumField value={trial} min={1} max={90} integer onValue={setTrial} className={poleCls} data-f="trial" />
                  </Field>
                </div>
                <div className="flex-1 pb-1.5">
                  <Btn disabled={c.busy} onClick={() => void c.run("cad_billing_admin_trial", { p_firm: f.id, p_plan: plan, p_days: trial })} title={tr("Od dneška; platí pro tarif vybraný výše")}>
                    {tr("Dát zkušební dobu")}
                  </Btn>
                </div>
              </>
            )}
            <div className="pb-1.5">
              {f.state === "blocked" ? (
                <Btn disabled={c.busy} onClick={() => void unblock()}>
                  {tr("Odblokovat")}
                </Btn>
              ) : (
                <Btn danger disabled={c.busy} onClick={() => void block()}>
                  {tr("Zablokovat…")}
                </Btn>
              )}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

function PersonRow({ m, f, ...c }: AdminCtx & { m: Member; f: Firm }) {
  const set = (firm: string | null, role: Member["role"]) => c.run("cad_billing_admin_member", { p_user: m.id, p_firm: firm, p_role: role });
  const move = async (id: string) => {
    const to = c.data.firms.find((x) => x.id === id)!;
    if (await askConfirm(tr("Přesunout {0} do firmy {1}?", m.email, to.name), { ok: tr("Přesunout") })) await set(id, "member");
  };
  const remove = async () => {
    if (await askConfirm(tr("Odebrat {0} z firmy?", m.email), { body: tr("Přijde o firemní tarif, jeho účet a práce mu zůstanou. Zná-li firemní klíč, vydejte potom nový."), ok: tr("Odebrat"), danger: true })) await set(null, m.role);
  };
  return (
    <div data-billing-person={m.email} className="flex flex-wrap items-center gap-2 border-b border-[#e3e8ee] py-1.5">
      <span className="min-w-[12rem] flex-1 break-all">
        {m.email}
        {m.role === "admin" && <span className="text-[#6b7785]"> · {tr("správce firmy")}</span>}
      </span>
      <Btn disabled={c.busy} onClick={() => void set(f.id, m.role === "admin" ? "member" : "admin")}>
        {m.role === "admin" ? tr("Zrušit správce") : tr("Udělat správcem")}
      </Btn>
      {c.data.firms.length > 1 && (
        <select value="" disabled={c.busy} onChange={(e) => void move(e.target.value)} className={cn(poleCls, "!w-36")} aria-label={tr("Přesunout {0} do jiné firmy", m.email)} data-f="move">
          <option value="">{tr("Přesunout do…")}</option>
          {c.data.firms.filter((x) => x.id !== f.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
      <Btn disabled={c.busy} onClick={() => void remove()}>
        {tr("Odebrat")}
      </Btn>
    </div>
  );
}

function Setup(c: AdminCtx) {
  const { data } = c;
  const [acc, setAcc] = useState(data.account ? accountText(data.account) : "");
  const [price, setPrice] = useState<Record<string, number | null>>({});
  const [bad, setBad] = useState<string | null>(null);
  const paid = data.plans.filter((p) => p.code !== "zdarma");
  const saveAcc = () => {
    const iban = toIban(acc);
    setBad(iban ? null : tr("Číslo účtu nesedí. Zkontrolujte ho; zapisuje se i s kódem banky za lomítkem."));
    if (iban) void c.run("cad_billing_admin_account", { p_iban: iban });
  };
  const toggle = async (on: boolean) => {
    const missing = [!data.account && tr("číslo účtu"), !paid.some((p) => p.month_price) && tr("cena aspoň jednoho tarifu")].filter(Boolean).join(", ");
    const ok = await askConfirm(on ? tr("Zapnout tarify?") : tr("Vypnout tarify?"), {
      body: on
        ? `${tr("Přihlášené firmy uvidí svůj tarif a platby. Program zdarma se pro ostatní nezmění.")}${missing ? `\n\n${tr("Ještě chybí: {0}.", missing)}` : ""}`
        : tr("Nikdo neuvidí tarify ani platby a placené věci se zastaví i firmám, které mají zaplaceno. Všechny údaje zůstanou uložené."),
      ok: on ? tr("Zapnout") : tr("Vypnout"),
      danger: !on,
    });
    if (ok) await c.run("cad_billing_admin_enable", { p_on: on });
  };
  return (
    <div className="space-y-5">
      <section>
        <h3 className="font-semibold">{tr("Číslo účtu pro platby")}</h3>
        <p className="text-[#4a5664]">{tr("Uvidí ho jen firma, která má nezaplacenou výzvu.")}</p>
        <div className="mt-1 flex max-w-lg gap-2">
          <input value={acc} onChange={(e) => setAcc(e.target.value)} placeholder="000000-0000000000/0000" aria-label={tr("Číslo účtu pro platby")} className={poleCls} data-f="account" />
          <Btn primary disabled={c.busy || !acc.trim() || (!!data.account && toIban(acc) === data.account)} onClick={saveAcc}>
            {tr("Uložit")}
          </Btn>
        </div>
        <div className="mt-2">
          <Err>{bad}</Err>
        </div>
      </section>
      <section>
        <h3 className="font-semibold">{tr("Ceny tarifů za měsíc bez DPH")}</h3>
        <p className="text-[#4a5664]">{tr("Změna platí pro nové výzvy. Vystavené výzvy se nemění.")}</p>
        {paid.map((p) => {
          const now = p.month_price === null ? null : p.month_price / 100;
          const v = p.code in price ? price[p.code] : now;
          return (
            <div key={p.code} data-billing-price={p.code} className="mt-2 flex max-w-lg flex-wrap items-center gap-2">
              <span className="w-28">{tr(p.name)}</span>
              <span className="w-32">
                <NumField value={v} min={0} max={10_000_000} onValue={(x) => setPrice({ ...price, [p.code]: x })} onEmpty={() => setPrice({ ...price, [p.code]: null })} className={poleCls} aria-label={tr("Cena tarifu {0} v Kč", tr(p.name))} data-f="price" />
              </span>
              <span>Kč</span>
              <Btn primary disabled={c.busy || v === now} onClick={() => void c.run("cad_billing_admin_plan", { p_code: p.code, p_month_price: v === null ? null : Math.round(v * 100) })}>
                {tr("Uložit")}
              </Btn>
              {v === null && <span className="text-[12px] text-[#6b7785]">{tr("bez ceny se nedá prodat")}</span>}
            </div>
          );
        })}
      </section>
      <section data-billing-switch={data.enabled ? "on" : "off"} className="rounded-lg border border-[#d5dbe2] p-3">
        <Toggle label={data.enabled ? tr("Tarify jsou zapnuté") : tr("Tarify jsou vypnuté")} hint={tr("Každou změnu potvrdíte. Vypnout jde kdykoli, nic se nesmaže.")} checked={data.enabled} onChange={(on) => !c.busy && void toggle(on)} />
      </section>
    </div>
  );
}
