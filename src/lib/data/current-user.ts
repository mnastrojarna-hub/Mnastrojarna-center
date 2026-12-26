import "server-only";
import { createClient, createAdminClient, hasServiceKey, isSupabaseConfigured } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/supabase/database.types";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { getVerifiedAuthUser } from "@/lib/supabase/verified-claims";

export interface CurrentUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  initials: string;
  roleLabel: string;
  /** Super admin tomuto uživateli povolil AI. */
  aiAccess: boolean;
  /** Neaktivní účet nesmí nic vidět (registrace bez pozvánky / deaktivace). */
  active: boolean;
  /** Profil v DB existuje (jinak jde o účet bez profilu → neaktivní). */
  hasProfile: boolean;
  /** Počáteční heslo od admina — musí si nastavit vlastní. */
  mustChangePassword: boolean;
  /**
   * Nabídky uživatele musí před odesláním schválit super admin (profil, 31. 10.; super admin nikdy).
   * Neuvedeno = ano. Rozhoduje DB (quote_author_needs_admin) — tady jen pro texty a nabídku akcí.
   */
  quoteNeedsApproval?: boolean;
  /**
   * 31. 10.: „Smí schvalovat nabídky ostatních" (profiles.can_approve_quotes; super admin smí vždy) → quote_approval.
   * Kterou nabídku smí schválit, rozhoduje mayManageQuoteApproval (a DB quote_user_may_approve).
   */
  canApproveQuotes?: boolean;
  /**
   * 31. 10.: „Smí poptávat dodavatele" (profiles.can_rfq) → funkce „rfq" i bez práva na marže (zaměstnanec Špejbl):
   * poptávkové kolo u dodavatelů a jejich ceny v porovnání. Obchodník a super admin smí vždy.
   */
  canRfq?: boolean;
  /**
   * 9. 11.: „Smí ručně měnit stav zakázky" (profiles.can_change_stage) → funkce „stage_any": korekce stavu zakázky na
   * kterýkoli stav dopředu i dozadu, včetně koncových, i bez práva na marže (zaměstnanec Špejbl). Obchodník a super
   * admin smí vždy (obchodník má všechny přechody i bez příznaku).
   */
  canChangeStage?: boolean;
  /**
   * 9. 11.: „Smí řešit frontu ke schválení" (profiles.can_resolve_queue) → funkce „approval_queue": stránka Fronta ke
   * schválení — odchozí e-maily, objednávky dodavatelům, stav zakázky z pošty (AI návrh nabídky dál super admin).
   * Super admin smí vždy.
   */
  canResolveQueue?: boolean;
  /**
   * 9. 11.: „Vidí nákupní ceny a marže" (profiles.can_see_margins) → funkce „margins" i pro zaměstnance (Špejbl).
   * Obchodník a super admin vždy. Provize ostatních tím nevidí.
   */
  canSeeMargins?: boolean;
  /**
   * 2. 11.: „Plný přístup" (profiles.full_access; Vzorný, Špejbl) — v aplikaci se chová jako super admin
   * (`role` = "super_admin", skutečná role v `realRole`), KROMĚ správy uživatelů a pošty ostatních schránek
   * (vidí jen svou poštu, nespravuje schránky). Výjimky hlídá permissions.ts (FULL_ACCESS_DENIED).
   */
  fullAccess?: boolean;
  /** Skutečná role v DB (liší se od `role` jen u plného přístupu). */
  realRole?: UserRole;
}

/**
 * Schvalovatelé nabídek, kteří nejsou super admin (31. 10. — „Smí schvalovat nabídky ostatních"; aktivní),
 * pro texty „čeká na schválení (V. Vzorný nebo super admin)". Chyba / DB bez migrace = prázdný seznam.
 */
export async function listQuoteApprovers(): Promise<{ id: string; name: string }[]> {
  if (!isSupabaseConfigured() || !hasServiceKey()) return [];
  try {
    const db = createAdminClient({ actor: null });
    const { data, error } = await db.from("profiles").select("id, full_name, email")
      .eq("can_approve_quotes", true).eq("active", true).neq("role", "super_admin").order("full_name");
    if (error) return [];
    return ((data ?? []) as { id: string; full_name: string | null; email: string | null }[])
      .map((p) => ({ id: p.id, name: (p.full_name ?? "").trim() || (p.email ?? "").trim() }))
      .filter((p) => p.name);
  } catch {
    return [];
  }
}

export function initialsOf(name: string, email: string): string {
  const source = name.trim() || email;
  const parts = source.split(/[\s.@_-]+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? "");
  return letters.join("") || "?";
}

/** Aktuálně přihlášený uživatel s profilem (jméno, role, AI přístup, aktivita). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createClient();
    // podpis tokenu ověřen lokálně (bez síťového volání na Auth, viz verified-claims.ts)
    const user = await getVerifiedAuthUser(supabase);
    if (!user) return null;

    let fullName = (user.user_metadata?.full_name as string | undefined) ?? "";
    let role: UserRole = "zamestnanec";
    let aiAccess = false;
    let active = false;
    let hasProfile = false;
    let mustChangePassword = false;
    let quoteNeedsApproval = true;
    let canApproveQuotes = false;
    let canRfq = false;
    let canChangeStage = false;
    let canResolveQueue = false;
    let canSeeMargins = false;
    let fullAccess = false;

    // Profil: servisním klíčem, jinak vlastní session (RLS povoluje číst sám sebe).
    const db = hasServiceKey() ? createAdminClient() : supabase;
    const base = "full_name, role, ai_access, active, password_change_required";
    let res = await db.from("profiles")
      .select(`${base}, quote_needs_approval, can_approve_quotes, can_rfq, full_access, can_change_stage, can_resolve_queue, can_see_margins`)
      .eq("id", user.id).maybeSingle();
    // DB bez migrace 20261109130000 (can_resolve_queue, can_see_margins) — bez obou příznaků, zbytek beze změny
    if (res.error && /can_resolve_queue|can_see_margins/.test(res.error.message ?? "")) {
      res = await db.from("profiles")
        .select(`${base}, quote_needs_approval, can_approve_quotes, can_rfq, full_access, can_change_stage`).eq("id", user.id).maybeSingle() as typeof res;
    }
    // DB bez migrace 20261109100000 (can_change_stage) — bez příznaku změny stavu, zbytek beze změny
    if (res.error && /can_change_stage/.test(res.error.message ?? "")) {
      res = await db.from("profiles").select(`${base}, quote_needs_approval, can_approve_quotes, can_rfq, full_access`).eq("id", user.id).maybeSingle() as typeof res;
    }
    // DB bez migrace 20261102100000 (full_access) — bez plného přístupu, zbytek beze změny
    if (res.error && /full_access/.test(res.error.message ?? "")) {
      res = await db.from("profiles").select(`${base}, quote_needs_approval, can_approve_quotes, can_rfq`).eq("id", user.id).maybeSingle() as typeof res;
    }
    // DB bez migrace 20261031160000 (can_rfq) — bez příznaku poptávek, zbytek beze změny
    if (res.error && /can_rfq/.test(res.error.message ?? "")) {
      res = await db.from("profiles").select(`${base}, quote_needs_approval, can_approve_quotes`).eq("id", user.id).maybeSingle() as typeof res;
    }
    // DB bez migrace 20261030200000 (nasazení kódu před migrací) — přihlášení nesmí spadnout
    if (res.error && /quote_needs_approval|can_approve_quotes/.test(res.error.message ?? "")) {
      res = await db.from("profiles").select(base).eq("id", user.id).maybeSingle() as typeof res;
    }
    const profile = res.data as {
      full_name?: string; role?: UserRole; ai_access?: boolean; active?: boolean; password_change_required?: boolean;
      quote_needs_approval?: boolean | null; can_approve_quotes?: boolean | null; can_rfq?: boolean | null;
      full_access?: boolean | null; can_change_stage?: boolean | null;
      can_resolve_queue?: boolean | null; can_see_margins?: boolean | null;
    } | null;
    if (profile) {
      hasProfile = true;
      if (profile.full_name) fullName = profile.full_name;
      if (profile.role) role = profile.role;
      fullAccess = role !== "super_admin" && profile.full_access === true;
      aiAccess = Boolean(profile.ai_access);
      active = profile.active !== false;
      mustChangePassword = Boolean(profile.password_change_required);
      quoteNeedsApproval = role !== "super_admin" && profile.quote_needs_approval !== false;
      canApproveQuotes = role === "super_admin" || profile.can_approve_quotes === true;
      canRfq = role === "super_admin" || role === "obchodnik" || profile.can_rfq === true;
      canChangeStage = role === "super_admin" || role === "obchodnik" || profile.can_change_stage === true;
      canResolveQueue = role === "super_admin" || profile.can_resolve_queue === true;
      canSeeMargins = role === "super_admin" || role === "obchodnik" || profile.can_see_margins === true;
    }

    const email = user.email ?? "";
    const realRole = role;
    // Plný přístup: v aplikaci jako super admin (výjimky viz permissions.ts)
    if (fullAccess) {
      role = "super_admin";
      quoteNeedsApproval = false;
      canApproveQuotes = true;
      canRfq = true;
      canChangeStage = true;
      canResolveQueue = true;
      canSeeMargins = true;
      aiAccess = true;
    }
    return {
      id: user.id,
      email,
      fullName: fullName || email,
      role,
      initials: initialsOf(fullName, email),
      roleLabel: fullAccess ? `${ROLE_LABELS[realRole] ?? realRole} · plný přístup` : ROLE_LABELS[role] ?? role,
      aiAccess,
      active: hasProfile && active,
      hasProfile,
      mustChangePassword,
      quoteNeedsApproval: role !== "super_admin" && quoteNeedsApproval,
      canApproveQuotes,
      canRfq,
      canChangeStage,
      canResolveQueue,
      canSeeMargins,
      fullAccess,
      realRole,
    };
  } catch {
    return null;
  }
}
