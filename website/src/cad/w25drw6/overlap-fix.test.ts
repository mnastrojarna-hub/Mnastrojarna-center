/**
 * Vlna 25 kolo 15 (drw6, bod 3 – A18): rada k ⚠ drawing.overlap vede na příkaz, který parser i list přijme a překryv
 * odstraní. Syntetická deska (řada malých děr + dvojice děr H7), list A2 v měřítku 1:2 – text kóty přeťatý vynášecí čarou.
 *
 * Vlna 26 (Q26-02): překryv tohoto listu dřív vyrobilo samo automatické kótování („30“ × čára kóty a13, „2× 4 (=8)“ × vlastní
 * vynášecí čára) – to už se neděje (list má po dokótování 0 překryvů). Aby zkouška rady dál měla co opravovat, překryv teď
 * vyrobí uživatel ručním odsazením kóty 30 (`výkres upravit a7 odsazení=12` – šipka přes text kóty 5; dřív −8, to po delší
 * polici popisu s úchylkou (N22-10) už překryv nedá). Popis „2× Ø4H7“ stál čarou kóty a2 přes úchylku „+0,012“; kontrola to
 * nově vidí, proto se nejdřív odsune – na listu zůstane jen překryv, na který rada míří.
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";

const BASE = ['zakázka začít model "Deska"', 'zadání "Deska 60 × 40 × 8, díry Ø3 skrz v 5; 5, 9; 5, 13; 5, 5; 9, 9; 9, 13; 9, díra Ø4 H7 skrz v 30; 20 a 34; 20"', 'nový díl "Deska"', "kvádr 60 40 8", "díra 3 skrz v 5 5", "díra 3 skrz v 9 5", "díra 3 skrz v 13 5", "díra 3 skrz v 5 9", "díra 3 skrz v 9 9", "díra 3 skrz v 13 9", "díra 4 skrz v 30 20", "díra 4 skrz v 34 20", "výkres A4 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", "výkres tolerance Ø4 H7", "kóta a12 doplní zákazník poloha", "výkres upravit a2 odsazení=12", 'výkres upravit a12 posun="3 4"', 'výkres poznámka "Odmastit"', "výkres měřítko 1:2", "výkres A2", 'výkres upravit a9 posun="20 -10"', "výkres upravit a7 odsazení=12", "výkres stav vše"];

describe("drawing.overlap: rada = provedený příkaz odstraní překryv", () => {
  it("nález jmenuje id listu aN (ne interní id), nabídne ověřené odsazení; po jeho provedení překryv zmizí", async () => {
    const E = await engine(true);
    const w = E.newWorkspace();
    const a = E.formatRun(await E.runReport(w, BASE.join("\n"), E.host()), { protocol: "full" });
    const line = a.split("\n").filter((l) => /^⚠ L\d+ drawing\.overlap /.test(l)).pop() ?? "";
    expect(line, a.slice(-3000)).toMatch(/× (?:čára|šipka) kóty a\d+\b/);
    expect(line).not.toMatch(/× (?:čára|šipka) kóty (?!a\d+\b)\S+/);
    const cmd = /oprava ověřená MNCADem: (výkres upravit a\d+ odsazení=\d+) \(překryvů na listu (\d+) → (\d+)\)/.exec(line);
    expect(cmd, line).not.toBeNull();
    expect(Number(cmd![3])).toBeLessThan(Number(cmd![2]));
    const b = E.formatRun(await E.runReport(w, [cmd![1], "výkres stav vše"].join("\n"), E.host()), { protocol: "full" });
    expect(b, b.slice(-3000)).not.toMatch(/^✗ .*op\.failed/m);
    expect(b).not.toMatch(/^⚠ L\d+ drawing\.overlap .*× (?:čára|šipka) kóty/m);
    expect(/overlaps=(\d+)/.exec(b)?.[1], b.slice(-2000)).toBe(cmd![3]);
  }, 600_000);
});
