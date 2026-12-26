/**
 * Vlna 24, kolo 3b, stopa g1 – TXT-09 (protokol TEXT/GUI): analýza křivosti vracela u válce Ø16 „nejmenší poloměr ≈ 16 mm“
 * (střední křivost 1/2R), u díry Ø10 R10. Teď hlavní křivost: válec R8, koule R8, díra Ø10 = vydutí R5; střední křivost
 * zvlášť označená. Analýza běží i v CLI (dřív ✗ host.app-only), barevná mapa jen v aplikaci (ℹ ui.no-view).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { curvatureColors, vertexPrincipal } from "../analysis";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

describe("TXT-09: analýza křivosti – hlavní poloměr, vydutí zvlášť, i bez aplikace", () => {
  it("scénář protokolu: válec 16 20, koule 16, kvádr s dírou Ø10", { timeout: 300_000 }, async () => {
    const text = [
      'nový díl "Válec"', "válec 16 20", "měřit válce", "analýza křivosti", "měřit hrany kruhové", "analýza hřebenu",
      'nový díl "Koule"', "koule 16", "analýza křivosti",
      'nový díl "Deska s dírou"', "kvádr 60 40 15", "díra 10 skrz v 20 20", "analýza křivosti", "analýza křivosti zobrazit",
    ].join("\n");
    const r = finalizeReport(await runReport(new MemoryWorkspace(), text, host()), { full: true });
    const full = r.full ?? "";
    expect(full).not.toMatch(/host\.app-only/);
    expect(full).toMatch(/✓ L4 Hlavní křivost: min 0 · max 0,125 1\/mm \(nejmenší poloměr vypuklé plochy R 8 mm\) · střední křivost min 0 · max 0,0625 1\/mm/);
    // hřeben hrany a plošná analýza souhlasí (R8)
    expect(full).toMatch(/E1: křivost 0,125 až 0,125 1\/mm \(nejmenší poloměr 8 mm\)/);
    expect(full).toMatch(/✓ L9 Hlavní křivost: min 0,125 · max 0,125 1\/mm \(nejmenší poloměr vypuklé plochy R 8 mm\)/);
    expect(full).toMatch(/✓ L13 Hlavní křivost: min -0,2 · max 0 1\/mm \(nejmenší poloměr vydutí R 5 mm\) · střední křivost min -0,1 · max 0 1\/mm/);
    expect(full).not.toMatch(/R 16 mm|R 10 mm|≈ 16 mm/);
    expect(full).toMatch(/ℹ L14 ui\.no-view .*barevná mapa analýzy/);
  });

  it("síť válce z jádra: hlavní křivost 1/R, barva mapy podle hlavní (ne střední) křivosti", { timeout: 120_000 }, async () => {
    const h = host();
    const ws = new MemoryWorkspace();
    await runReport(ws, 'nový díl "Válec"\nválec 16 20', h);
    const res = await h.kernel.build(ws.present());
    const m = res.mesh!;
    const { kMax } = vertexPrincipal(m);
    expect(Math.max(...kMax)).toBeCloseTo(0.125, 4);
    const c = curvatureColors(m);
    expect(c.max).toBeCloseTo(0.125, 4);
    expect(c.meanMax).toBeCloseTo(0.0625, 3);
    // plášť válce je v plné červené (vypuklá), ne v půlce stupnice
    let red = 0;
    for (let i = 0; i < c.colors.length; i += 3) if (c.colors[i] > 0.95 && c.colors[i + 1] < 0.3) red++;
    expect(red).toBeGreaterThan(10);
  });
});
