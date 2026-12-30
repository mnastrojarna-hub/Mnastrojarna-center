/**
 * Vlna 24, kolo 12, stopa k12 – INT3-SETBACK-LIST: zaoblení se setbackem a plochy volného tvaru na výkresu (R8, R21).
 *
 * Dřív: kvádr 60 × 40 × 20 se `zaoblit 3 setback 6` – plochy rohových přechodů (Coonsova záplata, ~456 mm²) byly v kontrole
 * kót jen „nezkontrolováno: plochy volného tvaru“ a list byl HOTOVO, ač hodnota setbacku (která tvar přechodů určuje) na
 * listu nebyla. Obecně: plocha volného tvaru, kterou na listu nic neurčuje, nechala list HOTOVO bez otevřeného bodu.
 *
 * Teď: R8 má u zaoblení se setbackem položku „setback 6 (rohové přechody R3)“ (splní ji text s hodnotou na listu – popis
 * zaoblení „12× R3, setback 6“ z Chytrých kót, popis „setback 6“ z dokótovat, ruční poznámka); plochy přechodů jsou „určeno
 * parametrem setback“. Obecná plocha volného tvaru bez určení = ⚠ otevřený bod (stav PRACOVNÍ), poznámka „tvar dle 3D
 * modelu“ ho uzavře. Zaoblení bez setbacku, ozubení (tabulka) a pružina (tabulka) beze změny. Neutrální geometrie.
 */
import { describe, expect, it } from "vitest";
import { runLines } from "../w24r6/vd2-harness";

const T = 300_000;
type Item = { id: string; status: string; label: string; source: string; why?: string; setback?: unknown };
const notOk = (dc: { items: Item[] }) => dc.items.filter((q) => q.status !== "ok").map((q) => `${q.label} ${q.why ?? ""}`);
const sbItem = (dc: { items: Item[] }) => dc.items.find((q) => q.id.startsWith("setback:"));
const SB = ['nový díl "Kvadr SB"', "kvádr 60 40 20", "zaoblit 3 setback 6"];
const OUT = ["výkres export pdf", "výkres ověřit výstup"];
const HOTOVO = /stav výstupu HOTOVO pro výrobu/;
const PRACOVNI = /PRACOVNÍ – otevřené body/;

async function full(lines: string[]) {
  const r = await runLines(lines);
  const s = (await r.sheet())!;
  return { r, s, miss: notOk(s.dc) };
}

describe("INT3-SETBACK-LIST – zaoblení se setbackem: hodnota setbacku patří na list (R8)", () => {
  it("holý list (kótovat nic, vše ostatní okótováno): ✗ jmenuje položku setbacku; ruční poznámka ji splní → HOTOVO", async () => {
    const base = [...SB, "výkres A3", "kótovat nic", "výkres dokótovat"];
    const { r: r0 } = await full([...base, "výkres stav"]);
    const id = /\b(a\d+) setback 6 \(/.exec(r0.txt)?.[1];
    expect(id, r0.txt).toBeTruthy();
    // popis setbacku smazán – zbylé kóty (60, 40, 20, 12× R3) list neurčí
    const { r, s, miss } = await full([...base, `výkres smazat ${id}`, "výkres stav"]);
    expect(miss.length, miss.join(" | ")).toBe(1);
    expect(miss[0]).toMatch(/^setback 6 \(rohové přechody R3\) hodnota setbacku na listu není/);
    expect(sbItem(s.dc)?.status).toBe("missing");
    expect(r.txt).toMatch(/^✗ .*kóty neúplné – chybí 1 .*setback 6 \(rohové přechody R3\)/m);
    // export listu agenta odmítnut (brána R8) – žádné PDF bez hodnoty setbacku
    const { r: rx } = await full([...base, `výkres smazat ${id}`, ...OUT]);
    expect(rx.txt).toMatch(/^✗ .*export odmítnut.*setback 6/m);
    expect(rx.pdfs).toEqual([]);
    // ruční poznámka s hodnotou splní položku → ✓ a HOTOVO
    const { r: rn, s: sn, miss: mn } = await full([...base, `výkres smazat ${id}`, 'výkres poznámka "Rohové přechody setback 6"', "výkres stav", ...OUT]);
    expect(mn, mn.join(" | ")).toEqual([]);
    expect(sbItem(sn.dc)?.status).toBe("ok");
    expect(rn.txt).not.toMatch(/^[✗⚠]/m);
    expect(rn.txt).toMatch(HOTOVO);
    expect(rn.pdfs.length).toBe(1);
  }, T);

  it("dokótovat doplní popis „setback 6“ k oblouku R3 → ✓ 5/5, PDF ověřeno zpětným čtením, HOTOVO", async () => {
    const { r, s, miss } = await full([...SB, "výkres A3", "kótovat nic", "výkres dokótovat", "výkres stav", ...OUT]);
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(r.txt).toMatch(/doplněno kót: 5 – .*\ba\d+ setback 6 \(setback 6 \(rohové přechody R3\)\)/);
    expect(s.dc.size).toEqual({ ok: 5, total: 5 });
    const call = s.s.annotations.find((a) => a.type === "callout" && a.lines.join(" ") === "setback 6");
    expect(call, JSON.stringify(s.s.annotations)).toBeTruthy();
    expect(r.txt).toMatch(/PDF ověřeno zpětným čtením: .*popisy 1\/1/);
    expect(r.txt).not.toMatch(/^[✗⚠]/m);
    expect(r.txt).toMatch(HOTOVO);
  }, T);

  it("Chytré kóty píší setback do popisu zaoblení („12× R3, setback 6“) – položka splněná; s dokótovat ✓ HOTOVO", async () => {
    const { r, s } = await full([...SB, "výkres A3", "výkres stav"]);
    expect(r.txt).toMatch(/^\s*přední:.*12× R3, setback 6/m);
    expect(sbItem(s.dc)?.status).toBe("ok");
    const { r: r2, miss } = await full([...SB, "výkres A3", "výkres dokótovat", "výkres stav", ...OUT]);
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(r2.txt).not.toMatch(/^[✗⚠]/m);
    expect(r2.txt).toMatch(HOTOVO);
  }, T);

  it("plochy přechodů jsou „určeno parametrem setback“, ne „nezkontrolováno: plochy volného tvaru“", async () => {
    const { r, s } = await full([...SB, "výkres A3", "výkres dokótovat", "výkres kontrola kót"]);
    const q = sbItem(s.dc)!;
    expect(q.source).toMatch(/^Zaoblení 1 · plochy přechodů F\d+.* – určeno parametrem setback$/);
    expect((q.setback as { faces: number[] }).faces.length).toBe(8);
    expect(s.dc.unchecked.join(" | ")).not.toMatch(/volného tvaru/);
    expect(s.dc.freeform).toBeUndefined();
    expect(r.txt).toMatch(/setback 6 \(rohové přechody R3\) \(Zaoblení 1 · plochy přechodů F.* – určeno parametrem setback\)/);
    expect(r.txt).not.toMatch(/nezkontrolováno: plochy volného tvaru/);
  }, T);

  it("zaoblení BEZ setbacku a se setbackem = R (kulový roh) beze změny: žádná položka setbacku, popis jen „12× R3“", async () => {
    for (const fil of ["zaoblit 3", "zaoblit 3 setback 3"]) {
      const { r, s, miss } = await full(['nový díl "Kvadr R"', "kvádr 60 40 20", fil, "výkres A3", "výkres stav", ...OUT]);
      expect(miss, `${fil}: ${miss.join(" | ")}`).toEqual([]);
      expect(sbItem(s.dc), fil).toBeUndefined();
      expect(s.dc.size, fil).toEqual({ ok: 4, total: 4 });
      expect(s.dc.freeform, fil).toBeUndefined();
      // koule rohu je analytická plocha – zůstává v „nezkontrolováno“ jako dřív
      expect(s.dc.unchecked, fil).toEqual(["plochy volného tvaru (spline, šroubovice) – 113 mm²"]);
      expect(r.txt, fil).toMatch(/^\s*přední: 60 · 20 · 12× R3$/m);
      expect(r.txt, fil).not.toMatch(/^\s*(přední|horní|levý):.*setback/m);
      expect(r.txt, fil).not.toMatch(/^[✗⚠]/m);
      expect(r.txt, fil).toMatch(HOTOVO);
    }
  }, T);
});

describe("INT3-SETBACK-LIST – plocha volného tvaru bez určení je otevřený bod (R21)", () => {
  const LOFT = ['nový díl "Prechod"', "skica XY: kružnice 30", "skica XY odsazení 40: obdélník 40 30", 'prvek loft sketchIds=["Skica 1","Skica 2"]', "výkres A3", "výkres dokótovat"];

  it("šablonování kruh → obdélník: dokótovat doplní poznámku „Tvar dle 3D modelu“ → HOTOVO", async () => {
    const { r, s, miss } = await full([...LOFT, "výkres stav", ...OUT]);
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(s.dc.freeform?.faces.length).toBe(6);
    expect(s.dc.freeform?.noted).toBe(true);
    expect(r.txt).toMatch(/poznámka „Tvar dle 3D modelu“ – plochy volného tvaru určuje 3D model/);
    expect(r.txt).not.toMatch(/nic neurčuje/);
    expect(r.txt).toMatch(HOTOVO);
  }, T);

  it("výkres auto (MO28-74) poznámku doplní sám, bez výkres dokótovat, a jen jednou", async () => {
    const { r, s } = await full([...LOFT.slice(0, 4), "výkres auto", "výkres auto", "výkres stav"]);
    expect(s.dc.freeform?.noted).toBe(true);
    expect(r.txt).not.toMatch(/nic neurčuje/);
    expect(r.txt).not.toMatch(/Tvar dle 3D modelu · Tvar dle 3D modelu/);
  }, T);

  it("poznámka smazaná → ⚠ plochy volného tvaru nic neurčuje → PRACOVNÍ", async () => {
    const { r, s } = await full([...LOFT, 'výkres poznámka ""', "výkres stav", ...OUT]);
    expect(s.dc.freeform?.noted).toBe(false);
    expect(r.txt).toMatch(/^⚠ .*plochy volného tvaru F1, F2, F3, F4… \(\d+ mm²\) na listu nic neurčuje \(kóty, tabulka ani parametr\) – tvar okótujte, nebo doplňte poznámku „tvar dle 3D modelu“/m);
    expect(r.txt).toMatch(PRACOVNI);
    expect(r.txt).not.toMatch(HOTOVO);
  }, T);

  it("s poznámkou „Tvar dle 3D modelu“ → bez otevřeného bodu, HOTOVO", async () => {
    const { r, s } = await full([...LOFT, 'výkres poznámka "Tvar dle 3D modelu"', "výkres stav", ...OUT]);
    expect(s.dc.freeform?.noted).toBe(true);
    expect(r.txt).not.toMatch(/nic neurčuje/);
    expect(r.txt).not.toMatch(/^[✗⚠]/m);
    expect(r.txt).toMatch(HOTOVO);
  }, T);

  it("ozubení (tabulka ozubení) a pružina (tabulka pružiny) beze změny: žádný otevřený bod volného tvaru", async () => {
    const gear = await full(['nový díl "Kolo"', "kolo čelní m 2 z 24 b 20 díra 20", "výkres A3", "výkres dokótovat", "výkres stav", ...OUT]);
    expect(gear.miss, gear.miss.join(" | ")).toEqual([]);
    expect(gear.s.dc.freeform).toBeUndefined();
    expect(gear.s.dc.unchecked.join(" | ")).toMatch(/^plochy volného tvaru \(spline, šroubovice\) – \d+ mm²$/);
    expect(gear.r.txt).not.toMatch(/nic neurčuje|setback/);
    expect(gear.r.txt).toMatch(HOTOVO);
    const spring = await full(['nový díl "Pruzina"', "pružina tlačná d 2 De 20 L0 50 n 8 konce broušené", "výkres A3", "výkres dokótovat", "výkres stav", ...OUT]);
    expect(spring.miss, spring.miss.join(" | ")).toEqual([]);
    expect(spring.s.dc.freeform).toBeUndefined();
    expect(spring.s.dc.unchecked.join(" | ")).toMatch(/plochy volného tvaru \(spline, šroubovice\) – \d+ mm²/);
    expect(spring.r.txt).not.toMatch(/nic neurčuje|setback/);
    expect(spring.r.txt).toMatch(HOTOVO);
  }, T);
});
