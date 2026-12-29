"use client";
/** Stav licence v aplikaci: malý štítek v horní liště a pruh, jen když je potřeba něco udělat (vlna 28, TA28-03). */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import type { BillingMe, BillingSnap, BillingState } from "@/cad/w28tarify/api";
import { dayText, moneyText, stateLabel, stateText } from "@/cad/w28tarify/state";
import { InfoBar } from "../w27oznameni/info-bars";
import { payText, useBilling } from "./parts";

const DOT: Record<BillingState, string> = { active: "bg-emerald-500", trial: "bg-sky-400", free: "bg-white/40", grace: "bg-amber-400", unpaid: "bg-brand", blocked: "bg-brand" };
const short = (me: BillingMe) => (me.until ? `${stateLabel(me.state!)} · ${tr("do {0}", dayText(me.until))}` : stateLabel(me.state!));

/** na telefonu je místo štítku řádek v nabídce Soubor */
export function BillingChip({ onClick }: { onClick: () => void }) {
  const { me, email } = useBilling();
  if (!email || !me?.enabled) return null;
  return (
    <button type="button" data-billing-chip={me.state} onClick={onClick} title={`${tr("Můj účet")}: ${stateText(me)}`} className="mr-1 flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-1 text-[11.5px] text-white/75 hover:bg-white/10 hover:text-white max-lg:hidden">
      <span className={cn("h-2 w-2 rounded-full", DOT[me.state!])} />
      {stateLabel(me.state!)}
    </button>
  );
}
/** popisek řádku v nabídce Soubor; null = účty jsou vypnuté a řádek tam není */
export const billingMenuLabel = (b: BillingSnap): string | null => (!b.on ? null : !b.email ? tr("Přihlásit se…") : b.me ? `${tr("Můj účet")}: ${short(b.me)}` : tr("Můj účet"));

export function BillingBar({ onOpen }: { onOpen: () => void }) {
  const { me, email } = useBilling();
  const [hidden, setHidden] = useState("");
  const st = me?.state;
  if (!email || !me?.firm || (st !== "grace" && st !== "unpaid" && st !== "blocked")) return null;
  const key = `${st} ${me.until}`;
  if (hidden === key) return null;
  const sum = (me.to_pay ?? []).reduce((s, r) => s + r.total, 0);
  return (
    <InfoBar
      data-billing-bar={st}
      icon="tarif"
      title={stateLabel(st)}
      short={<span>{st === "grace" ? ` · ${tr("vše běží do {0}", dayText(me.until))}` : ` · ${tr("placené věci jsou vypnuté")}`}</span>}
      buttons={
        <button type="button" onClick={onOpen} className="cad-zas-tl">
          {sum ? tr("Zaplatit {0}", moneyText(sum)) : tr("Zobrazit")}
        </button>
      }
      details={<p>{`${stateText(me)} ${payText(me)}`}</p>}
      onClose={() => setHidden(key)}
    />
  );
}
