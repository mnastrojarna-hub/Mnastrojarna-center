/**
 * Vlna 25 kolo 17 (stopa verd, AG17-11): po změně modelu `předat` s QR na listu (odkaz ze starší revize) – zpráva říká
 * „NEOVĚŘEN jako příjemce“ a hlavička J téže zprávy dřív `link=verified`. Teď jeden zdroj pravdy: J `link=broken`
 * (odkaz se otevře, ale ukazuje starší stav). Každý „proces“ = čistý graf modulů; místní úložiště `php -S` na 127.0.0.1;
 * syntetická deska. Plus čistá funkce linkOkAt.
 */
import { describe, expect, it } from "vitest";
import { localStore, PHP_OK } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";
import { linkOkAt } from "./link-ok";

async function run(lines: string[], ws: Uint8Array | undefined, store: string | undefined) {
  const E = await engine(true);
  const w = ws ? E.loadWorkspace(ws) : E.newWorkspace();
  const r = await E.runReport(w, lines.join("\n"), E.host(store ? { share: store } : {}));
  const out = E.formatRun(r, { protocol: "full" });
  const d = handoverDataOf(r);
  const j = r.agent?.header?.[0] ?? "";
  return { out, msg: d ? handoverMessage(d, r.files, { j }) : "", j, bytes: w.save() };
}
const DESKA = ['zakázka začít model "Deska"', 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20. Výkres A4, sdílený odkaz a QR na listu."', 'nový díl "Deska"', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres A4 měřítko 1:1 pohledy přední,horní", "výkres dokótovat"];
const link = (j: string) => /\blink=(\S+)/.exec(j)?.[1];
const odkaz = (msg: string) => /^Odkaz: .*$/m.exec(msg)?.[0] ?? "";

describe("linkOkAt: ok=1 se ⚠ share.stale téhož ověření není ověření", () => {
  const m = (ok: 0 | 1) => ({ level: "measure", code: "link", text: `link "D" url=x ok=${ok}` });
  it("stale před výpisem → ne; čisté ověření → ano; stale z dřívějšího ověření se nepočítá", () => {
    expect(linkOkAt([{ level: "warn", code: "share.stale" }, m(1)], 1)).toBe(false);
    expect(linkOkAt([{ level: "warn", code: "share.link-broken" }, { level: "note", code: "msg.note" }, m(1)], 2)).toBe(false);
    expect(linkOkAt([m(1)], 0)).toBe(true);
    expect(linkOkAt([{ level: "warn", code: "share.stale" }, m(1), m(1)], 2)).toBe(true);
    expect(linkOkAt([m(0)], 0)).toBe(false);
    // ⚠ z dřívějšího řádku skriptu, pak nové ověření na jiném řádku = ověřeno
    expect(linkOkAt([{ level: "warn", code: "share.stale", line: 3 }, { ...m(1), line: 4 }], 1)).toBe(true);
    expect(linkOkAt([{ level: "warn", code: "share.stale", line: 4 }, { ...m(1), line: 4 }], 1)).toBe(false);
  });
});

describe.skipIf(!PHP_OK)("AG17-11: odkaz zprávy = J po změně modelu", () => {
  it("A sdílí a ověří → B doplněk + změna modelu + předat: zpráva NEOVĚŘEN a J link=broken (ne verified)", async () => {
    const st = await localStore();
    try {
      const a = await run([...DESKA, "sdílet výkres úložiště", "výkres qr vpravo dole", "odkaz ověřit", "předat"], undefined, st!.base);
      expect(link(a.j), a.out).toBe("verified");
      const b = await run(['zadání doplnit "Pokyn zákazníka: díru Ø8 zvětšit na Ø10, ostatní beze změny."', 'upravit "Díra 1" diameter=10', "výkres přepočítat", "předat"], a.bytes, st!.base);
      expect(odkaz(b.msg), b.msg).toMatch(/NEOVĚŘEN jako příjemce/);
      expect(b.msg).toMatch(/^Stav: BLOKOVÁNO/m);
      expect(link(b.j), `${b.j}\n${b.out}`).toBe("broken");
      expect(b.msg).not.toMatch(/link=verified/);
    } finally {
      st!.stop();
    }
  }, 600_000);
});
