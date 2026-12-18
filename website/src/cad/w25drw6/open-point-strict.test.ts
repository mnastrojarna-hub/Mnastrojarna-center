/**
 * Vlna 25 kolo 15 (drw6, bod 2): otevřený bod k potvrzení přísný běh nezastaví – revize všech kódů K POTVRZENÍ
 * (w25drw6/open-point-audit.ts). Syntetická deska, místní úložiště jen na 127.0.0.1.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CODES } from "../engine/codes";
import { CODE_ADVICE } from "../engine/code-advice";
import { stopEntry, StrictState } from "../engine/strict";
import { OPEN_POINT_CODES } from "../w25msg4/open-point";
import { DRW6_AGENT_FIX, DRW6_OPEN_POINTS } from "./open-point-audit";
import type { Entry } from "../engine/protocol-types";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";

const warn = (code: string): Entry => ({ level: "warn", code, text: code, line: 3 }) as unknown as Entry;

describe("revize kódů K POTVRZENÍ", () => {
  it("každý otevřený bod: přísný režim (volba i řádek `přísně`) nezastaví", () => {
    for (const c of OPEN_POINT_CODES) {
      expect(stopEntry([warn(c)], []), c).toBeUndefined();
      expect(new StrictState(true).hit([warn(c)], null), c).toBeUndefined();
      expect(new StrictState(false, [{ on: true, line: 1 }]).hit([warn(c)], null), c).toBeUndefined();
    }
    for (const c of DRW6_OPEN_POINTS) expect(OPEN_POINT_CODES.has(c)).toBe(true);
  });

  it("kódy revidované jako chyba agenta zastaví dál (nic se nepřidalo omylem)", () => {
    for (const c of DRW6_AGENT_FIX) {
      expect(OPEN_POINT_CODES.has(c), c).toBe(false);
      expect(stopEntry([warn(c)], [])?.code, c).toBe(c);
    }
  });

  it("každý ⚠ kód, jehož text nebo rada vede na K POTVRZENÍ, je revidovaný (otevřený bod, nebo vědomě chyba)", () => {
    const advice = CODE_ADVICE as unknown as Record<string, { fix?: string } | undefined>;
    const toConfirm = CODES.filter((d) => d.level === "warn" && (/K POTVRZENÍ|potvrdí|doplní zákazník/.test(d.key) || /K POTVRZENÍ/.test(advice[d.code]?.fix ?? ""))).map((d) => d.code);
    expect(toConfirm.length).toBeGreaterThan(3);
    const reviewed = new Set([...OPEN_POINT_CODES, ...DRW6_AGENT_FIX]);
    expect(toConfirm.filter((c) => !reviewed.has(c))).toEqual([]);
  });
});

let store: LocalStore | null = null;
beforeAll(async () => {
  if (PHP_OK) store = await localStore();
}, 120_000);
afterAll(() => store?.stop());

describe("přísný běh na otevřených bodech (jádro)", () => {
  it("`materiál TZM` za řádkem `přísně` → bez STOP, K POTVRZENÍ s bodem material.density-assumed", async () => {
    const E = await engine(true);
    const w = E.newWorkspace();
    const r = await E.runReport(w, ['zakázka začít model "Deska"', 'zadání "Deska 60 × 40 × 6"', 'nový díl "Deska"', "přísně", "kvádr 60 40 6", "materiál TZM", "předat"].join("\n"), E.host());
    const out = E.formatRun(r, { protocol: "full" });
    expect(out).toMatch(/⚠ L\d+ material\.density-assumed/);
    expect(out.split("\n")[0], out.slice(0, 400)).toMatch(/^MNCAD\/1 OK\b/);
    expect(r.agent?.header?.[0] ?? "", out).toMatch(/\bcmd=ok\b/);
    expect(out).toMatch(/K POTVRZENÍ/);
  }, 300_000);

  it.skipIf(!PHP_OK)("`odkaz ověřit` při nedostupném úložišti v přísném úseku → ⚠ share.link-unverified bez STOP", async () => {
    const E = await engine(true);
    const w = E.newWorkspace();
    const a = await E.runReport(w, ['zakázka začít model "Deska"', 'nový díl "Deska"', "kvádr 60 40 6", "výkres z modelu A4", "sdílet výkres úložiště"].join("\n"), E.host({ share: store!.base }));
    expect(E.formatRun(a, { protocol: "full" })).toMatch(/127\.0\.0\.1/);
    store!.stop();
    store = null;
    const b = await E.runReport(w, ["přísně", "odkaz ověřit", "kvádr 10 10 10"].join("\n"), E.host());
    const out = E.formatRun(b, { protocol: "full" });
    expect(out).toMatch(/⚠ L\d+ share\.link-unverified/);
    expect(out.split("\n")[0], out.slice(0, 400)).toMatch(/^MNCAD\/1 OK\b/);
    expect(b.agent?.header?.[0] ?? "", out).toMatch(/\bcmd=ok\b.*\blink=unverified\b/);
  }, 300_000);
});
