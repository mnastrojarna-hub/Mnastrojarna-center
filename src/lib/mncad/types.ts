/** Údaje, které databáze MCADu vrací správě (supabase-cad/migrations/20261228090000_cad_billing.sql). Částky v haléřích. */
export type FirmState = "free" | "trial" | "active" | "grace" | "unpaid" | "blocked";
export type PayRequest = { symbol: number; plan: string; months: number; total: number; due_on: string; overdue: boolean };
export type Person = { id: string; email: string; pays: boolean; added_at: string };
export type Plan = { code: string; name: string; month_price: number | null; members: number | null; compute_minutes: number | null };
export type Firm = {
  id: string; name: string; ico: string | null; email: string; plan: string; state: FirmState;
  /** konec placených věcí: ze zaplacených výzev nebo z licence; "infinity" = bez konce */
  until: string | null; granted_until: string | null; trial_until: string | null; seats: number | null; compute_used: number | null;
  blocked_reason: string | null; key_at: string | null; people: Person[]; overdue: number; to_pay: PayRequest[];
};
export type Payment = { ref: string; received_on: string; amount: number; symbol: number | null; problem: "symbol" | "castka" | "zaplaceno" | "zruseno" | "vraceno" };
/** přiřazená platba; `last` = jde vrátit (poslední zaplacená výzva firmy) */
export type Matched = { ref: string; received_on: string; amount: number; symbol: number; firm: string; last: boolean };
export type LogRow = { id: number; at: string; who: string | null; email: string | null; firm: string | null; what: string; data: Record<string, unknown> };
export type Overview = { enabled: boolean; account: string | null; plans: Plan[]; firms: Firm[]; unmatched: Payment[]; matched: Matched[]; log: LogRow[] };
export type Health = {
  reports: { open: number; new: number; week: number; last_at: string | null; days: { day: string; n: number }[] } | null;
  accounts: number; in_firms: number; compute: { month: string; minutes: number }[];
};
/** počítadlo používání na webu (website/public/cad/pocitadlo): den, týden, měsíc → počty */
export type UsageCount = { lide: number; agenti: number; navstevy: number };
export type Usage = { od: string | null; dnes: { d: string; t: string; m: string }; d: Record<string, UsageCount>; t: Record<string, UsageCount>; m: Record<string, UsageCount> };
export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };

export const UNLIMITED = "bez-omezeni";
export const STATES: FirmState[] = ["unpaid", "grace", "blocked", "trial", "active", "free"];
export const STATE_LABEL: Record<FirmState, string> = { unpaid: "Nezaplaceno", grace: "Po splatnosti", blocked: "Zablokováno", trial: "Zkušební doba", active: "Platí", free: "Zdarma" };
export const dayText = (iso: string | null | undefined): string => {
  if (iso === "infinity") return "bez konce";
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso ?? "");
  return m ? `${+m[3]}. ${+m[2]}. ${m[1]}` : "";
};
export const moneyText = (h: number): string =>
  new Intl.NumberFormat("cs-CZ", { style: "currency", currency: "CZK", minimumFractionDigits: h % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(h / 100);
/** číslo z pole s čárkou i tečkou; null = není to číslo v mezích */
export function num(text: string, min: number, max: number, decimals = 0): number | null {
  const t = text.replace(/\s/g, "").replace(",", ".");
  const v = +t;
  return /^\d+(\.\d+)?$/.test(t) && v >= min && v <= max && (t.split(".")[1] ?? "").length <= decimals ? v : null;
}
