"use client";

import { cadLocale, tr } from "@/cad/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { createShareLink, groupShareCode, LINK_WARN_CHARS, revokeShare, SHARE_DAYS, SHARE_DEFAULT_DAYS, shareMessage, shareStores, type ShareMode, type ShareOptions, type ShareResult, type ShareView } from "@/cad/share";
import type { CadDoc } from "@/cad/types";
import type { FileShapes } from "@/cad/w28rychlost/file-shapes";
import { rememberSentLink, staleSentLink } from "@/cad/share-stale";
import { projectItems } from "@/cad/w28projekt/inventory";
import { attachedText, countText, lostText, projectCount, sameCount, wholeProject, type ProjectTabs } from "@/cad/w28projekt/whole";
import { verifyShareLink } from "@/cad/share-verify";
import { leakText, pickNotes, sharePick, type SharePick } from "@/cad/w28projekt/share-pick";
import { allRights, RIGHTS, rightsText, type Right } from "@/cad/w28omezeni/rights";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { CadIcon } from "./cad-icons";
import { ShareQr } from "./share-qr";
import { LimitChoice } from "./w28omezeni/limit-choice";
import { SentList } from "./w28omezeni/sent-list";
import { ShareOutdated } from "./w28provazani/share-note";
import { useShareLive } from "./live/share-live";
import { Btn, Modal } from "./ui";
import { Check, ItemPicker } from "./w28projekt/picker";
import { reportGuiError } from "./gui-error-report"; // vlna 25 kolo 4 (gui, A19): chyby akcí GUI → hlášení
import { rememberQrTarget } from "@/cad/share-file-verify";
import { noteBug } from "@/cad/w28hlaseni/quiet"; // vlna 25 kolo 8 (jobfix): popisek QR podle obsahu odkazu

const FROM_KEY = "mn-cad-share-from"; // jen jméno odesílatele (není to dokument)

const fmtDate = (t: number | null) => (t ? new Date(t).toLocaleDateString(cadLocale(), { day: "numeric", month: "long", year: "numeric" }) : tr("bez omezení"));
const kb = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} kB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** do této délky se odkaz ukáže na jednom řádku (odkaz s kódem má na produkci 36 znaků, starší #q= ~70) */
const SHORT_CHARS = 200;
/** nejkratší odkaz `https://mnastrojarna.cz/s#Ab3kZ9xQ2m` (36 znaků) – do této délky vždy na jednom řádku */
const ONE_LINE_CHARS = 40;

/**
 * Dialog „Sdílet odkazem“: jeden odkaz pro WhatsApp, e-mail, Teams… Odkaz se vytvoří hned po otevření
 * s výchozí platností; změna voleb ho přegeneruje. Dokument se nikdy neposílá na server v čitelné podobě.
 * Krátký odkaz (úložiště na webu nebo Supabase), jinak celý dokument v odkazu s vysvětlením proč.
 */
export function ShareDialog({ doc: open, tabs, shapes, view: wantView, limitOf, onClose, onFlash, onQrSheet }: { doc: CadDoc; /** otevřené záložky – výkresy dílů a podsestav nakreslené v nich jdou do odkazu také (KT28-19) */ tabs?: ProjectTabs; /** hotové tvary dílů (VE28-17) */ shapes?: (d: CadDoc) => Promise<FileShapes | undefined>; view: ShareView; /** omezení příjemce (SO28): výsledné tvary a obraz listů z jádra */ limitOf?: (d: CadDoc, r: readonly Right[]) => Pick<ShareOptions, "limit">; onClose: () => void; onFlash: (m: string) => void; /** vlna 25 a15b: QR kód odkazu na list výkresu (`výkres qr odkaz "…"`) */ onQrSheet?: (url: string, pos?: string) => void }) {
  /** volba „Živě“ (vlna 24 kolo 5, K13): živý odkaz místo snímku – obsluhu zaregistruje aplikace (live/share-live.ts) */
  const onLive = useShareLive();
  const project = useMemo(() => (tabs ? wholeProject(open, tabs) : null), [open, tabs]);
  const whole = project?.doc ?? open;
  const [days, setDays] = useState<number | null>(SHARE_DEFAULT_DAYS);
  const [password, setPassword] = useState("");
  const [qrPos, setQrPos] = useState(""); // roh listu pro „QR na list výkresu“ („“ = u razítka)
  const [from, setFrom] = useState(() => {
    try {
      return localStorage.getItem(FROM_KEY) ?? "";
    } catch (bug0) {
      noteBug(bug0, "share-dialog.ShareDialog");
      return "";
    }
  });
  const [mode, setMode] = useState<"auto" | ShareMode>("auto");
  const [rights, setRights] = useState<Right[]>([...RIGHTS]);
  const limited = !allRights(rights);
  const [res, setRes] = useState<ShareResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState<"url" | "msg" | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [stores, setStores] = useState<{ supabase: boolean; self: boolean } | null>(null);
  const [revoked, setRevoked] = useState(false);
  // R20: dřív odeslaný odkaz tohoto dokumentu ukazuje starší stav → nejdřív otázka „vytvořit nový?“, odkaz se nevytváří sám
  const [stale] = useState(() => staleSentLink(whole));
  const [held, setHold] = useState(() => !!stale);
  // vlna 28 (PR28-03): jen vybrané položky projektu – nevybraná v odeslaných datech není ani jménem
  const items = useMemo(() => projectItems(whole), [whole]);
  const [picking, setPicking] = useState(false);
  const [offKeys, setOffKeys] = useState<ReadonlySet<string>>(new Set());
  const [agreed, setAgreed] = useState(false);
  const pick = useMemo<SharePick | null>(() => {
    const on = new Set(items.map((x) => x.key).filter((k) => !offKeys.has(k)));
    return on.size ? sharePick(whole, on, items) : null;
  }, [whole, items, offKeys]);
  const doc = pick?.doc ?? whole;
  const part = doc !== whole;
  const view: ShareView = wantView === "drawing" && doc.drawings?.length ? "drawing" : "model";
  const ask = !pick ? tr("Vyberte aspoň jednu položku.") : pick.leaks.length && !agreed ? tr("Odkaz se vytvoří po potvrzení výše.") : "";
  const hold = held || !!ask;
  const choose = (ks: readonly string[], on: boolean) => {
    setAgreed(false);
    setOffKeys((o) => {
      const n = new Set(o);
      for (const k of ks) if (on) n.delete(k);
      else n.add(k);
      return n;
    });
  };
  /** dokument, ze kterého je odkaz `res` (po odeslání se zapamatuje jeho snímek) */
  const resDoc = useRef<CadDoc>(doc);
  const seq = useRef(0);
  /** krátký odkaz z úložiště, který uživatel ještě nikam neposlal – při přegenerování se ze serveru smaže */
  const unused = useRef<ShareResult | null>(null);
  const closed = useRef(false);
  const storeOk = !!stores && (stores.supabase || stores.self);
  useEffect(() => {
    let live = true;
    closed.current = false;
    void shareStores().then((s) => live && setStores({ supabase: s.supabase, self: !!s.self }));
    return () => {
      live = false;
      closed.current = true; // dialog zavřen během nahrávání → hotový (nikým neviděný) odkaz se ze serveru smaže
    };
  }, []);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const isAsm = doc.kind === "assembly";
  const count = useMemo(() => projectCount(doc), [doc]);
  /** odkaz otevřený jako u příjemce: souhlasí díly, podsestavy a listy? */
  const [proof, setProof] = useState<{ ok: boolean; text: string } | null>(null);
  const what = `${isAsm ? tr("sestava") : tr("díl")} „${doc.name}“${doc.drawings?.length ? ` + ${doc.drawings.length} ${doc.drawings.length === 1 ? tr("výkres") : doc.drawings.length < 5 ? tr("výkresy") : tr("výkresů")}` : ""}`;

  useEffect(() => {
    if (hold) {
      setBusy(false);
      return;
    }
    const id = ++seq.current;
    setProof(null);
    setBusy(true);
    setErr(null);
    setCopied(null);
    setProgress(null);
    setRevoked(false);
    const t = setTimeout(async () => {
      // předchozí krátký odkaz, který nikdo nezkopíroval ani neposlal, ze serveru smazat
      if (unused.current) void revokeShare(unused.current);
      unused.current = null;
      try {
        const r = await createShareLink(doc, {
          days,
          password: password || undefined,
          from: from || undefined,
          view,
          mode: mode === "auto" ? undefined : mode,
          shapes: async () => shapes?.(doc),
          ...(limited ? limitOf?.(doc, rights) : {}),
          onProgress: (sent, total) => seq.current === id && total > 256 * 1024 && setProgress(Math.round((sent / total) * 100)),
        });
        if (seq.current !== id || closed.current) {
          if (r.mode === "self") void revokeShare(r);
          return;
        }
        if (r.mode === "self") unused.current = r;
        resDoc.current = doc;
        setRes(r);
        if (isAsm)
          void verifyShareLink(r.url, password ? { password } : {}).then((v) => {
            if (seq.current !== id || closed.current) return;
            if (!v.ok) return setProof({ ok: false, text: tr("Odkaz se nepodařilo zkušebně otevřít: {0}", v.text) });
            // omezený odkaz nese výkresy jako obraz, počítají se proto jen díly a podsestavy
            const same = v.limit ? v.project.parts === count.parts && v.project.subs === count.subs : sameCount(count, v.project);
            setProof({ ok: same, text: same ? tr("Zkušebně otevřeno, odkaz je úplný: {0}", countText(v.project)) : tr("Odkaz není úplný – má být {0}; po otevření je {1}", countText(count), countText(v.project)) });
          }, (e: unknown) => reportGuiError("share.create", e));
      } catch (e) {
        if (seq.current !== id) return;
        setRes(null);
        setErr((e as Error).message);
        reportGuiError("share.create", e);
      } finally {
        if (seq.current === id) setBusy(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [doc, count, isAsm, days, password, from, mode, view, hold, rights, limited]);

  const msg = res ? shareMessage(doc.name, res) : "";
  /** odkaz opustil dialog (kopie, zpráva) – už se nesmí mazat */
  const used = () => {
    if (unused.current === res) unused.current = null;
    if (res && !part) rememberSentLink(resDoc.current, res.url); // R20: příště dialog pozná, že odeslaný odkaz ukazuje starší stav
  };
  const copy = async (kind: "url" | "msg") => {
    if (!res) return;
    used();
    const ok = await copyText(kind === "url" ? res.url : msg);
    setCopied(ok ? kind : null);
    onFlash(ok ? (kind === "url" ? tr("Odkaz zkopírován – vložte ho do zprávy (Ctrl+V).") : tr("Zpráva s odkazem zkopírována.")) : tr("Kopírování se nezdařilo – označte odkaz a zkopírujte ho ručně."));
  };
  const whatsapp = () => {
    if (!res) return;
    used();
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  };
  const email = () => {
    if (!res) return;
    used();
    window.location.href = `mailto:?subject=${encodeURIComponent(`Mnástrojárna CAD – ${doc.name}`)}&body=${encodeURIComponent(msg)}`;
  };
  const revoke = async () => {
    if (!res) return;
    const ok = await revokeShare(res);
    if (ok) {
      unused.current = null;
      setRevoked(true);
      setCopied(null);
    }
    if (!ok) reportGuiError("share.revoke");
    onFlash(ok ? tr("Odkaz zneplatněn – šifrovaný dokument byl ze serveru smazán.") : tr("Zneplatnění se nezdařilo (síť) – zkuste to znovu."));
  };
  const native = async () => {
    if (!res) return;
    used();
    try {
      await navigator.share({ title: tr("Mnástrojárna CAD – {0}", doc.name), text: msg });
    } catch (bug0) {
      noteBug(bug0, "share-dialog.native");
      /* zrušeno uživatelem */
    }
  };
  const longLink = !!res && res.mode === "link" && res.url.length > LINK_WARN_CHARS;
  const short = !!res && res.url.length <= SHORT_CHARS;
  /** odkaz s kódem (≤ 40 znaků) – vždy na jeden řádek, i na telefonu */
  const oneLine = !busy && !revoked && !hold && !!res && res.url.length <= ONE_LINE_CHARS;
  const shown = hold ? ask || tr("Odkaz se vytvoří po potvrzení výše.") : busy ? (progress !== null ? tr("Šifruji a nahrávám… {0} %", progress) : tr("Připravuji odkaz…")) : revoked ? tr("Odkaz byl zneplatněn – změňte volby pro nový.") : (res?.url ?? "");
  const off = !res || revoked || hold;

  return (
    <Modal title={tr("Sdílet odkazem")} icon="share" tone="file" onClose={onClose} width="max-w-2xl" footer={<Btn onClick={onClose}>{tr("Zavřít")}</Btn>}>
      <div className="space-y-4 text-[12.5px] text-[#26303b]">
        {onLive && (
          // vlna 24 kolo 5 (K13, L1): snímek × živý odkaz – „Živě“ hned založí relaci, vytvoří odkazy s QR a vysune panel
          <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={tr("Druh odkazu")} data-share-kind>
            <button type="button" role="radio" aria-checked="true" className="rounded-full border border-brand bg-brand px-3 py-1.5 text-[12.5px] font-semibold text-white">
              {tr("Odkaz (snímek)")}
            </button>
            <button type="button" role="radio" aria-checked="false" onClick={onLive} disabled={picking} data-share-live className="disabled:opacity-50 inline-flex items-center gap-1.5 rounded-full border border-[#cfd6de] bg-white px-3 py-1.5 text-[12.5px] font-semibold hover:border-brand/50">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-brand" />
              {tr("Živě")}
            </button>
            <span className="text-[11.5px] text-[#6b7785]">{picking ? tr("Živě se posílá vždy celý projekt, výběr jde jen odkazem.") : tr("Živě: kolega vidí model, výkres i všechny záložky v reálném čase a může upravovat s vámi.")}</span>
          </div>
        )}
        <ShareOutdated doc={whole} onClose={onClose} />
        {stale && held && (
          // R20: odeslaný odkaz je snímek – po změně dokumentu ukazuje starší stav; nový odkaz jedním klepnutím
          <div className="rounded-md border-2 border-[#e9b949] bg-[#fffaf0] p-3 leading-relaxed" role="alert" data-share-stale>
            <p className="font-semibold text-[#8a5a00]">{tr("Odkaz ukazuje starší stav – vytvořit nový?")}</p>
            <p className="mt-1 text-[12px] text-[#6b5a2a]">
              {tr("Odkaz odeslaný {0} je snímek dokumentu; od té doby se změnilo: {1}. Příjemce by viděl starší stav.", new Date(stale.at).toLocaleString(cadLocale(), { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }), stale.changes.join(", "))}
            </p>
            {/* starý odkaz jen jedním řádkem (dlouhý odkaz by na mobilu odsunul tlačítko pod okraj) */}
            <p className="mt-1 truncate font-mono text-[11px] text-[#8a95a3]" title={stale.url}>{stale.url}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Btn primary onClick={() => setHold(false)} className="min-h-[40px] px-4" title={tr("Vytvoří nový odkaz z nynějšího stavu dokumentu")}>
                {tr("Vytvořit nový odkaz")}
              </Btn>
            </div>
          </div>
        )}
        <p className="rounded-md border border-[#e3e8ee] bg-[#f7f9fb] p-3 leading-relaxed">
          <strong>{tr("Sdílíte:")}</strong> {what}
          {isAsm && <span data-share-count> – {countText(count)}</span>}
          {view === "drawing" && tr(" (příjemci se otevře rovnou výkres)")}{tr(". Příjemce odkaz otevře v prohlížeči bez instalace a registrace – může model prohlížet, otáčet, měřit, řezat a prohlédnout výkresy.")} {limited ? (rights.length ? tr("Smí navíc: {0}.", rightsText(rights)) : tr("Uložit ani exportovat ho nemůže.")) : tr("Kopii si může uložit a upravovat.")} {tr("Jde o")}{" "}<strong>{tr("snímek")}</strong>{tr(": vaše další úpravy se do odkazu nepromítnou, pošlete nový. Odkaz funguje pro 2, 3 i více lidí najednou, kdekoli na světě.")}
        </p>

        {project && !picking && attachedText(project) && <p className="text-[12px] text-[#4b5563]" data-share-attached>{attachedText(project)}</p>}
        {project && lostText(project) && <p className="rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px] text-amber-900" data-share-lost>{lostText(project)}</p>}

        {items.length > 1 && (
          <div className="flex flex-col gap-2" data-share-pick>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{tr("Co se pošle:")}</span>
              <button type="button" aria-pressed={!picking} onClick={() => (setPicking(false), setAgreed(false), setOffKeys(new Set()))} data-share-all className={cn("rounded-full border px-2.5 py-1 text-[12px] max-sm:min-h-[40px]", !picking ? "border-brand bg-brand text-white" : "border-[#cfd6de] bg-white hover:border-brand/50")}>
                {tr("celý projekt")}
              </button>
              <button type="button" aria-pressed={picking} onClick={() => setPicking(true)} data-share-some className={cn("rounded-full border px-2.5 py-1 text-[12px] max-sm:min-h-[40px]", picking ? "border-brand bg-brand text-white" : "border-[#cfd6de] bg-white hover:border-brand/50")}>
                {tr("jen vybrané")}
              </button>
            </div>
            {picking && <ItemPicker items={items} off={offKeys} onPick={choose} />}
            {pick && pickNotes(pick).map((t) => (
              <p key={t} data-share-pick-note className="rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px] text-amber-900">
                {t}
              </p>
            ))}
            {!!pick?.leaks.length && (
              <div role="alert" data-share-leak className="rounded border-2 border-[#e9b949] bg-[#fffaf0] p-2 text-[12px] text-[#6b5a2a]">
                <p>{leakText(pick)}</p>
                <label className="mt-1.5 flex cursor-pointer items-center gap-2 font-semibold max-sm:min-h-[40px]">
                  <Check mark="agree" label={tr("Vím o tom, přesto poslat")} on={agreed} onChange={setAgreed} />
                  {tr("Vím o tom, přesto poslat")}
                </label>
              </div>
            )}
          </div>
        )}

        {limitOf && <LimitChoice rights={rights} onChange={(r) => (setRights(r), setMode("auto"))} />}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1 font-semibold">{tr("Platnost odkazu")}</p>
            <div className="flex flex-wrap gap-1.5">
              {[...SHARE_DAYS.map((d) => ({ v: d as number | null, l: d === 1 ? tr("1 den") : tr("{0} dní", d) })), { v: null, l: tr("bez omezení") }].map((o) => (
                <button
                  key={String(o.v)}
                  type="button"
                  onClick={() => setDays(o.v)}
                  className={cn("rounded-full border px-2.5 py-1 text-[12px]", days === o.v ? "border-brand bg-brand text-white" : "border-[#cfd6de] bg-white hover:border-brand/50")}
                >
                  {o.l}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11.5px] text-[#6b7785]">{days === null ? tr("Bez omezení: dokument zůstane v úložišti, dokud odkaz nezneplatníte.") : tr("Po vypršení se odkaz neotevře; stačí dokument sdílet znovu.")}</p>
          </div>
          <div className="space-y-2">
            <label className="block">
              <span className="font-semibold">{tr("Heslo (volitelné)")}</span>
              <input
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={tr("bez hesla")}
                autoComplete="off"
                aria-label={tr("Heslo k odkazu")}
                className="mt-1 w-full rounded border border-[#cfd6de] px-2 py-1.5 text-[12.5px] outline-none focus:border-brand"
              />
              <span className="mt-0.5 block text-[11.5px] text-[#6b7785]">{tr("Heslo pošlete jiným kanálem (SMS, telefon). Bez něj odkaz nikdo neotevře.")}</span>
            </label>
            <label className="block">
              <span className="font-semibold">{tr("Odesílatel (volitelné)")}</span>
              <input
                type="text"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  try {
                    localStorage.setItem(FROM_KEY, e.target.value);
                  } catch (bug0) {
                    noteBug(bug0, "share-dialog.ShareDialog.2");
                    /* ignore */
                  }
                }}
                placeholder={tr("např. Vít Volný, Mnástrojárna")}
                aria-label={tr("Jméno odesílatele")}
                className="mt-1 w-full rounded border border-[#cfd6de] px-2 py-1.5 text-[12.5px] outline-none focus:border-brand"
              />
            </label>
          </div>
        </div>

        {storeOk && !limited && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{tr("Kde je dokument:")}</span>
            {(
              [
                ["auto", tr("krátký odkaz (automaticky)")],
                ["link", tr("jen v odkazu (bez serveru)")],
                ["store", tr("v šifrovaném úložišti")],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setMode(v)} className={cn("rounded-full border px-2.5 py-1 text-[12px]", mode === v ? "border-brand bg-brand text-white" : "border-[#cfd6de] bg-white hover:border-brand/50")}>
                {l}
              </button>
            ))}
          </div>
        )}

        <div>
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <p className="font-semibold">{tr("Odkaz")}</p>
            {res && !busy && (
              <p className="text-[11.5px] text-[#6b7785]" data-share-info>
                <strong className={short ? "text-[#1f7a3d]" : "text-[#8a6d1f]"}>{tr("{0} znaků", res.url.length)}</strong> · {kb(res.bytes)} ·{" "}
                {res.mode === "link" ? tr("dokument je uložený jen v odkazu, na server se nic neposílá") : res.exp ? tr("zašifrováno v úložišti do {0}, klíč je jen v odkazu", fmtDate(res.exp)) : tr("zašifrováno v úložišti bez omezení platnosti, klíč je jen v odkazu")}
              </p>
            )}
          </div>
          {busy || short || revoked || hold ? (
            // krátký odkaz: jeden řádek; odkaz s kódem (36 znaků) se vejde na řádek i na telefonu (390 px), delší se zalomí
            <textarea
              readOnly
              value={shown}
              onFocus={(e) => e.target.select()}
              onCopy={used}
              rows={1}
              aria-label={tr("Sdílený odkaz")}
              data-share-mode={busy ? "" : res?.mode}
              data-share-short={busy || revoked || hold ? undefined : "1"}
              className={cn(
                "block w-full resize-none overflow-hidden break-all rounded-md border-2 border-brand/40 bg-white py-2 font-mono font-semibold leading-snug text-[#26303b] outline-none focus:border-brand sm:h-[2.7rem] sm:px-3",
                // odkaz s kódem: písmo podle šířky okna, aby se i 40 znaků (/en/s#…) vešlo na řádek telefonu (≥ 320 px)
                oneLine ? "h-[2.7rem] whitespace-nowrap px-2 text-[length:clamp(9px,calc((100vw_-_90px)/24),13.5px)] sm:text-[13.5px]" : "h-[4.1rem] px-3 text-[13.5px]",
                (busy || revoked || hold) && "border-[#cfd6de] font-normal text-[#8a95a3]",
              )}
            />
          ) : (
            <textarea
              readOnly
              value={shown}
              onFocus={(e) => e.target.select()}
              onCopy={used}
              rows={3}
              aria-label={tr("Sdílený odkaz")}
              data-share-mode={res?.mode}
              className="w-full resize-none rounded border border-[#cfd6de] bg-[#f7f9fb] px-2 py-1.5 font-mono text-[11px] leading-snug text-[#26303b] outline-none focus:border-brand"
            />
          )}
          {res?.code && !busy && !revoked && (
            // kód z odkazu po skupinách: dá se přečíst do telefonu nebo opsat; příjemce otevře …/s a zadá ho do dialogu
            <p className="mt-1 text-[11.5px] leading-relaxed text-[#6b7785]" data-share-code={res.code}>
              {tr("Kód:")}{" "}
              <strong className="select-all whitespace-nowrap font-mono text-[13px] tracking-wide text-[#26303b]">{groupShareCode(res.code)}</strong>
              {" – "}
              {tr("dá se přečíst nahlas nebo opsat (záleží na velikosti písmen). Příjemce může otevřít {0} a kód tam zadat.", res.url.slice(0, res.url.indexOf("#")).replace(/^https?:\/\//, ""))}
            </p>
          )}
          {proof && !busy && !revoked && !hold && <p role="status" data-share-proof={proof.ok ? 1 : 0} className={cn("mt-1 text-[12px]", proof.ok ? "text-emerald-700" : "rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-amber-900")}>{proof.text}</p>}
          {err && <p className="mt-1 rounded border border-brand/30 bg-[#fff7f6] px-2 py-1.5 text-[12px] text-brand">{err}</p>}
          {res?.note && !err && !busy && <p className="mt-1 rounded border border-[#e9d9a6] bg-[#fffaf0] px-2 py-1.5 text-[11.5px] text-[#8a6d1f]" data-share-note>{res.note}</p>}
          {longLink && !err && (
            <p className="mt-1 text-[11.5px] text-[#8a6d1f]">
              {tr("Dlouhý odkaz (")}{kb(res!.url.length)}{tr("): WhatsApp, e-mail, Teams a Slack ho přenesou, SMS ne. U e-mailu raději „Kopírovat odkaz“ a vložit do zprávy.")}
            </p>
          )}
          {res && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11.5px] text-[#6b7785]">
              <span>
                {tr("Platí do:")}{" "}<strong className="text-[#26303b]">{fmtDate(res.exp)}</strong>
                {res.password && tr(" · chráněno heslem")}
              </span>
              {res.mode === "self" && !revoked && !busy && (
                <button type="button" onClick={() => void revoke()} className="ml-auto rounded px-1.5 py-0.5 text-[11.5px] text-[#6b7785] underline decoration-dotted hover:bg-[#f2f4f7] hover:text-brand" title={tr("Smaže šifrovaný dokument ze serveru – odkaz přestane fungovat i těm, kdo ho už mají")}>
                  {tr("Zneplatnit odkaz")}
                </button>
              )}
            </p>
          )}
        </div>

        {res && !busy && !revoked && (
          <div>
            <p className="mb-1 font-semibold">{tr("QR kód")}</p>
            <ShareQr url={res.url} name={doc.name} onUsed={used} />
            {onQrSheet && !!doc.drawings?.length && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {/* vlna 25 kolo 4: roh listu pro QR (výkres qr … vpravo dole) – výběrem, bez psaní */}
                <label className="inline-flex items-center gap-1 text-[12px] text-[#4b5563]">
                  {tr("Umístění:")}
                  <select data-testid="qr-sheet-pos" value={qrPos} onChange={(e) => setQrPos(e.target.value)} className="rounded border border-[#d5dbe3] bg-white px-1.5 py-0.5 text-[12px] text-[#26303b]">
                    <option value="">{tr("u razítka (automaticky)")}</option>
                    <option value="vpravo dole">{tr("vpravo dole")}</option>
                    <option value="vlevo dole">{tr("vlevo dole")}</option>
                    <option value="vpravo nahoře">{tr("vpravo nahoře")}</option>
                    <option value="vlevo nahoře">{tr("vlevo nahoře")}</option>
                  </select>
                </label>
                <Btn
                  onClick={() => {
                    // QR na listu = odkaz opustil dialog (jde do PDF a tisku): už se nesmí smazat; dialog se zavře, jinak by změna
                    // listu vytvořila nový odkaz a ten, který QR nese, by jako nepoužitý zneplatnila
                    used();
                    // vlna 25 kolo 8 (jobfix): popisek QR podle obsahu odkazu (sdílený model / výkres) – výkres qr odkaz "…" ho převezme
                    rememberQrTarget({ url: res.url, name: doc.name, kind: "doc", view });
                    onQrSheet(res.url, qrPos || undefined);
                    onClose();
                  }}
                  title={tr("Vloží QR kód tohoto odkazu na aktivní list výkresu (vektorově, jde do PDF i tisku) – výkres qr odkaz \"…\"")}>
                  {tr("QR na list výkresu")}
                </Btn>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Btn primary disabled={off || busy} onClick={() => void copy("url")} title={tr("Zkopíruje odkaz do schránky")}>
            <span className="inline-flex items-center gap-1.5">
              <CadIcon name="copy" className="h-4 w-4" />
              {copied === "url" ? tr("Zkopírováno ✓") : tr("Kopírovat odkaz")}
            </span>
          </Btn>
          <Btn disabled={off || busy} onClick={whatsapp} title={tr("Otevře WhatsApp s připravenou zprávou")}>
            WhatsApp
          </Btn>
          <Btn disabled={off || busy} onClick={email} title={tr("Otevře nový e-mail s odkazem")}>
            E-mail
          </Btn>
          {canShare && (
            <Btn disabled={off || busy} onClick={() => void native()} title={tr("Nabídka sdílení systému (Teams, Messenger, Signal…)")}>
              {tr("Sdílet…")}
            </Btn>
          )}
          <Btn disabled={off || busy} onClick={() => void copy("msg")} title={tr("Zkopíruje hotový text zprávy s odkazem")}>
            {copied === "msg" ? tr("Zkopírováno ✓") : tr("Kopírovat zprávu")}
          </Btn>
        </div>

        <SentList onFlash={onFlash} />

        <p className="text-[11.5px] leading-relaxed text-[#6b7785]">
          <strong className="text-[#26303b]">{tr("Ochrana dokumentace:")}</strong>{" "}
          {storeOk
            ? tr("krátký odkaz: dokument se v prohlížeči zašifruje (AES-GCM) a na server jde jen šifrovaný; klíč je jen v odkazu za „#“, kterou prohlížeč na server nikdy neposílá. Po vypršení platnosti se soubor ze serveru smaže.")
            : tr("odkaz obsahuje dokument zkomprimovaný v části za „#“, kterou prohlížeč na server nikdy neposílá – dokument existuje jen ve zprávě, kterou pošlete.")}
          {" "}{tr("S heslem je odkaz bez hesla nečitelný.")}
        </p>
      </div>
    </Modal>
  );
}
