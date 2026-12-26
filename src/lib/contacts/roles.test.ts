import { describe, expect, it } from "vitest";
import { pickRecipients, roleEntryFromRow, type PartyAddressBook, type RoleEntry } from "./roles";

function entry(p: Partial<RoleEntry> & Pick<RoleEntry, "role" | "email">): RoleEntry {
  return { id: Math.random().toString(36), contactId: null, contactName: null, contactPosition: null, isDefault: false, source: "manual", ...p };
}

const book: PartyAddressBook = {
  kind: "customer",
  partyEmail: "info@vorsch.test",
  contacts: [
    { id: "c1", name: "Pavel Novák", email: "novak@vorsch.test", position: "nákupčí", phone: null, isPrimary: true },
    { id: "c2", name: "Eva Účetní", email: "eva@vorsch.test", position: "účetní", phone: null, isPrimary: false },
  ],
  roles: [
    entry({ role: "fakturace", email: "faktury@vorsch.test", isDefault: true }),
    entry({ role: "fakturace", email: "eva@vorsch.test", contactId: "c2", contactName: "Eva Účetní" }),
    entry({ role: "nabidky", email: "rfq@vorsch.test", isDefault: true }),
  ],
};

describe("pickRecipients", () => {
  it("faktura vždy na fakturační, další fakturační v kopii — kontakt zakázky do kopie ne (3. 12.)", () => {
    const r = pickRecipients("faktura", book, { email: "Pavel <novak@vorsch.test>", name: "Pavel Novák" });
    expect(r.to).toEqual(["faktury@vorsch.test"]);
    expect(r.cc).toEqual(["eva@vorsch.test"]);
    expect(r.reason).toContain("Fakturační e-mail zákazníka");
    expect(r.source).toBe("role");
  });
  it("nabídka: kontakt zakázky má přednost, bez něj e-mail pro nabídky", () => {
    expect(pickRecipients("nabidka", book, { email: "novak@vorsch.test", name: "Pavel Novák" })).toMatchObject({ to: ["novak@vorsch.test"], source: "job_contact" });
    const r = pickRecipients("nabidka", book, null);
    expect(r).toMatchObject({ to: ["rfq@vorsch.test"], source: "role" });
    expect(r.reason).toBe("E-mail zákazníka pro nabídky");
  });
  it("bez role → běžná komunikace → e-mail firmy → hlavní kontakt", () => {
    expect(pickRecipients("potvrzeni", book, null)).toMatchObject({ to: ["info@vorsch.test"], source: "party_email" });
    const withGeneral = { ...book, roles: [...book.roles, entry({ role: "komunikace", email: "obchod@vorsch.test", isDefault: true })] };
    expect(pickRecipients("dodaci_list", withGeneral, null)).toMatchObject({ to: ["obchod@vorsch.test"], source: "fallback_role" });
    expect(pickRecipients("komunikace", { ...book, partyEmail: null }, null)).toMatchObject({ to: ["novak@vorsch.test"], source: "primary_contact" });
    expect(pickRecipients("faktura", { ...book, roles: [] }, null)).toMatchObject({ to: ["info@vorsch.test"] });
    expect(pickRecipients("nabidka", null, null)).toMatchObject({ to: [], source: "none" });
  });
  it("dodací list: Dodací listy → Objednávky / potvrzení → kontakt zakázky → běžná komunikace", () => {
    const jc = { email: "novak@vorsch.test", name: "Pavel Novák" };
    const withDl = { ...book, roles: [...book.roles, entry({ role: "dodaci_listy", email: "sklad@vorsch.test", isDefault: true }), entry({ role: "dodaci_listy", email: "eva@vorsch.test", contactId: "c2", contactName: "Eva Účetní" }), entry({ role: "nakup", email: "nakup@vorsch.test", isDefault: true })] };
    const r = pickRecipients("dodaci_list", withDl, jc);
    expect(r).toMatchObject({ to: ["sklad@vorsch.test"], cc: ["eva@vorsch.test"], source: "role", role: "dodaci_listy" });
    expect(r.reason).toBe("E-mail pro dodací listy · další v kopii");
    const buyOnly = { ...book, roles: [...book.roles, entry({ role: "nakup", email: "nakup@vorsch.test", isDefault: true })] };
    const b = pickRecipients("dodaci_list", buyOnly, jc);
    expect(b).toMatchObject({ to: ["nakup@vorsch.test"], source: "fallback_role" });
    expect(b.reason).toContain("dodací listy nemají vlastní e-mail");
    expect(pickRecipients("dodaci_list", book, jc)).toMatchObject({ to: ["novak@vorsch.test"], source: "job_contact" });
  });
  it("potvrzení objednávky: e-mail „Objednávky / potvrzení“ v Komu, další v Kopii — kontakt zakázky ne (3. 12.)", () => {
    const jc = { email: "novak@vorsch.test", name: "Pavel Novák" };
    const withBuy: PartyAddressBook = {
      ...book,
      contacts: [...book.contacts, { id: "c3", name: "Natálie Zkoušková", email: "zkouskova@vorsch.test", position: "nákup", phone: null, isPrimary: false }],
      roles: [
        ...book.roles,
        entry({ role: "nakup", email: "objednavky@vorsch.test" }),
        entry({ role: "nakup", email: "zkouskova@vorsch.test", contactId: "c3", contactName: "Natálie Zkoušková", isDefault: true }),
      ],
    };
    const r = pickRecipients("potvrzeni", withBuy, jc);
    expect(r).toMatchObject({ to: ["zkouskova@vorsch.test"], cc: ["objednavky@vorsch.test"], source: "role", role: "nakup" });
    expect(r.reason).toBe("Nákupní e-mail zákazníka (objednávky): Natálie Zkoušková · další v kopii");
    // kontakt zakázky = nákupní osoba → bez duplicity v kopii
    const same = pickRecipients("potvrzeni", withBuy, { email: "Natálie <zkouskova@vorsch.test>", name: "Natálie Zkoušková" });
    expect(same).toMatchObject({ to: ["zkouskova@vorsch.test"], cc: ["objednavky@vorsch.test"], source: "role" });
    expect(same.reason).toBe("Nákupní e-mail zákazníka (objednávky): Natálie Zkoušková · další v kopii");
    // jediná nákupní adresa bez osoby, bez kontaktu zakázky
    const plain = { ...book, roles: [...book.roles, entry({ role: "nakup", email: "nakup@vorsch.test", isDefault: true })] };
    expect(pickRecipients("potvrzeni", plain, null)).toMatchObject({ to: ["nakup@vorsch.test"], cc: [], reason: "Nákupní e-mail zákazníka (objednávky)" });
    // bez nákupní role zůstává kontakt zakázky
    expect(pickRecipients("potvrzeni", book, jc)).toMatchObject({ to: ["novak@vorsch.test"], cc: [], source: "job_contact" });
    // nabídka zůstává na kontakt zakázky (kdo poptával), i když má zákazník nákupní e-mail
    expect(pickRecipients("nabidka", withBuy, jc)).toMatchObject({ to: ["novak@vorsch.test"], source: "job_contact" });
  });
  it("dodavatel: objednávka na e-mail pro objednávky", () => {
    const sup: PartyAddressBook = { kind: "supplier", partyEmail: "info@ocel.test", contacts: [], roles: [entry({ role: "nakup", email: "objednavky@ocel.test", isDefault: true })] };
    const r = pickRecipients("objednavka_dodavateli", sup, null);
    expect(r.to).toEqual(["objednavky@ocel.test"]);
    expect(r.reason).toBe("E-mail dodavatele pro objednávky");
  });
  it("řádek DB s kontaktní osobou bere e-mail z kontaktu", () => {
    expect(roleEntryFromRow({ id: "1", role: "fakturace", email: null, contact_id: "c2", contact: { name: "Eva", email: "EVA@x.test" } }))
      .toMatchObject({ email: "eva@x.test", contactName: "Eva" });
    expect(roleEntryFromRow({ id: "1", role: "x", email: "a@b.cz" })).toBeNull();
  });
});
