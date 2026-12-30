/**
 * Vlna 25 kolo 18 (pravda – zdroj každé hodnoty, R23/R24): engine + skutečné jádro celou cestou textu
 * (`zakázka začít` → `zadání` → model → výkres → `předat`). Syntetické neutrální desky (sada s18, cs/en/de).
 *
 *  - jisté zakázky (H) → HOTOVO, nejisté (N: chybí tloušťka, materiál, poloha díry, „cca“, „upřesní“) → K POTVRZENÍ
 *    s otázkou pro uživatele, nikdy HOTOVO (dřív 10/30 falešných HOTOVO v ověření kola 17);
 *  - H15: DC01 má třídu (bez ⚠ hustoty) → HOTOVO; ⚠ běhu, které předání nezmiňuje (neznámé označení materiálu), je bod
 *    K POTVRZENÍ už v `předat` (dřív HOTOVO + PDF „HOTOVO pro výrobu“, zpráva K POTVRZENÍ);
 *  - NS18-03: úchylka h6 × vynášecí čára a značka Ra × kóty jsou překryv listu (dřív „Překryvy na listu: 0“).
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
import { PRAVDA_CASES } from "./pravda18-cases";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";

describe("kolo 18 (pravda): hodnota bez zdroje = K POTVRZENÍ", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines: string[], name = "Deska") => {
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-19T10:00:00Z") };
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [`zakázka začít model "${name}"`, ...lines].join("\n"), h);
    const t = formatConsole(r);
    const d = handoverDataOf(r);
    const msg = d ? handoverMessage(d, r.files, { file: "mcad-out/predani.txt" }) : "";
    const files = (h.files as ReturnType<typeof memoryFileSink>).files;
    const file = (ext: string) => [...files.entries()].filter(([n]) => n.toLowerCase().endsWith(ext)).map(([, f]) => new TextDecoder("latin1").decode(f.data)).pop() ?? "";
    return { t, msg, p: last(t), state: stateOf(t), file };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });

  for (const [id, brief, model] of PRAVDA_CASES)
    it(`${id}: ${brief.slice(8, 80)}`, async () => {
      const x = await run([brief, ...model, "předat"]);
      if (id.startsWith("H")) expect(x.state, x.p).toBe("HOTOVO");
      else {
        expect(x.state, x.p).toBe("K POTVRZENÍ");
        expect(x.msg, x.msg).toMatch(/Otázky pro uživatele \(\d+\):\n\s+1\) /);
        expect(x.p).toMatch(/K POTVRZENÍ \(A21\)/);
      }
    }, 300_000);

  it("H15: plech DC01 → HOTOVO (DC01 má třídu oceli, žádný předpoklad hustoty)", async () => {
    const x = await run(['zadání "Plech 200 × 100 × 3, díra Ø6 skrz v 20; 50. Materiál DC01. Výkres A4."', "kvádr 200 100 3", "díra 6 skrz v 20 50", "materiál DC01", "výkres A4 měřítko 1:2 pohledy přední,horní", "výkres dokótovat", "předat"]);
    expect(x.state, x.p).toBe("HOTOVO");
    expect(x.p).not.toMatch(/upozornění běhu|předpoklad hustoty|density-assumed/);
  }, 300_000);

  it("SOUHRA-honest-path: hustota bez zdroje (neznámé označení materiálu) je bod předání → K POTVRZENÍ v předat i ve zprávě", async () => {
    const x = await run(['zadání "Deska 100 × 60 × 10, díra Ø12 skrz v 50; 30. Materiál QX-77. Výkres A4."', "kvádr 100 60 10", "díra 12 skrz v 50 30", "materiál QX-77", "výkres A4 měřítko 1:2 pohledy přední,horní", "výkres dokótovat", "předat"]);
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    expect(x.p).toMatch(/materiál „QX-77“ – hustotu program nezná/);
    expect(x.msg).toMatch(/K POTVRZENÍ/);
  }, 300_000);

  // Vlna 26 (Q26-02): úchylku uložení už MCAD sám přes vlastní vynášecí čáru neklade (drawing.ts placeDevs) – tenhle list
  // dřív dával „text kóty × vlastní vynášecí čára 1, značka × kóta 2“; detektor „text-ext“ dál hlídá pravda18-unit.test.ts
  // (ručně postavená geometrie). Vlna 28 (BD28-14): ani značku Ra už MCAD přes čáru kóty nepostaví (drawing-marks.ts).
  it("NS18-03: značka Ra na kótě stojí mimo její čáry i text → překryvy 0; úchylka h6 už neleží přes vlastní vynášecí čáru", async () => {
    setLang("cs");
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => 0 };
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Kolik"', "válec 10 47", "válec 13 4 v 0 0 43", "materiál 1.2379", "výkres A4 měřítko 2:1 pohledy přední,horní", "výkres dokótovat", "výkres tolerance Ø10 h6", "výkres značka drsnost Ra 0,4 na Ø10", "výkres stav vše"].join("\n"), h);
    const t = formatConsole(r);
    expect(t).toMatch(/Překryvy na listu: 0/);
    expect(t).not.toMatch(/text kóty × vlastní vynášecí čára/);
    expect(t).not.toMatch(/značka × kóta/);
    expect(t).toMatch(/Ra 0,4/);
    expect(t).toMatch(/Ø10 h6/);
  }, 300_000);
});
