import { BadgePercent,
  LayoutDashboard,
  Inbox,
  Users,
  Factory,
  FileBox,
  ReceiptText,
  ClipboardList,
  Wallet,
  BrainCircuit,
  Sparkles,
  Settings,
  SlidersHorizontal,
  MessageSquareQuote,
  Calculator,
  FileText,
  PackageCheck,
  UserCog,
  ShoppingBag,
  Truck,
  ScrollText,
  Receipt,
  FileUp,
  UserRound,
  ListChecks,
  FileSpreadsheet,
  Box,
  type LucideIcon,
} from "lucide-react";
import type { Feature } from "@/lib/auth/permissions";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Funkce, kterou uživatel musí mít, aby položku viděl (`null` = každý přihlášený aktivní uživatel). */
  feature: Feature | null;
  badgeKey?: string;
  description?: string;
  /** Barva ikony (každá sekce má svou — orientace bez čtení). */
  color: string;
  /** Hlavní položka — vizuálně zvýrazněná. */
  primary?: boolean;
  /** Skrýt, když má uživatel tuto funkci (např. „Nahrát fakturu" vedle plných Faktur dodavatelů). */
  hideWith?: Feature;
}

export interface NavSection {
  label?: string;
  items: NavItem[];
}

/**
 * Navigace: Kniha zakázek je hlavní pracovní plocha pro všechny. Detaily
 * obchodního toku (poptávka → nacenění → nabídka → potvrzení) jsou pohledy na
 * stejné zakázky. AI, znalostní DB, archiv výkresů a nastavení vidí jen super admin.
 */
export const navSections: NavSection[] = [
  {
    items: [
      {
        title: "Kniha zakázek", href: "/orders", icon: ClipboardList, feature: "orders", badgeKey: "orders",
        description: "Všechny zakázky na jednom místě — stav, termíny, doklady",
        color: "text-primary", primary: true,
      },
      // jedna položka Pošta (beta 29. 10.): Přijaté / Odeslané / K zakázkám … jsou složky uvnitř; /sent → složka Odeslané
      { title: "Pošta", href: "/inbox", icon: Inbox, feature: "mail", badgeKey: "inbox", description: "Přijatá i odeslaná pošta ve vláknech", color: "text-blue-500" },
      // 9. 11.: „Smí řešit frontu ke schválení" (ne super admin — ten ji má v AI přehledu)
      { title: "Fronta ke schválení", href: "/approvals", icon: ListChecks, feature: "approval_queue", hideWith: "dashboard", badgeKey: "approvals", description: "Odchozí e-maily, objednávky dodavatelům a návrhy AI ke schválení", color: "text-fuchsia-500" },
    ],
  },
  {
    label: "Obchodní tok",
    items: [
      { title: "Poptávky", href: "/inquiries", icon: MessageSquareQuote, feature: "workflow", badgeKey: "inquiries", description: "Nové poptávky od zákazníků", color: "text-sky-500" },
      // #25: Nacenění zatím jen super admin (ostatní připraví nabídku ručně v kartě zakázky)
      { title: "Nacenění", href: "/pricing", icon: Calculator, feature: "pricing", badgeKey: "pricing", description: "Zakázky čekající na cenu", color: "text-amber-500" },
      { title: "Nabídky", href: "/quotes", icon: FileText, feature: "workflow", badgeKey: "quotes", description: "Všechny nabídky — kdo zadal, kdo schválil", color: "text-violet-500" },
      { title: "Potvrzení objednávek", href: "/confirmations", icon: PackageCheck, feature: "workflow", badgeKey: "confirmations", description: "Objednávky k potvrzení", color: "text-orange-500" },
      // #25: pro všechny — „moje" a bez práva na nákupní ceny maskované (bez cen, PDF a akcí)
      { title: "Objednávky dodavatelům", href: "/purchasing", icon: ShoppingBag, feature: "workflow", color: "text-lime-600", description: "Naše objednávky u dodavatelů" },
      { title: "Dodací listy dodavatelů", href: "/supplier-delivery-notes", icon: Truck, feature: "workflow", color: "text-sky-600", description: "Dodací listy od dodavatelů — číslo, dodavatel, objednávka, zakázka" },
      // 13. 12.: čtvrtletní zpětné slevy našim zákazníkům — jen majitel a vyjmenovaní uživatelé
      { title: "Slevy zákazníkům", href: "/customer-rebates", icon: BadgePercent, feature: "customer_rebates", color: "text-teal-600", description: "Čtvrtletní zpětné slevy z vyfakturovaných a zaplacených zakázek" },
      // 10. 11.: naše vydané faktury po měsících — součty, export PDF / CSV pro účetní (zatím jen super admin)
      { title: "Faktury vydané", href: "/issued-invoices", icon: FileSpreadsheet, feature: "issued_invoices", description: "Naše faktury po měsících, součty, export pro účetní", color: "text-teal-600" },
      // faktury dodavatelů: zatím jen super admin (přepínač viditelnosti); nahrát smí každý
      { title: "Faktury dodavatelů", href: "/supplier-invoices", icon: Receipt, feature: "supplier_invoices", color: "text-emerald-600", description: "Přijaté faktury, rozdělení na zakázky, zaplaceno" },
      { title: "Zanést fakturu", href: "/supplier-invoices/upload", icon: FileUp, feature: "supplier_invoices_upload", hideWith: "supplier_invoices", color: "text-emerald-600", description: "Fakturu od dodavatele (PDF nebo fotka) přečte a zapíše AI" },
      { title: "Dokumenty", href: "/documents", icon: ReceiptText, feature: "documents", description: "Faktury, nabídky, dodací listy, výkresy", color: "text-emerald-500" },
    ],
  },
  {
    label: "Adresář",
    items: [
      { title: "Zákazníci", href: "/customers", icon: Users, feature: "customers", description: "CRM", color: "text-green-600" },
      { title: "Dodavatelé", href: "/suppliers", icon: Factory, feature: "suppliers", description: "Kooperace a materiál", color: "text-orange-600" },
    ],
  },
  {
    label: "AI & znalosti",
    items: [
      { title: "AI přehled", href: "/dashboard", icon: LayoutDashboard, feature: "dashboard", badgeKey: "approvals", description: "Fronta schvalování a AI pošta", color: "text-fuchsia-500" },
      { title: "AI Asistent", href: "/assistant", icon: Sparkles, feature: "ai_assistant", description: "Ptej se na cokoliv", color: "text-purple-500" },
      { title: "Archiv výkresů", href: "/drawings", icon: FileBox, feature: "drawings", description: "PDF / STEP / DXF", color: "text-indigo-500" },
      { title: "Znalostní DB", href: "/knowledge", icon: BrainCircuit, feature: "knowledge", description: "Historie a RAG", color: "text-pink-500" },
      { title: "Ladění & korekce", href: "/tuning", icon: SlidersHorizontal, feature: "ai_tuning", description: "Pravidla a učení AI", color: "text-violet-600" },
    ],
  },
  {
    label: "Správa",
    items: [
      // každý (i obchodník a zaměstnanec): heslo, vlastní e-mailová schránka, podpis — dřív jen v menu pod avatarem
      { title: "Můj účet", href: "/account", icon: UserRound, feature: null, description: "Heslo, moje e-mailová schránka, podpis", color: "text-sky-600" },
      { title: "Provize", href: "/commissions", icon: Wallet, feature: "commissions", description: "Obrat, marže, provize", color: "text-emerald-600" },
      { title: "Uživatelé", href: "/users", icon: UserCog, feature: "users", description: "Účty, role, hesla, schránky, AI", color: "text-rose-500" },
      { title: "MNCAD", href: "/mncad", icon: Box, feature: "mncad", description: "Licence firem, platby a vypínač placené verze", color: "text-primary" },
      { title: "Nastavení", href: "/settings", icon: Settings, feature: "settings", description: "Připojení, klíče, firma", color: "text-slate-500" },
      { title: "Audit", href: "/settings/audit", icon: ScrollText, feature: "settings", description: "Kdo, kdy a co změnil", color: "text-teal-600" },
    ],
  },
];

export const allNavItems: NavItem[] = navSections.flatMap((s) => s.items);

/** Navigace jen s položkami, na které má uživatel právo (prázdné sekce zmizí). */
export function navForFeatures(features: readonly Feature[]): NavSection[] {
  return navSections
    .map((s) => ({ ...s, items: s.items.filter((i) => (i.feature === null ? features.length > 0 : features.includes(i.feature)) && !(i.hideWith && features.includes(i.hideWith))) }))
    .filter((s) => s.items.length > 0);
}

/** Cesta patří k položce (stejná adresa, nebo podstránka). */
export function matchesNavPath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + "/");
}

/** Stránky bez vlastní položky menu → položka, pod kterou patří (archiv /sent = Pošta). */
const NAV_ALIASES: Record<string, string> = { "/sent": "/inbox" };

/** Aktivní položka = nejdelší shoda (na /settings/audit svítí Audit, ne Nastavení). */
export function activeNavHref(pathname: string, hrefs: readonly string[]): string | null {
  const alias = Object.entries(NAV_ALIASES).find(([from]) => matchesNavPath(pathname, from))?.[1];
  const path = alias && hrefs.includes(alias) ? alias : pathname;
  let best: string | null = null;
  for (const href of hrefs) {
    if (matchesNavPath(path, href) && (!best || href.length > best.length)) best = href;
  }
  return best;
}

/** Výchozí stránka po přihlášení. */
export const HOME_PATH = "/orders";
