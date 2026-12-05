/**
 * Vlna 24, kolo 8, stopa k9 – RES-INT4-SEDLO: díl „deska se sedlem“ s pružinou jako NOVÝM TĚLESEM, které přesahuje desku
 * (vinutí do Z 66, deska Z 0…60). Dřív R8 i Chytré kóty braly obálku dílu i s pružinou: celková výška 65,998, výška desky
 * jen jako pomocná „(60)“ a „chybí“ polohy horní plochy F6 Z 60 a dna sedla F11 Z 45 → výchozí list ✗ (e2e
 * cad-drawing-springs „deska se sedlem + řez bez chyby“). Teď je obálka dílu bez tělesa pružiny (rozměry pružiny nese pružina
 * – tabulka pružiny, uvedeno v „nezkontrolováno“): výchozí list Chytrých kót je úplný. Díl, který je JEN pružina, se kótuje
 * celý jako dřív (volná délka 38,485) a pomocná kóta (60) výšku desky dál neurčuje (nález vk1 platí, kde opravdu platí).
 */
import { describe, expect, it } from "vitest";
import { runLines } from "../w24r6/vd2-harness";

const T = 300_000;
const SEDLO = ['nový díl "Deska se sedlem"', "kvádr 100 100 60 v -50 -50 0", "válec 25 15 v -30 -30 60 osa -Z odebrat", 'pružina 22 stoupání 4 závity 5 drát 2 v -30 -30 45 nové těleso "Pružina"'];
const notOk = (dc: { items: { status: string; label: string }[] }) => dc.items.filter((q) => q.status !== "ok").map((q) => q.label);

describe("RES-INT4-SEDLO – obálka dílu bez tělesa pružiny (R8 i Chytré kóty)", () => {
  it("výchozí list Chytrých kót (přední, horní + řez) je úplný: výška desky 60, polohy horní plochy i dna sedla", async () => {
    const r = await runLines([...SEDLO, "výkres A3 pohledy přední,horní", "výkres řez XZ odsazení -30 celý", "výkres stav"]);
    expect(r.txt).not.toMatch(/^✗/m);
    const s = (await r.sheet())!;
    expect(notOk(s.dc), notOk(s.dc).join(" | ")).toEqual([]);
    expect(s.dc.size.ok).toBe(s.dc.size.total);
    expect(s.dc.pos.ok).toBe(s.dc.pos.total);
    // celková výška = deska (60), ne přes vinutí 65,998; žádná pomocná (60) ani kóta 65,998 na listu
    expect(s.dc.items.some((q) => /^60 \(výška Z\)/.test(q.label))).toBe(true);
    const texts = s.s.annotations.filter((a) => a.type === "dim").map((a) => JSON.stringify(a));
    expect(texts.some((t) => /65[.,]99/.test(t))).toBe(false);
    expect(s.s.annotations.some((a) => a.type === "dim" && (a as { prefix?: string }).prefix === "(")).toBe(false);
    // těleso pružiny se nekótuje – výpis to říká (nic se tiše nevynechá)
    expect(s.dc.unchecked.join(" · ")).toMatch(/těleso pružiny „Pružina“/);
  }, T);

  it("pomocná (60) bez určující výšky desky výšku neurčuje → ✗ jmenuje 60 (výška Z) i pomocnou kótu", async () => {
    const r = await runLines([...SEDLO, "výkres A3 pohledy přední,horní", "kótovat nic", "výkres kóta svisle pohled přední -50 0 -50 60", "výkres upravit a1 pomocná=ano"]);
    const s = (await r.sheet())!;
    const q = s.dc.items.find((x) => /^60 \(výška Z\)/.test(x.label))!;
    expect(q.status).toBe("missing");
    expect(q.why ?? "").toMatch(/pomocná kóta \(60\)/);
  }, T);

  it("díl, který je jen pružina, se kótuje celý (volná délka 38,485) – obálka se neořezává", async () => {
    const r = await runLines(['nový díl "Pružina T"', "pružina 17,5 stoupání 6 závity 6 drát 2,5", "výkres A4 pohledy přední,horní,iso", "výkres stav"]);
    expect(r.txt).toMatch(/^\s*přední:.*38,485?/m);
    const s = (await r.sheet())!;
    expect(s.dc.unchecked.join(" · ")).not.toMatch(/těleso pružiny/);
  }, T);
});
