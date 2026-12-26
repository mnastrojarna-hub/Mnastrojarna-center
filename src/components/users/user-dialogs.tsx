"use client";

import * as React from "react";
import {
  AlertCircle, AlertTriangle, ArrowLeftRight, Coins, Crown, FileCheck2, KeyRound, ListChecks, Loader2, Pencil, Send, ShieldCheck, Trash2, UserX,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { updateUser, setUserPassword, deleteUser } from "@/app/actions/users";
import { RolePicker } from "@/components/users/role-picker";
import { PasswordField } from "@/components/users/password-field";
import { initialPasswordProblem } from "@/components/users/password-tools";
import { UserAvatar } from "@/components/users/user-avatar";
import type { ManagedUser } from "@/components/users/types";
import type { UserRole } from "@/lib/supabase/database.types";
import { cn, formatDate } from "@/lib/utils";

type Notify = (tone: "success" | "error", text: string) => void;

/** „1 nabídka" / „2 nabídky" / „5 nabídek". */
function quotesCz(n: number): string {
  return `${n} ${n === 1 ? "nabídka" : n >= 2 && n <= 4 ? "nabídky" : "nabídek"}`;
}

/** Doplněk zprávy po uložení: kolik neodeslaných nabídek se uvolnilo / čeká na schválení (přepočet DB). */
export function pendingQuotesNote(p: { before: number; after: number } | undefined): string {
  if (!p || p.before === p.after) return "";
  if (p.after < p.before) {
    const n = p.before - p.after;
    return ` ${quotesCz(n)} už schválení nepotřebuje — ${n === 1 ? "jde" : "jdou"} odeslat hned.`;
  }
  const n = p.after - p.before;
  return ` ${quotesCz(n)} ${n === 1 ? "teď čeká" : "teď čekají"} na schválení.`;
}

/**
 * Přepínač „Nabídky musí schválit super admin" (31. 10. per uživatel). Super admin schválení nepotřebuje
 * nikdy → u něj vypnutý a zamčený. Rozhoduje DB (quote_author_needs_admin); tady jen nastavení profilu.
 */
export function QuoteApprovalToggle({
  id, checked, onChange, superAdmin, disabled, changedBy, changedAt,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  superAdmin: boolean;
  disabled?: boolean;
  changedBy?: string | null;
  changedAt?: string | null;
}) {
  const on = !superAdmin && checked;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3" data-quote-approval={superAdmin ? "admin" : on ? "on" : "off"}>
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
          on ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
        )}>
          <FileCheck2 className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-medium">Nabídky musí schválit super admin</label>
          <p className="text-xs text-muted-foreground">
            {superAdmin
              ? "Super admin schválení nepotřebuje — nabídky vystavuje i odesílá rovnou."
              : on
                ? "Nabídky vystaví, ale zákazníkovi je odešle až po schválení super adminem nebo schvalovatelem."
                : "Nabídky vystavuje i odesílá zákazníkovi sám, bez schválení."}
          </p>
          {!superAdmin && changedAt && (
            <p className="mt-0.5 text-[11px] text-muted-foreground" suppressHydrationWarning>
              Naposledy změnil(a) {changedBy ?? "systém"} · {formatDate(changedAt)}
            </p>
          )}
        </div>
      </div>
      <Switch
        id={id}
        checked={on}
        onCheckedChange={onChange}
        disabled={superAdmin || disabled}
        aria-label="Nabídky musí schválit super admin"
        className="mt-1 data-[state=checked]:bg-amber-500"
      />
    </div>
  );
}

/**
 * Přepínač „Smí schvalovat nabídky ostatních" (31. 10. — „Vzorný může schvalovat nabídky Špejbla"). Nezávislý
 * na „Nabídky musí schválit super admin". Super admin schvaluje vždy → u něj zapnutý a zamčený. Vlastní
 * nabídku neschválí nikdo (rozhoduje DB quote_user_may_approve); tady jen nastavení profilu.
 */
export function QuoteApproverToggle({
  id, checked, onChange, superAdmin, disabled, changedBy, changedAt,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  superAdmin: boolean;
  disabled?: boolean;
  changedBy?: string | null;
  changedAt?: string | null;
}) {
  const on = superAdmin || checked;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3" data-quote-approver={superAdmin ? "admin" : on ? "on" : "off"}>
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
          on ? "bg-sky-500/15 text-sky-600 dark:text-sky-400" : "bg-muted text-muted-foreground",
        )}>
          <ShieldCheck className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-medium">Smí schvalovat nabídky ostatních</label>
          <p className="text-xs text-muted-foreground">
            {superAdmin
              ? "Super admin schvaluje nabídky vždy."
              : on
                ? "Schvaluje nabídky kolegů, které schválení potřebují (Schválit, Vrátit k přepracování) — vlastní ne."
                : "Nabídky ostatních neschvaluje."}
          </p>
          {!superAdmin && changedAt && (
            <p className="mt-0.5 text-[11px] text-muted-foreground" suppressHydrationWarning>
              Naposledy změnil(a) {changedBy ?? "systém"} · {formatDate(changedAt)}
            </p>
          )}
        </div>
      </div>
      <Switch
        id={id}
        checked={on}
        onCheckedChange={onChange}
        disabled={superAdmin || disabled}
        aria-label="Smí schvalovat nabídky ostatních"
        className="mt-1 data-[state=checked]:bg-sky-600"
      />
    </div>
  );
}

/**
 * 2. 11. „Plný přístup" (profiles.full_access): vše jako super admin — obchodní tok všech, nacenění, marže, provize
 * všech, schvalování, AI, nastavení, mazání — KROMĚ pošty ostatních schránek (jen svou) a správy uživatelů.
 */
export function FullAccessToggle({
  id, checked, onChange, role, disabled,
}: { id: string; checked: boolean; onChange: (v: boolean) => void; role: UserRole; disabled?: boolean }) {
  const admin = role === "super_admin";
  const on = admin || checked;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3" data-full-access-toggle={admin ? "role" : on ? "on" : "off"}>
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
          on ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
        )}>
          <Crown className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-medium">Plný přístup</label>
          <p className="text-xs text-muted-foreground">
            {admin
              ? "Super admin má přístup ke všemu vždy."
              : on
                ? "Smí vše jako super admin — kromě pošty ostatních schránek (vidí jen svou) a správy uživatelů."
                : "Přístupy podle role a přepínačů níže."}
          </p>
        </div>
      </div>
      <Switch
        id={id}
        checked={on}
        onCheckedChange={onChange}
        disabled={admin || disabled}
        aria-label="Plný přístup"
        className="mt-1"
      />
    </div>
  );
}

/**
 * 31. 10. „Smí poptávat dodavatele" (profiles.can_rfq): zaměstnanec pošle poptávkové kolo dodavatelům a vidí jejich
 * ceny v porovnání (ne marže, provize ani objednávky dodavatelům). Obchodník a super admin smí vždy.
 */
export function RfqToggle({
  id, checked, onChange, role, disabled,
}: { id: string; checked: boolean; onChange: (v: boolean) => void; role: UserRole; disabled?: boolean }) {
  const always = role !== "zamestnanec";
  const on = always || checked;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3" data-rfq-toggle={always ? "role" : on ? "on" : "off"}>
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
          on ? "bg-orange-500/15 text-orange-600 dark:text-orange-400" : "bg-muted text-muted-foreground",
        )}>
          <Send className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-medium">Smí poptávat dodavatele</label>
          <p className="text-xs text-muted-foreground">
            {always
              ? "Obchodník a super admin poptávají dodavatele vždy."
              : on
                ? "Pošle poptávku 2–5 dodavatelům (anonymně), zapíše jejich nabídky a vybere vítěze — ceny dodavatelů vidí jen v porovnání, marže ne."
                : "Poptávky dodavatelům neposílá a jejich ceny nevidí."}
          </p>
        </div>
      </div>
      <Switch
        id={id}
        checked={on}
        onCheckedChange={onChange}
        disabled={always || disabled}
        aria-label="Smí poptávat dodavatele"
        className="mt-1 data-[state=checked]:bg-orange-600"
      />
    </div>
  );
}

/**
 * 9. 11. „Smí ručně měnit stav zakázky" (profiles.can_change_stage): zaměstnanec přesune zakázku Korekcí stavu na
 * kterýkoli stav dopředu i dozadu, včetně koncových (vyfakturováno, dokončeno; nerealizováno / zrušeno s důvodem).
 * Marže, ceny ani faktury tím nevidí. Obchodník a super admin smí vždy.
 */
export function StageChangeToggle({
  id, checked, onChange, role, disabled,
}: { id: string; checked: boolean; onChange: (v: boolean) => void; role: UserRole; disabled?: boolean }) {
  const always = role !== "zamestnanec";
  const on = always || checked;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3" data-stage-toggle={always ? "role" : on ? "on" : "off"}>
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
          on ? "bg-teal-500/15 text-teal-600 dark:text-teal-400" : "bg-muted text-muted-foreground",
        )}>
          <ArrowLeftRight className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-medium">Smí ručně měnit stav zakázky</label>
          <p className="text-xs text-muted-foreground">
            {always
              ? "Obchodník a super admin mění stav zakázky vždy."
              : on
                ? "Korekcí stavu přesune zakázku dopředu i dozadu, včetně Vyfakturováno a Dokončeno (uzavření s důvodem) — marže a ceny tím nevidí."
                : "Stav mění jen v běžném toku; vyfakturovat, dokončit nebo uzavřít zakázku navrhne obchodníkovi."}
          </p>
        </div>
      </div>
      <Switch
        id={id}
        checked={on}
        onCheckedChange={onChange}
        disabled={always || disabled}
        aria-label="Smí ručně měnit stav zakázky"
        className="mt-1 data-[state=checked]:bg-teal-600"
      />
    </div>
  );
}

/**
 * 9. 11. „Smí řešit frontu ke schválení" (profiles.can_resolve_queue): odchozí e-maily, objednávky dodavatelům v režimu
 * „se schválením", návrhy stavu zakázky z pošty — schválí, upraví nebo zamítne sám (stránka Fronta ke schválení).
 * AI návrh nabídky dál schvaluje super admin. Super admin smí vždy.
 */
export function QueueToggle({
  id, checked, onChange, role, disabled,
}: { id: string; checked: boolean; onChange: (v: boolean) => void; role: UserRole; disabled?: boolean }) {
  const always = role === "super_admin";
  const on = always || checked;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3" data-queue-toggle={always ? "role" : on ? "on" : "off"}>
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
          on ? "bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-400" : "bg-muted text-muted-foreground",
        )}>
          <ListChecks className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-medium">Smí řešit frontu ke schválení</label>
          <p className="text-xs text-muted-foreground">
            {always
              ? "Super admin řeší frontu ke schválení vždy (AI přehled)."
              : on
                ? "Schválí, upraví nebo zamítne odchozí e-maily, objednávky dodavatelům a změny stavu z pošty (Fronta ke schválení) — AI návrhy nabídek dál schvaluje super admin."
                : "Frontu ke schválení nevidí — vyřizuje ji super admin."}
          </p>
        </div>
      </div>
      <Switch
        id={id}
        checked={on}
        onCheckedChange={onChange}
        disabled={always || disabled}
        aria-label="Smí řešit frontu ke schválení"
        className="mt-1 data-[state=checked]:bg-fuchsia-600"
      />
    </div>
  );
}

/**
 * 9. 11. „Vidí nákupní ceny a marže" (profiles.can_see_margins): zaměstnanec vidí nákupní ceny, marže a nákupní doklady,
 * posílá objednávky dodavatelům, vystaví fakturu a zapíše úhradu — jako obchodník. Provize ostatních ne.
 * Obchodník a super admin vždy.
 */
export function MarginsToggle({
  id, checked, onChange, role, disabled,
}: { id: string; checked: boolean; onChange: (v: boolean) => void; role: UserRole; disabled?: boolean }) {
  const always = role !== "zamestnanec";
  const on = always || checked;
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3" data-margins-toggle={always ? "role" : on ? "on" : "off"}>
      <div className="flex min-w-0 items-start gap-2.5">
        <span className={cn(
          "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md",
          on ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-muted text-muted-foreground",
        )}>
          <Coins className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-medium">Vidí nákupní ceny a marže</label>
          <p className="text-xs text-muted-foreground">
            {always
              ? "Obchodník a super admin vidí nákupní ceny a marže vždy."
              : on
                ? "Nákupní ceny, marže a nákupní doklady; objednávky dodavatelům, faktura a úhrady jako obchodník — provize ostatních ne."
                : "Nákupní ceny, marže a nákupní doklady nevidí."}
          </p>
        </div>
      </div>
      <Switch
        id={id}
        checked={on}
        onCheckedChange={onChange}
        disabled={always || disabled}
        aria-label="Vidí nákupní ceny a marže"
        className="mt-1 data-[state=checked]:bg-emerald-600"
      />
    </div>
  );
}

/** Kolega do volby „Kontakt pro obchod a ceny". */
export interface SalesContactOption {
  id: string;
  name: string;
}

/**
 * Aktivní uživatelé s přístupem k cenám (obchodník, super admin, plný přístup) — kandidáti na „Kontakt pro obchod
 * a ceny" uživatele `forId` (bez něj samého). Aktuálně nastavený kontakt zůstane v nabídce, i když už podmínky nesplňuje.
 */
export function salesContactOptions(users: ManagedUser[], forId: string, currentId?: string | null): SalesContactOption[] {
  return users
    .filter((u) => u.id !== forId && (u.id === currentId
      || (u.active && (u.role === "obchodnik" || u.role === "super_admin" || u.fullAccess === true))))
    .map((u) => ({ id: u.id, name: u.active ? u.fullName : `${u.fullName} (neaktivní)` }))
    .sort((a, b) => a.name.localeCompare(b.name, "cs"));
}

/**
 * „Kontakt pro obchod a ceny" (3. 11.): u technologa (Špejbl) kolega obchodník (Vzorný) — e-mail k nabídce pak
 * odkáže výrobní a technologické dotazy na odesílatele a obchod a ceny na kolegu (jméno, telefon a e-mail z profilu).
 */
export function SalesContactSelect({
  id, value, onChange, options, disabled,
}: { id: string; value: string; onChange: (v: string) => void; options: SalesContactOption[]; disabled?: boolean }) {
  return (
    <div className="space-y-1.5 rounded-lg border p-3" data-sales-contact={value || "none"}>
      <label htmlFor={id} className="text-sm font-medium">Kontakt pro obchod a ceny</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      >
        <option value="">— žádný —</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.name}</option>
        ))}
      </select>
      <p className="text-xs text-muted-foreground">
        {value
          ? "E-mail k nabídce od tohoto uživatele odkáže výrobní a technologické dotazy na něj a obchodní záležitosti a ceny na vybraného kolegu (telefon a e-mail z jeho profilu)."
          : "E-mail k nabídce má běžný text (dotazy i obchod na odesílatele)."}
      </p>
    </div>
  );
}

function DialogHeader({
  icon: Icon,
  tone,
  title,
  user,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  title: string;
  user: ManagedUser;
}) {
  return (
    <div className="flex items-center gap-3 border-b px-5 py-4">
      <span className={cn("flex h-9 w-9 items-center justify-center rounded-lg", tone)}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <DialogTitle>{title}</DialogTitle>
        <p className="truncate text-xs text-muted-foreground">{user.fullName} · {user.email}</p>
      </div>
    </div>
  );
}

function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/10 p-3 text-sm text-destructive">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{error}</span>
    </div>
  );
}

// ── Upravit ─────────────────────────────────────────────────

export function EditUserDialog({
  user,
  isSelf,
  open,
  onOpenChange,
  notify,
  onSaved,
  salesContacts = [],
}: {
  user: ManagedUser;
  isSelf: boolean;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  notify: Notify;
  onSaved: () => void;
  /** Kandidáti na „Kontakt pro obchod a ceny" (salesContactOptions). */
  salesContacts?: SalesContactOption[];
}) {
  const [fullName, setFullName] = React.useState(user.fullName);
  const [phone, setPhone] = React.useState(user.phone ?? "");
  const [position, setPosition] = React.useState(user.position ?? "");
  const [role, setRole] = React.useState<UserRole>(user.role);
  const [commission, setCommission] = React.useState(String(user.commissionPercent).replace(".", ","));
  const [quoteApproval, setQuoteApproval] = React.useState(user.quoteNeedsApproval !== false);
  const [quoteApprover, setQuoteApprover] = React.useState(user.canApproveQuotes === true);
  const [rfq, setRfq] = React.useState(user.canRfq === true);
  const [stageAny, setStageAny] = React.useState(user.canChangeStage === true);
  const [queue, setQueue] = React.useState(user.canResolveQueue === true);
  const [margins, setMargins] = React.useState(user.canSeeMargins === true);
  const [fullAccess, setFullAccess] = React.useState(user.fullAccess === true);
  const [salesContact, setSalesContact] = React.useState(user.salesContactId ?? "");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setFullName(user.fullName);
    setPhone(user.phone ?? "");
    setPosition(user.position ?? "");
    setRole(user.role);
    setCommission(String(user.commissionPercent).replace(".", ","));
    setQuoteApproval(user.quoteNeedsApproval !== false);
    setQuoteApprover(user.canApproveQuotes === true);
    setRfq(user.canRfq === true);
    setStageAny(user.canChangeStage === true);
    setQueue(user.canResolveQueue === true);
    setMargins(user.canSeeMargins === true);
    setFullAccess(user.fullAccess === true);
    setSalesContact(user.salesContactId ?? "");
    setError(null);
  }, [open, user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) return setError("Jméno nesmí být prázdné.");
    setBusy(true);
    try {
      const res = await updateUser(user.id, {
        fullName,
        phone,
        position,
        role: isSelf ? undefined : role,
        commissionRate: role === "obchodnik" || user.commissionPercent > 0 ? commission : undefined,
        quoteNeedsApproval: role === "super_admin" ? undefined : quoteApproval,
        canApproveQuotes: role === "super_admin" ? undefined : quoteApprover,
        canRfq: role === "zamestnanec" ? rfq : undefined,
        canChangeStage: role === "zamestnanec" ? stageAny : undefined,
        canResolveQueue: role === "super_admin" ? undefined : queue,
        canSeeMargins: role === "zamestnanec" ? margins : undefined,
        fullAccess: isSelf || role === "super_admin" ? undefined : fullAccess,
        salesContactId: salesContact === (user.salesContactId ?? "") ? undefined : salesContact || null,
      });
      if (!res.ok) {
        setError(res.error ?? "Uložení se nepovedlo.");
        return;
      }
      notify("success", `Uživatel ${fullName.trim()} uložen.${pendingQuotesNote(res.pendingQuotes)}`);
      onOpenChange(false);
      onSaved();
    } catch {
      setError("Spojení se nepovedlo — zkus to znovu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="top-[4%] max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-y-auto sm:top-[8%] sm:max-w-xl">
        <DialogHeader icon={Pencil} tone="bg-sky-500/15 text-sky-600 dark:text-sky-400" title="Upravit uživatele" user={user} />
        <form onSubmit={submit} className="space-y-5 p-5" noValidate>
          <ErrorBox error={error} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor={`eu-name-${user.id}`} className="text-sm font-medium">Jméno a příjmení</label>
              <Input id={`eu-name-${user.id}`} value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`eu-phone-${user.id}`} className="text-sm font-medium">Telefon</label>
              <Input id={`eu-phone-${user.id}`} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`eu-position-${user.id}`} className="text-sm font-medium">Funkce</label>
              <Input id={`eu-position-${user.id}`} value={position} onChange={(e) => setPosition(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-sm font-medium">Role</div>
            <RolePicker value={role} onChange={setRole} disabled={isSelf} name={`eu-role-${user.id}`} />
            {isSelf && <p className="text-xs text-muted-foreground">Svou vlastní roli změnit nemůžeš.</p>}
          </div>

          <FullAccessToggle id={`eu-full-access-${user.id}`} checked={fullAccess} onChange={setFullAccess} role={role} disabled={isSelf} />

          <QuoteApprovalToggle
            id={`eu-quote-approval-${user.id}`}
            checked={quoteApproval}
            onChange={setQuoteApproval}
            superAdmin={role === "super_admin"}
            changedBy={user.quoteApprovalChangedBy}
            changedAt={user.quoteApprovalChangedAt}
          />

          <QuoteApproverToggle
            id={`eu-quote-approver-${user.id}`}
            checked={quoteApprover}
            onChange={setQuoteApprover}
            superAdmin={role === "super_admin"}
            changedBy={user.quoteApproverChangedBy}
            changedAt={user.quoteApproverChangedAt}
          />

          <RfqToggle id={`eu-rfq-${user.id}`} checked={rfq} onChange={setRfq} role={role} />

          <StageChangeToggle id={`eu-stage-${user.id}`} checked={stageAny} onChange={setStageAny} role={role} />

          <QueueToggle id={`eu-queue-${user.id}`} checked={queue} onChange={setQueue} role={role} />

          <MarginsToggle id={`eu-margins-${user.id}`} checked={margins} onChange={setMargins} role={role} />

          <SalesContactSelect id={`eu-sales-contact-${user.id}`} value={salesContact} onChange={setSalesContact} options={salesContacts} />

          {(role === "obchodnik" || user.commissionPercent > 0) && (
            <div className="space-y-1.5">
              <label htmlFor={`eu-commission-${user.id}`} className="text-sm font-medium">Provize (%)</label>
              <Input
                id={`eu-commission-${user.id}`}
                inputMode="decimal"
                value={commission}
                onChange={(e) => setCommission(e.target.value)}
                className="w-28 text-right"
              />
              <p className="text-xs text-muted-foreground">Používá se při výpočtu provizí z marže.</p>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Zrušit</Button>
            <Button type="submit" variant="success" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Uložit změny
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Nastavit nové heslo ─────────────────────────────────────

export function SetPasswordDialog({
  user,
  open,
  onOpenChange,
  notify,
}: {
  user: ManagedUser;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  notify: Notify;
}) {
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setPassword("");
      setError(null);
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = initialPasswordProblem(password);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const res = await setUserPassword(user.id, password);
      if (!res.ok) {
        setError(res.error ?? "Heslo se nepodařilo nastavit.");
        return;
      }
      notify("success", `Nové heslo pro ${user.fullName} je nastavené.`);
      onOpenChange(false);
    } catch {
      setError("Spojení se nepovedlo — zkus to znovu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="w-[calc(100%-1.5rem)] sm:max-w-md">
        <DialogHeader icon={KeyRound} tone="bg-amber-500/15 text-amber-600 dark:text-amber-400" title="Nastavit nové heslo" user={user} />
        <form onSubmit={submit} className="space-y-4 p-5" noValidate>
          <ErrorBox error={error} />
          <div className="space-y-1.5">
            <label htmlFor={`sp-${user.id}`} className="text-sm font-medium">Nové heslo</label>
            <PasswordField id={`sp-${user.id}`} value={password} onChange={setPassword} autoFocus />
          </div>
          <p className="text-xs text-muted-foreground">
            Heslo uživateli předej osobně nebo telefonem. Pohodlnější je poslat mu kód pro obnovu — heslo si
            pak zvolí sám.
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Zrušit</Button>
            <Button type="submit" variant="success" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />} Uložit heslo
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Smazat ──────────────────────────────────────────────────

export function DeleteUserDialog({
  user,
  open,
  onOpenChange,
  notify,
  onDone,
}: {
  user: ManagedUser;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  notify: Notify;
  onDone: () => void;
}) {
  const [busy, setBusy] = React.useState<"delete" | "deactivate" | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const run = async (kind: "delete" | "deactivate") => {
    setBusy(kind);
    setError(null);
    try {
      const res = kind === "delete" ? await deleteUser(user.id) : await updateUser(user.id, { active: false });
      if (!res.ok) {
        setError(res.error ?? "Akce se nepovedla.");
        return;
      }
      notify("success", kind === "delete" ? `Uživatel ${user.fullName} byl smazán.` : `Uživatel ${user.fullName} je deaktivovaný.`);
      onOpenChange(false);
      onDone();
    } catch {
      setError("Spojení se nepovedlo — zkus to znovu.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="w-[calc(100%-1.5rem)] sm:max-w-md">
        <DialogHeader icon={Trash2} tone="bg-destructive/15 text-destructive" title="Smazat uživatele?" user={user} />
        <div className="space-y-4 p-5">
          <ErrorBox error={error} />
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <UserAvatar id={user.id} name={user.fullName} email={user.email} role={user.role} active={user.active} />
            <div className="min-w-0">
              <div className="truncate font-medium">{user.fullName}</div>
              <div className="truncate text-xs text-muted-foreground">{user.email}</div>
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <span>
              Smazání je <strong>nevratné</strong> a jde jen u účtu bez historie změn. Účet, který už něco
              posunul nebo změnil, <strong>deaktivuj</strong> — nepřihlásí se, ale jeho jméno zůstane u všech
              záznamů.
            </span>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Zrušit</Button>
            {user.active && (
              <Button type="button" variant="outline" disabled={busy !== null} onClick={() => void run("deactivate")}>
                {busy === "deactivate" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserX className="h-4 w-4" />}
                Jen deaktivovat
              </Button>
            )}
            <Button type="button" variant="destructive" disabled={busy !== null} onClick={() => void run("delete")}>
              {busy === "delete" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Smazat natrvalo
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
