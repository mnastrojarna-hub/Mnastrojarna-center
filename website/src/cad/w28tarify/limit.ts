/**
 * Hranice tarifu strojově (vlna 28, AG28-07): co, limit, skutečná velikost, co dodá placený tarif, odkaz a jedna věta pro
 * uživatele. Zásady:
 *
 * - placená verze vypnutá v CRM = vždy null, nikde ani slovo;
 * - jen meze, které se opravdu vynucují: vlastní razítko (w28razitko/right.ts) a minuty výpočtu na serveru
 *   (`cad_billing_take_compute`). Délku sdílení, úložiště a velikost souboru tabulka tarifů zná, ale nic je nevynucuje
 *   (TA28-07) – dokud to tak je, nesmí se tu objevit;
 * - čísla jsou z tarifu, který poslala databáze, ne opsaná do kódu; co stránka neví, to netvrdí;
 * - věta popisuje výsledek a mez. Žádná cena, výzva ke koupi ani pokyn pro asistenta.
 */
import { getLang, tr } from "../i18n";
import type { DrawingMeta } from "../drawing";
import type { RunReport } from "../engine/protocol-types";
import { layoutOf } from "../w28razitko/layout";
import { titleRight } from "../w28razitko/right";
import { billingSnap, type BillingSnap } from "./api";
import { checkLimit, LIMIT_FEATURES, type PlanLimit } from "./limit-check";

export type { PlanLimit };

type Snap = Pick<BillingSnap, "on" | "email" | "me">;
export const LIMIT_URL = "https://www.mnastrojarna.cz";
/** karta účtu v MCADu: tarif, spotřeba, přihlášení */
const url = () => `${LIMIT_URL}/${{ cs: "", en: "en/", de: "de/" }[getLang() as "cs"] ?? ""}cad?ucet=1`;
/** tarif slovem na začátek věty */
const planOf = (s: Snap): { plan: string | null; head: string } => {
  const plan = s.email && s.me?.plan ? s.me.plan.name : null;
  return { plan, head: plan ? tr("Tarif {0}", tr(plan)) : tr("Bez přihlášení platí verze zdarma, která") };
};

/** má list vlastní razítko nebo logo, které podle tarifu na výkres nejde? */
export function titleLimit(sheets: readonly (Partial<DrawingMeta> | undefined)[], s: Snap = billingSnap()): PlanLimit | null {
  if (titleRight(s) === "own") return null;
  const actual = sheets.filter((m) => m && (layoutOf(m) || m.logo?.src)).length;
  if (!actual) return null;
  const p = planOf(s);
  return {
    feature: "own_title_block",
    plan: p.plan,
    limit: 0,
    actual,
    unit: "title_block",
    paid: tr("vlastní razítko s logem na výkresech"),
    url: url(),
    tell_user: tr("{0} vlastní razítko na výkresech nemá: výkresy mají razítko MCAD software, vlastní razítko zůstává uložené v dokumentu a použije se v placeném tarifu.", p.head),
  };
}
/** hranice u výstupu dokumentu; `ids` = vydané listy */
export const docLimit = (d: { drawings?: { id?: string; meta?: unknown }[] }, ids?: readonly string[]): PlanLimit | null => titleLimit((d.drawings ?? []).filter((x) => !ids?.length || (x.id !== undefined && ids.includes(x.id))).map((x) => x.meta as Partial<DrawingMeta>));

/** vejde se výpočet na serveru do tarifu? Stejné pravidlo jako `cad_billing_take_compute`; null = vejde, nebo to stránka neví */
export function computeLimit(minutes: number, s: Snap = billingSnap()): PlanLimit | null {
  if (!s.on || (s.email && !s.me?.plan)) return null;
  const cap = s.email ? s.me!.plan!.compute_minutes : 0;
  const used = s.email ? (s.me!.compute_used ?? 0) : 0;
  if (cap === null || used + minutes <= cap) return null;
  const p = planOf(s);
  return {
    feature: "server_compute",
    plan: p.plan,
    limit: cap,
    actual: used + minutes,
    unit: "minutes_per_month",
    paid: tr("minuty výpočtu na serveru; kolik, určuje tarif firmy"),
    url: url(),
    tell_user: cap ? tr("{0} má {1} minut výpočtu na serveru za měsíc, využito je {2} a tato úloha potřebuje {3}; na vlastním počítači se počítá dál bez omezení tarifem.", p.head, cap, used, minutes) : tr("{0} nemá výpočet na serveru, tato úloha by potřebovala {1} minut; na vlastním počítači se počítá dál bez omezení tarifem.", p.head, minutes),
  };
}

/** hranice tarifu, na které běh narazil (AG28-07), každá jednou */
export function planLimits(report: Pick<RunReport, "entries">): { limits?: PlanLimit[] } {
  const all = report.entries.flatMap((e) => (e.code === "plan.limit" ? [checkLimit(e.data)] : [])).filter((x): x is PlanLimit => !!x);
  const limits = LIMIT_FEATURES.flatMap((f) => all.filter((x) => x.feature === f).sort((a, b) => b.actual - a.actual).slice(0, 1));
  return limits.length ? { limits } : {};
}
