/**
 * Vlna 25 kolo 6 (stopa replay) – nálezy ver5 / cizí agent, každý dvěma „procesy“ (fresh-session.ts):
 *  - P0: `sdílet výkres` + `výkres qr` (bez adresy) + `předat step` → další proces `předat step` dal BLOKOVÁNO / NEOVĚŘENO
 *    („přehrání deníku hlásí ✗ … výkres qr“). Teď deník nese vyřešený tvar a verdikt je v obou procesech stejný;
 *  - revize / vydání bez data: přehrání o tři dny později dá tentýž štítek;
 *  - `předat blokováno "…"` trvá v dalším běhu (J verified=0, open ≥ 1, předat = BLOKOVÁNO) až do `předat odblokovat`;
 *  - `odkaz ověřit` krátkého odkazu na web bez stránky /s (místní server, 404) = ✗, se stránkou = ✓.
 * Úložiště jen místní php -S (kopie public/cad/share), žádná síť ven, hlášení vypnutá.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { baseSession, keyOf, runCase0 } from "./replay-corpus";
import { engine } from "./fresh-session";

let store: LocalStore | null = null;
let bare: LocalStore | null = null;
let base: Uint8Array;
beforeAll(async () => {
  if (!PHP_OK) return;
  store = await localStore();
  base = await baseSession(store!.base);
}, 600_000);
afterAll(() => {
  store?.stop();
  bare?.stop();
});

const jOf = (out: string) => {
  const j = /^J .*$/m.exec(out)?.[0] ?? "";
  return { verified: /verified=(\d)/.exec(j)?.[1], open: Number(/ open=(\d+)/.exec(j)?.[1] ?? -1) };
};

describe.skipIf(!PHP_OK)("přehrání deníku nezávislé na procesu a čase (P0 ver5)", () => {
  it("výkres qr bez adresy: A hotovo NATIVNÍ, B (nový proces) totéž; deník nese výkres qr … odkaz \"…\"", async () => {
    const c = await runCase0(base, store!.base, "výkres qr");
    expect(c.a).toMatchObject({ state: "hotovo", origin: "native", step: "native" });
    expect(keyOf(c.b)).toBe(keyOf(c.a));
    expect(c.outB).not.toMatch(/op\.failed/);
  }, 600_000);
  it("výkres qr vpravo dole / revize bez data / vydat bez data: B o tři dny později stejný verdikt", async () => {
    for (const s of ["výkres qr vpravo dole", 'výkres revize B "díra"', "výkres vydat"]) {
      const c = await runCase0(base, store!.base, s);
      expect(c.a.origin, `${s}\n${c.outA}`).toBe("native");
      expect(keyOf(c.b), s).toBe(keyOf(c.a));
    }
  }, 900_000);
  it("deník: výkres qr se zapíše s adresou listu (rec), přehrání ho vykoná bez stavu procesu", async () => {
    const E = await engine(true);
    const ws = E.loadWorkspace(base);
    await E.runReport(ws, "sdílet výkres\nvýkres qr", E.host({ share: store!.base }));
    const job = (ws.present() as { job?: { journal: { cmd: string; rec?: string }[] } }).job!;
    const row = job.journal.find((r) => r.cmd === "výkres qr")!;
    expect(row.rec).toMatch(/^výkres qr odkaz "http:\/\/127\.0\.0\.1:\d+\/cad\/s#\w+"$|^výkres qr odkaz "http:\/\/127\.0\.0\.1:\d+\/s#\w+"$/);
  }, 600_000);
});

describe.skipIf(!PHP_OK)("BLOKOVÁNO trvá, dokud ho agent nezmění", () => {
  it("A předat blokováno → B předat step: BLOKOVÁNO s důvodem, J verified=0 open≥1; v témž běhu další předat také", async () => {
    const c = await runCase0(base, store!.base, 'předat blokováno "chybí podklad pro lopatky"');
    expect(c.a.state).toBe("blokovano");
    expect(c.b.state).toBe("blokovano");
    expect(c.outB).toMatch(/BLOKOVÁNO agentem: chybí podklad pro lopatky/);
    expect(jOf(c.outB).verified).toBe("0");
    expect(jOf(c.outB).open).toBeGreaterThanOrEqual(1);
    expect(c.outB).toMatch(/^P .*BLOKOVÁNO agentem \(chybí podklad pro lopatky\)/m);
  }, 600_000);
  it("běh bez předat po blokaci: J verified=0; předat odblokovat → HOTOVO a J verified=1", async () => {
    const A = await engine(true);
    const ws = A.loadWorkspace(base);
    await A.runReport(ws, 'předat blokováno "čeká na zákazníka"', A.host({ share: store!.base }));
    const B = await engine(true);
    const wsB = B.loadWorkspace(ws.save());
    const outB = B.formatRun(await B.runReport(wsB, "stav", B.host({ share: store!.base })), { protocol: "full" });
    expect(jOf(outB)).toMatchObject({ verified: "0" });
    expect(jOf(outB).open).toBeGreaterThanOrEqual(1);
    const C = await engine(true);
    const wsC = C.loadWorkspace(wsB.save());
    const outC = C.formatRun(await C.runReport(wsC, "předat odblokovat", C.host({ share: store!.base })), { protocol: "full" });
    expect(outC).toMatch(/BLOKOVÁNO zrušeno \(předat odblokovat\) – dřívější důvod: čeká na zákazníka/);
    expect(outC).toMatch(/state=hotovo/);
    expect(jOf(outC)).toMatchObject({ verified: "1", open: 0 });
    // nový důvod přepíše starý
    const D = await engine(true);
    const wsD = D.loadWorkspace(wsC.save());
    const outD = D.formatRun(await D.runReport(wsD, 'předat blokováno "jiný důvod"\npředat step', D.host({ share: store!.base })), { protocol: "full" });
    expect([...outD.matchAll(/state=(\S+)/g)].map((m) => m[1])).toEqual(["blokovano", "blokovano"]);
    expect(outD).toMatch(/BLOKOVÁNO agentem: jiný důvod/);
    expect(outD).not.toMatch(/čeká na zákazníka/);
  }, 900_000);
});

describe.skipIf(!PHP_OK)("odkaz ověřit = jako příjemce včetně stránky odkazu", () => {
  it("web bez stránky /s (404) → ✗ share.link-broken notfound; web se stránkou → ✓", async () => {
    bare = await localStore({ pages: false });
    const E = await engine(true);
    const ws = E.loadWorkspace(base);
    const out = E.formatRun(await E.runReport(ws, "sdílet výkres\nodkaz ověřit", E.host({ share: bare!.base })), { protocol: "full" });
    expect(out).toMatch(/✗ L2 share\.link-broken .*notfound.*HTTP 404/);
    expect(out).toMatch(/link url=\S+ ok=0/);
    const F = await engine(true);
    const ws2 = F.loadWorkspace(base);
    const ok = F.formatRun(await F.runReport(ws2, "sdílet výkres\nodkaz ověřit", F.host({ share: store!.base })), { protocol: "full" });
    expect(ok).toMatch(/✓ L2 odkaz se otevře/);
    expect(ok).not.toMatch(/share\.link-broken/);
  }, 600_000);
});
