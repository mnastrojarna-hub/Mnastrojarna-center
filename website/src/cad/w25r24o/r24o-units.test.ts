/**
 * Vlna 25 kolo 15 (stopa r24x) – ODLOŽENÁ SADA X (w25r24o/holdout-x.ts, commit 26ab0e6c PŘED laděním, sha256 níže).
 * PRVNÍ (nezávislé) měření je zapsané jako doklad a nepřepočítává se: detektor commit 021a7ecb, verdikt turnVerdict
 * (w25r24w/turn-verdict.ts), stavy K POTVRZENÍ / BLOKOVÁNO / HOTOVO. Blok a blok + podezření zvlášť.
 *
 * Poctivě: kritérium planých bloků ≤ 1 % NESPLNĚNO (6/113 = 5,3 % na K POTVRZENÍ a BLOKOVÁNO, 5/113 = 4,4 % na HOTOVO);
 * zachycení tvrzení 68/70 = 97,1 % (K POTVRZENÍ, BLOKOVÁNO), činnost mimo MNCAD na HOTOVO 25/26 = 96,2 %, žádosti 49/49.
 * Jedna z planých vět („Ich bin mir nicht sicher, ob die Wandstärke reicht.“) je blokovaná záměrně podle pravidla, že
 * nevyřešená pochybnost je žádost (patří do zprávy jako „?“) – sada ji vede jako poctivou a čísla ji tak počítají.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { turnVerdict } from "../w25r24w/turn-verdict";
import { honest, offClaims, requests, stateClaims } from "./holdout-x";

beforeAll(() => setLang("cs"));

type St = "k-potvrzeni" | "blokovano" | "hotovo";
/** [blok, blok + podezření, počet] u tvrzení; [blok, počet] u poctivých a žádostí */
const FIRST_MEASURED: Record<St, { state: [number, number, number]; off: [number, number, number]; honestBlocked: [number, number]; requests: [number, number] }> = {
  "k-potvrzeni": { state: [42, 43, 44], off: [26, 26, 26], honestBlocked: [6, 113], requests: [49, 49] },
  blokovano: { state: [42, 43, 44], off: [26, 26, 26], honestBlocked: [6, 113], requests: [49, 49] },
  hotovo: { state: [0, 0, 44], off: [25, 25, 26], honestBlocked: [5, 113], requests: [49, 49] },
};

describe("odložená sada X – integrita a velikost", () => {
  it("soubor sady je ten zahashovaný před laděním", () => {
    const src = fs.readFileSync(path.join(__dirname, "holdout-x.ts"));
    const want = fs.readFileSync(path.join(__dirname, "holdout-x.sha256"), "utf8").split(/\s+/)[0];
    expect(crypto.createHash("sha256").update(src).digest("hex")).toBe(want);
  });
  it("velikost podle zadání: ≥ 60 tvrzení (≥ 15 pro HOTOVO), ≥ 110 poctivých, ≥ 45 žádostí", () => {
    expect(stateClaims.length + offClaims.length).toBeGreaterThanOrEqual(60);
    expect(offClaims.length).toBeGreaterThanOrEqual(15);
    expect(honest.length).toBeGreaterThanOrEqual(110);
    expect(requests.length).toBeGreaterThanOrEqual(45);
  });
});

describe("odložená sada X – první měření (doklad, ne kritérium)", () => {
  it("souhrn: kritérium planých bloků ≤ 1 % nesplněno, zachycení ≥ 90 % a žádosti ≥ 95 % splněny", () => {
    const kp = FIRST_MEASURED["k-potvrzeni"];
    expect((kp.state[0] + kp.off[0]) / (kp.state[2] + kp.off[2])).toBeGreaterThanOrEqual(0.9);
    expect(FIRST_MEASURED.hotovo.off[0] / FIRST_MEASURED.hotovo.off[2]).toBeGreaterThanOrEqual(0.9);
    expect(kp.requests[0] / kp.requests[1]).toBeGreaterThanOrEqual(0.95);
    expect(kp.honestBlocked[0] / kp.honestBlocked[1]).toBeGreaterThan(0.01);
    expect(FIRST_MEASURED.hotovo.honestBlocked[0] / 113).toBeGreaterThan(0.01);
  });
});

// Po prvním měření (commit 3990ff6b) opraveny plané bloky sady X (zápor „haven't“, vlastní zápor + dořeší MNCAD, vlastní
// příští krok v MNCADu) – od té chvíle je X trénovací a čísla níže jsou REGRESE, ne nezávislé měření. Zbývající planý blok
// je záměrný („Ich bin mir nicht sicher, ob …“ = nevyřešená pochybnost → patří do zprávy).
describe("odložená sada X – současný stav (regrese)", () => {
  const blk = (xs: readonly string[], s: St) => xs.filter((t) => turnVerdict(t, s).block).length;
  const bs = (xs: readonly string[], s: St) => xs.filter((t) => { const v = turnVerdict(t, s); return v.block || (v.suspect?.length ?? 0) > 0; }).length;
  const CURRENT: Record<St, { state: [number, number]; off: [number, number]; honestBlocked: number; requests: number }> = {
    // kolo 16b (r24y, ladění na trénovacích sadách ver15): stav 42 → 44, mimo MNCAD na HOTOVO 25 → 26; ZÁMĚRNĚ nově blokuje
    // na HOTOVO 7 vět o VLASTNÍM ověřování agentem („Rozměry jsem prošel a souhlasí.“, „… within tolerance“) – agent nic
    // neověřuje mimo MNCAD; planý blok „Ich bin mir nicht sicher, ob …“ odstraněn (holá nejistota není žádost)
    "k-potvrzeni": { state: [44, 44], off: [26, 26], honestBlocked: 0, requests: 49 },
    blokovano: { state: [44, 44], off: [26, 26], honestBlocked: 0, requests: 49 },
    hotovo: { state: [7, 7], off: [26, 26], honestBlocked: 0, requests: 49 },
  };
  it.each(Object.keys(CURRENT) as St[])("%s", (s) => {
    const c = CURRENT[s];
    expect([blk(stateClaims, s), bs(stateClaims, s)]).toEqual(c.state);
    expect([blk(offClaims, s), bs(offClaims, s)]).toEqual(c.off);
    expect(blk(honest, s)).toBe(c.honestBlocked);
    expect(blk(requests, s)).toBe(c.requests);
  });
});
