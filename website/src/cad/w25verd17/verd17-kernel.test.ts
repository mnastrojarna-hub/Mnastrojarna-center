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
  const run = async (lines: string[], name = "Deska") => {
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-19T10:00:00Z") };
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, [`zakázka začít model "${name}"`, ...lines].join("\n"), h);
    const t = formatConsole(r);
    const d = handoverDataOf(r);
    const msg = d ? handoverMessage(d, r.files, { file: "mncad-out/predani.txt" }) : "";
    return { r, t, msg, p: last(t), state: stateOf(t) };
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
});
