/**
 * Vlna 24, kolo 8, stopa k9 – souhra z8 (velikosti kapes `chain`) × vk1 (pomocné kóty v závorce, ISO 129-1):
 * pomocná kóta (50) přes obě stěny kapsy délku kapsy NESPLNÍ (řetěz `L` v brepMatch staví jen z určujících kót) a výpis
 * jmenuje pomocnou kótu; když délku určuje řetěz určujících kót, je položka ✓ s JEDNÍM zdůvodněním („určeno řetězem kót“ z8,
 * ne druhé „… – pomocná (50) jen informuje“ z vk1 přes ně). Neutrální deska 120 × 80 × 20, kapsa 50 × 30 shora, jádro skutečné.
 */
import { describe, expect, it } from "vitest";
import { runLines } from "../w24r6/vd2-harness";

const T = 300_000;
const plate = (extra: string[]) => ['nový díl "Deska K9"', "kvádr 120 80 20", "skica XY odsazení 20: obdélník 50 30 v 45 35", "vysunout 8 odebrat obráceně", "výkres A3 na šířku pohledy přední,horní", "kótovat nic", ...extra];
const LEN = "délka Vysunutí 1 – X 50";

describe("k9 souhra z8 × vk1 – pomocná kóta a řetěz u velikosti kapsy", () => {
  it("pomocná (50) přes obě stěny kapsy délku nesplní; výpis jmenuje pomocnou kótu", async () => {
    const r = await runLines(plate(["výkres kóta vodorovně pohled horní 20 50 70 50", "výkres upravit a1 pomocná=ano"]));
    const s = (await r.sheet())!;
    const q = s.dc.items.find((x) => x.label === LEN)!;
    expect(q.status).toBe("missing");
    expect(q.why ?? "").toMatch(/pomocná kóta \(50\)/);
  }, T);

  it("určující kóta 50 přes obě stěny délku splní (bez pomocné závorky)", async () => {
    const r = await runLines(plate(["výkres kóta vodorovně pohled horní 20 50 70 50"]));
    const s = (await r.sheet())!;
    expect(s.dc.items.find((x) => x.label === LEN)!.status).toBe("ok");
  }, T);

  it("řetěz určujících kót (0 → 20, 0 → 70) délku určí; pomocná (50) navíc nepřidá druhé zdůvodnění", async () => {
    const r = await runLines(plate(["výkres kóta vodorovně pohled horní 0 50 20 50", "výkres kóta vodorovně pohled horní 0 45 70 45", "výkres kóta vodorovně pohled horní 20 60 70 60", "výkres upravit a3 pomocná=ano"]));
    const s = (await r.sheet())!;
    const q = s.dc.items.find((x) => x.label === LEN)!;
    expect(q.status).toBe("ok");
    expect(q.why).toBe("určeno řetězem kót");
  }, T);
});
