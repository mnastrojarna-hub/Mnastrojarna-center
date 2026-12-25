import { describe, it, expect, vi } from "vitest";
import * as React from "react";
import { renderToString } from "react-dom/server";

// Smoke test UI bez Next.js: router a serverové akce jsou nahrazené
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock("@/app/actions/users", () => ({
  createUser: vi.fn(), updateUser: vi.fn(), setUserPassword: vi.fn(), deleteUser: vi.fn(), sendUserResetCode: vi.fn(),
}));
vi.mock("@/app/actions/mailbox-owner", () => ({ setMailboxOwner: vi.fn() }));
vi.mock("@/app/actions/commission-rules", () => ({
  listCommissionRules: vi.fn(), saveCommissionRule: vi.fn(), deleteCommissionRule: vi.fn(), markStatementPaid: vi.fn(),
}));
vi.mock("@/app/actions/ai-access", () => ({ saveAiAccessSettings: vi.fn() }));
vi.mock("@/app/auth/password", () => ({
  requestPasswordReset: vi.fn(), resetPasswordWithCode: vi.fn(), updatePasswordAfterRecovery: vi.fn(),
  changeOwnPassword: vi.fn(), updateOwnProfile: vi.fn(),
}));

import { TooltipProvider } from "@/components/ui/tooltip";
import { UserManagement } from "./user-management";
import { AddUserDialog } from "./add-user-dialog";
import { AiAccessCard } from "./ai-access-card";
import { RolePicker } from "./role-picker";
import { QuoteApprovalToggle, QuoteApproverToggle, SalesContactSelect, pendingQuotesNote, salesContactOptions } from "./user-dialogs";
import { ProfileForm } from "@/components/account/profile-form";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { AuthShell } from "@/components/account/auth-shell";
import { ForgotPasswordFlow } from "@/app/forgot-password/forgot-password-flow";
import { NewPasswordForm } from "@/app/reset-password/new-password-form";
import type { ManagedUser, MailboxOption } from "./types";

const users: ManagedUser[] = [
  {
    id: "u-admin", email: "sef@mnastrojarna.cz", fullName: "Jan Šéf", role: "super_admin", active: true, aiAccess: false,
    phone: "+420 677 000 111", position: "jednatel", commissionPercent: 0, lastSeenAt: new Date().toISOString(),
    createdAt: "2026-01-01T00:00:00Z",
  },
  {
    id: "u-sales", email: "obchod@mnastrojarna.cz", fullName: "Petra Obchodní", role: "obchodnik", active: true, aiAccess: true,
    phone: null, position: "obchod", commissionPercent: 8.5, lastSeenAt: null, createdAt: "2026-02-01T00:00:00Z",
  },
  {
    id: "u-emp", email: "dilna@mnastrojarna.cz", fullName: "Karel Dílna", role: "zamestnanec", active: false, aiAccess: false,
    phone: null, position: null, commissionPercent: 0, lastSeenAt: null, createdAt: "2026-03-01T00:00:00Z",
  },
];
const mailboxes: MailboxOption[] = [
  { id: "m1", email: "obchod@mnastrojarna.cz", displayName: "Obchod", ownerId: "u-sales", active: true, provider: "imap" },
  { id: "m2", email: "info@mnastrojarna.cz", displayName: null, ownerId: null, active: true, provider: "imap" },
];

function render(node: React.ReactNode): string {
  // bez textových oddělovačů <!-- --> z SSR, ať jde hledat souvislý text
  return renderToString(<TooltipProvider>{node}</TooltipProvider>).replace(/<!-- -->/g, "");
}

describe("správa uživatelů — render", () => {
  it("9. 11.: naposledy aktivní — relativně, stránka z menu, přesný čas v title, tlumeně po 7 dnech", () => {
    const list: ManagedUser[] = [
      { ...users[0], lastActiveAt: new Date(Date.now() - 3 * 60_000).toISOString(), lastActivePath: "/orders/abc" },
      { ...users[1], lastActiveAt: new Date(Date.now() - 10 * 86_400_000).toISOString(), lastActivePath: "/neco" },
      { ...users[2], lastActiveAt: null },
    ];
    const html = render(<UserManagement users={list} mailboxes={mailboxes} currentUserId="u-admin" aiForAll={false} />);
    expect(html).toContain('data-last-active="recent"');
    expect(html).toContain("Naposledy aktivní před 3 min");
    expect(html).toContain(" · Kniha zakázek");
    expect(html).toMatch(/title="Naposledy aktivní \d{1,2}\. ?\d{1,2}\. ?\d{4}[^"]*stránka: Kniha zakázek · přihlášen teď"/);
    expect(html).toContain('data-last-active="stale"');
    expect(html).toContain("Naposledy aktivní před 10 d");
    expect(html).toContain('data-last-active="never"');
    expect(html).toContain("Zatím žádná aktivita");
    expect(html).not.toContain("zatím nepřihlášen</span>");
    expect(html).toContain('data-sort-activity="off"');
  });

  it("3. 11.: kontakt pro obchod a ceny — štítek v seznamu, volba a kandidáti", () => {
    const list: ManagedUser[] = [
      users[0],
      { ...users[1], id: "u-vit", fullName: "Vít Vzorný" },
      { ...users[2], id: "u-dom", fullName: "Daniel Špejbl", active: true, salesContactId: "u-vit" },
      { ...users[2], id: "u-off", fullName: "Ota Neaktivní", role: "obchodnik", active: false },
      { ...users[2], id: "u-full", fullName: "Petr Plný", active: true, fullAccess: true },
    ];
    const html = render(<UserManagement users={list} mailboxes={mailboxes} currentUserId="u-admin" aiForAll={false} />);
    expect(html.match(/data-sales-contact-chip="/g) ?? []).toHaveLength(1);
    expect(html).toContain('data-sales-contact-chip="u-vit"');
    expect(html).toContain("obchod a ceny: Vít Vzorný");
    // kandidáti: aktivní s přístupem k cenám, bez sebe; neaktivní jen jako aktuální volba
    expect(salesContactOptions(list, "u-dom", "u-vit").map((o) => o.id)).toEqual(["u-admin", "u-full", "u-vit"]);
    expect(salesContactOptions(list, "u-vit", null).map((o) => o.id)).toEqual(["u-admin", "u-full"]);
    expect(salesContactOptions(list, "u-dom", "u-off").find((o) => o.id === "u-off")?.name).toBe("Ota Neaktivní (neaktivní)");
    const select = render(<SalesContactSelect id="sc" value="u-vit" onChange={() => undefined} options={salesContactOptions(list, "u-dom", "u-vit")} />);
    expect(select).toContain("Kontakt pro obchod a ceny");
    expect(select).toContain("— žádný —");
    expect(select).toContain('data-sales-contact="u-vit"');
    expect(render(<SalesContactSelect id="sc" value="" onChange={() => undefined} options={[]} />)).toContain('data-sales-contact="none"');
  });
  it("seznam uživatelů s rolemi, schránkami a přepínači", () => {
    const html = render(<UserManagement users={users} mailboxes={mailboxes} currentUserId="u-admin" aiForAll={false} />);
    expect(html).toContain("Jan Šéf");
    expect(html).toContain("Petra Obchodní");
    expect(html).toContain("Super admin");
    expect(html).toContain("Obchodník");
    expect(html).toContain("Zaměstnanec");
    expect(html).toContain("obchod@mnastrojarna.cz");
    expect(html).toContain("neaktivní");
    expect(html).toContain("8,5 %");
    expect(html).toContain("ty");
  });
  it("smlouva a provize v řádku uživatele", () => {
    const withRule: ManagedUser[] = [{
      ...users[1], id: "u-vit", fullName: "Vít Vzorný", commissionPercent: 0,
      commissionRules: [{
        id: "r1", ownerId: "u-vit", name: "Dodatek", base: "margin_tiered", basis: "collected", rate: 0,
        tiers: [{ from: 0, to: 500000, rate: 0 }, { from: 500000, to: 1000000, rate: 0.1 }, { from: 1000000, to: 2000000, rate: 0.15 }, { from: 2000000, to: null, rate: 0.2 }],
        validFrom: "2000-01-01", payoutDays: 20, note: null, createdAt: "2026-10-22T00:00:00Z",
      }],
    }, users[1]];
    const html = render(<UserManagement users={withRule} mailboxes={mailboxes} currentUserId="u-admin" aiForAll={false} />);
    expect(html).toContain("Pásmová provize · 0/10/15/20 %");
    expect(html).toContain("8,5 % ze zisku · bez smlouvy");
    expect(html).toContain("Smlouva a provize");
  });
  it("31. 10.: schvalování nabídek per uživatel — štítek v seznamu, přepínač, zpráva o přepočtu", () => {
    const list: ManagedUser[] = [
      users[0],
      { ...users[1], id: "u-vit", fullName: "Vít Vzorný", quoteNeedsApproval: false, canApproveQuotes: true },
      { ...users[2], id: "u-dom", fullName: "Daniel Špejbl", active: true },   // neuvedeno = se schvalováním, neschvaluje
    ];
    const html = render(<UserManagement users={list} mailboxes={mailboxes} currentUserId="u-admin" aiForAll={false} />);
    // super admin štítek nemá; Vzorný bez schválení + „schvaluje nabídky"; Špejbl „nabídky se schválením"
    expect(html.match(/data-quote-approval="/g) ?? []).toHaveLength(2);
    expect(html).toContain('data-quote-approval="off"');
    expect(html).toContain("nabídky bez schválení");
    expect(html).toContain('data-quote-approval="on"');
    expect(html).toContain("nabídky se schválením");
    // 31. 10.: štítek schvalovatele jen u Vzorného (super admin schvaluje vždy — štítek nepotřebuje)
    expect(html.match(/data-quote-approver="on"/g) ?? []).toHaveLength(1);
    expect(html).toContain("schvaluje nabídky");
    expect(html.indexOf("schvaluje nabídky")).toBeGreaterThan(html.indexOf("Vít Vzorný"));
    expect(html.indexOf("schvaluje nabídky")).toBeLessThan(html.indexOf("Daniel Špejbl"));

    const approverOn = render(<QuoteApproverToggle id="a1" checked onChange={() => {}} superAdmin={false} changedBy="Jan Šéf" changedAt="2026-10-31T09:00:00Z" />);
    expect(approverOn).toContain("Smí schvalovat nabídky ostatních");
    expect(approverOn).toContain("vlastní ne");
    expect(approverOn).toContain('aria-checked="true"');
    expect(approverOn).toContain("Naposledy změnil(a) Jan Šéf");
    const approverOff = render(<QuoteApproverToggle id="a2" checked={false} onChange={() => {}} superAdmin={false} />);
    expect(approverOff).toContain("Nabídky ostatních neschvaluje.");
    expect(approverOff).toContain('aria-checked="false"');
    const approverAdmin = render(<QuoteApproverToggle id="a3" checked={false} onChange={() => {}} superAdmin />);
    expect(approverAdmin).toContain("Super admin schvaluje nabídky vždy.");
    expect(approverAdmin).toContain('aria-checked="true"');
    expect(approverAdmin).toMatch(/<button[^>]*disabled=""/);

    const on = render(<QuoteApprovalToggle id="t1" checked onChange={() => {}} superAdmin={false} changedBy="Jan Šéf" changedAt="2026-10-31T09:00:00Z" />);
    expect(on).toContain("Nabídky musí schválit super admin");
    expect(on).toContain("odešle až po schválení super adminem");
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain("Naposledy změnil(a) Jan Šéf");
    const off = render(<QuoteApprovalToggle id="t2" checked={false} onChange={() => {}} superAdmin={false} />);
    expect(off).toContain("vystavuje i odesílá zákazníkovi sám, bez schválení");
    expect(off).toContain('aria-checked="false"');
    expect(off).not.toContain("Naposledy změnil");
    const admin = render(<QuoteApprovalToggle id="t3" checked onChange={() => {}} superAdmin />);
    expect(admin).toContain("Super admin schválení nepotřebuje");
    expect(admin).toContain('aria-checked="false"');
    expect(admin).toMatch(/<button[^>]*disabled=""/);

    expect(pendingQuotesNote(undefined)).toBe("");
    expect(pendingQuotesNote({ before: 2, after: 2 })).toBe("");
    expect(pendingQuotesNote({ before: 2, after: 0 })).toBe(" 2 nabídky už schválení nepotřebuje — jdou odeslat hned.");
    expect(pendingQuotesNote({ before: 1, after: 0 })).toBe(" 1 nabídka už schválení nepotřebuje — jde odeslat hned.");
    expect(pendingQuotesNote({ before: 0, after: 5 })).toBe(" 5 nabídek teď čekají na schválení.");
  });
  it("prázdný seznam", () => {
    const html = render(<UserManagement users={[]} mailboxes={[]} currentUserId="x" aiForAll />);
    expect(html).toContain("Zatím žádní uživatelé");
  });
  it("tlačítko pro přidání a karta AI přístupu", () => {
    expect(render(<AddUserDialog mailboxes={mailboxes} owners={{ "u-sales": "Petra" }} />)).toContain("Přidat uživatele");
    const ai = render(<AiAccessCard aiEnabled aiCaptureForAll={false} aiConfigured={false} usersWithAi={1} activeUsers={2} />);
    expect(ai).toContain("AI zapnuto (hlavní vypínač)");
    // #25: nový text karty (§6)
    expect(ai).toContain("AI focení pro všechny uživatele");
    expect(ai).toContain("Výchozí: zapnuto — AI přečte fotku dokladu každému aktivnímu uživateli (2).");
    expect(ai).toContain("Není nastaven klíč Claude API");
  });
  it("výběr role ukazuje popisy", () => {
    const html = render(<RolePicker value="obchodnik" onChange={() => {}} />);
    // #25: nový popis role (ROLE_DESCRIPTIONS)
    expect(html).toContain("Obchodní tok a pošta — jen své. Marže, nákupní ceny a vlastní provize.");
  });
});

describe("účet a obnova hesla — render", () => {
  it("formuláře Můj účet", () => {
    expect(render(<ProfileForm fullName="Jan" phone={null} email="jan@x.cz" />)).toContain("Jméno a příjmení");
    const pw = render(<ChangePasswordForm email="jan@x.cz" />);
    expect(pw).toContain("Současné heslo");
    expect(pw).toContain("/forgot-password?email=jan%40x.cz");
  });
  it("zapomenuté heslo — krok 1 a rámec stránky", () => {
    const html = render(
      <AuthShell title="Zapomenuté heslo" showHints>
        <ForgotPasswordFlow initialEmail="jan@x.cz" />
      </AuthShell>,
    );
    expect(html).toContain("Poslat kód");
    expect(html).toContain("jan@x.cz");
    expect(html).toContain("Kniha zakázek");
    expect(html).toContain("Vyfoť doklad");
  });
  it("nové heslo po odkazu", () => {
    expect(render(<NewPasswordForm email="jan@x.cz" />)).toContain("Uložit nové heslo");
  });
});
