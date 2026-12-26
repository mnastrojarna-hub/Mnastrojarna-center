import { describe, expect, it } from "vitest";
import { setLang } from "./i18n";
import { rfqMail } from "./rfq";

describe("Poptat výrobu – návrh e-mailu (QA-3 SITE-UI-001)", () => {
  it("adresát, předmět s názvem dílu a text se jménem souboru STEP; mailto s kódováním", () => {
    setLang("cs");
    const m = rfqMail("obchod@example.cz", "Deska & víko", "Deska_vika.step");
    expect(m.to).toBe("obchod@example.cz");
    expect(m.subject).toBe("Poptávka z webu – Deska & víko");
    expect(m.body).toContain("soubor Deska_vika.step");
    expect(m.body).toMatch(/Množství:\nMateriál:\nTermín:/);
    expect(m.href.startsWith("mailto:obchod@example.cz?subject=")).toBe(true);
    const u = new URL(m.href);
    expect(u.searchParams.get("subject")).toBe(m.subject);
    expect(u.searchParams.get("body")).toBe(m.body);
  });
  it("anglicky", () => {
    setLang("en");
    const m = rfqMail("a@b.cz", "Plate", "Plate.step");
    expect(m.subject).not.toMatch(/Poptávka/);
    setLang("cs");
  });
});
