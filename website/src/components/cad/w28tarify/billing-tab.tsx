"use client";
/** Nastavení → Tarif (vlna 28, TA28-02 a 03): přihlášení kódem z e-mailu, stav firmy, platba s QR kódem a lidé ve firmě. */
import { useEffect, useMemo, useRef, useState } from "react";
import { cadLocale, getLang, tr } from "@/cad/i18n";
import { encodeQr, qrDrawCanvas } from "@/cad/qr";
import { loadMe, rpc, sendCode, signIn, signOut, type BillingMe, type Member, type PayRequest } from "@/cad/w28tarify/api";
import { accountText, spayd } from "@/cad/w28tarify/spayd";
import { dayText, moneyText, stateText } from "@/cad/w28tarify/state";
import { cn } from "@/lib/cn";
import { askConfirm } from "../ask-dialog";
import { CadIcon } from "../cad-icons";
import { Btn, Field } from "../ui";
import { CopyRow, Err, poleCls, StateBadge, useAct, useBilling } from "./parts";

const H = ({ children }: { children: React.ReactNode }) => <h3 className="mb-2 mt-5 text-[13px] font-semibold">{children}</h3>;
const CONTACT = { cs: "/kontakt", en: "/en/contact", de: "/de/kontakt" };
const Contact = () => (
  <a href={CONTACT[getLang()]} target="_blank" rel="noopener" className="font-semibold text-brand underline">
    {tr("Napište nám")}
  </a>
);

export function BillingTab({ onAdmin }: { onAdmin: () => void }) {
  const b = useBilling();
  const me = b.me;
  return (
    <div data-billing-tab className="text-[13px] leading-relaxed text-[#1f2933]">
      {b.error && !me ? (
        <div className="mb-4 space-y-2">
          <BillingFail />
        </div>
      ) : null}
      {!b.email ? (
        <Login />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="min-w-0 flex-1 break-words" data-billing-who>
              {tr("Přihlášen: {0}", b.email)}
            </p>
            <Btn onClick={() => void signOut()}>{tr("Odhlásit se")}</Btn>
          </div>
          {me?.admin && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-[#d5dbe2] bg-[#f7f9fb] p-3" data-billing-owner>
              <p className="min-w-[12rem] flex-1">{me.enabled ? tr("Jste správce tarifů: firmy, platby a ceny.") : tr("Jste správce tarifů. Tarify jsou zatím vypnuté a nikdo jiný je nevidí.")}</p>
              <Btn primary onClick={onAdmin}>
                {tr("Správa tarifů…")}
              </Btn>
            </div>
          )}
          {me && (me.enabled ? <Status me={me} /> : !me.admin && <p className="mt-3">{tr("Tarify zatím neběží. Program používejte jako dosud, zdarma.")}</p>)}
        </>
      )}
      {(me?.enabled || !b.email) && <How />}
    </div>
  );
}

function BillingFail() {
  const { error } = useBilling();
  const { busy, err, act } = useAct();
  // text chyby načtení bere stejný slovník jako akce
  useEffect(() => void (error && act(() => Promise.reject(error))), [error, act]);
  return (
    <>
      <Err>{err}</Err>
      {error?.kind === "network" && (
        <Btn disabled={busy} onClick={() => void loadMe()}>
          {tr("Zkusit znovu")}
        </Btn>
      )}
    </>
  );
}

/** další kód jde poslat až po minutě (hlídá i server) */
const RESEND = 60;
function Login() {
  const [mail, setMail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const { busy, err, setErr, act } = useAct();
  const codeRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => void (sent && codeRef.current?.focus()), [sent]);
  const send = async () => {
    if (busy) return;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail.trim())) return setErr(tr("Napište celý e-mail, třeba jmeno@firma.cz."));
    if (await act(() => sendCode(mail))) {
      setSent(true);
      setCode("");
      setWait(RESEND);
    }
  };
  const enter = () => {
    if (busy) return;
    if (!/^\d{6,10}$/.test(code.replace(/\s/g, ""))) return setErr(tr("Opište celý číselný kód z e-mailu."));
    void act(() => signIn(mail, code));
  };
  const onEnter = (fn: () => void) => (e: React.KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    e.stopPropagation();
    fn();
  };
  return (
    <section data-billing-login={sent ? "code" : "mail"} className="max-w-md space-y-2">
      <h3 className="text-[13px] font-semibold">{tr("Přihlášení firmy")}</h3>
      {!sent ? (
        <>
          <p>{tr("Heslo nepotřebujete. Na e-mail vám přijde číselný kód. Modelovat jde dál i bez přihlášení.")}</p>
          <Field label={tr("E-mail")}>
            <input type="email" autoComplete="email" value={mail} onChange={(e) => setMail(e.target.value)} onKeyDown={onEnter(() => void send())} placeholder={tr("jmeno@firma.cz")} className={poleCls} data-billing-mail />
          </Field>
          <Btn primary disabled={busy} onClick={() => void send()}>
            {busy ? tr("Posílám…") : tr("Poslat kód")}
          </Btn>
        </>
      ) : (
        <>
          <p>{tr("Kód jsme poslali na {0}. Přijde do několika minut, podívejte se i do nevyžádané pošty.", mail.trim())}</p>
          <Field label={tr("Kód z e-mailu")}>
            <input ref={codeRef} autoComplete="one-time-code" pattern="[0-9 ]*" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={onEnter(enter)} className={cn(poleCls, "text-center text-[18px] tracking-[0.3em] max-sm:text-[20px]")} data-billing-code />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Btn primary disabled={busy} onClick={enter}>
              {busy ? tr("Přihlašuji…") : tr("Přihlásit se")}
            </Btn>
            <Btn disabled={busy || wait > 0} onClick={() => void send()}>
              {wait ? tr("Poslat nový kód (za {0} s)", wait) : tr("Poslat nový kód")}
            </Btn>
            <Btn disabled={busy} onClick={() => setSent(false)}>
              {tr("Jiný e-mail")}
            </Btn>
          </div>
        </>
      )}
      <Err>{err}</Err>
      <p className="text-[12px] text-[#6b7785]">{tr("Přihlášení zůstane v tomto prohlížeči, dokud se neodhlásíte. Na cizím počítači se odhlaste.")}</p>
    </section>
  );
}

function Status({ me }: { me: BillingMe }) {
  const cap = me.plan?.compute_minutes;
  const used = me.compute_used ?? 0;
  const n = (x: number) => x.toLocaleString(cadLocale());
  return (
    <>
      <section className="mt-3 rounded-lg border border-[#d5dbe2] p-3" data-billing-status={me.state}>
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 break-words text-[15px] font-bold">{me.firm ?? tr("Bez firmy")}</p>
          <StateBadge s={me.state!} />
        </div>
        <p className="mt-1.5">{stateText(me)}</p>
        {me.firm ? (
          <p className="mt-1 text-[#4a5664]">
            {tr("Platí tarif {0}.", tr(me.plan!.name))}
            {me.ordered && me.ordered !== me.plan!.name && ` ${tr("Objednaný: {0}.", tr(me.ordered))}`}
          </p>
        ) : (
          <p className="mt-1 text-[#4a5664]">
            {tr("Chcete tarif pro firmu, nebo k ní patříte? O pozvání požádejte správce své firmy.")} <Contact />
          </p>
        )}
        {(me.state === "blocked" || (me.state === "unpaid" && !me.to_pay?.length)) && (
          <p className="mt-1">
            <Contact />
          </p>
        )}
        {cap !== 0 && (
          <div className="mt-3" data-billing-usage>
            <p>{cap ? tr("Výpočet na serveru tento měsíc: {0} z {1} minut", n(used), n(cap)) : tr("Výpočet na serveru tento měsíc: {0} minut, bez omezení", n(used))}</p>
            {!!cap && (
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#e3e8ee]" role="progressbar" aria-valuemin={0} aria-valuemax={cap} aria-valuenow={used} aria-label={tr("Spotřeba minut")}>
                <div className={cn("h-full rounded-full", used >= cap ? "bg-brand" : "bg-emerald-500")} style={{ width: `${Math.min(100, (100 * used) / cap)}%` }} />
              </div>
            )}
          </div>
        )}
      </section>
      {!!me.to_pay?.length && (
        <>
          <H>{tr("K úhradě")}</H>
          <div className="space-y-3">
            {me.to_pay.map((r) => (
              <Pay key={r.symbol} r={r} account={me.account ?? null} />
            ))}
          </div>
        </>
      )}
      {me.firm_admin && <People cap={me.plan!.members} />}
    </>
  );
}

function Pay({ r, account }: { r: PayRequest; account: string | null }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const qr = useMemo(() => (account ? encodeQr(spayd(account, r.total, r.symbol), "M") : null), [account, r.total, r.symbol]);
  useEffect(() => {
    if (qr && cv.current) qrDrawCanvas(qr, cv.current, 4);
  }, [qr]);
  const png = () => {
    const c = document.createElement("canvas");
    qrDrawCanvas(qr!, c, 10);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `platba-${r.symbol}.png`;
    a.click();
  };
  return (
    <section data-billing-pay={r.symbol} className={cn("rounded-lg border p-3", r.overdue ? "border-brand/40" : "border-[#d5dbe2]")}>
      <p className="mb-2">
        <strong>{moneyText(r.total)}</strong> · {tr("tarif {0}, měsíců: {1}", tr(r.plan), r.months)} ·{" "}
        <span className={r.overdue ? "font-semibold text-[#b42318]" : undefined}>{r.overdue ? tr("splatnost byla {0}", dayText(r.due_on)) : tr("splatnost {0}", dayText(r.due_on))}</span>
      </p>
      {account && qr ? (
        <div className="flex flex-wrap gap-4">
          <div className="w-[148px] shrink-0 max-sm:mx-auto">
            <canvas ref={cv} role="img" aria-label={tr("QR kód pro platbu")} data-qr-text={spayd(account, r.total, r.symbol)} className="h-[148px] w-[148px] rounded border border-[#e3e8ee] bg-white [image-rendering:pixelated]" />
            <Btn onClick={png} className="mt-1.5 w-full" title={tr("V telefonu ho pak otevřete v bankovní aplikaci z obrázků")}>
              {tr("Uložit QR kód")}
            </Btn>
          </div>
          <div className="min-w-[15rem] flex-1">
            <CopyRow k={tr("Číslo účtu")} v={accountText(account)} copy={accountText(account)} />
            <CopyRow k={tr("Částka")} v={moneyText(r.total)} copy={(r.total / 100).toFixed(2).replace(".", ",")} />
            <CopyRow k={tr("Variabilní symbol")} v={String(r.symbol)} copy={String(r.symbol)} />
            <p className="mt-2 text-[12px] text-[#6b7785]">{tr("Naskenujte kód v bankovní aplikaci, nebo údaje opište. Bez variabilního symbolu platbu nepoznáme. Tarif se zapne, jakmile platbu zpracujeme.")}</p>
          </div>
        </div>
      ) : (
        <p>
          {tr("Číslo účtu zatím chybí.")} <Contact />
        </p>
      )}
      <p className="mt-2 text-[12px] text-[#6b7785]">{tr("Výzva k platbě není daňový doklad. Fakturu dostanete zvlášť.")}</p>
    </section>
  );
}

function People({ cap }: { cap: number | null }) {
  const [list, setList] = useState<Member[] | null>(null);
  const [mail, setMail] = useState("");
  const { busy, err, act } = useAct();
  const me = useBilling().email;
  useEffect(() => void act(async () => setList(await rpc<Member[]>("cad_billing_members"))), [act]);
  const add = async () => {
    if (!busy && mail.trim() && (await act(async () => setList(await rpc<Member[]>("cad_billing_members", { p_add: mail }))))) setMail("");
  };
  const remove = async (m: Member) => {
    if (await askConfirm(tr("Odebrat {0} z firmy?", m.email), { body: tr("Přijde o firemní tarif. Jeho soubory mu zůstanou."), ok: tr("Odebrat"), danger: true })) await act(async () => setList(await rpc<Member[]>("cad_billing_members", { p_remove: m.email })));
  };
  const full = cap !== null && !!list && list.length >= cap;
  return (
    <section data-billing-people>
      <H>{cap === null ? tr("Lidé ve firmě") : tr("Lidé ve firmě ({0} z {1})", list?.length ?? "…", cap)}</H>
      <ul className="divide-y divide-[#e3e8ee] rounded-lg border border-[#d5dbe2]">
        {list?.map((m) => (
          <li key={m.email} data-billing-member={m.email} className="flex min-h-[44px] items-center gap-2 px-3 py-1">
            <span className="min-w-0 flex-1 break-all">
              {m.email}
              <span className="block text-[11.5px] text-[#6b7785]">{m.role === "admin" ? tr("správce firmy") : m.joined ? tr("přihlášen") : tr("pozván, ještě se nepřihlásil")}</span>
            </span>
            {m.email !== me?.toLowerCase() && (
              <Btn disabled={busy} onClick={() => void remove(m)}>
                {tr("Odebrat")}
              </Btn>
            )}
          </li>
        ))}
      </ul>
      {full ? (
        <p className="mt-2 text-[#4a5664]">{tr("Víc lidí tarif, který teď platí, nedovoluje.")}</p>
      ) : (
        <>
          <div className="mt-2 flex gap-2">
            <input
              type="email"
              value={mail}
              onChange={(e) => setMail(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                void add();
              }}
              placeholder={tr("E-mail kolegy")}
              aria-label={tr("E-mail kolegy")}
              className={poleCls}
              data-billing-invite
            />
            <Btn primary disabled={busy || !mail.trim()} onClick={() => void add()}>
              {tr("Přidat")}
            </Btn>
          </div>
          <p className="mt-1 text-[12px] text-[#6b7785]">{tr("Dejte mu vědět: stačí, když se tady přihlásí tímto e-mailem. Pozvánku program sám neposílá.")}</p>
        </>
      )}
      <div className="mt-2">
        <Err>{err}</Err>
      </div>
    </section>
  );
}

const How = () => (
  <details className="group mt-5 rounded-lg border border-[#e3e8ee] px-3 py-1" data-billing-how>
    <summary className="flex min-h-[36px] cursor-pointer items-center justify-between font-semibold max-sm:min-h-[44px]">
      {tr("Jak to funguje")}
      <CadIcon name="chevronDown" className="h-4 w-4 transition group-open:rotate-180" />
    </summary>
    <ul className="mb-2 list-disc space-y-1 pl-5">
      <li>{tr("Co je zdarma dnes, zůstává zdarma i bez přihlášení. Tarif přidává věci, které běží na našem serveru.")}</li>
      <li>{tr("Firmu založíme my. Správce firmy se přihlásí svým e-mailem, uvidí výzvu k platbě a přidá kolegy.")}</li>
      <li>{tr("Platí se převodem. Jakmile platbu zpracujeme, tarif se zapne; vy už nic nezadáváte.")}</li>
      <li>{tr("Když období skončí, vše ještě chvíli běží a program na platbu upozorní. Potom se vypnou jen placené věci, o data nepřijdete.")}</li>
    </ul>
  </details>
);
