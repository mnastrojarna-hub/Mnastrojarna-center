/**
 * Vlna 26 (Q26-05, podklad pro Q26-15): hlášení z klikání v GUI (stavba dokumentu) neslo „prvek „*“ se nepostavil: *“ –
 * důvod selhání chyběl a závadu nešlo dohledat. Důvod jádra teď do hlášení jde; názvy prvků a dokumentu, které v něm
 * mohou být, se nahradí „<name>“ (slib GUI: bez názvů) a tajemství / kontakty maskuje zpravodaj jako všude.
 */
import { describe, expect, it } from "vitest";
import { candidatesFromRun } from "../auto-report";
import { guiBuildReport } from "../gui-auto-report";
import { emptyDoc, type BuildResult, type CadDoc, type Feature } from "../types";

const doc = (): CadDoc => ({
  ...emptyDoc("Zkušební držák"),
  features: [
    { id: "a", name: "Základ", type: "box", size: [20, 20, 10], position: [0, 0, 0] },
    { id: "b", name: "Pomocná rovina vzadu", type: "datum", size: 100 },
    { id: "c", name: "Zaoblení horní", type: "fillet", radius: 1, edges: [0] },
  ] as unknown as Feature[],
});
const res = (status: unknown[]): Pick<BuildResult, "status" | "metrics"> => ({ status, metrics: undefined }) as unknown as Pick<BuildResult, "status" | "metrics">;
const actual = (g: NonNullable<ReturnType<typeof guiBuildReport>>) => candidatesFromRun(g.report, { script: g.script, path: "gui", source: "browser", version: "0.0.0" }).map((c) => c.report.actual);

describe("Q26-05 – hlášení z GUI nese důvod selhání prvku", () => {
  it("✗ prvku: důvod jádra v actual, názvy prvků a dokumentu → <name>, kontakt maskován", () => {
    const g = guiBuildReport(doc(), res([{ id: "a", ok: true }, { id: "b", ok: false, error: "Pomocná rovina vzadu: chybí odkaz na plochu (Základ), dokument Zkušební držák, tester@example.test" }]), new Set(), "t");
    const [a] = actual(g!);
    expect(a).toContain("se nepostavil: <name>: chybí odkaz na plochu (<name>), dokument <name>");
    expect(a).not.toMatch(/se nepostavil: \*/);
    expect(a).not.toMatch(/Pomocná rovina|Základ|Zkušební|tester@/);
  });

  it("⚠ prvku: text varování v actual; prázdný důvod zůstane „*“ (nic se nevymýšlí)", () => {
    const g = guiBuildReport(doc(), res([{ id: "a", ok: true }, { id: "c", ok: true, warning: "poloměr 1 mm zmenšen na 0,5 mm" }, { id: "b", ok: false }]), new Set(), "t");
    const as = actual(g!);
    expect(as.some((x) => x.includes("poloměr 1 mm zmenšen na 0,5 mm"))).toBe(true);
    expect(as.some((x) => /feature\.failed · prvek „\*“ se nepostavil: \*/.test(x))).toBe(true);
  });
});
