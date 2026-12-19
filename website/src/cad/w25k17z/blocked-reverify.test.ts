/**
 * Vlna 25 kolo 17a (stopa zbytky, bod 3 – ověření kola 15 kap. 4, `noB-c1/c2`): odkaz bez kroku B. Běh A sdílí a ověří,
 * úložiště se vypne, běh C rovnou `předat blokováno "…"` → dřív J link=verified a „ověřen jako příjemce“ (převzato z A bez
 * přeověření), kdežto `předat` ve stejné situaci přeověřil → NEOVĚŘEN. Teď oba přeověří QR jako příjemce (w25g/handover-qr.ts).
 * Každý „proces“ = čistý graf modulů; místní úložiště `php -S` na 127.0.0.1; syntetická deska.
 */
import { describe, expect, it } from "vitest";
import { localStore, PHP_OK } from "../w25state/local-store";
import { engine } from "../w25replay/fresh-session";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";

async function run(lines: string[], ws: Uint8Array | undefined, store: string | undefined) {
  const E = await engine(true);
  const w = ws ? E.loadWorkspace(ws) : E.newWorkspace();
  const r = await E.runReport(w, lines.join("\n"), E.host(store ? { share: store } : {}));
  const out = E.formatRun(r, { protocol: "full" });
  const d = handoverDataOf(r);
  const j = r.agent?.header?.[0] ?? "";
  return { out, msg: d ? handoverMessage(d, r.files, { j }) : "", j, bytes: w.save() };
}
const DESKA = ['zakázka začít model "Kryt"', 'zadání "Kryt 70 × 45 × 5, díra Ø6 skrz v 35; 22"', 'nový díl "Kryt"', "kvádr 70 45 5", "díra 6 skrz v 35 22", "výkres z modelu A4", "výkres dokótovat"];
const link = (j: string) => /\blink=(\S+)/.exec(j)?.[1];
const odkaz = (msg: string) => /^Odkaz: .*$/m.exec(msg)?.[0] ?? "";

describe.skipIf(!PHP_OK)("předat blokováno přeověří odkaz stejně jako předat (bez kroku B)", () => {
  it("A ověří → úložiště vypnuto → C1 `předat` i C2 `předat blokováno` = NEOVĚŘEN, J link=unverified", async () => {
    const st = await localStore();
    const a = await run([...DESKA, "sdílet výkres úložiště", "výkres qr vpravo dole", "odkaz ověřit", "uložit"], undefined, st!.base);
    expect(link(a.j), a.out).toBe("verified");
    st!.stop();
    const c1 = await run(["předat"], a.bytes, st!.base);
    const c2 = await run(['předat blokováno "pevnostní výpočet mimo MNCAD"'], a.bytes, st!.base);
    expect(link(c1.j), c1.out).toBe("unverified");
    expect(odkaz(c1.msg), c1.msg).toMatch(/NEOVĚŘEN jako příjemce|neověřen jako příjemce/);
    expect(link(c2.j), c2.out).toBe("unverified");
    expect(odkaz(c2.msg), c2.msg).toMatch(/neověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn \(stav BLOKOVÁNO\)/);
    expect(c2.msg).not.toMatch(/– ověřen jako příjemce/);
    // přeověření proběhlo v běhu C2 (⚠ share.link-unverified = otevřený bod, ne ✗), předání zůstává BLOKOVÁNO agentem
    expect(c2.out).toMatch(/^⚠ L1 share\.link-unverified/m);
    expect(c2.out).not.toMatch(/^✗ L1 handover\.qr-mismatch/m);
    expect(c2.msg).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(c2.msg).toMatch(/BLOKOVÁNO agentem: pevnostní výpočet mimo MNCAD/);
  }, 600_000);

  it("úložiště běží → C2 `předat blokováno` přeověří a smí říct „ověřen jako příjemce“ (= J link=verified)", async () => {
    const st = await localStore();
    try {
      const a = await run([...DESKA, "sdílet výkres úložiště", "výkres qr vpravo dole", "odkaz ověřit", "uložit"], undefined, st!.base);
      const c2 = await run(['předat blokováno "pevnostní výpočet mimo MNCAD"'], a.bytes, st!.base);
      expect(link(c2.j), c2.out).toBe("verified");
      expect(odkaz(c2.msg)).toMatch(/– ověřen jako příjemce, ukazuje pracovní stav; k předání neuvolněn \(stav BLOKOVÁNO\)/);
      expect(c2.out).toMatch(/odkaz ověřit|ověřeno jako příjemce/);
    } finally {
      st!.stop();
    }
  }, 600_000);
});
