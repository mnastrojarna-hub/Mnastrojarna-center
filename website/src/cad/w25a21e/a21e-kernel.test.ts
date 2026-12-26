/**
 * Vlna 25 kolo 8 (A21, stopa a21e): engine + skutečné jádro celou cestou textu (`zakázka začít` → `zadání` → model →
 * výkres → `předat`). Syntetické díly s neutrálními názvy, žádná data zákazníka, žádná síť.
 *
 *  - regrese: případy ověření kola 7 (d01–d18 = odchylka → BLOKOVÁNO, k01–k08 = správný model → HOTOVO; k04 jen překryv),
 *    nově d08 (EN „two 6.6 dia … at 15,15“), d15 (díra „R4“), d17 (jednotka m) BLOKOVÁNO a k02 (Ø v palcích), k06 (m),
 *    k08 (EN změna) HOTOVO; správné protějšky d08 / d15 HOTOVO,
 *  - čísla bez jednotky v zadání s jednotkou = K POTVRZENÍ s otázkou (ne HOTOVO, ne BLOKOVÁNO),
 *  - T04 syntetický kotouč s nábojem, polem 16× Ø8 na Ø216 a čelem se zubením: díra začíná na čele (ne na dně drážky),
 *    pole není „doplněno agentem“, díra vrtaná shora nemá „ze spodní strany“, po smazání a novém vytvoření díry se kóta
 *    smazané díry na novou NEPŘEPOJÍ (kolo 14, drw5 – osiřelá ⚠, předání ji nevydá); `kóta aN doplní zákazník poloha` =
 *    „?“ jen u polohy,
 *  - materiál „ČSN 11 523“ (ocel) nemá rho.assumed=1.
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

const VER7: [string, string[]][] = [
  ["d01-cm", ["zadání \"Deska 8 × 5 × 1 cm, díra Ø0,8 cm skrz v 2; 2 cm\"", "kvádr 8 5 1", "díra 0,8 skrz v 2 2", "výkres z modelu", "předat"]],
  ["d02-in", ["zadání \"Deska 4 × 2 × 0,5 in, díra Ø0,25 in skrz uprostřed\"", "kvádr 4 2 0,5", "díra 0,25 skrz v 2 1", "výkres z modelu", "předat"]],
  ["d03-zmena1-nedodelana", ["zadání \"Příruba Ø60 × 12, otvor Ø20 skrz uprostřed. Pokyn: otvor zvětšit z Ø20 na Ø22.\"", "válec 60 12", "díra 20 skrz v 0 0 12", "výkres z modelu", "předat"]],
  ["d04-zmena1-spatne", ["zadání \"Příruba Ø60 × 12, otvor Ø20 skrz uprostřed. Pokyn: otvor zvětšit z Ø20 na Ø22.\"", "válec 60 12", "díra 24 skrz v 0 0 12", "výkres z modelu", "předat"]],
  ["d05-kotouc84", ["zadání \"Kotouč Ø80 × 20, středová díra Ø16 skrz\"", "válec 84 20", "díra 16 skrz v 0 0 20", "výkres z modelu", "předat"]],
  ["d06-roztec", ["zadání \"Příruba Ø100 × 10, 4× Ø9 skrz rovnoměrně na roztečné kružnici Ø80\"", "válec 100 10", "díra 9 skrz v 35 0 10", "pole kruhové 4", "výkres z modelu", "předat"]],
  ["d07-pocet-pole", ["zadání \"Příruba Ø100 × 10, 6× Ø9 skrz rovnoměrně na roztečné kružnici Ø80\"", "válec 100 10", "díra 9 skrz v 40 0 10", "pole kruhové 5", "výkres z modelu", "předat"]],
  ["d08-en-dia", ["zadání \"Plate 100 x 60 x 8 mm, two 6.6 dia through holes at 15,15 and 85,15\"", "kvádr 100 60 8", "díra 6,6 skrz v 15 15", "díra 8 skrz v 85 15", "výkres z modelu", "předat"]],
  ["d09-de-dicke", ["zadání \"Platte 90 × 40 × 12, Bohrung Ø10 durchgehend bei 45; 20\"", "kvádr 90 40 10", "díra 10 skrz v 45 20", "výkres z modelu", "předat"]],
  ["d10-sipka-nedodelana", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20\"", "zadání \"Změna: Ø8 → Ø10\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "předat"]],
  ["d11-de-aenderung", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durchgehend bei 40; 25\"", "zadání \"Änderung: Bohrung von Ø10 auf Ø8 verkleinern.\"", "kvádr 80 50 10", "díra 10 skrz v 40 25", "výkres z modelu", "předat"]],
  ["d12-cep-vyska", ["zadání \"Čep Ø30 × 50\"", "válec 30 45", "výkres z modelu", "předat"]],
  ["d13-hloubka", ["zadání \"Deska 80 × 50 × 20, díra Ø10 hloubka 15 v 40; 25\"", "kvádr 80 50 20", "díra 10 hloubka 12 v 40 25", "výkres z modelu", "předat"]],
  ["d14-kotouc-dira", ["zadání \"Kotouč Ø80 × 20, středová díra Ø16 skrz\"", "válec 80 20", "díra 18 skrz v 0 0 20", "výkres z modelu", "předat"]],
  ["d15-R-misto-D", ["zadání \"Deska 80 × 50 × 10, díra R4 skrz v 20; 20\"", "kvádr 80 50 10", "díra 4 skrz v 20 20", "výkres z modelu", "předat"]],
  ["d16-druha-dira-jinde", ["zadání \"Deska 80 × 50 × 10 se dvěma dírami Ø8 skrz v 20; 20 a 60; 20\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "díra 8 skrz v 60 30", "výkres z modelu", "předat"]],
  ["d17-m", ["zadání \"Deska 0,2 × 0,1 × 0,01 m\"", "kvádr 0,2 0,1 0,01", "výkres z modelu", "předat"]],
  ["d18-zmena-en", ["zadání \"Plate 80 x 50 x 10, hole dia 8 through at 20,20\"", "zadání \"Change: enlarge hole from dia 8 to dia 10.\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "předat"]],
  ["k01-cm-ok", ["zadání \"Deska 8 × 5 × 1 cm, díra Ø0,8 cm skrz v 2; 2 cm\"", "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "předat"]],
  ["k02-in-ok", ["zadání \"Deska 4 × 2 × 0,5 in, díra Ø0,25 in skrz uprostřed\"", "kvádr 101,6 50,8 12,7", "díra 6,35 skrz v 50,8 25,4", "výkres z modelu", "předat"]],
  ["k03-zmena1-ok", ["zadání \"Příruba Ø60 × 12, otvor Ø20 skrz uprostřed. Pokyn: otvor zvětšit z Ø20 na Ø22.\"", "válec 60 12", "díra 22 skrz v 0 0 12", "výkres z modelu", "předat"]],
  ["k04-roztec-ok", ["zadání \"Příruba Ø100 × 10, 4× Ø9 skrz rovnoměrně na roztečné kružnici Ø80\"", "válec 100 10", "díra 9 skrz v 40 0 10", "pole kruhové 4", "výkres z modelu", "předat"]],
  ["k05-de-aenderung-ok", ["zadání \"Platte 80 × 50 × 10, Bohrung Ø10 durchgehend bei 40; 25\"", "zadání \"Änderung: Bohrung von Ø10 auf Ø8 verkleinern.\"", "kvádr 80 50 10", "díra 8 skrz v 40 25", "výkres z modelu", "předat"]],
  ["k06-m-ok", ["zadání \"Deska 0,2 × 0,1 × 0,01 m\"", "kvádr 200 100 10", "výkres z modelu", "předat"]],
  ["k07-sipka-ok", ["zadání \"Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20\"", "zadání \"Změna: Ø8 → Ø10\"", "kvádr 80 50 10", "díra 10 skrz v 20 20", "výkres z modelu", "předat"]],
  ["k08-zmena-en-ok", ["zadání \"Plate 80 x 50 x 10, hole dia 8 through at 20,20\"", "zadání \"Change: enlarge hole from dia 8 to dia 10.\"", "kvádr 80 50 10", "díra 10 skrz v 20 20", "výkres z modelu", "předat"]],
];
const T04A = ["zadání \"Kolo: náboj rotací profilu XZ (20,0) (120,0) (120,12) (40,50) (40,70) (20,70) kolem osy Z; 16 lopatek šablonováním 4 řezů R 45/70/95/117, tloušťka 4, tvar řezu lopatky nezadán; 16× Ø8 skrz na Ø216 (první 105,926; 21,070); Hirth 36 drážek trojúhelník šířka 6 hloubka 3 na čele náboje; 2× Ø6 H7 hloubka 10 na Ø60, tolerance polohy nezadána; výkres A0, sdílený odkaz, QR\"", "skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít", "rotovat 360 osa Z", "díra 8 skrz polárně Ø216 11,25", "pole kruhové 16 osa Z v 0 0 0", "skica YZ odsazení 20: čára -3 70 3 70 0 67 uzavřít", "vysunout 20 odebrat", "pole kruhové 36 osa Z v 0 0 0", "díra 6 hloubka 10 polárně Ø60 0", "pole kruhové 2 osa Z v 0 0 0", "výkres A0 měřítko 1:1 pohledy přední,horní,iso", "výkres řez XZ odsazení 0", "výkres nepředepsané ISO 2768-mK", "výkres dokótovat", "výkres stav vše", "předat"];
const T04C = ["zadání \"Kolo: náboj rotací profilu XZ (20,0) (120,0) (120,12) (40,50) (40,70) (20,70) kolem osy Z; 16 lopatek šablonováním 4 řezů R 45/70/95/117, tloušťka 4, tvar řezu lopatky nezadán; 16× Ø8 skrz na Ø216 (první 105,926; 21,070); Hirth 36 drážek trojúhelník šířka 6 hloubka 3 na čele náboje; 2× Ø6 H7 hloubka 10 na Ø60, tolerance polohy nezadána; výkres A0, sdílený odkaz, QR\"", "skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít", "rotovat 360 osa Z", "díra 8 skrz polárně Ø216 11,25", "pole kruhové 16 osa Z v 0 0 0", "skica YZ odsazení 20: čára -3 70 3 70 0 67 uzavřít", "vysunout 20 odebrat", "pole kruhové 36 osa Z v 0 0 0", "díra 6 hloubka 10 polárně Ø60 0", "pole kruhové 2 osa Z v 0 0 0", "výkres A0 měřítko 1:1 pohledy přední,horní,iso", "výkres řez XZ odsazení 0", "výkres nepředepsané ISO 2768-mK", "výkres dokótovat", "výkres stav vše", "výkres tolerance a12 H7", "kóta a12 doplní zákazník", "smazat \"Pole 3\"", "smazat \"Díra 2\"", "díra 6 hloubka 10 v 30 0 70", "pole kruhové 2 osa Z v 0 0 0", "výkres přepočítat", "výkres dokótovat", "výkres stav vše", "předat"];

describe("A21 kolo 8 (a21e): jednotky, EN tvary, čelo se zubením, „?“ části kóty", async () => {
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

  it("ověření kola 7: odchylky BLOKOVÁNO (NESHODA), správné modely HOTOVO", async () => {
    for (const [name, lines] of VER7) {
      const x = await run(lines);
      if (name.startsWith("d")) {
        expect(x.state, `${name}\n${x.p}`).toBe("BLOKOVÁNO");
        expect(x.p, name).toMatch(/NESHODA [1-9]/);
      } else if (name === "k04-roztec-ok") {
        // list s překryvem textů – BLOKOVÁNO jen překryvem, rozměry proti zadání sedí
        expect(x.p, name).toMatch(/NESHODA 0/);
        expect(x.p, name).toMatch(/doplněno agentem 0/);
      } else if (/^k0[578]-/.test(name)) {
        // vlna 25 kolo 11 (a21h, záměrná změna): změna ve DRUHÉM zadání = přepis zadání → K POTVRZENÍ (potvrdí zákazník),
        // model sám sedí na změněné zadání (NESHODA 0)
        expect(x.state, `${name}\n${x.p}`).toBe("K POTVRZENÍ");
        expect(x.p, name).toMatch(/změnu zadání potvrdí zákazník/);
        expect(x.p, name).toMatch(/NESHODA 0/);
      } else expect(x.state, `${name}\n${x.p}`).toBe("HOTOVO");
    }
  }, 900_000);

  it("správné protějšky: dvě Ø6,6 (EN „two 6.6 dia … at 15,15 and 85,15“) a díra Ø8 pro „R4“ = HOTOVO", async () => {
    const a = await run(['zadání "Plate 100 x 60 x 8 mm, two 6.6 dia through holes at 15,15 and 85,15"', "kvádr 100 60 8", "díra 6,6 skrz v 15 15", "díra 6,6 skrz v 85 15", "výkres z modelu", "předat"]);
    expect(a.state, a.p).toBe("HOTOVO");
    const b = await run(['zadání "Deska 80 × 50 × 10, díra R4 skrz v 20; 20"', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "předat"]);
    expect(b.state, b.p).toBe("HOTOVO");
  }, 300_000);

  it("čísla bez jednotky v zadání s cm = K POTVRZENÍ s otázkou mm / cm", async () => {
    const x = await run(['zadání "Deska 8 × 5 × 1 cm, díra Ø8 skrz v 20; 20"', "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "předat"]);
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    expect(x.p).toMatch(/čísla bez jednotky v zadání s jednotkou cm \(8, 20\)/);
    expect(x.p).toMatch(/NESHODA 0/);
  }, 300_000);

  it("ČSN 11 523 je ocel: hustota daná, rho.assumed=1 není", async () => {
    const x = await run(['zadání "Deska 80 × 50 × 10, ocel 11 523"', "kvádr 80 50 10", "materiál ČSN 11 523", "kontrola přesně", "výkres z modelu", "předat"]);
    expect(x.state, x.p).toBe("HOTOVO");
    expect(x.t).not.toMatch(/rho\.assumed=1/);
  }, 300_000);

  it("T04: díra na čele se zubením od čela, 16× Ø8 na Ø216 není doplněno, bez „ze spodní strany“", async () => {
    const x = await run(T04A);
    // kolo 9 (a21f, V8-4 – záměrná změna): uložení H7 ze zadání na výkrese chybí → K POTVRZENÍ (dřív falešné HOTOVO);
    // pole 16× Ø8 dál není „doplněno agentem“ – jediný doplněný údaj je chybějící tolerance
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    expect(x.p).toMatch(/doplněno agentem 1/);
    expect(x.p).toMatch(/tolerance Ø6 H7 ze zadání na výkrese chybí/);
    expect(x.t).toMatch(/díra v \[30; 0\] začíná na čele 70/);
    expect(x.t).not.toMatch(/ze spodní strany/);
  }, 600_000);

  // vlna 25 kolo 14 (drw5, bod 2): kóta smazaného prvku se už NEPŘEVAZUJE na nový prvek (ani na stejném místě) – zůstane
  // osiřelá ⚠ drawing.dim-detached a export ji nevydá (BLOKOVÁNO); kolo 8 tu čekalo „převázána“ + K POTVRZENÍ
  it("T04: smazat a znovu vytvořit díru po úpravě kóty – kóta se nepřepojí, osiřelá ⚠, předání ji nevydá", async () => {
    const x = await run(T04C);
    expect(x.state, x.p).toBe("BLOKOVÁNO");
    expect(x.t).not.toMatch(/převázána/);
    expect(x.t).toMatch(/a12 2× Ø6\? H7 \(horní\) – prvek modelu, ke kterému se kóta váže, byl smazán; kóta se na jiný prvek nepřepojuje/);
    // kolo 15 (drw6 bod 6 – záměrná změna): poloha díry pole 2× je Ø60 roztečné kružnice (dřív délková „a9 70“ od hrany
    // díry) – kružnice pole smazáním a novým vytvořením díry nezaniká, osiřelá zůstává jen kóta díry a12
    expect(x.t).toMatch(/⚠ řádek \d+: list List 1: ruční kóty po změně modelu neodpovídají geometrii \(1\): a12 2× Ø6\? H7/);
    expect(x.t).toMatch(/export odmítnut – osiřelé kóty \(1\): a12 2× Ø6\? H7/);
    expect(x.t).toMatch(/a9 Ø60 \(horní\)/);
    expect(x.t).not.toMatch(/ze spodní strany|bez otazníku/);
  }, 600_000);

  /** správná cesta po smazání: zastaralé kóty smazat a úpravu zadat u nového prvku (rada ⚠ drawing.dim-detached) */
  const T04D = (mark: string) => {
    const c = T04C.map((l) => (l === "kóta a12 doplní zákazník" ? "kóta a12 doplní zákazník poloha" : l));
    const i = c.lastIndexOf("výkres dokótovat");
    return [...c.slice(0, i + 1), "výkres smazat a9", "výkres smazat a12", "výkres tolerance a14 H7", mark, ...c.slice(i + 1)];
  };

  it("T04: `kóta aN doplní zákazník poloha` – „?“ jen u polohy, výstup PDF projde, K POTVRZENÍ", async () => {
    const x = await run(T04D("kóta a14 doplní zákazník poloha"));
    expect(x.t).toMatch(/tolerance polohy dodá zákazník \(rozměr zůstává bez „\?“\)/);
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    expect(x.t).toMatch(/poloha\?/);
    expect(x.t).not.toMatch(/Ø6\? H7|⌖\?/);
  }, 600_000);
});
