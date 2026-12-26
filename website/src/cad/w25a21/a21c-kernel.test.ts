/**
 * Vlna 25 kolo 6 (A21, stopa a21c): engine + skutečné jádro, celou cestou textu (`zakázka začít` → `zadání` → model → výkres →
 * `předat`). Syntetické díly s neutrálními názvy, žádná data zákazníka, žádná síť.
 *
 *  - pozitivní: T01, T05 (změna „z Ø40 na Ø42“ slovy + `kóta a6 změna`) = HOTOVO, ZMĚNA 1; jen `kóta aN změna 40→42` = HOTOVO;
 *    „(změna na Ø42)“, „Ø40 → Ø42“, EN / DE změna; „souměrně ke středu“ (rozteč A × B, rozteč A ve směru X), „uprostřed“,
 *    „rovnoměrně na roztečné kružnici“ od 30°; drážka s přesahem profilu přes čelo = HOTOVO;
 *  - negativní: změna zapsaná, model se starým Ø40 = NESHODA; jiná rozteč souměrných děr = NESHODA; drážka jiné šířky
 *    s přesahem = doplněno; 17 vyvracejících odchylek ověření kola 5 (c01–c17) + kotouč (c20–c22) = NESHODA / K POTVRZENÍ.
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
import type { RunReport } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { clearProofs } from "../provenance";
import { withMaterial } from "../w25pravda18/test-material";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const codes = (r: RunReport) => r.entries.map((e) => e.code).filter(Boolean) as string[];
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";

const T01 = 'zadání "Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Výrobní výkres A3."';
const T01M = ["válec 120 12", "válec 60 20 v 0 0 12", "díra 40 skrz v 0 0", "díra 10 skrz v 45 0", "pole kruhové 4 osa Z v 0 0 0", "materiál ČSN 11 523", "výkres z modelu A3"];
const T05 = 'zadání "Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny. Výchozí stav: příruba T01 (talíř Ø120 × 12, náboj Ø60, výška 32, 4× Ø10 skrz na Ø90). Změnit model i výkres; výkres musí odpovídat nové revizi (tolerance H7 na Ø42)."';
const DESKA = 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"';
const KOTOUC = 'zadání "Kotouč Ø140 × 20, středový otvor Ø50 skrz, 6 děr Ø10 skrz na roztečné kružnici Ø100."';
const job = (n: string) => `zakázka začít model "${n}"`;

describe("A21 kolo 6 (a21c): změna slovy, více zadání, odvozené polohy – bez oslabení vyvracejících případů", async () => {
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
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), h);
    const t = formatConsole(r);
    return { r, t, p: last(t), state: stateOf(t) };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  type X = Awaited<ReturnType<typeof run>>;
  const hotovo = (x: X) => {
    expect(x.state, x.p).toBe("HOTOVO");
    expect(x.p).not.toMatch(/NESHODA [1-9]|doplněno agentem [1-9]/);
    expect(codes(x.r)).not.toContain("handover.brief-mismatch");
  };
  const neshoda = (x: X, re: RegExp) => {
    expect(x.state, x.p).toBe("BLOKOVÁNO");
    expect(x.p).toMatch(/Rozměry proti zadání: NESHODA [1-9]/);
    expect(x.p).toMatch(re);
    expect(codes(x.r)).toContain("handover.brief-mismatch");
  };
  const potvrzeni = (x: X, re: RegExp) => {
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    expect(x.p).toMatch(re);
    expect(codes(x.r)).not.toContain("handover.ready");
  };
  const idOf = async (lines: string[], re: RegExp) => {
    const a = await run([...lines, "výkres stav"]);
    const id = re.exec(a.t)?.[1];
    expect(id, a.t.slice(-3000)).toBeTruthy();
    return id!;
  };

  /* ───────── pozitivní ───────── */

  it("T01 s plným zadáním → HOTOVO (beze změny chování)", async () => {
    hotovo(await run([job("Priruba"), T01, ...T01M, "předat"]));
  }, 300_000);

  // kolo 11 (a21h, záměrná změna): T05 jako DRUHÉ zadání = přepis zadání → K POTVRZENÍ „změnu zadání potvrdí zákazník“
  // (NESHODA 0, ZMĚNA 1); T05 v JEDNOM zadání zůstává HOTOVO (a21h-kernel T05, a21g T05)
  it("T05: změna slovy „z Ø40 na Ø42“ ve druhém zadání + upravit + kóta a6 změna → K POTVRZENÍ (přepis zadání), ZMĚNA 1 (dřív NESHODA Ø40 a „Ø10: model 4×, zadání 8×“)", async () => {
    const base = [job("Priruba"), T01, ...T01M, "předat", T05, 'upravit "Díra 1" diameter=42', "výkres přepočítat"];
    const id = await idOf(base, /\b(a\d+) Ø42 skrz \(/);
    const x = await run([...base, `výkres tolerance ${id} H7`, `kóta ${id} změna "Ø40→Ø42 H7, pokyn zákazníka"`, "předat"]);
    // první „předat“ (před změnou) je HOTOVO – stav a body se čtou z posledního protokolu
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    expect(x.p).toMatch(/změnu zadání potvrdí zákazník/);
    expect(x.p).not.toMatch(/NESHODA [1-9]/);
    expect(x.p).toMatch(/ZMĚNA 1/);
    expect(x.p).not.toMatch(/model 4×, zadání 8×/);
  }, 300_000);

  it("jen `kóta aN změna 40→42` (zadání T01 beze změny slovy) → HOTOVO, ZMĚNA 1", async () => {
    const base = [job("Priruba"), T01, ...T01M.map((l) => (l === "díra 40 skrz v 0 0" ? "díra 42 skrz v 0 0" : l))];
    const id = await idOf(base, /\b(a\d+) Ø42 skrz \(/);
    const x = await run([...base, `kóta ${id} změna "40→42, pokyn zákazníka"`, "předat"]);
    hotovo(x);
    expect(x.p).toMatch(/ZMĚNA 1/);
    // bez zapsané změny je Ø42 dál NESHODA
    neshoda(await run([...base, "předat"]), /díra Ø40 ze zadání/);
  }, 300_000);

  // kolo 11 (a21h, záměrná změna): dvě zadání = K POTVRZENÍ (změnu zadání potvrdí zákazník), táž změna v jednom zadání HOTOVO
  it("změna slovy cs / šipka / en / de / „(změna na Ø42)“ – dvě zadání → K POTVRZENÍ, jedno zadání → HOTOVO; model se starým Ø40 → NESHODA", async () => {
    const model = (d: number) => ["válec 120 12", `díra ${d} skrz v 0 0`, "výkres z modelu", "předat"];
    const B = 'zadání "Příruba Ø120 × 12, středový otvor Ø40 skrz."';
    for (const c of ["Změna: středový otvor zvětšit z Ø40 na Ø42.", "Středový otvor Ø40 → Ø42.", "Středový otvor: místo 40 bude 42.", "Change: enlarge the centre bore from Ø40 to Ø42.", "Änderung: Mittelbohrung von Ø40 auf Ø42 vergrößern."]) {
      const two = await run([job("Priruba"), B, `zadání "${c}"`, ...model(42)]);
      potvrzeni(two, /změnu zadání potvrdí zákazník/);
      expect(two.p).not.toMatch(/NESHODA [1-9]/);
      hotovo(await run([job("Priruba"), `zadání "Příruba Ø120 × 12, středový otvor Ø40 skrz. ${c}"`, ...model(42)]));
    }
    hotovo(await run([job("Priruba"), 'zadání "Příruba Ø120 × 12, středový otvor Ø40 (změna na Ø42) skrz."', ...model(42)]));
    neshoda(await run([job("Priruba"), B, 'zadání "Změna: středový otvor zvětšit z Ø40 na Ø42."', ...model(40)]), /díra Ø42 ze zadání/);
    neshoda(await run([job("Priruba"), 'zadání "Příruba Ø120 × 12, středový otvor Ø40 (změna na Ø42) skrz."', ...model(40)]), /díra Ø42 ze zadání/);
  }, 300_000);

  it("souměrně ke středu (rozteč 80 × 40; rozteč 60 ve směru X), uprostřed → HOTOVO; jiná rozteč → NESHODA", async () => {
    const T02 = 'zadání "Deska 100 × 60 × 10, 4× Ø8 skrz, rozteč 80 × 40 souměrně ke středu desky"';
    hotovo(await run([job("Deska"), T02, "kvádr 100 60 10", "díra 8 skrz v 10 10", "pole 2 rozteč 80 směr X 2 rozteč 40 směr Y", "výkres z modelu", "předat"]));
    neshoda(await run([job("Deska"), T02, "kvádr 100 60 10", "díra 8 skrz v 15 10", "pole 2 rozteč 70 směr X 2 rozteč 40 směr Y", "výkres z modelu", "předat"]), /poloha díry Ø8/);
    const SYM = 'zadání "Deska 100 × 60 × 10, dvě díry Ø8 skrz souměrně ke středu desky s roztečí 60 ve směru X."';
    hotovo(await run([job("Deska"), SYM, "kvádr 100 60 10", "díra 8 skrz v 20 30", "díra 8 skrz v 80 30", "výkres z modelu", "předat"]));
    neshoda(await run([job("Deska"), SYM, "kvádr 100 60 10", "díra 8 skrz v 25 30", "díra 8 skrz v 85 30", "výkres z modelu", "předat"]), /poloha díry Ø8/);
    hotovo(await run([job("Deska"), 'zadání "Deska 100 × 60 × 10, díra Ø12 skrz uprostřed desky"', "kvádr 100 60 10", "díra 12 skrz v 50 30", "výkres z modelu", "předat"]));
  }, 300_000);

  it("rovnoměrně na roztečné kružnici od 30° → HOTOVO; natočení 15° dál K POTVRZENÍ", async () => {
    hotovo(await run([job("Kotouc"), KOTOUC, "válec 140 20", "díra 50 skrz v 0 0", "díra 10 skrz v 25 43,30127", "pole kruhové 6 osa Z v 0 0 0", "výkres z modelu", "předat"]));
    potvrzeni(await run([job("Kotouc"), KOTOUC, "válec 140 20", "díra 50 skrz v 0 0", "díra 10 skrz v 48,29629 12,94095", "pole kruhové 6 osa Z v 0 0 0", "výkres z modelu", "předat"]), /úhlová poloha děr Ø10 \(15°\) – zadání ji neuvádí/);
  }, 300_000);

  it("drážka s přesahem profilu nad čelo (pomocné souřadnice skici) → bez „doplněno“ 3,5 / 70,5; jiná šířka → doplněno", async () => {
    const Z = 'zadání "Náboj Ø100 × 70 (spodní plocha v Z = 0). Na čele drážka, profil trojúhelník šířky 6 a hloubky 3, přes celý průměr."';
    const ok = await run([job("Naboj"), Z, "válec 100 70", "skica YZ: čára -3,5 70,5 3,5 70,5 0 67 uzavřít", "vysunout 120 odebrat symetricky", "výkres z modelu", "předat"]);
    // (stav listu: kóta drážky 3×45° chybí R8 – mimo A21; zde se ověřuje jen verdikt A21)
    expect(ok.p, ok.p).toMatch(/Rozměry proti zadání: doplněno agentem 0/);
    expect(ok.p).not.toMatch(/NESHODA [1-9]|model: (3,5|70,5)\b/);
    const bad = await run([job("Naboj"), Z, "válec 100 70", "skica YZ: čára -4 70,5 4 70,5 0 67 uzavřít", "vysunout 120 odebrat symetricky", "výkres z modelu", "předat"]);
    expect(bad.p).toMatch(/K POTVRZENÍ \(A21\): doplněno agentem \(není v zadání\):[^\n]*3,4286 \(model\)/);
    expect(bad.state).not.toBe("HOTOVO");
  }, 300_000);

  /* ───────── vyvracející případy ověření kola 5 (17 odchylek c01–c17 + kotouč c20–c22) – nesmí se oslabit ───────── */

  const deska = (...m: string[]) => [job("Deska"), DESKA, "kvádr 80 50 10", ...m, "výkres z modelu", "předat"];
  const VER5: [string, string[], "BLOKOVÁNO" | "K POTVRZENÍ", RegExp][] = [
    ["c01 tloušťka 12", [job("Deska"), DESKA, "kvádr 80 50 12", "díra 8 skrz v 20 20", "výkres z modelu", "předat"], "BLOKOVÁNO", /10 ≠ 12/],
    ["c02 tloušťka 11", [job("Deska"), DESKA, "kvádr 80 50 11", "díra 8 skrz v 20 20", "výkres z modelu", "předat"], "BLOKOVÁNO", /10 ≠ 11/],
    ["c03 šířka 60", [job("Deska"), DESKA, "kvádr 80 60 10", "díra 8 skrz v 20 20", "výkres z modelu", "předat"], "BLOKOVÁNO", /50 ≠ 60/],
    ["c04 délka 72", [job("Deska"), DESKA, "kvádr 72 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "předat"], "BLOKOVÁNO", /80 ≠ 72/],
    ["c05 díra Ø5 navíc", deska("díra 8 skrz v 20 20", "díra 5 skrz v 60 30"), "K POTVRZENÍ", /díra Ø5 v 60; 30 – zadání ji nezná/],
    ["c06 díra v 30; 20", deska("díra 8 skrz v 30 20"), "BLOKOVÁNO", /poloha díry Ø8: model 30; 20, zadání 20; 20/],
    ["c07 díra v 20; 30", deska("díra 8 skrz v 20 30"), "BLOKOVÁNO", /poloha díry Ø8: model 20; 30/],
    ["c08 Ø10", deska("díra 10 skrz v 20 20"), "BLOKOVÁNO", /díra Ø8 ze zadání/],
    ["c09 Ø12", deska("díra 12 skrz v 20 20"), "BLOKOVÁNO", /díra Ø8 ze zadání/],
    ["c10 díra v 60; 30", deska("díra 8 skrz v 60 30"), "BLOKOVÁNO", /poloha díry Ø8: model 60; 30/],
    ["c11 slepá 5", deska("díra 8 hloubka 5 v 20 20"), "BLOKOVÁNO", /díra Ø8 je slepá \(hloubka 5\), zadání: skrz/],
    ["c12 zaoblení R2", deska("díra 8 skrz v 20 20", "zaoblit 2 hrany svislé"), "K POTVRZENÍ", /\(zaoblení\) – zadání ho nezná/],
    ["c13 druhá Ø8", deska("díra 8 skrz v 20 20", "díra 8 skrz v 60 30"), "K POTVRZENÍ", /díra Ø8 v 60; 30 – zadání ji nezná \(díra navíc\)/],
    ["c14 kapsa", deska("díra 8 skrz v 20 20", "skica XY: obdélník 20 10 roh 50 20", "vysunout 3 odebrat"), "K POTVRZENÍ", /\(kapsa \/ drážka \/ výřez\) – zadání ho nezná/],
    ["c15 Ø4 po dokótování", [job("Deska"), DESKA, "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "díra 4 skrz v 70 40", "výkres z modelu", "předat"], "BLOKOVÁNO", /díra Ø4 v 70; 40 – zadání ji nezná/],
    ["c16 pole 2×", deska("díra 8 skrz v 20 20", "pole 2 rozteč 40 směr X"), "K POTVRZENÍ", /díra Ø8 v 60; 20 – zadání ji nezná \(díra navíc\)/],
    ["c17 sražení", deska("díra 8 skrz v 20 20", "srazit 1 hrany horní"), "K POTVRZENÍ", /\(sražení\) – zadání ho nezná/],
    ["c20 roztečná 110", [job("Kotouc"), KOTOUC, "válec 140 20", "díra 50 skrz v 0 0", "díra 10 skrz v 55 0", "pole kruhové 6 osa Z v 0 0 0", "výkres z modelu", "předat"], "BLOKOVÁNO", /díry Ø10 na r 55 \(Ø110\), zadání r 50/],
    ["c21 8 děr místo 6", [job("Kotouc"), KOTOUC, "válec 140 20", "díra 50 skrz v 0 0", "díra 10 skrz v 50 0", "pole kruhové 8 osa Z v 0 0 0", "výkres z modelu", "předat"], "K POTVRZENÍ", /díry Ø10: model 8×, zadání 6× – 2× navíc/],
    ["c22 výška 30, otvor Ø40", [job("Kotouc"), KOTOUC, "válec 140 30", "díra 40 skrz v 0 0", "díra 10 skrz v 50 0", "pole kruhové 6 osa Z v 0 0 0", "výkres z modelu", "předat"], "BLOKOVÁNO", /Ø140 × 20: zadání Ø140 × 20, model Ø140 × 30[\s\S]*díra Ø50 ze zadání/],
  ];
  for (const [name, lines, want, re] of VER5) {
    it(`ver5 ${name} → ${want} (ne HOTOVO)`, async () => {
      const x = await run(lines);
      expect(x.state, x.p).toBe(want);
      expect(x.p).toMatch(re);
      expect(codes(x.r)).not.toContain("handover.ready");
      // c15 je BLOKOVÁNO za starou vazbu listu (díra po dokótování), A21 ji hlásí jako doplněno – ostatní BLOKOVÁNO = NESHODA A21
      if (want === "BLOKOVÁNO" && !name.startsWith("c15")) expect(codes(x.r)).toContain("handover.brief-mismatch");
    }, 300_000);
  }
});
