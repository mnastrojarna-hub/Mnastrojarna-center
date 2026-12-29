"use client";
/** Společné kousky účtu (vlna 28): stav z paměti, štítek stavu, spuštění akce s hláškou. */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { BillingError, billingEmpty, billingSnap, billingText, loadMe, onBilling, startBilling, type BillingMe, type BillingSnap, type BillingState } from "@/cad/w28tarify/api";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { SESSION_KEY } from "@/cad/w28tarify/config";
import { stateLabel } from "@/cad/w28tarify/state";
import { reportGuiError } from "../gui-error-report";
import { inputCls } from "../ui";

export const useBilling = (): BillingSnap => useSyncExternalStore(onBilling, billingSnap, billingEmpty);
/** jednou v aplikaci: hlídá hlavní vypínač a přihlášení v jiné kartě */
export function useBillingStart(): BillingSnap {
  useEffect(() => {
    const stop = startBilling();
    const other = (e: StorageEvent) => e.key === SESSION_KEY && !!e.newValue !== !!e.oldValue && billingSnap().on && void loadMe();
    window.addEventListener("storage", other);
    return () => {
      stop();
      window.removeEventListener("storage", other);
    };
  }, []);
  return useBilling();
}

export const poleCls = `${inputCls} max-sm:min-h-[44px] max-sm:text-[16px]`;
export const TONE: Record<BillingState, string> = {
  active: "border-[#b7dfc3] bg-[#effaf2] text-[#1e6b3a]",
  trial: "border-[#cfd6de] bg-[#eef2f6] text-[#1f2933]",
  free: "border-[#cfd6de] bg-white text-[#4a5664]",
  grace: "border-[#f1d9a7] bg-[#fff8e6] text-[#7a5600]",
  unpaid: "border-brand/40 bg-brand/5 text-[#b42318]",
  blocked: "border-brand/40 bg-brand/5 text-[#b42318]",
};
export const StateBadge = ({ s }: { s: BillingState }) => (
  <span data-billing-state={s} className={cn("inline-block shrink-0 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold", TONE[s])}>
    {stateLabel(s)}
  </span>
);

/** Akce proti serveru: jedna najednou, chyba slovy pod tlačítkem; závada serveru (ne špatné zadání) se nahlásí. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const act = useCallback(async (fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setErr(billingText(e));
      if (!(e instanceof BillingError) || e.kind === "server") reportGuiError("share.billing", e);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, err, setErr, act };
}
export const Err = ({ children }: { children: string | null }) =>
  children ? (
    <p role="alert" data-billing-error className="rounded border border-brand/40 bg-brand/5 px-2.5 py-1.5 text-[12.5px] text-[#b42318]">
      {children}
    </p>
  ) : null;

/** údaj s tlačítkem Kopírovat (na telefonu nejde naskenovat QR z vlastní obrazovky) */
export function CopyRow({ k, v, copy }: { k: string; v: string; copy?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2 border-b border-[#e3e8ee] py-1 last:border-0">
      <span className="min-w-0 flex-1 break-words text-[13.5px] font-semibold tabular-nums">
        <span className="block text-[12px] font-normal text-[#6b7785]">{k}</span>
        {v}
      </span>
      {copy && (
        <button
          type="button"
          className="cad-btn rounded border border-[#cfd6de] bg-white px-2 py-1 text-[12px] hover:bg-[#eef2f6]"
          aria-label={`${tr("Kopírovat")}: ${k}`}
          onClick={() => void navigator.clipboard.writeText(copy).then(() => setDone(true)).catch((e) => quiet(e, "w28tarify.copy", undefined))}
        >
          {done ? tr("Zkopírováno") : tr("Kopírovat")}
        </button>
      )}
    </div>
  );
}

/** kdo to má ve firmě vyřídit; kontakt pro platby vidí výzvu přímo */
export const payText = (me: BillingMe): string => (me.payer || !me.firm || (me.state !== "grace" && me.state !== "unpaid") ? "" : me.pay_contact ? tr("Firma nemá zaplaceno, obraťte se na {0}.", me.pay_contact) : tr("Firma nemá zaplaceno."));
