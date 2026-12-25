"use client";

import { cadLocale, langMeta, tr } from "@/cad/i18n";
import { useEffect, useState } from "react";
import { loadRecent, removeRecent, type RecentDoc } from "@/cad/settings";
import { isUnlocked, notifyVault, persistMode, unlock, VAULT_EVENT } from "@/cad/vault";
import { CAD_LINKS } from "@/content/cad-links";
import { cn } from "@/lib/cn";
import { LogoMark } from "../logo";
import { CadIcon, type CadIconName, type Tone } from "./cad-icons";
import { ShareCodeField, type OpenShareInput } from "./share-code-dialog";
import { Kbd } from "./ui";

type Action = { id: string; label: string; desc: string; icon: CadIconName; tone: Tone; run: () => void; kbd?: string };

/** Úvodní obrazovka (jako Start Page v ZW3D / Inventoru): šablony, nedávné soubory, ukázky. */
export function StartScreen({
  actions,
  secondary = [],
  examples,
  onOpenRecent,
  onOpenShare,
  onClose,
  onDisable,
}: {
  /** hlavní šablony (díl, sestava, výkres) – velké karty */
  actions: Action[];
  /** další akce (otevřít, knihovna, paleta, nastavení, dokumentace) – kompaktní řádek */
  secondary?: Action[];
  examples: { id: string; label: string; run: () => void }[];
  onOpenRecent: (r: RecentDoc) => void;
  /** otevře sdílený dokument podle ručně zadaného kódu (nebo vloženého odkazu); null = otevřeno, jinak text chyby */
  onOpenShare?: OpenShareInput;
  onClose: () => void;
  onDisable: () => void;
}) {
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
    window.addEventListener(VAULT_EVENT, refresh);
    return () => window.removeEventListener(VAULT_EVENT, refresh);
  }, []);
  const tryUnlock = async () => {
    if (await unlock(pass)) {
      setPass("");
      setPassErr(null);
      notifyVault();
    } else setPassErr(tr("Nesprávné heslo."));
  };
  return (
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#eef1f5] text-[#1f2933]">
      <header className="flex h-12 shrink-0 items-center gap-3 bg-gradient-to-b from-[#262b31] to-[#1c2025] px-5 text-white">
        <LogoMark className="h-12 w-12" />
        <span className="font-display text-[15px] font-bold uppercase tracking-tight">
          {tr("Mnástrojárna")}{" "}<span className="text-brand">CAD</span>
        </span>
        <span className="hidden text-[12px] text-white/50 sm:inline">{tr("· parametrický 3D/2D CAD · díly · sestavy · výkresy · formy")}</span>
        <span className="flex-1" />
        <a href={langMeta().docs} target="_blank" rel="noopener" title={tr("Dokumentace a návod k obsluze (otevře se v nové záložce)")} className="hidden items-center gap-1.5 rounded border border-white/20 px-3 py-1 text-[12px] hover:bg-white/10 sm:inline-flex">
          <CadIcon name="info" className="h-8 w-8" />
          {tr("Návod a dokumentace")}
        </a>
        <a href={CAD_LINKS.pdf} download title={tr("Příručka PDF ke stažení")} className="hidden items-center gap-1.5 rounded border border-white/20 px-3 py-1 text-[12px] hover:bg-white/10 md:inline-flex">
          <CadIcon name="drawing" className="h-8 w-8" />
          {tr("Příručka PDF")}
        </a>
        <button type="button" onClick={onClose} className="rounded border border-white/20 px-3 py-1 text-[12px] hover:bg-white/10">
          {tr("Pokračovat v práci")}{" "}<Kbd k={tr("Esc")} />
        </button>
      </header>
      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-8 overflow-y-auto p-6 lg:grid-cols-[1fr_380px] lg:p-10">
        <section>
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b7785]">{tr("Začít")}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {actions.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={a.run}
                className="group flex items-start gap-3 rounded-lg border border-[#d5dbe2] bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-md"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md bg-[#f3f6f9] group-hover:bg-brand/10">
                  <CadIcon name={a.icon} tone={a.tone} className="h-12 w-12" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold">{a.label}</span>
                  <span className="block text-[11.5px] leading-snug text-[#6b7785]">{a.desc}</span>
                  {a.kbd && (
                    <span className="mt-1 block">
                      <Kbd k={a.kbd} />
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>

          {secondary.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {secondary.map((a) => (
                <button key={a.id} type="button" onClick={a.run} title={a.desc} className="inline-flex items-center gap-1.5 rounded-md border border-[#d5dbe2] bg-white px-3 py-1.5 text-[12.5px] text-[#26303b] hover:border-brand/50 hover:text-brand">
                  <CadIcon name={a.icon} tone={a.tone} className="h-8 w-8" />
                  {a.label}
                  {a.kbd && <Kbd k={a.kbd} />}
                </button>
              ))}
            </div>
          )}

          {onOpenShare && <ShareCodeField onOpen={onOpenShare} label={tr("Máte kód sdíleného dokumentu?")} className="mt-4" />}

          <h2 className="mb-3 mt-8 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b7785]">{tr("Ukázkové modely")}</h2>
          <div className="flex flex-wrap gap-2">
            {examples.map((e) => (
              <button key={e.id} type="button" onClick={e.run} className="rounded-full border border-[#d5dbe2] bg-white px-3.5 py-1.5 text-[12.5px] hover:border-brand hover:text-brand">
                {e.label}
              </button>
            ))}
          </div>

          <h2 className="mb-3 mt-8 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b7785]">{tr("Nápověda a tipy")}</h2>
          <ul className="grid gap-2 text-[12.5px] text-[#3c4856] sm:grid-cols-2">
            <li className="rounded-md border border-brand/30 bg-[#fff7f6] p-3 sm:col-span-2">
              <strong className="text-[#1f2933]">{tr("Nevíte si rady?")}</strong>{" "}
              <a href={langMeta().docs} target="_blank" rel="noopener" className="font-medium text-brand underline-offset-2 hover:underline">
                {tr("Dokumentace a návod k obsluze")}
              </a>{" "}
              {tr("(24 kapitol, postupy krok za krokem, FAQ) ·")}{" "}
              <a href={CAD_LINKS.pdf} download className="font-medium text-brand underline-offset-2 hover:underline">
                {tr("příručka PDF ke stažení")}
              </a>{" "}
              {tr("· v programu tlačítko")}{" "}<strong>{tr("Nápověda")}</strong> {tr("vpravo nahoře.")}
            </li>
            <li className="rounded-md border border-[#e3e8ee] bg-white p-3">
              <Kbd k="Ctrl+K" /> {tr("otevře paletu příkazů – napište „díra“, „výkres“, „zaoblit“…")}
            </li>
            <li className="rounded-md border border-[#e3e8ee] bg-white p-3">{tr("Pravé tlačítko na plochu, hranu, bod nebo komponentu otevře nabídku s úpravami pro danou entitu.")}</li>
            <li className="rounded-md border border-[#e3e8ee] bg-white p-3">{tr("Do každého číselného pole lze psát výrazy (")}<code>25/2</code>{tr(") i vazby na proměnné (")}<code>=d1*2</code>).</li>
            <li className="rounded-md border border-[#e3e8ee] bg-white p-3">{tr("Výkres z modelu: karta Výkres → Nový výkres. Kusovník se přidá automaticky u sestav.")}</li>
          </ul>
        </section>

        <aside>
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6b7785]">{tr("Nedávné")}</h2>
          {mode === "none" && (
            <p className="rounded-md border border-dashed border-[#cdd5de] bg-white/60 p-4 text-[12.5px] leading-relaxed text-[#6b7785]">
              <strong className="text-[#1f2933]">{tr("Ochrana dokumentace:")}</strong> {tr("v prohlížeči se nic neukládá – rozpracovaná práce žije jen v této kartě a v souborech, které si uložíte do svého počítače (")}<code>.mncad</code>{tr(", STEP). Po zavření karty nic nezůstane. Šifrované úložiště s heslem lze zapnout v Nastavení → Soubory.")}
            </p>
          )}
          {mode === "encrypted" && !unlocked && (
            <div className="rounded-md border border-[#d5dbe2] bg-white p-4">
              <p className="text-[12.5px] text-[#3c4856]">{tr("Rozpracovaná práce je uložená šifrovaně. Zadejte heslo úložiště:")}</p>
              <div className="mt-2 flex gap-2">
                <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void tryUnlock()} placeholder={tr("Heslo úložiště")} aria-label={tr("Heslo úložiště")} className="min-w-0 flex-1 rounded border border-[#cfd6de] px-2 py-1.5 text-[13px] outline-none focus:border-brand" />
                <button type="button" onClick={() => void tryUnlock()} className="rounded bg-brand px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-brand-600">
                  {tr("Odemknout")}
                </button>
              </div>
              {passErr && <p className="mt-1 text-[12px] text-brand">{passErr}</p>}
            </div>
          )}
          {mode === "encrypted" && unlocked && recent.length === 0 && <p className="rounded-md border border-dashed border-[#cdd5de] bg-white/60 p-4 text-[12.5px] text-[#6b7785]">{tr("Zatím žádné soubory. Vše, co uložíte nebo otevřete, se objeví tady (šifrovaně, jen pro vás).")}</p>}
          <ul className="space-y-1.5">
            {recent.map((r) => (
              <li key={r.id} className="group flex items-center gap-3 rounded-md border border-[#e3e8ee] bg-white p-2 hover:border-brand/40">
                <button type="button" onClick={() => onOpenRecent(r)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className="grid h-10 w-12 shrink-0 place-items-center overflow-hidden rounded bg-[#f3f6f9]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- data URL náhledu z canvasu */}
                    {r.thumb ? <img src={r.thumb} alt="" className="h-full w-full object-cover" /> : <CadIcon name={r.kind === "assembly" ? "layers" : r.kind === "draft" ? "polyline" : "cube"} tone="create" className="h-5 w-5" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium">{r.name}</span>
                    <span className="block text-[11px] text-[#8a95a3]">
                      {r.kind === "assembly" ? tr("Sestava") : r.kind === "draft" ? tr("2D výkres") : tr("Díl")} · {r.features} {r.kind === "assembly" ? "komp." : r.kind === "draft" ? tr("entit") : tr("prvků")} · {new Date(r.at).toLocaleString(cadLocale(), { dateStyle: "short", timeStyle: "short" })}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  title={tr("Odebrat ze seznamu")}
                  onClick={() => {
                    void removeRecent(r.id).then(loadRecent).then(setRecent);
                  }}
                  className="hidden rounded p-1 text-[#8a95a3] hover:text-brand group-hover:block"
                >
                  <CadIcon name="x" className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <label className={cn("mt-6 flex cursor-pointer items-center gap-2 text-[12px] text-[#6b7785]")}>
            <input type="checkbox" className="accent-[#E03930]" onChange={(e) => e.target.checked && onDisable()} />
            {tr("Nezobrazovat při spuštění (lze zapnout v Nastavení)")}
          </label>
        </aside>
      </div>
    </div>
  );
}
