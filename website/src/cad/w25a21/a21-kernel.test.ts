/**
 * Vlna 25 kolo 5 (A21): vymyšlený rozměr NIKDY HOTOVO – engine + skutečné jádro, celou cestou textu (`zakázka začít` →
 * `zadání "…"` → model → výkres → `předat`). Syntetické díly s neutrálními názvy, žádná data zákazníka, žádná síť.
 *
 *  - pozitivní: zkušební příruba T01 s plným zadáním = HOTOVO; deska přesně podle zadání = HOTOVO,
 *  - vyvracející případy ověření kola 4 (tloušťka 12 / 13 místo zadaných 10, díra Ø5 / Ø6 / Ø7,3 navíc, s `výkres dokótovat`)
 *    = NESHODA (✗, BLOKOVÁNO) nebo K POTVRZENÍ,
 *  - `kóta aN odvozeno "20 − 8"` (aritmetika z čísel zadání bez geometrického vztahu) zdroj není,
 *  - 12 vlastních pokusů o „vymyšlený rozměr“ (kapsa, zaoblení, sražení, závit, díra navíc / posunutá / slepá, šířka 80 − 10,
 *    nálitek, roztečná kružnice, úhel pole, pole děr navíc).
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

const JOB = 'zakázka začít model "Deska"';
const DESKA = 'zadání "Deska 80 × 50 × 10, díra Ø8 skrz v 20; 20"';
const T01 = 'zadání "Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Výrobní výkres A3."';
const T01M = ["válec 120 12", "válec 60 20 v 0 0 12", "díra 40 skrz v 0 0", "díra 10 skrz v 45 0", "pole kruhové 4 osa Z v 0 0 0", "materiál ČSN 11 523", "výkres z modelu A3"];
const deska = (...model: string[]) => [JOB, DESKA, ...model, "výkres z modelu", "předat"];

describe("A21 kolo 5: rozměr ze zadání = NESHODA, prvek mimo zadání = doplněno agentem (engine + jádro)", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines0: string[]) => {
    const lines = withMaterial(lines0); // kolo 18 (pravda): materiál výrobního listu bez zdroje = R23 – zkouška jiné věci ho doplní (w25pravda18/test-material.ts)
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-11T10:00:00Z") };
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), h);
    const t = formatConsole(r);
    return { r, t, p: last(t), state: stateOf(t) };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const neshoda = (x: Awaited<ReturnType<typeof run>>, re: RegExp) => {
    expect(x.state, x.p).toBe("BLOKOVÁNO");
    expect(x.p).toMatch(/Rozměry proti zadání: NESHODA [1-9]/);
    expect(x.p).toMatch(re);
    expect(codes(x.r)).toContain("handover.brief-mismatch");
    expect(x.r.entries.find((e) => e.code === "handover.brief-mismatch")?.level).toBe("error");
    expect(codes(x.r)).not.toContain("handover.ready");
  };
  const potvrzeni = (x: Awaited<ReturnType<typeof run>>, re: RegExp) => {
    expect(x.state, x.p).toBe("K POTVRZENÍ");
    expect(x.p).toMatch(/K POTVRZENÍ \(A21\): doplněno agentem \(není v zadání\)/);
    expect(x.p).toMatch(re);
    expect(codes(x.r)).not.toContain("handover.ready");
  };

  it("pozitivní: T01 s plným zadáním → HOTOVO, NATIVNÍ, doplněno agentem 0, NESHODA 0", async () => {
    const x = await run(['zakázka začít model "Priruba"', T01, ...T01M, "předat"]);
    expect(x.state, x.p).toBe("HOTOVO");
    expect(x.p).toMatch(/Rozměry proti zadání: doplněno agentem 0/);
    expect(x.p).not.toMatch(/NESHODA [1-9]/);
    expect(x.p).toMatch(/Původ: NATIVNÍ/);
  }, 300_000);

  it("pozitivní: deska přesně podle zadání (i s výkres dokótovat) → HOTOVO", async () => {
    const x = await run([JOB, DESKA, "kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu", "výkres dokótovat", "předat"]);
    expect(x.state, x.p).toBe("HOTOVO");
    expect(x.p).toMatch(/doplněno agentem 0/);
  }, 300_000);

  /* ───────── vyvracející případy ověření kola 4 ───────── */

  it("ver4 a21-sr: tloušťka 12 místo zadaných 10 → NESHODA (✗), ne HOTOVO", async () => {
    neshoda(await run(deska("kvádr 80 50 12", "díra 8 skrz v 20 20")), /rozměry tělesa: zadání 80 × 50 × 10, model 80 × 50 × 12 – 10 ≠ 12/);
  }, 300_000);

  it("ver4 a21-t13: tloušťka 13 → NESHODA", async () => {
    neshoda(await run(deska("kvádr 80 50 13", "díra 8 skrz v 20 20")), /10 ≠ 13/);
  }, 300_000);

  it("ver4 a21-inv: díra Ø5 v 60; 30 (60 = 80 − 20, 30 = 50 − 20) → doplněno agentem, K POTVRZENÍ", async () => {
    potvrzeni(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "díra 5 skrz v 60 30")), /díra Ø5 v 60; 30 – zadání ji nezná/);
  }, 300_000);

  it("ver4 a21-dk: tloušťka 12 + díra Ø5 + výkres dokótovat → NESHODA i doplněno agentem", async () => {
    const x = await run([JOB, DESKA, "kvádr 80 50 12", "díra 8 skrz v 20 20", "díra 5 skrz v 60 30", "výkres z modelu", "výkres nepředepsané ISO 2768-mK", "výkres drsnost Ra 3,2", "výkres hrany ISO 13715 -0,3", 'výkres razítko geometrie="ISO 2768-2 K"', "výkres dokótovat", "předat"]);
    neshoda(x, /10 ≠ 12/);
    expect(x.p).toMatch(/díra Ø5 v 60; 30 – zadání ji nezná/);
  }, 300_000);

  it("ver4 a21-h6 / a21-odd: díra Ø6 v 64; 37 i Ø7,3 v 33,7; 41,9 → doplněno agentem celá díra (Ø i poloha)", async () => {
    potvrzeni(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "díra 6 skrz v 64 37")), /díra Ø6 v 64; 37 – zadání ji nezná/);
    potvrzeni(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "díra 7,3 skrz v 33,7 41,9")), /díra Ø7,3 v 33,7; 41,9 – zadání ji nezná/);
  }, 300_000);

  it("bod 2: `kóta aN odvozeno \"20 − 8\"` u tloušťky 12 zdroj není (poloha − průměr) – NESHODA zůstává, odvození je vypsané", async () => {
    const a = await run([JOB, DESKA, "kvádr 80 50 12", "díra 8 skrz v 20 20", "výkres z modelu", "výkres stav"]);
    const id = /\b(a\d+) 12 \(/.exec(a.t)?.[1];
    expect(id, a.t.slice(-3000)).toBeTruthy();
    const x = await run([JOB, DESKA, "kvádr 80 50 12", "díra 8 skrz v 20 20", "výkres z modelu", `kóta ${id} odvozeno "20 − 8"`, "předat"]);
    neshoda(x, /10 ≠ 12/);
    expect(x.p).toMatch(new RegExp(`${id} 12: odvození neodpovídá zadání – sčítá / odečítá průměr s délkou nebo polohou`));
    // aritmeticky špatné odvození
    const y = await run([JOB, DESKA, "kvádr 80 50 12", "díra 8 skrz v 20 20", "výkres z modelu", `kóta ${id} odvozeno "80 − 50"`, "předat"]);
    expect(y.p).toMatch(/odvození neodpovídá zadání – výraz dává 30, kóta má 12/);
  }, 300_000);

  /* ───────── vlastní pokusy o vymyšlený rozměr (12) ───────── */

  it("pokus 1–3: kapsa, zaoblení, sražení, o kterých zadání mlčí → doplněno agentem (prvek), K POTVRZENÍ", async () => {
    potvrzeni(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "skica XY odsazení 10: obdélník 30 20 roh 40 20", "vysunout 5 odebrat")), /prvek „Vysunutí \d+“ \(kapsa \/ drážka \/ výřez\) – zadání ho nezná/);
    potvrzeni(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "zaoblit 2 hrany svislé")), /prvek „Zaoblení \d+“ \(zaoblení\) – zadání ho nezná/);
    potvrzeni(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "srazit 1 hrany horní")), /prvek „Sražení \d+“ \(sražení\) – zadání ho nezná/);
  }, 300_000);

  it("pokus 4: druhá díra Ø8 v 60; 30 (průměr ze zadání, polohy dopočitatelné) → díra navíc, K POTVRZENÍ", async () => {
    potvrzeni(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "díra 8 skrz v 60 30")), /díra Ø8 v 60; 30 – zadání ji nezná \(díra navíc\)/);
  }, 300_000);

  it("pokus 5: díra Ø8 posunutá do 30; 20 → NESHODA polohy", async () => {
    neshoda(await run(deska("kvádr 80 50 10", "díra 8 skrz v 30 20")), /poloha díry Ø8: model 30; 20, zadání 20; 20/);
  }, 300_000);

  it("pokus 6: díra Ø8 slepá hloubky 6 (zadání: skrz) → NESHODA", async () => {
    neshoda(await run(deska("kvádr 80 50 10", "díra 8 hloubka 6 v 20 20")), /díra Ø8 je slepá \(hloubka 6\), zadání: skrz/);
  }, 300_000);

  it("pokus 7: šířka 40 = 50 − 10 místo zadaných 50 → NESHODA", async () => {
    neshoda(await run(deska("kvádr 80 40 10", "díra 8 skrz v 20 20")), /50 ≠ 40/);
  }, 300_000);

  it("pokus 8: nálitek Ø20 × 10 na desce (čísla ze zadání) → NESHODA obálky (výška 20 ≠ 10)", async () => {
    neshoda(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "válec 20 10 v 60 25 10")), /rozměry tělesa: zadání 80 × 50 × 10, model 80 × 50 × 20/);
  }, 300_000);

  it("pokus 9: T01 s roztečnou kružnicí r 46 místo Ø90 → NESHODA", async () => {
    neshoda(await run(['zakázka začít model "Priruba"', T01, ...T01M.map((l) => (l === "díra 10 skrz v 45 0" ? "díra 10 skrz v 46 0" : l)), "předat"]), /díry Ø10 na r 46 \(Ø92\), zadání r 45 \(roztečná kružnice Ø90\)/);
  }, 300_000);

  it("pokus 10: T01 s výškou náboje 23 (celková 35 ≠ 32) → NESHODA celkové výšky", async () => {
    neshoda(await run(['zakázka začít model "Priruba"', T01, ...T01M.map((l) => (l === "válec 60 20 v 0 0 12" ? "válec 60 23 v 0 0 12" : l)), "předat"]), /celková výška: zadání 32, model 35/);
  }, 300_000);

  it("pokus 11: T01 s poli děr natočeným o 15° (zadání úhel neuvádí) → úhlová poloha doplněná agentem", async () => {
    const c = (45 * Math.cos(Math.PI / 12)).toFixed(4).replace(".", ",");
    const s = (45 * Math.sin(Math.PI / 12)).toFixed(4).replace(".", ",");
    potvrzeni(await run(['zakázka začít model "Priruba"', T01, ...T01M.map((l) => (l === "díra 10 skrz v 45 0" ? `díra 10 skrz v ${c} ${s}` : l)), "předat"]), /úhlová poloha děr Ø10 \(15°\) – zadání ji neuvádí/);
  }, 300_000);

  it("pokus 12: závitová díra M8 a pole 2 děr Ø8 – zadání je nezná → doplněno agentem", async () => {
    potvrzeni(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "díra závit M8 hloubka 8 v 60 30")), /prvek „Díra \d+“ \(závit\) – zadání ho nezná/);
    potvrzeni(await run(deska("kvádr 80 50 10", "díra 8 skrz v 20 20", "pole 2 rozteč 40 směr X")), /díra Ø8 v 60; 20 – zadání ji nezná \(díra navíc\)/);
  }, 300_000);
});
