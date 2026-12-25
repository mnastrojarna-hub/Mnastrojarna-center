/**
 * Noční oprava 24. 12. (stopa gui, M26-04): vzorce v polích, která je dřív neuměla – seznam funkčních rozměrů Chytrých kót,
 * číslo plochy v řezu, číselná pole formuláře hlášení. Chybný vzorec = hláška, nic se tiše nezahodí.
 */
import { describe, expect, it } from "vitest";
import { faceNoOf, issueNumber, parseFunctionalList } from "./num-lists";

describe("parseFunctionalList – funkční rozměry (seznam, položky i vzorcem)", () => {
  it("zápis jako dřív: středník i mezera, desetinná čárka", () => {
    expect(parseFunctionalList("26,5; 74,175")).toEqual({ ok: true, list: [26.5, 74.175] });
    expect(parseFunctionalList("26,5 74,175")).toEqual({ ok: true, list: [26.5, 74.175] });
    expect(parseFunctionalList("40")).toEqual({ ok: true, list: [40] });
    expect(parseFunctionalList("  ")).toEqual({ ok: true, list: [] });
  });
  it("položka vzorcem: 15-5 → 10, 2*12,5 → 25, (40-2)/2 → 19, proměnná modelu", () => {
    expect(parseFunctionalList("15-5")).toEqual({ ok: true, list: [10] });
    expect(parseFunctionalList("15-5; 2*12,5; (40-2)/2")).toEqual({ ok: true, list: [10, 25, 19] });
    expect(parseFunctionalList("15 - 5; 40")).toEqual({ ok: true, list: [10, 40] });
    expect(parseFunctionalList("delka/2; 8", { delka: 80 })).toEqual({ ok: true, list: [40, 8] });
  });
  it("chybná položka = hláška s položkou, nic se nevypustí mlčky (dřív „26,5; abc“ → jen 26,5)", () => {
    const r = parseFunctionalList("26,5; 15-");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Položka „15-“.*nelze vyhodnotit/);
    const one = parseFunctionalList("abc");
    expect(one.ok).toBe(false);
    if (!one.ok) expect(one.error).toMatch(/abc/);
    const neg = parseFunctionalList("5-8");
    expect(neg.ok).toBe(false);
    if (!neg.ok) expect(neg.error).toMatch(/kladný/);
  });
});

describe("faceNoOf – číslo plochy v řezu", () => {
  it("číslo, popisek F3 i vzorec", () => {
    expect(faceNoOf("3", 6)).toEqual({ ok: true, value: 3 });
    expect(faceNoOf("F3", 6)).toEqual({ ok: true, value: 3 });
    expect(faceNoOf("f 4", 6)).toEqual({ ok: true, value: 4 });
    expect(faceNoOf("2+1", 6)).toEqual({ ok: true, value: 3 });
    expect(faceNoOf("F(2+1)", 6)).toEqual({ ok: true, value: 3 });
    expect(faceNoOf("12/2", 6)).toEqual({ ok: true, value: 6 });
  });
  it("mimo rozsah, necelé a prázdné = hláška s rozsahem; chybný vzorec = hláška vzorce", () => {
    for (const bad of ["0", "7", "5/2", ""]) {
      const r = faceNoOf(bad, 6);
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.error, bad).toMatch(/1–6/);
    }
    const r = faceNoOf("2+", 6);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/nelze vyhodnotit/);
  });
});

describe("issueNumber – číselná pole formuláře hlášení", () => {
  it("číslo i vzorec, celé číslo v mezích", () => {
    expect(issueNumber("12", 1, 1_000_000)).toEqual({ ok: true, value: 12 });
    expect(issueNumber("15-5", 1, 1_000_000)).toEqual({ ok: true, value: 10 });
    expect(issueNumber("2*60*1000", 0, 86_400_000)).toEqual({ ok: true, value: 120000 });
  });
  it("chyba = hláška (vzorec, necelé, mimo meze)", () => {
    for (const [bad, re] of [["15-", /nelze vyhodnotit/], ["7/2", /celé číslo/], ["0", /alespoň 1/], ["2000000", /nejvýše/]] as const) {
      const r = issueNumber(bad, 1, 1_000_000);
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.error, bad).toMatch(re);
    }
  });
});
