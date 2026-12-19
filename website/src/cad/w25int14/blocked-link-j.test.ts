/**
 * Vlna 25 kolo 14 (integrace): `sdílet` a hned `předat blokováno "…"` bez `odkaz ověřit` – zpráva říká „Odkaz: … neověřen
 * jako příjemce“, hlavička J ale `link=broken` (cizí agent kola 13, T03 drobnost 5; přehráno na sloučeném stavu kola 14).
 * Odkaz zprávy BLOKOVÁNO nikdo neověřoval – J musí říct `link=unverified`; po `odkaz ověřit` `link=verified`.
 * Úložiště jen místní php -S, hlášení vypnutá, žádná síť ven.
 */
import { afterAll, describe, expect, it } from "vitest";
import { localStore, PHP_OK, type LocalStore } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";

const stores: LocalStore[] = [];
afterAll(() => stores.forEach((s) => s.stop()));
const jOf = (out: string) => [...out.matchAll(/^J .*$/gm)].map((m) => m[0]).pop() ?? "";

describe.skipIf(!PHP_OK)("J link u BLOKOVÁNO s neověřeným odkazem", () => {
  it("sdílet + předat blokováno = odkaz přeověřen v témže běhu (ne broken); odkaz ověřit = verified", async () => {
    const st = (await localStore())!;
    stores.push(st);
    const E = await engine(true);
    const ws = E.newWorkspace();
    const h = E.host({ share: st.base });
    const s = 'zakázka začít model "Deska"\nzadání "Deska 50 × 50 × 5, otvor Ø10 skrz uprostřed. Výpočet MKP."\nnový díl "Deska"\nkvádr 50 50 5\ndíra 10 skrz v 25 25 5\nvýkres z modelu\nvýkres dokótovat\nsdílet výkres\nvýkres qr vpravo dole\npředat blokováno "MKP MNCAD neumí"';
    const out1 = E.formatRun(await E.runReport(ws, s, h), { protocol: "full" });
    expect(out1).toMatch(/state=blokovano/);
    expect(out1).not.toMatch(/share\.link-broken/);
    const j1 = jOf(out1);
    // od kola 17a `předat blokováno` přeověří QR jako příjemce stejně jako `předat` (a3106d37, w25g/handover-qr.ts): odkaz
    // se otevře → link=verified z ověření v TOMTO běhu (výpis link ok=1), nikdy broken (integrace kola 17 sladila test)
    expect(out1).toMatch(/^= L\d+ link .*\bok=1\b/m);
    expect(j1, out1).toMatch(/ link=verified /);
    expect(j1).not.toMatch(/ link=broken /);
    expect(j1).toMatch(/ verified=0 /);
    const out2 = E.formatRun(await E.runReport(ws, "odkaz ověřit\npředat", h), { protocol: "full" });
    expect(jOf(out2), out2).toMatch(/ link=verified /);
    expect(jOf(out2)).toMatch(/ verified=0 /); // BLOKOVÁNO trvá až do předat odblokovat
  }, 600_000);
});
