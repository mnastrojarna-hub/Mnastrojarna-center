"use client";
/**
 * Úvodní obrazovka CADu (vlna 26, UI26-09): velké ilustrace ve stylu B, skutečné náhledy ukázkových modelů, minimum textu.
 * Obrázky vyrábí scripts/cad-start-thumbs.mjs z jádra (public/cad/start: světlá a tmavá sada, načte se jen jedna).
 * Delší vysvětlení každé akce je ve vysvětlivce (title + popis pro čtečky).
 */
import { cadLocale, langMeta, tr } from "@/cad/i18n";
import { useEffect, useRef, useState } from "react";
import { loadRecent, loadSettings, removeRecent, type RecentDoc } from "@/cad/settings";
import { isUnlocked, notifyVault, persistMode, restoreSession, unlock, VAULT_EVENT } from "@/cad/vault";
import { startArt, type StartArt } from "@/cad/w26start/art";
import { useResolvedTheme } from "@/cad/w25gui216/use-cad-theme";
import { CAD_LINKS } from "@/content/cad-links";
import { cn } from "@/lib/cn";
import { LogoMark } from "../logo";
import { CadIcon } from "./cad-icons";
import { ShareCodeField, type OpenShareInput } from "./share-code-dialog";
import s from "./start-screen.module.css";
import { Kbd } from "./ui";

export type StartAction = {
  id: string;
  label: string;
  /** celé vysvětlení (vysvětlivka) */
  desc: string;
  /** nejvýš pár slov pod názvem (hlavní akce) */
  short?: string;
  art: StartArt;
  run: () => void;
  kbd?: string;
};

function Pic({ name, dark, w, h, lazy, className }: { name: StartArt; dark: boolean; w: number; h: number; lazy?: boolean; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- malé hotové obrázky (webp), bez optimalizátoru i ve statickém exportu
  return <img src={startArt(name, dark)} alt="" width={w} height={h} decoding="async" loading={lazy ? "lazy" : undefined} draggable={false} className={className} />;
}

export function StartScreen({
  actions,
  secondary = [],
  examples,
  onOpenRecent,
  onOpenShare,
  onClose,
  onDisable,
}: {
  /** hlavní akce – první je největší karta */
  actions: StartAction[];
  /** další akce (ozubení, knihovna, paleta, nastavení, dokumentace…) – řada velkých ikon */
  secondary?: StartAction[];
  examples: { id: string; label: string; short: string; art: StartArt; run: () => void }[];
  onOpenRecent: (r: RecentDoc) => void;
  /** otevře sdílený dokument podle ručně zadaného kódu (nebo vloženého odkazu); null = otevřeno, jinak text chyby */
  onOpenShare?: OpenShareInput;
  onClose: () => void;
  onDisable: () => void;
}) {
  const dark = useResolvedTheme(loadSettings().theme) === "dark";
  const [recent, setRecent] = useState<RecentDoc[]>([]);
  const [mode, setMode] = useState<"none" | "encrypted">("none");
  const [unlocked, setUnlocked] = useState(false);
  const [pass, setPass] = useState("");
  const [passErr, setPassErr] = useState<string | null>(null);
  useEffect(() => {
    const refresh = () => {
      setMode(persistMode());
      setUnlocked(isUnlocked());
      void loadRecent().then(setRecent);
    };
    refresh();
    // po F5 v téže kartě je klíč v relaci – bez obnovení by se tu odemčené úložiště hlásilo jako zamčené
    if (persistMode() === "encrypted" && !isUnlocked()) void restoreSession().then((k) => k && refresh());
    window.addEventListener(VAULT_EVENT, refresh);
    return () => window.removeEventListener(VAULT_EVENT, refresh);
  }, []);
  // Esc = Pokračovat v práci (dřív jen napsané na tlačítku); rozepsané pole ani otevřený dialog nad obrazovkou neruší
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing || (t && t !== document.body && !root.current?.contains(t))) return;
      if (t instanceof HTMLInputElement && t.value && t.type !== "checkbox") return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      e.stopPropagation();
      close.current();
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);
  const tryUnlock = async () => {
    if (await unlock(pass)) {
      setPass("");
      setPassErr(null);
      notifyVault();
    } else setPassErr(tr("Nesprávné heslo."));
  };
  return (
    <div className={cn("fixed inset-0 z-[65]", s.root)} data-start-screen ref={root} data-theme={dark ? "dark" : "light"}>
      <header className={s.head}>
        <LogoMark className={s.logo} />
        <span className={s.brand}>
          {tr("Mnástrojárna")} <b>CAD</b>
        </span>
        <span className={s.grow} />
        <a href={langMeta().docs} target="_blank" rel="noopener" title={tr("Dokumentace a návod k obsluze (otevře se v nové záložce)")} className={s.headLink}>
          {tr("Návod a dokumentace")}
        </a>
        <a href={CAD_LINKS.pdf} download title={tr("Příručka PDF ke stažení")} className={cn(s.headLink, s.wide)}>
          {tr("Příručka PDF")}
        </a>
        <button type="button" onClick={onClose} title={tr("Esc")} className={s.cont}>
          {tr("Pokračovat v práci")}
        </button>
      </header>
      <div className={s.scroll}>
        <main className={s.page}>
          <section aria-label={tr("Začít")} className={s.main}>
            {actions.map((a, i) => (
              <button key={a.id} type="button" onClick={a.run} title={a.kbd ? `${a.desc} (${a.kbd})` : a.desc} data-start-action={a.id} className={cn(s.card, i === 0 && s.hero)}>
                <Pic name={a.art} dark={dark || i === 0} w={640} h={440} className={s.cardPic} />
                <span className={s.cardText}>
                  <span className={s.cardName}>{a.label}</span>
                  {a.short && <span className={s.cardShort}>{a.short}</span>}
                </span>
              </button>
            ))}
          </section>

          {secondary.length > 0 && (
            <section aria-label={tr("Nástroje a nápověda")} className={s.tools}>
              {secondary.map((a) => (
                <button key={a.id} type="button" onClick={a.run} title={a.kbd ? `${a.desc} (${a.kbd})` : a.desc} data-start-action={a.id} className={s.tool}>
                  <Pic name={a.art} dark={dark} w={176} h={144} className={s.toolPic} />
                  <span className={s.toolName}>{a.label}</span>
                </button>
              ))}
            </section>
          )}

          <div className={s.lower} data-recent={recent.length > 0 || undefined}>
            <section aria-labelledby="mn-start-ex">
              <h2 id="mn-start-ex" className={s.h2}>
                {tr("Ukázkové modely")}
              </h2>
              <div className={s.examples}>
                {examples.map((e, i) => (
                  <button key={e.id} type="button" onClick={e.run} data-start-example={e.id} data-wide={i === 0 || undefined} className={s.example}>
                    <Pic name={e.art} dark={dark} w={i === 0 ? 840 : 480} h={i === 0 ? 560 : 320} lazy className={s.examplePic} />
                    <span className={s.exampleName}>{e.label}</span>
                    <span className={s.exampleShort}>{e.short}</span>
                  </button>
                ))}
              </div>
            </section>

            <aside>
              <h2 className={s.h2}>{tr("Nedávné")}</h2>
              {mode === "encrypted" && !unlocked && (
                <div className={s.panel}>
                  <Pic name="recent" dark={dark} w={220} h={160} className={s.panelPic} />
                  <div className={s.panelBody}>
                    <p>{tr("Rozpracovaná práce je uložená šifrovaně. Zadejte heslo úložiště:")}</p>
                    <div className={s.unlock}>
                      <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void tryUnlock()} placeholder={tr("Heslo úložiště")} aria-label={tr("Heslo úložiště")} aria-invalid={!!passErr} className={s.input} />
                      <button type="button" onClick={() => void tryUnlock()} className={s.primary}>
                        {tr("Odemknout")}
                      </button>
                    </div>
                    {passErr && (
                      <p role="alert" className={s.error}>
                        {passErr}
                      </p>
                    )}
                  </div>
                </div>
              )}
              {mode === "encrypted" && unlocked && recent.length === 0 && (
                <div className={s.panel}>
                  <Pic name="recent" dark={dark} w={220} h={160} className={s.panelPic} />
                  <p className={s.panelBody}>{tr("Zatím žádné soubory. Vše, co uložíte nebo otevřete, se objeví tady (šifrovaně, jen pro vás).")}</p>
                </div>
              )}
              {recent.length > 0 && (
                <ul className={s.recents}>
                  {recent.map((r) => (
                    <li key={r.id} className={s.recent}>
                      <button type="button" onClick={() => onOpenRecent(r)} className={s.recentOpen}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- data URL náhledu z canvasu */}
                        {r.thumb ? <img src={r.thumb} alt="" width={160} height={120} className={s.recentPic} /> : <Pic name={r.kind === "assembly" ? "asm" : r.kind === "draft" ? "draft" : "part"} dark={dark} w={640} h={440} className={cn(s.recentPic, s.recentArt)} />}
                        <span className={s.recentText}>
                          <span className={s.recentName}>{r.name}</span>
                          <span className={s.recentMeta}>
                            {r.kind === "assembly" ? tr("Sestava") : r.kind === "draft" ? tr("2D výkres") : tr("Díl")}, {r.features} {r.kind === "assembly" ? "komp." : r.kind === "draft" ? tr("entit") : tr("prvků")}
                          </span>
                          <span className={s.recentMeta}>{new Date(r.at).toLocaleString(cadLocale(), { dateStyle: "short", timeStyle: "short" })}</span>
                        </span>
                      </button>
                      <button type="button" title={tr("Odebrat ze seznamu")} aria-label={tr("Odebrat ze seznamu")} onClick={() => void removeRecent(r.id).then(loadRecent).then(setRecent)} className={s.recentDel}>
                        <CadIcon name="x" className="h-5 w-5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {mode === "none" && (
                <div className={s.panel} data-start-privacy>
                  <Pic name="recent" dark={dark} w={220} h={160} className={s.panelPic} />
                  <div className={s.panelBody}>
                    <strong>{tr("Ochrana dokumentace:")}</strong> {tr("prohlížeč nic neukládá. Po zavření karty zůstanou jen soubory, které si uložíte.")}
                    <details className={s.more}>
                      <summary>{tr("Víc o ochraně")}</summary>
                      {tr("Rozpracovaná práce žije jen v této kartě a v souborech ve vašem počítači (.mncad, STEP). Seznam nedávných souborů zapnete v Nastavení → Soubory: šifrované úložiště s heslem.")}
                    </details>
                  </div>
                </div>
              )}
              {onOpenShare && (
                <div className={cn(s.panel, s.share)}>
                  <Pic name="share" dark={dark} w={176} h={144} className={s.panelPic} />
                  <div className={s.panelBody}>
                    <label htmlFor="mn-share-code">
                      <strong>{tr("Máte kód sdíleného dokumentu?")}</strong>
                    </label>
                    <ShareCodeField onOpen={onOpenShare} className={s.shareForm} />
                  </div>
                </div>
              )}
              <section aria-labelledby="mn-start-help" className={s.help}>
                <h2 id="mn-start-help" className={s.h2}>
                  {tr("Nápověda a tipy")}
                </h2>
                <ul className={s.tips}>
                  <li title={tr("otevře paletu příkazů – napište „díra“, „výkres“, „zaoblit“…")}>
                    <Pic name="keys" dark={dark} w={176} h={144} lazy />
                    <span>{tr("Najde každý příkaz")}</span>
                  </li>
                  <li title={tr("Pravé tlačítko na plochu, hranu, bod nebo komponentu otevře nabídku s úpravami pro danou entitu.")}>
                    <Pic name="mouse" dark={dark} w={176} h={144} lazy />
                    <span>{tr("Pravé tlačítko = úpravy")}</span>
                  </li>
                  <li title={tr("Do každého číselného pole lze psát výrazy (25/2) i vazby na proměnné (=d1*2).")}>
                    <Pic name="fx" dark={dark} w={176} h={144} lazy />
                    <span>{tr("Výrazy v každém poli")}</span>
                  </li>
                  <li title={tr("Výkres z modelu: karta Výkres → Nový výkres. Kusovník se přidá automaticky u sestav.")}>
                    <Pic name="sheet" dark={dark} w={176} h={144} lazy />
                    <span>{tr("Výkres: karta Výkres")}</span>
                  </li>
                </ul>
              </section>
            </aside>
          </div>

          <p className={s.foot}>
            <span>
              <strong>{tr("Nevíte si rady?")}</strong>{" "}
              <a href={langMeta().docs} target="_blank" rel="noopener">
                {tr("Dokumentace a návod k obsluze")}
              </a>
              {", "}
              <a href={CAD_LINKS.pdf} download>
                {tr("příručka PDF ke stažení")}
              </a>
            </span>
            <label className={s.never}>
              <input type="checkbox" onChange={(e) => e.target.checked && onDisable()} />
              {tr("Nezobrazovat při spuštění (lze zapnout v Nastavení)")}
            </label>
          </p>
        </main>
      </div>
    </div>
  );
}
