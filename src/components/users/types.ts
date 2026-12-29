import type { UserRole } from "@/lib/supabase/database.types";
import type { CommissionRuleView } from "@/components/commissions/model";

/** Uživatel ve správě uživatelů (jen pro super admina). */
export interface ManagedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  aiAccess: boolean;
  phone: string | null;
  position: string | null;
  /** Provize v procentech (8.5 = 8,5 %). */
  commissionPercent: number;
  /** Poslední přihlášení (pro majitele nepodstatné — zůstává jen v title). */
  lastSeenAt: string | null;
  /** 9. 11.: poslední skutečná akce v aplikaci (kliknutí / klávesa, ~1 min) a stránka, kde k ní došlo. */
  lastActiveAt?: string | null;
  lastActivePath?: string | null;
  createdAt: string;
  /** Smlouvy o provizi (historie, nejnovější první); prázdné = sazba z profilu. */
  commissionRules?: CommissionRuleView[];
  /** Nabídky musí před odesláním schválit super admin (profil; u super admina se ignoruje). Výchozí ano. */
  quoteNeedsApproval?: boolean;
  /** Kdo a kdy nastavení schvalování naposledy změnil. */
  quoteApprovalChangedBy?: string | null;
  quoteApprovalChangedAt?: string | null;
  /** 31. 10.: smí schvalovat nabídky ostatních (profil can_approve_quotes; super admin vždy). Výchozí ne. */
  canApproveQuotes?: boolean;
  /** Kdo a kdy právo schvalovat naposledy změnil. */
  quoteApproverChangedBy?: string | null;
  quoteApproverChangedAt?: string | null;
  /** 31. 10.: smí poptávat dodavatele (profil can_rfq; obchodník a super admin vždy). Výchozí ne. */
  canRfq?: boolean;
  /**
   * 9. 11.: smí ručně měnit stav zakázky dopředu i dozadu, včetně koncových stavů (profil can_change_stage;
   * obchodník a super admin vždy). Výchozí ne.
   */
  canChangeStage?: boolean;
  /**
   * 9. 11.: smí řešit frontu ke schválení (profil can_resolve_queue; super admin vždy) — odchozí e-maily, objednávky
   * dodavatelům, stav zakázky z pošty; AI návrh nabídky ne. Výchozí ne.
   */
  canResolveQueue?: boolean;
  /** 9. 11.: vidí nákupní ceny a marže (profil can_see_margins; obchodník a super admin vždy). Výchozí ne. */
  canSeeMargins?: boolean;
  /**
   * 2. 11.: „Plný přístup" (profil full_access; ne u super admina) — vše jako super admin kromě pošty ostatních
   * schránek a správy uživatelů. Výchozí ne.
   */
  fullAccess?: boolean;
  /**
   * 3. 11.: „Kontakt pro obchod a ceny" (profil sales_contact_id) — kolega, na kterého e-mail k nabídce odkáže
   * obchodní záležitosti a ceny (technolog Špejbl → obchodník Vzorný). Null = žádný (dosavadní text).
   */
  salesContactId?: string | null;
}

/** Schránka k přiřazení uživateli. */
export interface MailboxOption {
  id: string;
  email: string;
  displayName: string | null;
  ownerId: string | null;
  active: boolean;
  provider: string;
}

export interface UsersPageData {
  users: ManagedUser[];
  mailboxes: MailboxOption[];
  /** Je k dispozici servisní klíč (správa uživatelů funguje). */
  ready: boolean;
  error?: string;
}
