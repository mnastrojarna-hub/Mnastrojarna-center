/** Tvar hranice tarifu (vlna 28, AG28-07) a jeho kontrola; bez závislostí – potřebuje ho i zavaděč odkazů. */
export type PlanLimit = {
  feature: "own_title_block" | "server_compute";
  /** platný tarif; null = nikdo není přihlášený (platí verze zdarma) */
  plan: string | null;
  /** nejvýš podle tarifu a kolik toho je opravdu */
  limit: number;
  actual: number;
  unit: "title_block" | "minutes_per_month";
  /** co dodá placený tarif */
  paid: string;
  url: string;
  /** jedna věta pro uživatele: co výsledek nese a proč */
  tell_user: string;
};
export const LIMIT_FEATURES: readonly PlanLimit["feature"][] = ["own_title_block", "server_compute"];

/** hranice z cizích rukou (výsledek běhu v prohlížeči pro vzdálený MCP): jen známý tvar a náš odkaz */
export function checkLimit(v: unknown): PlanLimit | null {
  const o = v as Partial<PlanLimit> | null;
  const n = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0;
  const t = (x: unknown): x is string => typeof x === "string" && x.length <= 400;
  if (!o || typeof o !== "object" || !LIMIT_FEATURES.includes(o.feature!) || !n(o.limit) || !n(o.actual) || !t(o.paid) || !t(o.tell_user) || !t(o.url) || !/^https:\/\/www\.mnastrojarna\.cz\/(?:en\/|de\/)?cad\?ucet=1$/.test(o.url)) return null;
  return { feature: o.feature!, plan: t(o.plan) ? o.plan : null, limit: o.limit, actual: o.actual, unit: o.feature === "server_compute" ? "minutes_per_month" : "title_block", paid: o.paid, url: o.url, tell_user: o.tell_user };
}
