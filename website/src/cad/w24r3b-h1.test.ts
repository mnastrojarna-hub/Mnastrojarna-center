/**
 * Vlna 24, kolo 3b (stopa h1) – protokol TEXT/GUI: akce rozšíření textem (TXT-06 surf.analysis, AKCE-gear.wizard /
 * gear.pair), soukolí cyklodisk (TXT-05 návod + varování, SOUK-cyklodisk-razitko název „N10“), plán videa pohybu (POH-media).
 * Přesné scénáře protokolu, neutrální názvy; jádro je náhradní (engine cesta = konzole i CLI).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { parseAgentText } from "./agent";
import { gearHelp } from "./agent-gears";
import { docNameIssue } from "./drawing-notes-rules";
import "./ext/index";
import { setLang } from "./i18n";
import { planText, videoPlan } from "./motion-video";
import type { BuildResult, CadDoc } from "./types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./engine/host";
import type { KernelApi } from "./engine/kernel";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { formatConsole, formatFull, formatShort } from "./engine/protocol";
import { runScript } from "./engine/run";

const calls: unknown[] = [];
const fakeKernel = () =>
  ({
    generation: () => 1,
    build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: d.features.length ? { volume: 1000, area: 600, bbox: [[0, 0, 0], [10, 10, 10]], faces: 6, edges: 12, valid: true, solids: 1 } : null, ms: 1 }) as unknown as BuildResult,
    asmParts: async () => [],
    stepSplit: async () => null,
    surfA: async (q: { kind: string; edges?: number[] }) => {
      calls.push(q);
      return {
        kind: "continuity",
        items: [
          { edge: 3, faces: [1, 2], cls: "G2", shared: true, g0: 0, g1: 0, g2: 0, kA: 0, kB: 0 },
          { edge: 6, faces: [2, 3], cls: "G2", shared: true, g0: 0, g1: 0, g2: 0, kA: 0, kB: 0 },
          { edge: 0, faces: [1], cls: "free", shared: false, g0: 0, g1: 0, g2: 0, kA: 0, kB: 0 },
        ],
      };
    },
  }) as unknown as KernelApi;
const hostOf = (): EngineHost => ({ kernel: fakeKernel(), files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

beforeEach(() => {
  setLang("cs");
  calls.length = 0;
});

describe("TXT-06 – akce surf.analysis textem vrátí tabulku návaznosti (ne „nic nevytvořila“)", () => {
  it("vyber E3 E5 + akce surf.analysis: tabulka všech hran z jádra a přesný příkaz pro vybrané hrany, bez chyby", async () => {
    const r = await runScript(new MemoryWorkspace(), "nový díl Plochy\nkvádr 10 10 10\nvyber E3 E5\nakce surf.analysis\nanalýza návaznosti E3 E5", hostOf());
    const out = formatConsole(r);
    expect(r.counts.errors, out).toBe(0);
    expect(out).not.toMatch(/nic nevytvořila/);
    expect(calls[0]).toMatchObject({ kind: "continuity", edges: [] });
    expect(formatFull(r)).toMatch(/✓ L4 návaznost 3 hran: G2 2 · G1 0 · G0 0 · mezera 0 · volné 1/);
    expect(out).toMatch(/analýza návaznosti E3 E5 zobrazit/);
    // výslovný příkaz pro vybrané hrany jde do jádra s hranami
    expect(calls[1]).toMatchObject({ kind: "continuity", edges: [2, 4] });
  });
});

describe("AKCE-gear.wizard / gear.pair – akce textem: bez parametrů ✓ s přesnými příkazy, s parametry provedení", () => {
  it("bez parametrů: ✓ a přesné příkazy kola / soukolí (dřív v CLI ✗ host.app-only, v aplikaci jen návod prvek gear.*)", async () => {
    const r = await runScript(new MemoryWorkspace(), "nový díl Kolo\nakce gear.wizard\nakce gear.pair", hostOf());
    const out = formatFull(r);
    expect(r.counts.errors, out).toBe(0);
    expect(out).not.toMatch(/host\.app-only/);
    expect(out).toMatch(/✓ L2 akce Kola a ozubení/);
    expect(formatConsole(r)).toMatch(/kolo čelní m 2 z 24 b 20 díra 20 pero/);
    expect(out).toMatch(/✓ L3 akce Soukolí/);
    expect(formatConsole(r)).toMatch(/soukolí čelní m 2 z1 20 z2 40 b 20/);
  });
  it("s parametry: akce gear.wizard … = kolo …, akce gear.pair … = soukolí … (stejné operace)", () => {
    const strip = (t: string) => JSON.stringify(parseAgentText(t).ops, (k, v) => (k === "id" ? undefined : v));
    const a = parseAgentText("akce gear.wizard čelní m 2 z 24 b 20");
    expect(a.errors).toEqual([]);
    expect(a.ops[0]).toMatchObject({ k: "feature", feature: { ext: "gear.spur" } });
    expect(strip("akce gear.wizard čelní m 2 z 24 b 20")).toBe(strip("kolo čelní m 2 z 24 b 20"));
    const p = parseAgentText("akce gear.pair čelní m 2 z1 20 z2 40");
    expect(p.errors).toEqual([]);
    expect(p.ops.some((o) => o.k === "new")).toBe(true);
    expect(strip("akce gear.pair čelní m 2 z1 20 z2 40")).toBe(strip("soukolí čelní m 2 z1 20 z2 40"));
  });
});

describe("TXT-05 – soukolí cyklodisk: návod a protokol vymezí kinematiku (bez automatické vazby)", () => {
  it("nápověda soukolí cyklodisk před vytvořením: 2 díly, sestava bez vazby, hřídel a unašeč doplnit", () => {
    const h = gearHelp("cyklodisk", true).join("\n");
    expect(h).toMatch(/sestava BEZ vazby/);
    expect(h).toMatch(/výstředníkovým hřídelem/);
    expect(gearHelp().join("\n")).toMatch(/Cyklodisk \(cykloidní reduktor\) vazbu nedostane/);
  });
  it("soukolí cyklodisk n 12 dp 80 čep 8 e 2 b 12: varování cykloreduktoru místo rady „vazba ozubení“", () => {
    const p = parseAgentText("soukolí cyklodisk n 12 dp 80 čep 8 e 2 b 12");
    expect(p.errors).toEqual([]);
    const info = p.ops.filter((o) => o.k === "info").flatMap((o) => (o as { lines: string[] }).lines).join("\n");
    expect(info).toMatch(/cykloidní reduktor je bez vazby/);
    expect(info).not.toMatch(/spojte kola vazbou ručně/);
    // jiný druh soukolí má vazbu – varování se nepřidá
    const s = parseAgentText("soukolí čelní m 2 z1 20 z2 40");
    const si = s.ops.filter((o) => o.k === "info").flatMap((o) => (o as { lines: string[] }).lines).join("\n");
    expect(si).not.toMatch(/bez vazby/);
  });
});

describe("SOUK-cyklodisk-razitko – „N10“ v názvu je počet, ne drsnost", () => {
  it("názvy Kotouč N10 / Věnec N10 / Cykloidní reduktor N10 projdou; drsnost se slovem nebo Ra dál ✗", () => {
    for (const n of ["Kotouč N10", "Věnec N10", "Cykloidní reduktor N10", "Kotouč N12"]) expect(docNameIssue(n), n).toBeNull();
    expect(docNameIssue("Deska drsnost N7")?.code).toBe("drawing.note-title-data");
    expect(docNameIssue("Deska Ra 3,2")?.code).toBe("drawing.note-title-data");
  });
  it("nový díl „Kotouč N10“ textem: žádná hláška údaje razítka", async () => {
    const r = await runScript(new MemoryWorkspace(), 'nový díl "Kotouč N10"\nkvádr 10 10 10\nnový díl "Věnec N10"\nkvádr 10 10 10', hostOf());
    expect(formatShort(r)).not.toMatch(/údaj razítka/);
  });
});

describe("POH-media – plán videa nepřepíše zadanou délku potichu", () => {
  it("4 fps a 0,3 s: plán 2 snímky = 0,5 s a protokol řekne, že zadaná délka byla kratší než 2 snímky", () => {
    const p = videoPlan(2, { fps: 4, seconds: 0.3 });
    expect(p.frames).toBe(2);
    expect(p.seconds).toBe(0.5);
    expect(planText(p)).toMatch(/zadáno 0,3 s = méně než 2 snímky při 4 fps → nejkratší video 2 snímky = 0,5 s/);
    // běžná délka bez poznámky
    expect(planText(videoPlan(2, { fps: 4, seconds: 1 }))).not.toMatch(/zadáno/);
  });
});
