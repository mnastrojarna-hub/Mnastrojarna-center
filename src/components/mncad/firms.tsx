"use client";

import * as React from "react";
import { ChevronDown, Plus } from "lucide-react";
import { mncadBlock, mncadKey, mncadLicence, mncadMember, mncadNewFirm, mncadRequest, mncadTrial, mncadVoid } from "@/app/actions/mncad";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { accountText } from "@/lib/mncad/iban";
import { dayText, moneyText, num, STATE_LABEL, STATES, UNLIMITED, type Firm, type FirmState, type PayRequest, type Person } from "@/lib/mncad/types";
import { cn } from "@/lib/utils";
import { CopyButton, Field, NewKey, selectCls, type Ctx } from "./mncad-admin";

const TONE: Record<FirmState, BadgeProps["variant"]> = { active: "success", trial: "secondary", free: "outline", grace: "warning", unpaid: "destructive", blocked: "destructive" };

export function Firms(c: Ctx) {
  const [only, setOnly] = React.useState<FirmState | null>(null);
  const [add, setAdd] = React.useState(false);
  const [key, setKey] = React.useState<{ firm: string; k: string } | null>(null);
  const { firms } = c.data;
  const owed = firms.reduce((s, f) => s + f.overdue, 0);
  const list = firms.filter((f) => !only || f.state === only).sort((a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state) || b.overdue - a.overdue || a.name.localeCompare(b.name, "cs"));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 lg:grid-cols-6" data-mncad-counts>
        {STATES.map((s) => {
          const n = firms.filter((f) => f.state === s).length;
          return (
            <button key={s} type="button" data-count={s} disabled={!n} aria-pressed={only === s} onClick={() => setOnly(only === s ? null : s)} className={cn("rounded-lg border bg-card px-3 py-2 text-left shadow-sm transition-colors hover:bg-accent disabled:opacity-50", only === s && "ring-2 ring-ring")}>
              <span className="block text-xl font-semibold tabular-nums">{n}</span>
              <span className="block text-xs text-muted-foreground">{STATE_LABEL[s]}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <p className={cn("flex-1 text-sm", owed > 0 && "font-semibold text-destructive")} data-mncad-owed={owed}>{owed ? `Po splatnosti celkem ${moneyText(owed)}` : "Po splatnosti není nic."}</p>
        <Button variant={add ? "outline" : "default"} onClick={() => setAdd(!add)}>{add ? "Zavřít" : <><Plus /> Nová licence</>}</Button>
      </div>
      {add && <NewFirm {...c} onKey={(firm, k) => { setKey({ firm, k }); setAdd(false); }} />}
      {key && <NewKey key={key.k} firm={key.firm} k={key.k} onClose={() => setKey(null)} />}
      {!firms.length && !add && <p className="text-sm text-muted-foreground">Zatím tu není žádná firma.</p>}
      {list.map((f) => <FirmRow key={f.id} f={f} onKey={(k) => setKey({ firm: f.name, k })} {...c} />)}
    </div>
  );
}

/** Tarif, počet lidí a platnost licence bez platby — společné pro novou firmu i úpravu. */
type Terms = { plan: string; seats: string; mode: "pay" | "day" | "ever"; day: string };
const termsOf = (f: Firm): Terms => ({ plan: f.plan, seats: f.seats ? String(f.seats) : "", mode: !f.granted_until ? "pay" : f.granted_until === "infinity" ? "ever" : "day", day: f.granted_until && f.granted_until !== "infinity" ? f.granted_until : "" });
/** null = nejde uložit */
function readTerms(t: Terms): { seats: number | null; until: string | null } | null {
  const seats = t.seats.trim() ? num(t.seats, 1, 10_000) : null;
  if ((t.seats.trim() && !seats) || (t.mode === "day" && !t.day)) return null;
  return { seats, until: t.mode === "ever" ? "infinity" : t.mode === "day" ? t.day : null };
}
function TermsFields({ v, set, plans }: { v: Terms; set: (p: Partial<Terms>) => void; plans: Ctx["data"]["plans"] }) {
  const plan = plans.find((p) => p.code === v.plan);
  return (
    <>
      <Field label="Tarif">
        <select value={v.plan} onChange={(e) => set({ plan: e.target.value })} className={selectCls} data-f="plan">
          {plans.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="Počet lidí" hint={plan?.members ? `prázdné = ${plan.members} podle tarifu` : "prázdné = bez omezení"}>
        <Input inputMode="numeric" value={v.seats} onChange={(e) => set({ seats: e.target.value })} data-f="seats" />
      </Field>
      <Field label="Platnost">
        <select value={v.mode} onChange={(e) => set({ mode: e.target.value as Terms["mode"] })} className={selectCls} data-f="mode">
          <option value="pay">podle zaplacených výzev</option>
          <option value="day">do určitého dne, bez platby</option>
          <option value="ever">bez konce, bez platby</option>
        </select>
      </Field>
      {v.mode === "day" && <Field label="Platí do"><Input type="date" value={v.day} onChange={(e) => set({ day: e.target.value })} data-f="until" /></Field>}
    </>
  );
}

function NewFirm({ onKey, ...c }: Ctx & { onKey: (firm: string, k: string) => void }) {
  const [v, setV] = React.useState({ name: "", email: "", ico: "", trial: "0" });
  const [t, setT] = React.useState<Terms>({ plan: "firma", seats: "", mode: "pay", day: "" });
  const terms = readTerms(t);
  const trial = num(v.trial, 0, 90);
  const ok = v.name.trim().length > 1 && /^\S+@\S+\.\S+$/.test(v.email.trim()) && (!v.ico.trim() || /^\d{8}$/.test(v.ico.trim())) && terms && trial !== null;
  const save = async () => {
    const r = await c.run(() => mncadNewFirm({ name: v.name, email: v.email, ico: v.ico, plan: t.plan, trial: t.mode === "pay" ? trial! : 0, ...terms! }));
    if (r) onKey(v.name.trim(), r.key);
  };
  return (
    <Card className="space-y-4 p-5" data-mncad-new>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Název firmy"><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} data-f="name" /></Field>
        <Field label="E-mail firmy" hint="kam psát kvůli platbám"><Input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} data-f="email" /></Field>
        <Field label="IČO" hint="nepovinné"><Input inputMode="numeric" value={v.ico} onChange={(e) => setV({ ...v, ico: e.target.value })} data-f="ico" /></Field>
        <TermsFields v={t} set={(p) => setT({ ...t, ...p })} plans={c.data.plans} />
        {t.mode === "pay" && <Field label="Zkušební doba (dní)" hint="0 až 90"><Input inputMode="numeric" value={v.trial} onChange={(e) => setV({ ...v, trial: e.target.value })} data-f="trial" /></Field>}
      </div>
      <Button disabled={c.busy || !ok} onClick={() => void save()}>Vydat licenci a klíč</Button>
    </Card>
  );
}

function line(f: Firm): string {
  if (f.state === "active") return f.until === "infinity" ? "bez konce" : `do ${dayText(f.until)}`;
  if (f.state === "trial") return `zkouší do ${dayText(f.trial_until)}`;
  if (f.state === "grace") return `skončilo ${dayText(f.until)}, ještě běží`;
  if (f.state === "blocked") return `důvod: ${f.blocked_reason}`;
  if (f.state === "unpaid") return f.until ? `skončilo ${dayText(f.until)}` : "zatím nezaplatila";
  return "";
}
const requestText = (r: PayRequest, account: string | null) =>
  [
    `Výzva k platbě za MNCAD, tarif ${r.plan}, měsíců: ${r.months}`,
    `Částka: ${moneyText(r.total)}`,
    ...(account ? [`Číslo účtu: ${accountText(account)}`] : []),
    `Variabilní symbol: ${r.symbol}`,
    `Splatnost: ${dayText(r.due_on)}`,
    "QR kód k platbě najdete po přihlášení: https://www.mnastrojarna.cz/cad?ucet=1",
    "Výzva k platbě není daňový doklad. Fakturu dostanete zvlášť.",
  ].join("\n");

const Part = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-3 border-t p-5">
    <h3 className="text-sm font-semibold">{title}</h3>
    {children}
  </section>
);

function FirmRow({ f, onKey, ...c }: Ctx & { f: Firm; onKey: (k: string) => void }) {
  const [open, setOpen] = React.useState(false);
  const [t, setT] = React.useState(termsOf(f));
  const [r, setR] = React.useState({ plan: "", months: "1", vat: "21" });
  const [trial, setTrial] = React.useState("14");
  const terms = readTerms(t);
  const same = JSON.stringify(t) === JSON.stringify(termsOf(f));
  const sold = c.data.plans.filter((p) => p.code !== "zdarma" && p.code !== UNLIMITED);
  const plan = r.plan || (sold.some((p) => p.code === f.plan) ? f.plan : (sold[0]?.code ?? ""));
  const price = sold.find((p) => p.code === plan)?.month_price ?? 0;
  const months = num(r.months, 1, 24);
  const vat = num(r.vat, 0, 30, 2);
  const days = num(trial, 1, 90);
  const waits = f.to_pay.reduce((s, x) => s + x.total, 0);
  const newKey = async () => {
    const x = await mncadKey(f.id, false);
    if (x.ok && x.data) onKey(x.data);
    return x;
  };
  return (
    <Card data-mncad-firm={f.name} data-state={f.state}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-5 py-3 text-left transition-colors hover:bg-accent/50">
        <span className="min-w-[10rem] flex-1">
          <span className="block break-words font-medium">{f.name}</span>
          <span className="block text-xs text-muted-foreground">{[c.data.plans.find((p) => p.code === f.plan)?.name, line(f), `lidí ${f.people.length}`].filter(Boolean).join(" · ")}</span>
        </span>
        {f.overdue > 0 ? <span className="text-sm font-semibold text-destructive" data-owes={f.overdue}>dluží {moneyText(f.overdue)}</span> : waits > 0 && <span className="text-sm text-muted-foreground">čeká {moneyText(waits)}</span>}
        <Badge variant={TONE[f.state]}>{STATE_LABEL[f.state]}</Badge>
        <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <>
          <p className="break-words px-5 pb-4 text-sm text-muted-foreground">{[f.email, f.ico && `IČO ${f.ico}`, f.compute_used && `výpočet tento měsíc ${f.compute_used} minut`].filter(Boolean).join(" · ")}</p>
          <Part title="Licence">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <TermsFields v={t} set={(p) => setT({ ...t, ...p })} plans={c.data.plans} />
            </div>
            <Button size="sm" disabled={c.busy || same || !terms} onClick={() => void c.run(() => mncadLicence(f.id, t.plan, terms!.seats, terms!.until))}>Uložit licenci</Button>
          </Part>
          <Part title="Firemní klíč a lidé">
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" disabled={c.busy} onClick={() => c.ask({ title: `Vydat firmě ${f.name} nový klíč?`, body: "Dosavadní klíč hned přestane platit. Kdo už je připojený, zůstává.", ok: "Vydat klíč", run: newKey })}>Nový klíč…</Button>
              {f.key_at && <Button size="sm" variant="outline" disabled={c.busy} onClick={() => c.ask({ title: `Zrušit klíč firmy ${f.name}?`, body: "Nikdo další se nepřipojí. Kdo už je připojený, zůstává.", ok: "Zrušit klíč", danger: true, run: () => mncadKey(f.id, true) })}>Zrušit klíč…</Button>}
              <span className="text-sm text-muted-foreground">{f.key_at ? `Klíč platí od ${dayText(f.key_at)}` : "Firma nemá platný klíč, nikdo další se nepřipojí."}</span>
            </div>
            {f.people.length ? <ul className="divide-y rounded-md border">{f.people.map((m) => <PersonRow key={m.id} m={m} f={f} {...c} />)}</ul> : <p className="text-sm text-muted-foreground">Zatím se nikdo nepřipojil.</p>}
            {f.people.length > 0 && !f.people.some((m) => m.pays) && <p className="text-sm text-warning">Nikdo není kontakt pro platby, výzvy ve firmě nikdo neuvidí.</p>}
          </Part>
          <Part title="Platby">
            {f.to_pay.map((x) => (
              <div key={x.symbol} data-mncad-request={x.symbol} className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm">
                <p className="min-w-[14rem] flex-1">Výzva {x.symbol} · {x.plan}, měsíců {x.months} · <strong>{moneyText(x.total)}</strong> · <span className={cn(x.overdue && "font-semibold text-destructive")}>splatnost {dayText(x.due_on)}</span></p>
                <CopyButton text={requestText(x, c.data.account)} label="Kopírovat pro e-mail" />
                <Button size="sm" variant="ghost" className="text-destructive" disabled={c.busy} onClick={() => c.ask({ title: `Zrušit výzvu ${x.symbol} na ${moneyText(x.total)}?`, body: "Firma ji přestane vidět. Když na ni přesto zaplatí, platba se nespáruje sama.", ok: "Zrušit výzvu", danger: true, run: () => mncadVoid(x.symbol) })}>Zrušit výzvu</Button>
              </div>
            ))}
            <div className="flex flex-wrap items-end gap-3" data-mncad-request-form>
              <div className="w-40"><Field label="Tarif"><select value={plan} onChange={(e) => setR({ ...r, plan: e.target.value })} className={selectCls}>{sold.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</select></Field></div>
              <div className="w-20"><Field label="Měsíců"><Input inputMode="numeric" value={r.months} onChange={(e) => setR({ ...r, months: e.target.value })} data-f="months" /></Field></div>
              <div className="w-20"><Field label="DPH %"><Input inputMode="decimal" value={r.vat} onChange={(e) => setR({ ...r, vat: e.target.value })} data-f="vat" /></Field></div>
              <Button disabled={c.busy || !price || !months || vat === null} onClick={() => void c.run(() => mncadRequest(f.id, plan, months!, vat!))}>Vystavit výzvu</Button>
            </div>
            <p className="text-sm text-muted-foreground">{!price ? "Tarif ještě nemá cenu, zadej ji v části Ceny." : months && vat !== null ? `K úhradě ${moneyText(Math.round((price * months * (100 + vat)) / 100))} včetně DPH.` : "Zkontroluj počet měsíců (1 až 24) a sazbu DPH."}</p>
            {f.state !== "active" && (
              <div className="flex flex-wrap items-end gap-3">
                <div className="w-32"><Field label="Zkouška, dní"><Input inputMode="numeric" value={trial} onChange={(e) => setTrial(e.target.value)} data-f="trial" /></Field></div>
                <Button variant="outline" disabled={c.busy || !days} onClick={() => void c.run(() => mncadTrial(f.id, plan, days!))}>Dát zkušební dobu</Button>
              </div>
            )}
          </Part>
          <div className="border-t p-5">
            {f.state === "blocked" ? (
              <Button size="sm" variant="outline" disabled={c.busy} onClick={() => c.ask({ title: `Odblokovat firmu ${f.name}?`, body: "Bude jí zase platit to, co má zaplacené.", ok: "Odblokovat", run: () => mncadBlock(f.id, null) })}>Odblokovat…</Button>
            ) : (
              <Button size="sm" variant="ghost" className="text-destructive" disabled={c.busy} onClick={() => c.ask({ title: `Zablokovat firmu ${f.name}?`, body: "Placené věci se jí hned vypnou, data zůstanou. Důvod firma uvidí.", ok: "Zablokovat", danger: true, reason: "Důvod", run: (why) => mncadBlock(f.id, why) })}>Zablokovat…</Button>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

function PersonRow({ m, f, ...c }: Ctx & { m: Person; f: Firm }) {
  const others = c.data.firms.filter((x) => x.id !== f.id);
  return (
    <li className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm" data-mncad-person={m.email}>
      <span className="min-w-[12rem] flex-1 break-all">{m.email}<span className="block text-xs text-muted-foreground">připojen {dayText(m.added_at)}</span></span>
      <label className="flex min-h-9 cursor-pointer items-center gap-2">
        <input type="checkbox" className="h-4 w-4 accent-current" checked={m.pays} disabled={c.busy} onChange={(e) => void c.run(() => mncadMember(m.id, f.id, e.target.checked))} /> kontakt pro platby
      </label>
      {others.length > 0 && (
        <select
          value=""
          disabled={c.busy}
          aria-label={`Přesunout ${m.email} do jiné firmy`}
          className={cn(selectCls, "w-36")}
          onChange={(e) => {
            const to = others.find((x) => x.id === e.target.value)!;
            c.ask({ title: `Přesunout ${m.email} do firmy ${to.name}?`, body: "Hned mu začne platit licence nové firmy.", ok: "Přesunout", run: () => mncadMember(m.id, to.id, false) });
          }}
        >
          <option value="">Přesunout do…</option>
          {others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      )}
      <Button size="sm" variant="ghost" className="text-destructive" disabled={c.busy} onClick={() => c.ask({ title: `Odebrat ${m.email} z firmy?`, body: "Přestane mu platit firemní licence, účet a práce mu zůstanou. Zná-li firemní klíč, vydej potom nový.", ok: "Odebrat", danger: true, run: () => mncadMember(m.id, null, false) })}>Odebrat</Button>
    </li>
  );
}
