"use server";

import { revalidatePath } from "next/cache";
import { checkFeature } from "@/lib/auth/session";
import { mncadRpc } from "@/lib/mncad/server";
import type { Result } from "@/lib/mncad/types";
import type { Move } from "@/lib/mncad/bank";

/** Správa licencí MNCADu — jen skutečný super admin. Každý zásah zapíše databáze MNCADu: kdo (e-mail), kdy a co. */
async function change<T = null>(fn: string, args: Record<string, unknown>): Promise<Result<T>> {
  const access = await checkFeature("mncad");
  if ("error" in access) return { ok: false, error: access.error };
  const r = await mncadRpc<T>(access.user.email || access.user.id, `cad_billing_admin_${fn}`, args);
  if (r.ok) revalidatePath("/mncad");
  return r;
}

export async function mncadEnable(on: boolean) {
  return change("enable", { p_on: on === true });
}
export async function mncadNewFirm(f: { name: string; email: string; ico: string; plan: string; trial: number; seats: number | null; until: string | null }) {
  return change<{ id: string; key: string }>("firm", { p_name: f.name, p_email: f.email, p_ico: f.ico, p_plan: f.plan, p_trial_days: f.trial, p_seats: f.seats, p_until: f.until });
}
export async function mncadLicence(firm: string, plan: string, seats: number | null, until: string | null) {
  return change("licence", { p_firm: firm, p_plan: plan, p_seats: seats, p_until: until });
}
export async function mncadKey(firm: string, revoke: boolean) {
  return change<string | null>("key", { p_firm: firm, p_revoke: revoke });
}
export async function mncadTrial(firm: string, plan: string, days: number) {
  return change("trial", { p_firm: firm, p_plan: plan, p_days: days });
}
export async function mncadMember(user: string, firm: string | null, pays: boolean) {
  return change("member", { p_user: user, p_firm: firm, p_pays: pays });
}
export async function mncadBlock(firm: string, reason: string | null) {
  return change("block", { p_firm: firm, p_reason: reason });
}
export async function mncadRequest(firm: string, plan: string, months: number, vat: number) {
  return change<number>("request", { p_firm: firm, p_plan: plan, p_months: months, p_vat: vat });
}
export async function mncadVoid(symbol: number) {
  return change("void", { p_symbol: symbol });
}
export async function mncadPrice(plan: string, price: number | null) {
  return change("plan", { p_code: plan, p_month_price: price });
}
export async function mncadAccount(iban: string) {
  return change("account", { p_iban: iban });
}
export async function mncadPayments(moves: Move[]) {
  // jen čtyři údaje, i kdyby stránka poslala víc
  return change<{ matched: number; unmatched: number; known: number }>("payments", { p_rows: moves.map(({ ref, on, amount, symbol }) => ({ ref, on, amount, symbol })) });
}
export async function mncadUnassign(ref: string) {
  return change("unassign", { p_ref: ref });
}
export async function mncadAssign(ref: string, symbol: number | null) {
  return change("assign", { p_ref: ref, p_symbol: symbol });
}
