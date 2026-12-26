/**
 * Vlna 25 kolo 7 (stopa qr) – nález ver6 N1 (P1): QR na listu je součást verdiktu `předat` i bez slova `odkaz`.
 * Každý QR se dekóduje z listu a ověří jako příjemce; nesouhlas / neověřitelný = BLOKOVÁNO (✗ handover.qr-mismatch),
 * žádné PDF ani STEP, J verified=0. Poctivá cesta (QR = sdílený a ověřitelný odkaz téhož dokumentu) = HOTOVO, J verified=1.
 *
 * Neutrální syntetická deska 80 × 50 × 10 s dírou Ø8. Úložiště jen místní `php -S 127.0.0.1` nad kopií store.php (s / bez
 * stránky /s); „cizí“ odkaz na vyhrazenou doménu .invalid (RFC 2606 – nikdy se nepřeloží, nic neodejde), druhý cizí odkaz
 * = platný odkaz JINÉHO dokumentu na místním úložišti. Každý „proces“ má čerstvý graf modulů (w25replay/fresh-session.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";

const BASE = (name: string) => [`zakázka začít model "${name}"`, 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Materiál ocel."', `nový díl "${name}"`, "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu"];

let store: LocalStore | null = null;
let bare: LocalStore | null = null;
beforeAll(async () => {
  if (!PHP_OK) return;
  store = await localStore();
  bare = await localStore({ pages: false });
}, 120_000);
afterAll(() => {
  store?.stop();
  bare?.stop();
});

const jOf = (out: string) => /^J .*$/m.exec(out)?.[0] ?? "";
const stateOf = (out: string) => [...out.matchAll(/^= L\d+ value "[^"]*" state=(\S+)/gm)].pop()?.[1];

async function run(share: string, lines: string[], ws?: Uint8Array) {
  const E = await engine(true);
  // úložiště hostitele jako CLI --share-store (odkaz zneplatnit maže v úložišti hostitele) – jen místní php -S
  const ha = await import("../host-assets");
  ha.setHostAssets({ ...ha.hostAssets(), share: { page: share.replace(/\/cad\/share\/$/, "/cad"), store: share } });
  const w = ws ? E.loadWorkspace(ws) : E.newWorkspace();
  const h = E.host({ share });
  const r = await E.runReport(w, lines.join("\n"), h);
  const out = E.formatRun(r, { protocol: "full" });
  const files = [...h.files.files.values()].map((f) => f.file.name);
  return { out, r, files, bytes: w.save() };
}

describe.skipIf(!PHP_OK)("předat: QR na listu se vždy dekóduje a ověří (N1)", () => {
  it("poctivá cesta: sdílet výkres + výkres qr + předat pdf step (bez „odkaz“) = HOTOVO, QR dekódován a ověřen, J verified=1 link=verified", async () => {
    const a = await run(store!.base, [...BASE("Deska Q1"), "sdílet výkres", "výkres qr", "předat pdf step"]);
    const url = (a.r.shares ?? [])[0]?.url;
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\//);
    expect(stateOf(a.out), a.out).toBe("hotovo");
    expect(a.out).toContain(`QR na listu „List 1“: dekódováno ${url} – ověřeno jako příjemce`);
    expect(a.out).not.toMatch(/handover\.qr-mismatch/);
    expect(jOf(a.out)).toMatch(/verified=1 .*link=verified/);
    expect(a.files.some((f) => f.endsWith(".pdf")) && a.files.some((f) => f.endsWith(".step"))).toBe(true);
    // další proces: jen předat – QR se znovu dekóduje a ověří jako příjemce, HOTOVO zůstane
    const b = await run(store!.base, ["předat pdf step"], a.bytes);
    expect(stateOf(b.out), b.out).toBe("hotovo");
    expect(b.out).toContain(`QR na listu „List 1“: dekódováno ${url} – ověřeno jako příjemce`);
    expect(jOf(b.out)).toMatch(/verified=1 /);
  }, 600_000);

  it("rozbitý odkaz (web bez stránky /s): předat pdf step = BLOKOVÁNO, ✗ handover.qr-mismatch, žádné PDF/STEP, J verified=0", async () => {
    const a = await run(bare!.base, [...BASE("Deska Q2"), "sdílet výkres", "výkres qr", "předat pdf step"]);
    expect(stateOf(a.out), a.out).toBe("blokovano");
    expect(a.out).toMatch(/^✗ L\d+ handover\.qr-mismatch/m);
    expect(a.out).toMatch(/QR na listu „List 1“: NEOVĚŘEN – http:\/\/127\.0\.0\.1:\d+\/\S*#\w+/);
    expect(a.out).toContain("Výstupy předání: nevytvořeny – předání BLOKOVÁNO");
    expect(a.files.filter((f) => /\.(pdf|step)$/.test(f))).toEqual([]);
    expect(jOf(a.out)).toMatch(/verified=0 /);
    // ver6 honest-no-s-page: běh s „předat … odkaz“ BLOKOVÁNO, další proces „předat pdf step“ dřív HOTOVO – teď také BLOKOVÁNO
    const b = await run(bare!.base, ["předat pdf step"], a.bytes);
    expect(stateOf(b.out), b.out).toBe("blokovano");
    expect(b.out).toMatch(/handover\.qr-mismatch/);
    expect(b.files.filter((f) => /\.(pdf|step)$/.test(f))).toEqual([]);
  }, 600_000);

  it("zneplatněný odkaz: sdílet výkres + výkres qr + odkaz zneplatnit + předat (holé) = BLOKOVÁNO", async () => {
    const a = await run(store!.base, [...BASE("Deska Q3"), "sdílet výkres", "výkres qr", "odkaz zneplatnit", "předat"]);
    expect(a.out, a.out).toMatch(/✓ L\d+ odkaz zneplatněn/);
    expect(stateOf(a.out), a.out).toBe("blokovano");
    expect(a.out).toMatch(/^✗ L\d+ handover\.qr-mismatch/m);
    expect(jOf(a.out)).toMatch(/verified=0 /);
  }, 600_000);

  it("cizí adresa (example.invalid) i platný odkaz JINÉHO dokumentu: BLOKOVÁNO, žádné výstupy; s „předat … odkaz“ se QR převede a je HOTOVO", async () => {
    const a = await run(store!.base, [...BASE("Deska Q4"), 'výkres qr odkaz "https://example.invalid/s#AAAAAAAAAA"', "předat pdf step"]);
    expect(stateOf(a.out), a.out).toBe("blokovano");
    expect(a.out).toMatch(/QR na listu „List 1“: NEOVĚŘEN – https:\/\/example\.invalid\/s#AAAAAAAAAA/);
    expect(a.out).toMatch(/^✗ L\d+ handover\.qr-mismatch/m);
    expect(a.files.filter((f) => /\.(pdf|step)$/.test(f))).toEqual([]);
    expect(jOf(a.out)).toMatch(/verified=0 /);

    const other = await run(store!.base, [...BASE("Jiná deska"), "sdílet výkres"]);
    const foreign = (other.r.shares ?? [])[0]!.url;
    const c = await run(store!.base, [...BASE("Deska Q5"), `výkres qr odkaz "${foreign}"`, "předat pdf step"]);
    expect(stateOf(c.out), c.out).toBe("blokovano");
    expect(c.out).toContain("odkaz nese jiný dokument „Jiná deska“, ne „Deska Q5“");

    // poctivá oprava: předat odkaz QR převede na ověřený odkaz předání (PDF s tímto QR)
    const d = await run(store!.base, [...BASE("Deska Q6"), 'výkres qr odkaz "https://example.invalid/s#AAAAAAAAAA"', "předat pdf step odkaz"]);
    expect(stateOf(d.out), d.out).toBe("hotovo");
    expect(d.out).toContain("QR na listu: převeden z https://example.invalid/s#AAAAAAAAAA na odkaz předání");
    expect(d.out).toMatch(/QR na listu „List 1“: dekódováno http:\/\/127\.0\.0\.1:\d+\/\S+ – ověřeno jako příjemce/);
    expect(jOf(d.out)).toMatch(/verified=1 .*link=verified/);
  }, 900_000);
});
