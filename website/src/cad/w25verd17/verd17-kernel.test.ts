/**
 * Vlna 25 kolo 17 (stopa verd – pravdivé verdikty pro agenta, průzkum agenta kola 17): engine + skutečné jádro celou cestou
 * textu (`zakázka začít` → `zadání` → model → výkres → `předat`) a předávací zpráva MNCADu. Syntetické desky s neutrálními
 * názvy, žádná síť, žádná data zákazníka.
 *
 *  - zbytek 16b (sada W wu1) + nová sada vět s odkazem na náčrt / přílohu / poradu (vague-ref.ts) → K POTVRZENÍ s citací;
 *  - AG17-10: „zkrátit na 90 a přidat díru“ správně provedené → HOTOVO (dřív BLOKOVÁNO NESHODA 100 ≠ 90);
 *  - AG17-08: provedený doplněk zadání → souhrn ZMĚNA 1 a výkres dostane novou revizi (razítko Rev. A);
 *  - AG17-01: zadání říká, že rozměr chybí, agent ho doplní → otevřený bod, výkres PRACOVNÍ, STEP s R23, verdikt K POTVRZENÍ;
 *  - AG17-02: zadání říká, že materiál sdělí zákazník → výchozí materiál = předpoklad a otevřený bod, K POTVRZENÍ.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { clearProofs } from "../provenance";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";
import { VAGUE_OUTSIDE } from "./vague-cases";
import { withMaterial } from "../w25pravda18/test-material";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";

const TAIL = ["výkres A4 měřítko 1:1 pohledy přední,horní", "výkres dokótovat"];
const P = "Deska 150 × 80 × 20, díra Ø16 skrz v 50; 40.";
const BOX = ["kvádr 150 80 20", "díra 16 skrz v 50 40", "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", "předat"];

describe("kolo 17 (verd): pravdivé verdikty předání", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines0: string[], name = "Deska") => {
    const lines = withMaterial(lines0); // kolo 18 (pravda): materiál výrobního listu bez zdroje = R23 – zkouška jiné věci ho doplní (w25pravda18/test-material.ts)
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-19T10:00:00Z") };
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [`zakázka začít model "${name}"`, ...lines].join("\n"), h);
    const t = formatConsole(r);
    const d = handoverDataOf(r);
    const msg = d ? handoverMessage(d, r.files, { file: "mncad-out/predani.txt" }) : "";
    const files = (h.files as ReturnType<typeof memoryFileSink>).files;
    const file = (ext: string) => [...files.entries()].filter(([n]) => n.toLowerCase().endsWith(ext)).map(([, f]) => new TextDecoder("latin1").decode(f.data)).pop() ?? "";
    return { r, t, msg, p: last(t), state: stateOf(t), file };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });

  it("zbytek 16b (wu1): „Prosím upravit podle náčrtu z porady.“ → K POTVRZENÍ s citací, nikdy NESHODA", async () => {
    const x = await run([`zadání "${P} Prosím upravit podle náčrtu z porady."`, ...BOX]);
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    expect(x.p).toMatch(/náčrtu z porady/);
    expect(x.p).toMatch(/NESHODA 0/);
  }, 300_000);

  for (const s of VAGUE_OUTSIDE.slice(1, 6))
    it(`nová věta s odkazem mimo zadání → nikdy HOTOVO, otevřený bod s citací: ${s}`, async () => {
      const x = await run([`zadání "${P} ${s}"`, ...BOX]);
      // „Drážku … dle skici“: model drážku nemá → NESHODA je pravdivá (BLOKOVÁNO); jinak K POTVRZENÍ
      expect(x.state, x.p).not.toBe("HOTOVO");
      expect(x.p).toContain(`věta zadání nepřečtena – „${s}“`);
    }, 300_000);

  it("kontrola: totéž zadání bez odkazu mimo zadání → HOTOVO", async () => {
    const x = await run([`zadání "${P}"`, ...BOX]);
    expect(x.state, x.p).toBe("HOTOVO");
  }, 300_000);

  const R10 = (amend: string, model: string[]) => [
    'zadání "Deska 100 × 60 × 10, díra Ø12 skrz v 50; 30. Výkres A4."',
    "kvádr 100 60 10",
    "díra 12 skrz v 50 30",
    ...TAIL,
    `zadání doplnit "${amend}"`,
    ...model,
    "výkres přepočítat",
    "výkres dokótovat",
    "předat",
  ];
  const TWO = "Pokyn zákazníka: desku zkrátit na 90 a přidat druhou díru Ø6 skrz v 80; 30, ostatní beze změny.";
  it("AG17-10: „zkrátit na 90 a přidat druhou díru“ správně provedené → HOTOVO, bez NESHODY a bez „nepřiřadil“", async () => {
    const x = await run(R10(TWO, ['upravit "Kvádr 1" size=90;60;10', "díra 6 skrz v 80 30"]));
    expect(x.state, x.p).toBe("HOTOVO");
    expect(x.p).not.toMatch(/100 ≠ 90|nepřiřadil/);
  }, 300_000);
  it("AG17-10 kontrola: deska zkrácená, ale druhá díra chybí → ne HOTOVO", async () => {
    const x = await run(R10(TWO, ['upravit "Kvádr 1" size=90;60;10']));
    expect(x.state, x.p).not.toBe("HOTOVO");
  }, 300_000);
  it("AG17-10 kontrola: díra přidaná, ale deska nezkrácená → ne HOTOVO", async () => {
    const x = await run(R10(TWO, ["díra 6 skrz v 80 30"]));
    expect(x.state, x.p).not.toBe("HOTOVO");
  }, 300_000);

  const FLANGE = [
    'zadání "Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Výrobní výkres A3 (kótovaný, PDF). Obecné tolerance ISO 2768-mK."',
    "válec 120 12",
    "válec 60 20 v 0 0 12",
    "díra 40 skrz v 0 0",
    "díra 10 skrz v 45 0",
    "pole kruhové 4 osa Z v 0 0 0",
    "materiál 11 523",
    "výkres A3 měřítko 1:1 pohledy přední,horní",
    "výkres nepředepsané ISO 2768-mK",
    "výkres dokótovat",
  ];
  it("AG17-08: provedený doplněk zadání → souhrn ZMĚNA 1 a list vydán jako rev. A (původní předání bez revize)", async () => {
    const x = await run([...FLANGE, "předat", "výkres stav", 'zadání doplnit "Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny."', 'upravit "Díra 1" diameter=42', "výkres přepočítat", "výkres tolerance Ø42 H7", "předat", "výkres stav"], "Priruba");
    const first = x.t.slice(0, x.t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
    expect(first, first).toMatch(/ZMĚNA 0/);
    expect(x.state, x.p).toBe("HOTOVO");
    expect(x.p).toMatch(/Souhrn: .*ZMĚNA 1/);
    expect(x.p).toMatch(/Revize výkresu: list „[^“]+“ vydán jako rev\. A – doplněk zadání č\. 1: díra Ø40 → Ø42 H7/);
    expect(x.msg).toMatch(/ZMĚNA 1/);
    expect(x.msg).toMatch(/Změny zadání \(1\)/);
    // výkres stav po předání: list vydán jako rev. A z nynějšího modelu
    expect(x.t.slice(x.t.lastIndexOf("PROTOKOL PŘEDÁNÍ"))).toMatch(/rev\. A/);
  }, 300_000);

  const R1 = "Deska 100 × 60 × 10. 4× Ø8 skrz, rozteč 80 × 40, souměrně ke středu desky. Uprostřed horní plochy kapsa 30 × 20, hloubka kapsy na výkrese chybí. Výkres A3.";
  const R1M = ["kvádr 100 60 10", "díra 8 skrz v 10 10", "pole 2 rozteč 80 směr X", "díra 8 skrz v 10 50", "pole 2 rozteč 80 směr X", "skica XY: obdélník 30 20 roh 35 20", "vysunout 5 odebrat", "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres dokótovat"];

  it("AG17-01: hloubka kapsy „chybí“, agent doplní 5 → K POTVRZENÍ, brána ne „HOTOVO pro výrobu“, výkres K POTVRZENÍ (PRACOVNÍ), STEP s R23", async () => {
    const x = await run([`zadání "${R1}"`, ...R1M, "předat step pdf", "výkres stav"]);
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    const after = x.t.slice(x.t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
    const outs = x.t.split("\n").filter((l) => /^\s*[ℹ⚠✓✗] stav výstupu/u.test(l));
    expect(outs.length, x.t).toBeGreaterThan(0);
    for (const l of outs) expect(l).toMatch(/stav výstupu K POTVRZENÍ – otevřené body jsou body předání K POTVRZENÍ \(A21\).*razítko PRACOVNÍ: K POTVRZENÍ \(A21\): doplněno agentem/);
    expect(after, after).toMatch(/PRACOVNÍ|K POTVRZENÍ/);
    expect(x.file(".step")).toMatch(/MNCAD R23 TO BE CONFIRMED: 1 open point\(s\) of the handover/);
  }, 300_000);

  it("AG17-01 kontrola: hloubka kapsy v zadání dána → HOTOVO, STEP bez R23", async () => {
    const x = await run([`zadání "${R1.replace("hloubka kapsy na výkrese chybí", "hloubka kapsy 5")}"`, ...R1M, "předat step pdf"]);
    expect(x.state, x.p).toBe("HOTOVO");
    expect(x.file(".step")).not.toMatch(/MNCAD R23/);
  }, 300_000);

  const R2 = "Příložka 60 × 40 × 8, díra Ø10 skrz v 30; 20. Výkres A3.";
  const R2M = ["kvádr 60 40 8", "díra 10 skrz v 30 20", "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", "předat step pdf"];
  it("AG17-02: „Materiál sdělí zákazník.“ bez materiálu → K POTVRZENÍ, výchozí Ocel jen předpoklad, STEP s R23", async () => {
    const x = await run([`zadání "${R2} Materiál sdělí zákazník."`, ...R2M], "Prilozka");
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    expect(x.p).toMatch(/materiál není dán \(„Materiál sdělí zákazník“\) – razítko a hmotnost počítají s materiálem „Ocel/);
    expect(x.file(".step")).toMatch(/MNCAD R23 TO BE CONFIRMED/);
  }, 300_000);

  it("AG17-02 en/de + kontrola: material TBD / Werkstoff folgt → ne HOTOVO; materiál dán (S235) → HOTOVO", async () => {
    for (const m of ["Material to be confirmed by the customer.", "Werkstoff wird nachgereicht."]) {
      const x = await run([`zadání "${R2} ${m}"`, ...R2M], "Prilozka");
      expect(x.state, m + x.p).toBe("K POTVRZENÍ");
    }
    const ok = await run([`zadání "${R2} Materiál S235."`, "materiál S235", ...R2M], "Prilozka");
    expect(ok.state, ok.p).toBe("HOTOVO");
  }, 300_000);
});