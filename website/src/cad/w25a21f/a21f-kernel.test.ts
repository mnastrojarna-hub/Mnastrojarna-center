/**
 * Vlna 25 kolo 9 (A21, stopa a21f – nálezy ověření kola 8, V8-3 / V8-4 / V8-5): engine + skutečné jádro celou cestou textu
 * (`zakázka začít` → `zadání` → model → výkres → `předat`). Syntetické díly s neutrálními názvy, žádná data zákazníka, žádná síť.
 *
 *  - V8-3 (P1): změna „tloušťka bude 12“ / „change thickness to 12“ / „Dicke wird 12“ – platí poslední hodnota,
 *  - V8-4: tolerance ze zadání (H7) proti toleranci na výkrese, materiál ze zadání proti materiálu modelu,
 *  - V8-5: hloubka zahloubení, deska jako část + celková výška, tisíce „1 200“ / „1.200“, palcové zlomky,
 *    „od levé hrany“ / „od hran“, „uprostřed“ (kapsa), DE „bei 10/10“.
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
import { withMaterial } from "../w25pravda18/test-material";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";
const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];

type Case = [name: string, lines: string[], want: "HOTOVO" | "BLOKOVÁNO" | "K POTVRZENÍ", why?: RegExp];
const z = (s: string) => `zadání "${s}"`;
/** případy ověření kola 8 (vlastní syntetické díly ověřovatele) + varianty z nálezů */
export const VER8: Case[] = [
  // V8-3 změna „X bude N“
  ["d16-oprava-veta", [z("Deska 70 × 70 × 10. Oprava od zákazníka: tloušťka bude 12."), "kvádr 70 70 10", ...TAIL], "BLOKOVÁNO", /10 ≠ 12|12 ≠ 10/],
  ["k16-oprava-veta-ok", [z("Deska 70 × 70 × 10. Oprava od zákazníka: tloušťka bude 12."), "kvádr 70 70 12", ...TAIL], "HOTOVO"],
  ["d16b-dve-zadani", [z("Deska 70 × 70 × 10"), z("Oprava od zákazníka: tloušťka bude 12."), "kvádr 70 70 10", ...TAIL], "BLOKOVÁNO"],
  // kolo 11 (a21h, záměrná změna): změna ve druhém zadání = K POTVRZENÍ „změnu zadání potvrdí zákazník“ (NESHODA 0 – platí poslední)
  ["k16b-dve-zadani-ok", [z("Deska 70 × 70 × 10"), z("Oprava od zákazníka: tloušťka bude 12."), "kvádr 70 70 12", ...TAIL], "K POTVRZENÍ", /změnu zadání potvrdí zákazník/],
  ["k16c-posledni-plati", [z("Deska 70 × 70 × 10"), z("Oprava: tloušťka bude 12."), z("Nová oprava: tloušťka bude 14."), "kvádr 70 70 14", ...TAIL], "K POTVRZENÍ", /změnu zadání potvrdí zákazník/],
  ["k16d-jedno-zadani", [z("Deska 70 × 70 × 10. Oprava od zákazníka: tloušťka bude 12."), "kvádr 70 70 12", ...TAIL], "HOTOVO"],
  ["d16c-posledni-plati", [z("Deska 70 × 70 × 10"), z("Oprava: tloušťka bude 12."), z("Nová oprava: tloušťka bude 14."), "kvádr 70 70 12", ...TAIL], "BLOKOVÁNO"],
  ["d16-en", [z("Plate 70 x 70 x 10. Customer correction: change thickness to 12."), "kvádr 70 70 10", ...TAIL], "BLOKOVÁNO"],
  ["k16-en", [z("Plate 70 x 70 x 10. Customer correction: change thickness to 12."), "kvádr 70 70 12", ...TAIL], "HOTOVO"],
  ["d16-de", [z("Platte 70 × 70 × 10. Korrektur vom Kunden: Dicke wird 12."), "kvádr 70 70 10", ...TAIL], "BLOKOVÁNO"],
  ["k16-de", [z("Platte 70 × 70 × 10. Korrektur vom Kunden: Dicke wird 12."), "kvádr 70 70 12", ...TAIL], "HOTOVO"],
  ["d16-delka", [z("Deska 70 × 50 × 10. Změna: délka bude 80."), "kvádr 70 50 10", ...TAIL], "BLOKOVÁNO"],
  ["k16-delka", [z("Deska 70 × 50 × 10. Změna: délka bude 80."), "kvádr 80 50 10", ...TAIL], "HOTOVO"],
  // V8-4 tolerance a materiál
  ["d09-tolerance-h8", [z("Deska 60 × 60 × 10, středová díra Ø10 H7 skrz"), "kvádr 60 60 10", "díra 10 skrz v 30 30", "výkres z modelu", "výkres tolerance Ø10 H8", "výkres z modelu", "výkres dokótovat", "předat"], "BLOKOVÁNO", /H7/],
  // vlna 26 (V26-05): díra s uložením dostane návrh drsnosti „Ra 1,6?“ – bez potvrzení K POTVRZENÍ (R23), po potvrzení HOTOVO
  ["p09b-navrh-drsnosti", [z("Deska 60 × 60 × 10, středová díra Ø10 H7 skrz"), "kvádr 60 60 10", "díra 10 skrz v 30 30", "výkres z modelu", "výkres tolerance Ø10 H7", "výkres z modelu", "výkres dokótovat", "předat"], "K POTVRZENÍ", /Ra 1,6/],
  ["k09-tolerance-h7", [z("Deska 60 × 60 × 10, středová díra Ø10 H7 skrz"), "kvádr 60 60 10", "díra 10 skrz v 30 30", "výkres z modelu", "výkres tolerance Ø10 H7", "výkres z modelu", "výkres dokótovat", "výkres drsnost potvrdit", "předat"], "HOTOVO"],
  ["p09-tolerance-chybi", [z("Deska 60 × 60 × 10, středová díra Ø10 H7 skrz"), "kvádr 60 60 10", "díra 10 skrz v 30 30", ...TAIL], "K POTVRZENÍ", /H7/],
  ["d10-material", [z("Destička 40 × 30 × 5 z hliníku EN AW-6082"), "kvádr 40 30 5", "materiál S235JR", ...TAIL], "BLOKOVÁNO", /EN AW-6082/],
  ["k10-material", [z("Destička 40 × 30 × 5 z hliníku EN AW-6082"), "kvádr 40 30 5", "materiál EN AW-6082", ...TAIL], "HOTOVO"],
  ["p10-material-chybi", [z("Destička 40 × 30 × 5 z hliníku EN AW-6082"), "kvádr 40 30 5", ...TAIL], "K POTVRZENÍ", /EN AW-6082/],
  ["d10b-s235", [z("Deska 50 × 40 × 8, materiál S235JR"), "kvádr 50 40 8", "materiál 1.4301", ...TAIL], "BLOKOVÁNO"],
  ["k10b-s235", [z("Deska 50 × 40 × 8, materiál S235JR"), "kvádr 50 40 8", "materiál S235JR", ...TAIL], "HOTOVO"],
  ["k10c-14301", [z("Deska 50 × 40 × 8 z nerezu 1.4301"), "kvádr 50 40 8", "materiál 1.4301", ...TAIL], "HOTOVO"],
  ["k10d-csn", [z("Deska 50 × 40 × 8, ocel ČSN 11 523"), "kvádr 50 40 8", "materiál ČSN 11 523", ...TAIL], "HOTOVO"],
  ["d10d-csn", [z("Deska 50 × 40 × 8, ocel ČSN 11 523"), "kvádr 50 40 8", "materiál S235JR", ...TAIL], "BLOKOVÁNO"],
  // V8-5
  ["d02-zahloubeni", [z("Deska 60 × 40 × 12, díra Ø8,5 skrz se zahloubením Ø15 hloubky 9 v 15; 20"), "kvádr 60 40 12", "díra 8,5 skrz v 15 20 zahloubení 15 8", ...TAIL], "BLOKOVÁNO", /zahloubení/],
  ["k02-zahloubeni-ok", [z("Deska 60 × 40 × 12, díra Ø8,5 skrz se zahloubením Ø15 hloubky 9 v 15; 20"), "kvádr 60 40 12", "díra 8,5 skrz v 15 20 zahloubení 15 9", ...TAIL], "HOTOVO"],
  ["d05-celkova-vyska", [z("Podstavec: deska 80 × 80 × 10, na ní čtvercový sloupek 30 × 30 uprostřed, celková výška 45"), "kvádr 80 80 10", "kvádr 30 30 30 v 25 25 10", ...TAIL], "BLOKOVÁNO"],
  ["k05-celkova-vyska-ok", [z("Podstavec: deska 80 × 80 × 10, na ní čtvercový sloupek 30 × 30 uprostřed, celková výška 45"), "kvádr 80 80 10", "kvádr 30 30 35 v 25 25 10", ...TAIL], "HOTOVO"],
  ["d05b-deska-tloustka", [z("Podstavec: deska 80 × 80 × 10, na ní čtvercový sloupek 30 × 30 uprostřed, celková výška 45"), "kvádr 80 80 12", "kvádr 30 30 33 v 25 25 12", ...TAIL], "BLOKOVÁNO"],
  ["d12-tisice", [z("Deska 1 200 × 300 × 20"), "kvádr 1000 300 20", ...TAIL], "BLOKOVÁNO", /1200 ≠ 1000|1 ?200/],
  ["k12-tisice-ok", [z("Deska 1 200 × 300 × 20"), "kvádr 1200 300 20", ...TAIL], "HOTOVO"],
  ["k12-de-tisice", [z("Platte 1.200 × 300 × 20"), "kvádr 1200 300 20", ...TAIL], "HOTOVO"],
  ["d12-de-tisice", [z("Platte 1.200 × 300 × 20"), "kvádr 1000 300 20", ...TAIL], "BLOKOVÁNO"],
  ["d11-palce-zlomek", [z("Plate 4 x 2 x 1/2 in"), "kvádr 101,6 50,8 6,35", ...TAIL], "BLOKOVÁNO", /12,7/],
  ["k11-palce-zlomek", [z("Plate 4 x 2 x 1/2 in"), "kvádr 101,6 50,8 12,7", ...TAIL], "HOTOVO"],
  ["k11b-zlomek-dira", [z("Plate 4 x 2 x 1/2 in, hole Ø1/4 in through in the middle"), "kvádr 101,6 50,8 12,7", "díra 6,35 skrz v 50,8 25,4", ...TAIL], "HOTOVO"],
  ["d06-od-hran", [z("Deska 90 × 50 × 8, díra Ø7 skrz 25 mm od levé hrany a 15 mm od spodní hrany"), "kvádr 90 50 8", "díra 7 skrz v 25 20", ...TAIL], "BLOKOVÁNO"],
  ["k06-od-hran-ok", [z("Deska 90 × 50 × 8, díra Ø7 skrz 25 mm od levé hrany a 15 mm od spodní hrany"), "kvádr 90 50 8", "díra 7 skrz v 25 15", ...TAIL], "HOTOVO"],
  ["k06b-od-prave", [z("Deska 90 × 50 × 8, díra Ø7 skrz 20 mm od pravé hrany a 15 mm od horní hrany"), "kvádr 90 50 8", "díra 7 skrz v 70 35", ...TAIL], "HOTOVO"],
  ["d06b-od-prave", [z("Deska 90 × 50 × 8, díra Ø7 skrz 20 mm od pravé hrany a 15 mm od horní hrany"), "kvádr 90 50 8", "díra 7 skrz v 20 15", ...TAIL], "BLOKOVÁNO"],
  ["k06c-od-hran-4", [z("Deska 100 × 60 × 8, 4× díra Ø6 skrz 10 mm od hran"), "kvádr 100 60 8", "díra 6 skrz v 10 10", "díra 6 skrz v 90 10", "díra 6 skrz v 10 50", "díra 6 skrz v 90 50", ...TAIL], "HOTOVO"],
  ["d06c-od-hran-4", [z("Deska 100 × 60 × 8, 4× díra Ø6 skrz 10 mm od hran"), "kvádr 100 60 8", "díra 6 skrz v 10 10", "díra 6 skrz v 90 10", "díra 6 skrz v 10 50", "díra 6 skrz v 88 50", ...TAIL], "BLOKOVÁNO"],
  ["k01-kapsa-ok", [z("Deska 100 × 60 × 15, vybrání 20 × 20 hloubky 5 uprostřed horní plochy"), "kvádr 100 60 15", "kvádr 20 20 10 střed v 50 30 15 odebrat", ...TAIL], "HOTOVO"],
  ["d01-kapsa-hloubka", [z("Deska 100 × 60 × 15, vybrání 20 × 20 hloubky 5 uprostřed horní plochy"), "kvádr 100 60 15", "kvádr 20 20 12 střed v 50 30 15 odebrat", ...TAIL], "BLOKOVÁNO"],
  ["d01b-kapsa-mimo-stred", [z("Deska 100 × 60 × 15, vybrání 20 × 20 hloubky 5 uprostřed horní plochy"), "kvádr 100 60 15", "kvádr 20 20 10 střed v 40 30 15 odebrat", ...TAIL], "BLOKOVÁNO"],
  ["k13-de-bohrung-ok", [z("Platte 90 x 45 x 8 mm, Bohrung Ø 6 durchgehend bei 10/10"), "kvádr 90 45 8", "díra 6 skrz v 10 10", ...TAIL], "HOTOVO"],
  ["d13-de-bohrung", [z("Platte 90 x 45 x 8 mm, Bohrung Ø 6 durchgehend bei 10/10"), "kvádr 90 45 8", "díra 6 skrz v 10 12", ...TAIL], "BLOKOVÁNO"],
];

describe("A21 kolo 9 (a21f): změna „X bude N“, tolerance a materiál ze zadání, zahloubení, část + celková výška, tisíce, zlomky, polohy od hran", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines0: string[]) => {
    const lines = withMaterial(lines0); // kolo 18 (pravda): materiál výrobního listu bez zdroje = R23 – zkouška jiné věci ho doplní (w25pravda18/test-material.ts)
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-12T10:00:00Z") };
    const r = await runScript(new MemoryWorkspace(), ['zakázka začít model "Deska"', ...lines].join("\n"), h);
    const t = formatConsole(r);
    return { t, p: last(t), state: stateOf(t) };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });

  const only = process.env.A21F_ONLY ? new RegExp(process.env.A21F_ONLY) : null;
  for (const [name, lines, want, why] of VER8) {
    if (only && !only.test(name)) continue;
    it(`${name} → ${want}`, async () => {
      const x = await run(lines);
      if (process.env.A21F_DUMP) console.log(`\n===== ${name}\n${x.p}`);
      expect(x.state, `${name}\n${x.p}`).toBe(want);
      if (want === "BLOKOVÁNO") expect(x.p, name).toMatch(/NESHODA [1-9]/);
      if (want === "K POTVRZENÍ") expect(x.p, name).toMatch(/NESHODA 0/);
      if (why) expect(x.p, name).toMatch(why);
    }, 300_000);
  }
});
