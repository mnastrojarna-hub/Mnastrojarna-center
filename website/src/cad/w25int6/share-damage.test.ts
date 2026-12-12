/**
 * Vlna 25 kolo 6 – integrace: useknutý × změněný odkaz nesmí záviset na náhodě (celý vitest kolísal v w22/a4-units i na
 * základu 1fca78c7). Odkaz nese platnost v ms od „teď“, takže data se mění s každým během; změněný znak u konce proudu
 * dřív podle okamžiku chyby proudu (závod zápis × čtení) dal „useknutý“. Teď: Z_DATA_ERROR = změněný, chyba na konci
 * vstupu = useknutý jen když dosavadní výstup je začátek JSON (nebo celý JSON bez koncové značky proudu).
 * Ověřeno na 150 různých časech: useknutí (60 %, −1 znak) vždy „truncated“, změna znaku 30 / 25 míst od konce vždy „corrupt“.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { createShareLink, openShareLink, parseShareHash } from "../share";
import { verifyShareLink } from "../share-verify";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";

const part = (name = "Deska A"): CadDoc => ({ ...emptyDoc(name), kind: "part", features: [{ id: "b1", name: "Kvádr 1", type: "box", size: [120, 80, 10], position: [0, 0, 0], centered: false, mode: "new" } as never] });
const asm = (n: number): CadDoc => ({
  ...emptyDoc("Sestava A"),
  kind: "assembly",
  features: [],
  components: Array.from({ length: n }, (_, i) => ({ id: `c${i}`, name: i ? `Šroub (${i})` : "Deska A", source: { kind: "part", doc: part(i ? "Šroub" : "Deska A") }, placement: { position: [i * 10, 0, 0], rotation: [0, 0, 0] } }) as AsmComponent),
});
const BASE = "https://www.mnastrojarna.cz/cad";
const flip = (s: string, i: number) => s.slice(0, i) + (s[i] === "A" ? "B" : "A") + s.slice(i + 1);
afterEach(() => vi.restoreAllMocks());

describe("useknutý × změněný odkaz – nezávisle na čase vytvoření", () => {
  it("150 časů: useknutí = truncated, změněný znak = corrupt, nic se neotevře", async () => {
    const bad: string[] = [];
    for (let j = 0; j < 150; j++) {
      vi.spyOn(Date, "now").mockReturnValue(Date.UTC(2026, 11, 1) + j * 7919 + j * j);
      const hash = new URL((await createShareLink(part(), { days: 10, mode: "link", base: BASE })).url).hash;
      for (const cut of [hash.slice(0, Math.floor(hash.length * 0.6)), hash.slice(0, -1)]) {
        const o = await openShareLink(parseShareHash(cut)!);
        if (o.ok || o.damage !== "truncated") bad.push(`${j} cut ${o.ok ? "ok" : o.damage}`);
      }
      const c = await openShareLink(parseShareHash(flip(hash, hash.length - 30))!);
      if (c.ok || c.damage !== "corrupt") bad.push(`${j} flip30 ${c.ok ? "ok" : c.damage}`);
      const url = (await createShareLink(asm(4), { days: 7, mode: "link", base: BASE })).url;
      const v = await verifyShareLink(flip(url, url.length - 25));
      if (v.ok || v.reason !== "corrupt") bad.push(`${j} verify ${v.ok ? "ok" : v.reason}`);
    }
    expect(bad).toEqual([]);
  }, 300_000);
});
