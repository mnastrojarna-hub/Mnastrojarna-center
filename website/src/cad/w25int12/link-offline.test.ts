/**
 * Integrace kola 12 – síťová pojistka brány zachytila e2e `cad-cli` (`mncad selftest` přehrává ukázky návodu), jak
 * `odkaz ověřit https://mnastrojarna.cz/s#…` sahá na produkční web, přestože ukázky běží bez úložiště (`store: null`).
 * Test: jádro s vypnutým úložištěm a podvrženým fetch – žádný požadavek mimo 127.0.0.1, ✗ s důvodem; s úložištěm beze změny.
 */
import { afterEach, describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";
import { remoteLink, shareStoreOff, verifyOffline } from "./link-offline";

describe("odkaz ověřit s vypnutým úložištěm", () => {
  it("pravidlo: vypnuté úložiště + odkaz mimo tento počítač = bez sítě; místní a dlouhý odkaz dál", () => {
    const off = { store: null };
    const on = { store: "http://127.0.0.1:3995/cad/share/" };
    expect(shareStoreOff(off)).toBe(true);
    expect(shareStoreOff(on)).toBe(false);
    expect(remoteLink("https://mnastrojarna.cz/s#Ab3kZ9xQ2m")).toBe(true);
    expect(remoteLink("http://127.0.0.1:3995/s#Ab3kZ9xQ2m")).toBe(false);
    expect(remoteLink("http://localhost:8080/s#Ab3kZ9xQ2m")).toBe(false);
    expect(verifyOffline(off, "https://mnastrojarna.cz/s#Ab3kZ9xQ2m")).toBe(true);
    expect(verifyOffline(off, "https://www.mnastrojarna.cz/cad#q=XW830bNW7w.UmyMkW")).toBe(true);
    expect(verifyOffline(off, "Ab3kZ9xQ2m")).toBe(true);
    expect(verifyOffline(off, "http://127.0.0.1:3995/s#Ab3kZ9xQ2m")).toBe(false);
    expect(verifyOffline(off, "https://www.mnastrojarna.cz/cad#s=1dABCDEF")).toBe(false); // data v adrese, bez sítě
    expect(verifyOffline(on, "https://mnastrojarna.cz/s#Ab3kZ9xQ2m")).toBe(false);
  });

  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("jádro: ukázka návodu `odkaz ověřit https://mnastrojarna.cz/s#…` bez úložiště nesáhne na síť", async () => {
    const calls: string[] = [];
    globalThis.fetch = (async (u: unknown) => {
      calls.push(String(typeof u === "string" ? u : ((u as { url?: string }).url ?? u)));
      throw new TypeError("offline (test)");
    }) as typeof fetch;
    const E = await engine(true);
    const w = E.newWorkspace();
    const h = { ...E.host(), share: { base: "https://www.mnastrojarna.cz/cad", store: null } };
    const r = await E.runReport(w, ['nový díl "Deska"', "kvádr 20 20 5", "odkaz ověřit https://mnastrojarna.cz/s#Ab3kZ9xQ2m"].join("\n"), h);
    const out = E.formatRun(r, { protocol: "full" });
    expect(calls.filter((c) => !/^https?:\/\/(127\.|localhost)/.test(c)), out).toEqual([]);
    expect(out).toMatch(/✗ L3 .*úložiště odkazů je v tomto běhu vypnuté/);
  }, 300_000);
});
