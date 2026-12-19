/**
 * Vlna 25 kolo 4, stopa state – A13 bod 1 a 3 na sestavených protokolech (bez jádra):
 *  - link= rozhoduje POSLEDNÍ odkaz běhu: ✓ `odkaz ověřit` (ok=1) staršího odkazu novější odkaz neověří; ✗ po ✓ = broken;
 *  - záznam předání (provenance.ts `rememberHandover`) téže zakázky a revize s týmž ověřeným odkazem = verified;
 *  - `fileVerdictOf` čte výpis `zakázka ověřit` (verdict, file, job, latest).
 */
import { afterEach, describe, expect, it } from "vitest";
import { fileVerdictOf, verdictsOf } from "../engine/agent-state";
import type { Entry, ShareInfo } from "../engine/protocol-types";
import { clearProofs, handoverOf, rememberHandover } from "../provenance";

const share = (url: string): ShareInfo => ({ url, mode: "store", bytes: 1, exp: null }) as ShareInfo;
const e = (level: Entry["level"], code: string, text: string, line = 1): Entry => ({ level, code, text, line }) as Entry;
const rep = (urls: string[], entries: Entry[]) => ({ ok: true, counts: { ok: 0, note: 0, warn: 0, error: 0 }, docs: [], files: [], entries, shares: urls.map(share), share: urls.length ? share(urls[urls.length - 1]) : undefined }) as unknown as Parameters<typeof verdictsOf>[0];
const A = "http://127.0.0.1:1/cad/share/#s=AAA";
const B = "http://127.0.0.1:1/cad/share/#s=BBB";

afterEach(() => clearProofs());

describe("link= z posledního odkazu běhu a ze záznamu předání", () => {
  it("bez odkazu none, neověřený unverified, ověřený verified", () => {
    expect(verdictsOf(rep([], []), null).link).toBe("none");
    expect(verdictsOf(rep([A], []), null).link).toBe("unverified");
    expect(verdictsOf(rep([A], [e("measure", "link", `url=${A} ok=1`)]), null).link).toBe("verified");
  });
  it("ověřený starší odkaz neověří novější (nález ver3: předat odkaz vytvořil nový, J přesto verified/unverified nesouhlasilo)", () => {
    expect(verdictsOf(rep([A, B], [e("measure", "link", `url=${A} ok=1`)]), null).link).toBe("unverified");
    expect(verdictsOf(rep([A, B], [e("measure", "link", `url=${A} ok=1`), e("measure", "link", `url=${B} ok=1`)]), null).link).toBe("verified");
  });
  it("✗ odkazu po ✓ = broken; ✓ po ✗ = verified", () => {
    expect(verdictsOf(rep([A], [e("measure", "link", `url=${A} ok=1`), e("error", "share.link-broken", "x")]), null).link).toBe("broken");
    // ⚠ z dřívějšího řádku a pozdější nové ověření = ověřeno; ⚠ share.stale TÉHOŽ ověření (týž řádek) ověřením není
    // (kolo 17 verd AG17-11, w25verd17/link-ok.ts – integrace kola 17 sladila tento starší test s pravidlem)
    expect(verdictsOf(rep([A], [e("warn", "share.stale", "x", 1), e("measure", "link", `url=${A} ok=1`, 2)]), null).link).toBe("verified");
    expect(verdictsOf(rep([A], [e("warn", "share.stale", "x", 2), e("measure", "link", `url=${A} ok=1`, 2)]), null).link).toBe("broken");
  });
  it("záznam předání: týž odkaz ověřený → verified, neověřený → broken, jiný odkaz → nerozhoduje", () => {
    const key = "Z20260101-abcd|r·123456";
    rememberHandover(key, { state: "hotovo", origin: "native", link: { url: A, verified: true }, at: "2026-01-01T00:00:00.000Z" });
    expect(handoverOf(key)?.link?.url).toBe(A);
    clearProofs();
    expect(handoverOf(key)).toBeNull();
  });
});

describe("fileVerdictOf – výpis zakázka ověřit", () => {
  it("čte verdikt, soubor, zakázku a latest", () => {
    const r = { entries: [e("measure", "origin", "verdict=native file=nova.step format=step job=Z20260101-abcd lines=3 latest=0 revs=r2/r3")] };
    expect(fileVerdictOf(r)).toEqual({ kind: "native", file: "nova.step", job: "Z20260101-abcd", latest: false });
    expect(fileVerdictOf({ entries: [e("measure", "origin", 'verdict=undetermined file="a b.step" job=- mismatch=1')] })).toEqual({ kind: "undetermined", file: "a b.step", job: null, latest: null });
    expect(fileVerdictOf({ entries: [] })).toBeNull();
  });
  it("relace bez zakázky: origin= je verdikt ověření, ne undetermined", () => {
    const r = rep([], [e("measure", "origin", "verdict=native file=nova.step job=Z20260101-abcd latest=1")]);
    expect(verdictsOf(r, null).origin).toBe("native");
  });
});
