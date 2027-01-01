"use client";
/**
 * Nízké pruhy nad pásem nástrojů (OK27-09): sdílený dokument a sestava z cloudu. Jsou součástí rozvržení – nic neleží pod nimi
 * ani v podrobnostech; pracovní plochy výkresu a 2D začínají níž o jejich výšku (`--cad-pruhy`).
 */
import { useEffect, useRef, useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import type { SharedHandover } from "@/cad/share-handover";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";
import { ShareHandoverBadge } from "../share-handover-badge";
import { ShareOriginBadge } from "../share-origin-badge";

export function InfoBars({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const root = el?.parentElement;
    if (!el || !root) return;
    const o = new ResizeObserver(() => root.style.setProperty("--cad-pruhy", `${el.offsetHeight}px`));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return (
    <div ref={ref} data-info-bars className="shrink-0">
      {children}
    </div>
  );
}

/** jeden řádek: název, krátká informace (uřízne se), tlačítka; zbytek pod „Podrobnosti“ */
export function InfoBar({ icon, title, short, buttons, details, onClose, closeLabel, className, ...rest }: { icon: "share" | "cloud" | "tarif"; title: string; short?: React.ReactNode; buttons?: React.ReactNode; details: React.ReactNode; onClose: () => void; closeLabel?: string } & Omit<React.HTMLAttributes<HTMLDivElement>, "title">) {
  const [open, setOpen] = useState(false);
  return (
    <div {...rest} className={cn("cad-pruh-info", className)} data-info-bar={icon}>
      <div className="cad-pruh-radek" role="status">
        <CadIcon name={icon === "share" ? "share" : icon === "tarif" ? "info" : "asmCache"} className="h-4 w-4 shrink-0 text-brand" />
        <p>
          <strong>{title}</strong>
          {short}
        </p>
        {buttons}
        <button type="button" data-info-more aria-expanded={open} onClick={() => setOpen((v) => !v)} className="cad-zas-tl">
          {tr("Podrobnosti")}
        </button>
        <button type="button" onClick={onClose} aria-label={closeLabel ?? tr("Skrýt")} title={closeLabel} className="cad-zas-x">
          <CadIcon name="x" className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="cad-pruh-vic" data-info-details hidden={!open}>
        {details}
      </div>
    </div>
  );
}

export type Shared = { from?: string; exp: number | null; origin?: string; storeId?: string; handover?: SharedHandover | null };
export function SharedBar({ shared, run, onSave, onClose }: { shared: Shared; run: (t: string) => Promise<string>; onSave: () => void; onClose: () => void }) {
  const until = shared.exp ? tr("platí do {0}", new Date(shared.exp).toLocaleDateString(cadLocale())) : tr("bez omezení platnosti");
  return (
    <InfoBar
      icon="share"
      title={tr("Sdílený dokument")}
      short={<span>{`${shared.from ? ` ${tr("od {0}", shared.from)}` : ""} · ${until}`}</span>}
      buttons={
        <>
          <ShareHandoverBadge h={shared.handover} />
          <button type="button" onClick={onSave} className="cad-zas-tl">
            {tr("Uložit kopii…")}
          </button>
        </>
      }
      onClose={onClose}
      details={
        <>
          <p>
            {shared.from ? `${tr("od {0}", shared.from)} · ` : ""}
            {until} {tr("· snímek – vaše úpravy se odesílateli nepromítnou")}
          </p>
          <ShareOriginBadge origin={shared.origin} storeId={shared.storeId} run={run} />
        </>
      }
    />
  );
}
