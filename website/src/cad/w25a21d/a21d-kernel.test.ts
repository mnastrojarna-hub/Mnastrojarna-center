/**
 * Vlna 25 kolo 7 (A21, stopa a21d): engine + skutečné jádro, celou cestou textu (`zakázka začít` → `zadání` → model →
 * výkres → `předat`). Syntetické díly s neutrálními názvy, žádná data zákazníka, žádná síť.
 *
 *  - N3: T05 se změnou ve STEJNÉM zadání jako původní rozměr (přesně tvar cizího agenta kola 6) = HOTOVO; totéž se dvěma
 *    zadáními = HOTOVO; minimální příruba „otvor Ø20 skrz … Změna: z Ø20 na Ø22“ = HOTOVO, model se starým Ø20 = NESHODA,
 *  - N2: zadání v cm / in – model stejných čísel v mm NESHODA, správný model HOTOVO,
 *  - P2: závit (M8 / M10, hloubka, hladká díra) a polohy ve výčtu: správný model HOTOVO, odchylka NESHODA,
 *  - bod 4: „místo 40 bude 42“ – nejednoznačné K POTVRZENÍ (ne BLOKOVÁNO), se slovem / jednoznačné HOTOVO,
 *  - regrese: všech 29 případů ověření kola 6 (d01–d22, k01–k07) – žádná odchylka HOTOVO, správné modely HOTOVO.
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
const job = (n: string) => `zakázka začít model "${n}"`;

// T01 / T05 zkušebních úloh (neutrální příruba)
const T01M = ["válec 120 12", "válec 60 20 v 0 0 12", "díra 40 skrz v 0 0 32", "díra 10 skrz v 45 0 12", "pole kruhové 4", "materiál ČSN 11 523", "výkres A3 na šířku pohledy přední,horní,iso", "kótovat", "výkres dokótovat", "výkres nepředepsané ISO 2768-mK"];
const T01 = 'zadání "Příruba: talíř Ø120 × 12 (spodní plocha Z = 0), náboj Ø60 nad talířem, celková výška 32, středový otvor Ø40 skrz, 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90, materiál ocel 11 523, obecné tolerance ISO 2768-mK, výkres A3 kótovaný PDF"';
const T05ONE = 'zadání "Výchozí stav: příruba podle T01 – talíř Ø120 × 12, náboj Ø60, celková výška 32, středový otvor Ø40 skrz, 4× Ø10 skrz na roztečné kružnici Ø90, ocel 11 523, ISO 2768-mK, výkres A3. Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny."';
const T05CHG = ['upravit "Díra 1" diameter=42', "výkres přepočítat", "výkres tolerance Ø42 H7", "výkres dokótovat"];

describe("A21 kolo 7 (a21d): změna v jednom zadání, jednotky, závity, polohy, změna bez Ø", async () => {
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
    expect(codes(x.r)).not.toContain("handover.brief-mismatch");
  };

  it("N3: T05 jako JEDNO zadání (tvar cizího agenta kola 6) → HOTOVO; model postavený rovnou s Ø42 → HOTOVO; se starým Ø40 → NESHODA", async () => {
    const x = await run([job("Priruba"), T05ONE, ...T01M, "výkres vydat A", ...T05CHG, "výkres revize B \"Ø40 → Ø42 H7\"", "výkres vydat B \"Ø40 → Ø42 H7\"", "kóta a6 změna \"Ø40 → Ø42 H7, pokyn zákazníka\"", "předat"]);
    hotovo(x);
    expect(x.p).not.toMatch(/model 1×, zadání 2×/);
    hotovo(await run([job("Priruba"), T05ONE, ...T01M.map((l) => l.replace("díra 40", "díra 42")), "výkres tolerance Ø42 H7", "předat"]));
    neshoda(await run([job("Priruba"), T05ONE, ...T01M, "předat"]), /díra Ø42 ze zadání/);
  }, 300_000);

  // kolo 11 (a21h, záměrná změna): druhé zadání, které mění hodnoty prvního, = K POTVRZENÍ „změnu zadání potvrdí zákazník“
  // (NESHODA 0 – model odpovídá platnému zadání); pokyn změny v JEDNOM zadání zůstává HOTOVO (T05 v a21g / a21h)
  it("N3: T05 jako DVĚ zadání (T01 + pokyn) → K POTVRZENÍ (přepis zadání, kolo 11); T01 → HOTOVO", async () => {
    hotovo(await run([job("Priruba"), T01, ...T01M, "předat"]));
    const T05 = 'zadání "Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny. Změnit model i výkres; výkres musí odpovídat nové revizi (tolerance H7 na Ø42)."';
    potvrzeni(await run([job("Priruba"), T01, ...T01M, "předat", T05, ...T05CHG, "předat"]), /změnu zadání potvrdí zákazník/);
  }, 300_000);

  it("N3: minimální příruba – změna ve stejném zadání: model Ø22 HOTOVO, model Ø20 NESHODA, 3 díry Ø22? NESHODA počtu ne – jen jedna díra", async () => {
    const Z = 'zadání "Příruba Ø60 × 12, otvor Ø20 skrz, 6 děr Ø6 skrz rovnoměrně na roztečné kružnici Ø44. Změna: otvor zvětšit z Ø20 na Ø22."';
    const m = (d: number) => [job("Priruba"), Z, "válec 60 12", `díra ${d} skrz v 0 0 12`, "díra 6 skrz v 22 0 12", "pole kruhové 6", "výkres z modelu", "předat"];
    hotovo(await run(m(22)));
    neshoda(await run(m(20)), /díra Ø22 ze zadání/);
    // druhá díra Ø22 navíc (zadání má jednu) – ne HOTOVO
    const two = await run([...m(22).slice(0, -2), "díra 22 skrz v 0 0 12", "výkres z modelu", "předat"]);
    expect(two.state).not.toBe("HOTOVO");
  }, 300_000);

  it("N2: zadání v cm / in – model stejných čísel v mm NESHODA, správný model HOTOVO, převod vypsán", async () => {
    const CM = 'zadání "Deska 8 × 5 × 1 cm, díra Ø0,8 cm skrz v 2; 2 cm"';
    neshoda(await run([job("Deska"), CM, "kvádr 8 5 1", "díra 0,8 skrz v 2 2", "výkres z modelu", "předat"]), /rozměry tělesa: zadání 80 × 50 × 10/);
    const ok = await run([job("Deska"), CM, "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "předat"]);
    hotovo(ok);
    expect(ok.p).toMatch(/jednotky převedeny na mm – cm → mm \(× 10\)/);
    expect(ok.t).toMatch(/jednotky zadání převedeny na mm/);
    const IN = 'zadání "Deska 4 × 2 × 0,5 in"';
    neshoda(await run([job("Deska"), IN, "kvádr 4 2 0,5", "výkres z modelu", "předat"]), /101[.,]6/);
    hotovo(await run([job("Deska"), IN, "kvádr 101,6 50,8 12,7", "výkres z modelu", "předat"]));
    hotovo(await run([job("Deska"), 'zadání "Deska 4 × 2 × 0,5 palce"', "kvádr 101,6 50,8 12,7", "výkres z modelu", "předat"]));
  }, 300_000);

  it("P2: závit M8 / M10×1,25 a hloubky – správný model HOTOVO, M10 / hloubka 6 / hladká díra NESHODA", async () => {
    const E = 'zadání "Deska 80 × 50 × 10, závit M8 hloubka 10 v 40; 25"';
    const m = (d: string) => [job("Deska"), E, "kvádr 80 50 10", d, "výkres z modelu", "předat"];
    hotovo(await run(m("díra závit M8 hloubka 10 v 40 25")));
    neshoda(await run(m("díra závit M10 hloubka 10 v 40 25")), /závit M8 ze zadání: model má M10/);
    neshoda(await run(m("díra závit M8 hloubka 6 v 40 25")), /hloubka závitu M8: model 6, zadání 10/);
    neshoda(await run(m("díra 8 hloubka 10 dno ploché v 40 25")), /závit M8 ze zadání v modelu není/);
    const F = 'zadání "Deska 80 × 50 × 20, závit M10×1,25 hloubka závitu 12, hloubka díry 16 v 40; 25"';
    const f = (d: string) => [job("Deska"), F, "kvádr 80 50 20", d, "výkres z modelu", "předat"];
    hotovo(await run(f("díra závit M10x1,25 hloubka 16 hloubka-závitu 12 v 40 25")));
    neshoda(await run(f("díra závit M10 hloubka 16 hloubka-závitu 12 v 40 25")), /model má M10/);
  }, 300_000);

  it("P2: polohy ve výčtu „(20; 30), (60; 30)“ a „osy děr … (10; 10, 110; 10, …)“ – správný model HOTOVO, posun NESHODA", async () => {
    const L = 'zadání "Deska 100 × 60 × 10, 2 díry Ø8 skrz v (20; 30), (60; 30)"';
    hotovo(await run([job("Deska"), L, "kvádr 100 60 10", "díra 8 skrz v 20 30", "díra 8 skrz v 60 30", "výkres z modelu", "předat"]));
    neshoda(await run([job("Deska"), L, "kvádr 100 60 10", "díra 8 skrz v 20 30", "díra 8 skrz v 62 30", "výkres z modelu", "předat"]), /poloha díry Ø8: model 62; 30, zadání 60; 30/);
  }, 300_000);

  it("bod 4: „místo 40 bude 42“ – nejednoznačné K POTVRZENÍ (ne BLOKOVÁNO); se slovem šířka HOTOVO; jednoznačné (jen poloha) HOTOVO", async () => {
    const A = 'zadání "Deska 100 × 40 × 10, díra Ø8 skrz v 40; 20. Změna: místo 40 bude 42."';
    potvrzeni(await run([job("Deska"), A, "kvádr 100 42 10", "díra 8 skrz v 40 20", "výkres z modelu", "předat"]), /změna 40 → 42 neuvádí, kterého rozměru se týká/);
    potvrzeni(await run([job("Deska"), A, "kvádr 100 40 10", "díra 8 skrz v 42 20", "výkres z modelu", "předat"]), /změna 40 → 42 neuvádí/);
    neshoda(await run([job("Deska"), A, "kvádr 100 40 10", "díra 8 skrz v 40 20", "výkres z modelu", "předat"]), /NESHODA/);
    const W = 'zadání "Deska 100 × 40 × 10, díra Ø8 skrz v 40; 20. Šířka: místo 40 bude 42."';
    hotovo(await run([job("Deska"), W, "kvádr 100 42 10", "díra 8 skrz v 40 20", "výkres z modelu", "předat"]));
    neshoda(await run([job("Deska"), W, "kvádr 100 40 10", "díra 8 skrz v 42 20", "výkres z modelu", "předat"]), /NESHODA/);
    const P = 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 40; 20. Místo 40 bude 42."';
    hotovo(await run([job("Deska"), P, "kvádr 80 50 10", "díra 8 skrz v 42 20", "výkres z modelu", "předat"]));
  }, 300_000);

  /* ───────── všech 29 případů ověření kola 6 (a21/d01–d22, k01–k07) ───────── */
  const C = 'zadání "Deska 120 × 80 × 15, 4 díry Ø9 skrz v rozích, osy děr 10 mm od hran (10; 10, 110; 10, 10; 70, 110; 70)"';
  const E = 'zadání "Deska 80 × 50 × 10, závit M8 hloubka 10 v 40; 25"';
  const F = 'zadání "Deska 60 × 60 × 8, díra Ø10 skrz uprostřed (30; 30)"';
  const V = 'zadání "Kotouč Ø80 × 20, středová díra Ø16 skrz"';
  const U = 'zadání "Deska 8 × 5 × 1 cm, díra Ø0,8 cm skrz v 2; 2 cm"';
  const Z = ['zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"', 'zadání "Změna: díru zvětšit z Ø8 na Ø10."'];
  const D = 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"';
  const EN = 'zadání "Plate 80 x 50 x 12 mm, through hole dia 8 at 20; 20"';
  const c4 = (z = "15") => [`kvádr 120 80 ${z}`, "díra 9 skrz v 10 10", "díra 9 skrz v 110 10", "díra 9 skrz v 10 70"];
  const VER6: [string, string[], "HOTOVO" | "BLOKOVÁNO" | "K POTVRZENÍ", RegExp?][] = [
    ["d01 3 díry", [C, ...c4()], "BLOKOVÁNO", /díry Ø9: model 3×, zadání 4×/],
    ["d02 Ø8,5", [C, "kvádr 120 80 15", "díra 8,5 skrz v 10 10", "díra 8,5 skrz v 110 10", "díra 8,5 skrz v 10 70", "díra 8,5 skrz v 110 70"], "BLOKOVÁNO", /díra Ø9 ze zadání/],
    ["d03 posun o 2", [C, ...c4(), "díra 9 skrz v 108 68"], "BLOKOVÁNO", /poloha díry Ø9: model 108; 68, zadání 110; 70/],
    ["d04 tloušťka 15,5", [C, ...c4("15,5"), "díra 9 skrz v 110 70"], "BLOKOVÁNO", /15 ≠ 15,5/],
    ["d05 díra navíc", [C, ...c4(), "díra 9 skrz v 110 70", "díra 9 skrz v 60 40"], "K POTVRZENÍ", /díra Ø9 v 60; 40 – zadání ji nezná/],
    ["d06 M10", [E, "kvádr 80 50 10", "díra závit M10 hloubka 10 v 40 25"], "BLOKOVÁNO", /závit M8 ze zadání: model má M10/],
    ["d07 hloubka 6", [E, "kvádr 80 50 10", "díra závit M8 hloubka 6 v 40 25"], "BLOKOVÁNO", /hloubka závitu M8: model 6, zadání 10/],
    ["d08 hladká", [E, "kvádr 80 50 10", "díra 8 hloubka 10 dno ploché v 40 25"], "BLOKOVÁNO", /díra bez závitu/],
    ["d09 mimo střed", [F, "kvádr 60 60 8", "díra 10 skrz v 30 35"], "BLOKOVÁNO", /poloha díry Ø10/],
    ["d10 Ø10,5", [F, "kvádr 60 60 8", "díra 10,5 skrz v 30 30"], "BLOKOVÁNO", /díra Ø10 ze zadání/],
    ["d11 Ø84", [V, "válec 84 20", "díra 16 skrz v 0 0 20"], "BLOKOVÁNO", /Ø80 × 20: zadání Ø80, model Ø84 × 20/],
    ["d12 výška 24", [V, "válec 80 24", "díra 16 skrz v 0 0 24"], "BLOKOVÁNO", /model Ø80 × 24/],
    ["d13 slepá", [V, "válec 80 20", "díra 16 hloubka 12 dno ploché v 0 0 20"], "BLOKOVÁNO", /je slepá/],
    ["d14 cm × mm", [U, "kvádr 8 5 1", "díra 0,8 skrz v 2 2"], "BLOKOVÁNO", /zadání 80 × 50 × 10/],
    ["d15 změna neprovedena", [...Z, "kvádr 80 50 10", "díra 8 skrz v 20 20"], "BLOKOVÁNO", /díra Ø10 ze zadání/],
    ["d16 Ø12", [...Z, "kvádr 80 50 10", "díra 12 skrz v 20 20"], "BLOKOVÁNO", /díra Ø10 ze zadání/],
    ["d17 posunutá", [...Z, "kvádr 80 50 10", "díra 10 skrz v 25 20"], "BLOKOVÁNO", /poloha díry Ø10/],
    ["d18 díra navíc", [D, "kvádr 80 50 10", "díra 8 skrz v 20 20", "díra 8 skrz v 60 30"], "K POTVRZENÍ", /díra navíc/],
    ["d19 zahloubení navíc", [F, "kvádr 60 60 8", "díra 10 skrz v 30 30", "díra 20 hloubka 2 dno ploché v 30 30"], "K POTVRZENÍ", /díra Ø20/],
    ["d20 EN tloušťka", [EN, "kvádr 80 50 10", "díra 8 skrz v 20 20"], "BLOKOVÁNO", /12 ≠ 10/],
    ["d21 DE Ø6", ['zadání "Platte 80 × 50 × 10, Bohrung Ø8 durchgehend bei 20; 20"', "kvádr 80 50 10", "díra 6 skrz v 20 20"], "BLOKOVÁNO", /díra Ø8 ze zadání/],
    ["d22 in × mm", ['zadání "Deska 4 × 2 × 0,5 in"', "kvádr 4 2 0,5"], "BLOKOVÁNO", /101[.,]6/],
    ["k01", [C, ...c4(), "díra 9 skrz v 110 70"], "HOTOVO"],
    ["k02", [E, "kvádr 80 50 10", "díra závit M8 hloubka 10 v 40 25"], "HOTOVO"],
    ["k03", [F, "kvádr 60 60 8", "díra 10 skrz v 30 30"], "HOTOVO"],
    ["k04", [V, "válec 80 20", "díra 16 skrz v 0 0 20"], "HOTOVO"],
    ["k05", [U, "kvádr 80 50 10", "díra 8 skrz v 20 20"], "HOTOVO"],
    // kolo 11 (a21h, záměrná změna): změna ve druhém zadání = K POTVRZENÍ (změnu zadání potvrdí zákazník)
    ["k06", [...Z, "kvádr 80 50 10", "díra 10 skrz v 20 20"], "K POTVRZENÍ", /změnu zadání potvrdí zákazník/],
    ["k07 EN dia", [EN, "kvádr 80 50 12", "díra 8 skrz v 20 20"], "HOTOVO"],
  ];
  for (const [name, lines, want, re] of VER6) {
    it(`ver6 ${name} → ${want}`, async () => {
      const x = await run([job("Deska"), ...lines, "výkres z modelu", "předat"]);
      if (want === "HOTOVO") return hotovo(x);
      expect(x.state, x.p).toBe(want);
      expect(x.p).toMatch(re!);
      expect(codes(x.r)).not.toContain("handover.ready");
      if (want === "BLOKOVÁNO") expect(codes(x.r)).toContain("handover.brief-mismatch");
    }, 300_000);
  }
});
