/** Slova ke stavu firmy, částky a dny (vlna 28). Stav počítá databáze. */
import { cadLocale, tr } from "../i18n";
import type { BillingMe, BillingState } from "./api";

export const STATES: BillingState[] = ["unpaid", "grace", "blocked", "trial", "active", "free"];
export function stateLabel(s: BillingState): string {
  switch (s) {
    case "active":
      return tr("Zaplaceno");
    case "trial":
      return tr("Zkušební doba");
    case "grace":
      return tr("Po splatnosti");
    case "unpaid":
      return tr("Nezaplaceno");
    case "blocked":
      return tr("Zablokováno");
    default:
      return tr("Zdarma");
  }
}
/** den z databáze (RRRR-MM-DD) v zápisu jazyka stránky */
export const dayText = (iso: string | null | undefined): string => {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso ?? "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(cadLocale()) : "";
};
/** haléře → „1 210 Kč“ */
export const moneyText = (h: number): string => new Intl.NumberFormat(cadLocale(), { style: "currency", currency: "CZK", minimumFractionDigits: h % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(h / 100);

/** co stav znamená, jednou až dvěma větami */
export function stateText(me: BillingMe): string {
  switch (me.state) {
    case "active":
      return tr("Zaplaceno do {0}.", dayText(me.until));
    case "trial":
      return tr("Tarif si zkoušíte zdarma do {0}. Potom se bez zaplacení vrátí tarif Zdarma.", dayText(me.until));
    case "grace":
      return tr("Zaplacené období skončilo {0}. Vše běží dál do {1}, potom se placené věci vypnou.", dayText(me.paid_until), dayText(me.until));
    case "unpaid":
      return me.paid_until ? tr("Zaplacené období skončilo {0}. Placené věci jsou vypnuté, vaše data zůstávají. Po zaplacení se vše samo zapne.", dayText(me.paid_until)) : tr("Tarif se zapne po zaplacení. Do té doby platí tarif Zdarma.");
    case "blocked":
      return me.blocked_reason ? tr("Placené věci jsou vypnuté. Důvod: {0}. Vaše data zůstávají.", me.blocked_reason.replace(/\.\s*$/, "")) : tr("Placené věci jsou vypnuté. Vaše data zůstávají.");
    default:
      return tr("Modelování, výkresy i výstupy fungují jako dosud, bez placení.");
  }
}
