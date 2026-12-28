"use client";
/** Nastavení → Můj účet (vlna 28, TA28-02 a 03): účet s heslem, licence firmy, firemní klíč a platba s QR kódem. Správa je jen v CRM. */
import { useEffect, useMemo, useRef, useState } from "react";
import { cadLocale, getLang, tr } from "@/cad/i18n";
import { encodeQr, qrDrawCanvas } from "@/cad/qr";
import { badKey, changePassword, deleteAccount, dropMailLink, forgot, join, loadMe, resetPassword, rpc, signIn, signOut, signUp, takeMailLink, type BillingMe, type MailLink, type PayRequest } from "@/cad/w28tarify/api";
import { accountText, spayd } from "@/cad/w28tarify/spayd";
import { dayText, moneyText, stateText } from "@/cad/w28tarify/state";
import { cn } from "@/lib/cn";
import { askConfirm, askNotice } from "../ask-dialog";
import { CadIcon } from "../cad-icons";
import { Btn, Field } from "../ui";
import { CopyRow, Err, payText, poleCls, StateBadge, useAct, useBilling } from "./parts";

const H = ({ children }: { children: React.ReactNode }) => <h3 className="mb-2 mt-5 text-[13px] font-semibold">{children}</h3>;
const CONTACT = { cs: "/kontakt", en: "/en/contact", de: "/de/kontakt" };
const Contact = () => (
  <a href={CONTACT[getLang()]} target="_blank" rel="noopener" className="font-semibold text-brand underline">
    {tr("Napište nám")}
  </a>
);

export function BillingTab() {
  const { me, email, error } = useBilling();
  return (
    <div data-billing-tab className="text-[13px] leading-relaxed text-[#1f2933]">
      {!email ? (
        <Login />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="min-w-0 flex-1 break-words" data-billing-who>
              {tr("Přihlášen: {0}", email)}
            </p>
            <Btn onClick={() => void signOut()}>{tr("Odhlásit se")}</Btn>
          </div>
          {error && !me && (
            <div className="mt-3 space-y-2">
              <BillingFail />
            </div>
          )}
          {me && (
            <>
              <Status me={me} />
              <FirmKey firm={me.firm ?? null} />
            </>
          )}
          <Account />
        </>
      )}
      <How />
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

const MIN = 10;
type Mode = "in" | "up" | "forgot" | "reset";
function Login() {
  const [link] = useState<MailLink | null>(takeMailLink);
  const [mode, setMode] = useState<Mode>(link?.kind === "reset" ? "reset" : link?.kind === "expired" ? "forgot" : "in");
  const [note, setNote] = useState(link?.kind === "confirmed" ? tr("E-mail je potvrzený. Teď se přihlaste.") : link?.kind === "expired" ? tr("Odkaz z e-mailu už neplatí. Nechte si poslat nový.") : "");
  const [mail, setMail] = useState("");
  const [pass, setPass] = useState("");
  const [key, setKey] = useState("");
  const { busy, err, setErr, act } = useAct();
  const go = (m: Mode, text = "") => {
    dropMailLink();
    setMode(m);
    setNote(text);
    setErr(null);
    setPass("");
  };
  const send = async () => {
    if (busy) return;
    if (mode !== "reset" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail.trim())) return setErr(tr("Napište celý e-mail, třeba jmeno@firma.cz."));
    if (mode === "in" && !pass) return setErr(tr("Napište heslo."));
    if ((mode === "up" || mode === "reset") && pass.length < MIN) return setErr(tr("Heslo musí mít aspoň {0} znaků.", MIN));
    if (mode === "in") await act(() => signIn(mail, pass));
    else if (mode === "up") {
      let inside = false;
      if ((await act(async () => (inside = await signUp(mail, pass, key)))) && !inside) go("in", tr("Na {0} jsme poslali odkaz. Klepněte na něj a pak se tady přihlaste. Firemní klíč zadáte po přihlášení.", mail.trim()));
    } else if (mode === "forgot") {
      if (await act(() => forgot(mail))) go("in", tr("Pokud u nás účet {0} je, přijde na něj odkaz pro nové heslo. Podívejte se i do nevyžádané pošty.", mail.trim()));
    } else if (link?.kind === "reset" && (await act(() => resetPassword(link.token, pass)))) go("in", tr("Heslo je změněné. Přihlaste se s ním."));
  };
  const title = { in: tr("Přihlášení"), up: tr("Nový účet"), forgot: tr("Zapomenuté heslo"), reset: tr("Nové heslo") }[mode];
  return (
    <form
      data-billing-login={mode}
      className="max-w-md space-y-2"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <h3 className="text-[13px] font-semibold">{title}</h3>
      {note ? <p data-billing-note className="rounded border border-[#b7dfc3] bg-[#effaf2] px-2.5 py-1.5">{note}</p> : mode !== "reset" && <p>{mode === "forgot" ? tr("Na e-mail vám přijde odkaz, kterým si nastavíte nové heslo.") : tr("Modelovat jde dál i bez přihlášení, zdarma.")}</p>}
      {mode !== "reset" && (
        <Field label={tr("E-mail")}>
          <input type="email" autoComplete="username" value={mail} onChange={(e) => setMail(e.target.value)} placeholder={tr("jmeno@firma.cz")} className={poleCls} data-billing-mail />
        </Field>
      )}
      {mode !== "forgot" && <Password label={mode === "reset" ? tr("Nové heslo") : tr("Heslo")} hint={mode === "in" ? undefined : tr("aspoň {0} znaků", MIN)} value={pass} onChange={setPass} auto={mode === "in" ? "current-password" : "new-password"} />}
      {mode === "up" && (
        <Field label={tr("Firemní klíč")} hint={tr("dostanete od své firmy; jde zadat i později")}>
          <input value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="MN-…" className={cn(poleCls, "font-mono")} data-billing-key-input />
        </Field>
      )}
      <Err>{err}</Err>
      <div className="flex flex-wrap gap-2">
        <Btn primary submit disabled={busy}>
          {busy ? tr("Moment…") : { in: tr("Přihlásit se"), up: tr("Založit účet"), forgot: tr("Poslat odkaz"), reset: tr("Uložit heslo") }[mode]}
        </Btn>
        {mode === "in" && <Btn onClick={() => go("up")}>{tr("Nemám účet")}</Btn>}
        {mode === "in" && <Btn onClick={() => go("forgot")}>{tr("Zapomenuté heslo")}</Btn>}
        {mode !== "in" && <Btn onClick={() => go("in")}>{tr("Zpět na přihlášení")}</Btn>}
      </div>
      <p className="text-[12px] text-[#6b7785]">{tr("Přihlášení zůstane v tomto prohlížeči, dokud se neodhlásíte. Na cizím počítači se odhlaste.")}</p>
    </form>
  );
}

function Password({ label, hint, value, onChange, auto }: { label: string; hint?: string; value: string; onChange: (v: string) => void; auto: string }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} hint={hint}>
      <span className="flex gap-2">
        <input type={show ? "text" : "password"} autoComplete={auto} value={value} onChange={(e) => onChange(e.target.value)} className={poleCls} data-billing-password={auto} />
        <Btn onClick={() => setShow(!show)}>{show ? tr("Skrýt") : tr("Ukázat")}</Btn>
      </span>
    </Field>
  );
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const [old, setOld] = useState("");
  const [pass, setPass] = useState("");
  const { busy, err, setErr, act } = useAct();
  const save = async () => {
    if (busy) return;
    if (pass.length < MIN) return setErr(tr("Heslo musí mít aspoň {0} znaků.", MIN));
    if (await act(() => changePassword(old, pass))) {
      onDone();
      askNotice(tr("Heslo je změněné"), tr("Na ostatních počítačích a telefonech se s ním přihlaste znovu."));
    }
  };
  return (
    <form
      data-billing-newpass
      className="mt-3 max-w-md space-y-2 rounded-lg border border-[#d5dbe2] p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Password label={tr("Dosavadní heslo")} value={old} onChange={setOld} auto="current-password" />
      <Password label={tr("Nové heslo")} hint={tr("aspoň {0} znaků", MIN)} value={pass} onChange={setPass} auto="new-password" />
      <Err>{err}</Err>
      <Btn primary submit disabled={busy || !old}>
        {tr("Uložit heslo")}
      </Btn>
    </form>
  );
}

/** Firemní klíč: zadat, vyměnit za jiný, odebrat se z firmy. Práce u účtu zůstává. */
function FirmKey({ firm }: { firm: string | null }) {
  const [edit, setEdit] = useState(false);
  const { busy, err, act } = useAct();
  const leave = async () => {
    if (await askConfirm(tr("Odebrat se z firmy {0}?", firm!), { body: tr("Přestane vám platit firemní licence. Účet i práce vám zůstanou. Zpátky se připojíte firemním klíčem."), ok: tr("Odebrat se z firmy"), danger: true })) await act(async () => void (await rpc("cad_billing_leave"), await loadMe()));
  };
  return (
    <section data-billing-firmkey>
      <H>{tr("Firemní klíč")}</H>
      {firm && !edit ? (
        <>
          <p>{tr("Klíč je zadaný, znovu už ho nezadáváte.")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Btn onClick={() => setEdit(true)}>{tr("Zadat jiný klíč")}</Btn>
            <Btn disabled={busy} onClick={() => void leave()}>
              {tr("Odebrat se z firmy")}
            </Btn>
          </div>
          <div className="mt-2">
            <Err>{err}</Err>
          </div>
        </>
      ) : (
        <KeyForm onDone={() => setEdit(false)} back={firm !== null} />
      )}
    </section>
  );
}

function Account() {
  const [open, setOpen] = useState<"pass" | "delete" | null>(null);
  const { busy, err, act } = useAct();
  const data = () =>
    act(async () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(await rpc("cad_billing_my_data"), null, 2)], { type: "application/json" }));
      a.download = "mncad-moje-data.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
    });
  const everywhere = async () => {
    if (await askConfirm(tr("Odhlásit všude?"), { body: tr("Odhlásíte se tady i na všech ostatních počítačích a telefonech."), ok: tr("Odhlásit všude") })) await act(() => signOut(true));
  };
  return (
    <section data-billing-account>
      <H>{tr("Účet")}</H>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={() => setOpen(open === "pass" ? null : "pass")}>{tr("Změnit heslo")}</Btn>
        <Btn disabled={busy} onClick={() => void everywhere()}>
          {tr("Odhlásit všude")}
        </Btn>
        <Btn disabled={busy} onClick={() => void data()}>
          {tr("Stáhnout moje data")}
        </Btn>
        <Btn danger onClick={() => setOpen(open === "delete" ? null : "delete")}>
          {tr("Zrušit účet")}
        </Btn>
      </div>
      <div className="mt-2">
        <Err>{err}</Err>
      </div>
      {open === "pass" && <ChangePassword onDone={() => setOpen(null)} />}
      {open === "delete" && <DeleteAccount />}
    </section>
  );
}

function DeleteAccount() {
  const [pass, setPass] = useState("");
  const { busy, err, act } = useAct();
  return (
    <form
      data-billing-delete
      className="mt-3 max-w-md space-y-2 rounded-lg border border-brand/40 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && pass) void act(() => deleteAccount(pass));
      }}
    >
      <p>{tr("Účet zrušíme hned a nejde to vrátit. Soubory v tomto počítači zůstanou.")}</p>
      <Password label={tr("Heslo")} value={pass} onChange={setPass} auto="current-password" />
      <Err>{err}</Err>
      <Btn danger submit disabled={busy || !pass}>
        {tr("Zrušit účet natrvalo")}
      </Btn>
    </form>
  );
}

function KeyForm({ onDone, back }: { onDone: () => void; back: boolean }) {
  const [start] = useState(badKey);
  const [key, setKey] = useState(start?.key ?? "");
  const { busy, err, act } = useAct();
  useEffect(() => void (start && act(() => Promise.reject(start.error))), [start, act]);
  return (
    <form
      data-billing-join
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && key.trim()) void act(() => join(key)).then((ok) => ok && onDone());
      }}
    >
      <Field label={tr("Firemní klíč")} hint={tr("zadáte ho jen jednou")}>
        <input value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="MN-…" className={cn(poleCls, "font-mono")} data-billing-key-input />
      </Field>
      <Err>{err}</Err>
      <div className="flex flex-wrap gap-2">
        <Btn primary submit disabled={busy || !key.trim()}>
          {tr("Připojit se k firmě")}
        </Btn>
        {back && <Btn onClick={onDone}>{tr("Storno")}</Btn>}
      </div>
    </form>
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
        {payText(me) && (
          <p className="mt-1 font-semibold" data-billing-ask>
            {payText(me)}
          </p>
        )}
        {me.firm ? (
          <p className="mt-1 text-[#4a5664]">
            {tr("Platí tarif {0}.", tr(me.plan!.name))}
            {me.ordered && me.ordered !== me.plan!.name && ` ${tr("Objednaný: {0}.", tr(me.ordered))}`}
          </p>
        ) : (
          <p className="mt-1 text-[#4a5664]">
            {tr("Nemáte ještě firemní licenci?")} <Contact />
          </p>
        )}
        {(me.state === "blocked" || (me.payer && me.state === "unpaid" && !me.to_pay?.length)) && (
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

const How = () => (
  <details className="group mt-5 rounded-lg border border-[#e3e8ee] px-3 py-1" data-billing-how>
    <summary className="flex min-h-[36px] cursor-pointer items-center justify-between font-semibold max-sm:min-h-[44px]">
      {tr("Jak to funguje")}
      <CadIcon name="chevronDown" className="h-4 w-4 transition group-open:rotate-180" />
    </summary>
    <ul className="mb-2 list-disc space-y-1 pl-5">
      <li>{tr("Co je zdarma dnes, zůstává zdarma i bez přihlášení. Licence přidává věci, které běží na našem serveru.")}</li>
      <li>{tr("Firmu založíme my a dáme jí klíč. Každý si založí účet a klíč jednou zadá, potom se jen přihlašuje. Platí vždy jedna firma.")}</li>
      <li>{tr("Výzvu k platbě a QR kód vidí jen člověk, kterého firma určila pro platby.")}</li>
      <li>{tr("Platí se převodem. Jakmile platbu zpracujeme, tarif se zapne; vy už nic nezadáváte.")}</li>
      <li>{tr("Když období skončí, vše ještě chvíli běží a program na platbu upozorní. Potom se vypnou jen placené věci, o data nepřijdete.")}</li>
    </ul>
  </details>
);
