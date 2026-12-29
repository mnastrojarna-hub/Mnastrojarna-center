/**
 * Vlna 25 kolo 15 (drw6, bod 6 – postřeh cizího agenta kola 14, T04): 2 díry kruhového pole kolem osy dílu se kótují
 * roztečnou kružnicí Ø60, ne délkovou kótou „70 (poloha Díra 2 – X 30)“ od protější hrany čela přes středovou díru.
 * Syntetický náboj z veřejného zadání T04 (rotace profilu, 16× Ø8, drážky čela polem 36×, 2× Ø6 ↧10 na Ø60).
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";

const HUB = [
  "skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít",
  "rotovat 360 osa Z",
  "díra 8 skrz polárně Ø216 11,25",
  "pole kruhové 16 osa Z v 0 0 0",
  "skica YZ odsazení 20: čára -3 70 3 70 0 67 uzavřít",
  "vysunout 20 odebrat",
  "pole kruhové 36 osa Z v 0 0 0",
  "díra 6 hloubka 10 v 30 0",
  "pole kruhové 2 osa Z v 0 0 0",
];

describe("drw6 bod 6: dokótovat – poloha děr kruhového pole roztečnou kružnicí", () => {
  it("dokótovat (náboj T04): poloha Díra 2 = Ø60 na kružnici pole, žádná délková 70; R8 úplné, list bez překryvů", async () => {
    const E = await engine(true);
    const w = E.newWorkspace();
    const a = E.formatRun(await E.runReport(w, [...HUB, "výkres A0 pohledy přední,horní,iso", "výkres řez XZ", "výkres dokótovat", "výkres stav vše"].join("\n"), E.host()), { protocol: "full" });
    const fill = /doplněno kót: .*$/m.exec(a)?.[0] ?? "";
    // rozteč 60 přes osu dílu (vejde-li se už na automatický list), jinak roztečná kružnice Ø60 doplněná dokótováním
    expect(/a\d+ Ø60 \(poloha Díra 2 – X 30\)/.test(fill) || /^ *horní: .*(^|· )60 ·/m.test(a), a.slice(-4000)).toBe(true);
    expect(fill).not.toMatch(/a\d+ 70 \(poloha Díra 2/);
    expect(a).toMatch(/Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(a).not.toMatch(/^✗ .*drawing\.dims-incomplete/m);
    expect(/overlaps=(\d+)/.exec(a)?.[1]).toBe("0");
    // bod 8: díra bez úhlové polohy v zadání („v 30 0“) padne osou do drážky čela – MCAD to řekne ℹ (hloubka od čela)
    expect(a).toMatch(/ℹ díra v \[30; 0\] začíná na čele 70 \(obvod díry\) – v ose je povrch níž \(67, drážka \/ prohlubeň\)/);
  }, 600_000);
});
