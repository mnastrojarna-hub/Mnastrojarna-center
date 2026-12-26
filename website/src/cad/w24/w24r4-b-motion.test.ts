/**
 * Vlna 24, kolo 4 (stopa b) – mapa rozhraní, sestava a pohybová studie se skutečným jádrem (in-process):
 *  - AS-526: `pohyb přejít kolize [N] | minimum` – scénář 4. 12. (čep projede deskou mezi kroky 0 a 1, kroky 40 → 10 → 110 mm):
 *    mezipoloha t = 0,5 s s polohami komponent (dřív jen krok 0 s mezerou 40 mm), pokyn panelu = totéž co tlačítka;
 *  - AS-458: `pohyb graf vůle | síla` – hodnoty veličiny v protokolu + pokyn grafu v panelu; studie bez grafu = ✗ s návodem;
 *  - AS-470 až AS-472, AS-498: `pohyb panel ukotvit | plovoucí | sbalit | rozbalit | zavřít`, `pohyb zavřít`, `pohyb export zrušit`;
 *  - ASM-VIEW-001: `sestava rozložit [N %]` / `sestava složit` (aplikace = posuvník, CLI ℹ ui.no-view);
 *  - AS-050: `sestava vazby přepočítat` = tlačítko Přepočítat vazby (existující příkaz, test textové cesty);
 *  - AS-531: zrušení běhu uprostřed výpočtu kolizí (`kolize`) – ✗ run.cancelled, dokument beze změny, žádný výsledek kolizí.
 * Bez aplikace (CLI) okno vždy ℹ ui.no-view, nikdy tiché ✓. Vlastní neutrální geometrie (deska, kolík, desky lisu z korpusu 43).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import type { ApiCmd } from "../agent-api";
import type { MotionSignal } from "../asm-agent-kin";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { makeKernelClient } from "../kernel-client";
import type { BuildResult, CadDoc } from "../types";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole, formatFull } from "../engine/protocol";
import { runScript } from "../engine/run";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const CORPUS = path.resolve(__dirname, "../engine/__corpus__");

/** scénář 4. 12. neutrálně: deska 100×80×10, kolík 20×20×40 nad ní s mezerou 40, motor 40 → −160 ve 2 krocích (vůle 40 → 10 → 110) */
const PASS = [
  'nový díl "Deska"',
  "kvádr 100 80 10",
  'nový díl "Kolík"',
  "kvádr 20 20 40",
  'nová sestava "Průjezd"',
  'vložit "Deska" ukotvit',
  'vložit "Kolík" v 40 30 50',
  'sestava vazba vzdálenost "Kolík" spodní "Deska" horní hodnota 40 název "POSUV"',
  'pohyb motor lineární vazba "POSUV" 40..-160 kroky 2 kolize',
  'pohyb vůle "Deska" "Kolík" min 1',
].join("\n");

describe("rozbor: pohyb panel | zavřít | graf | export zrušit | přejít, sestava rozložit | složit (CS / EN / DE)", () => {
  setLang("cs");
  const ui = (t: string) => (parseAgentText(t).ops[0] as { cmd?: { cmd?: { op?: string; cmd?: unknown } } })?.cmd?.cmd;
  const api = (t: string) => (parseAgentText(t).ops[0] as { cmd?: unknown })?.cmd;
  it("pohybová studie", () => {
    expect(ui("pohyb panel ukotvit")).toEqual({ op: "ui", cmd: { op: "panel", act: "dock" } });
    expect(ui("motion panel float")).toEqual({ op: "ui", cmd: { op: "panel", act: "float" } });
    expect(ui("bewegung panel einklappen")).toEqual({ op: "ui", cmd: { op: "panel", act: "collapse" } });
    expect(ui("pohyb panel rozbalit")).toEqual({ op: "ui", cmd: { op: "panel", act: "expand" } });
    expect(ui("pohyb panel zavřít")).toEqual({ op: "ui", cmd: { op: "panel", act: "close" } });
    expect(ui("pohyb zavřít")).toEqual({ op: "ui", cmd: { op: "panel", act: "close" } });
    expect(ui("motion close")).toEqual({ op: "ui", cmd: { op: "panel", act: "close" } });
    expect(ui("pohyb graf")).toEqual({ op: "ui", cmd: { op: "graph", key: null } });
    expect(ui("pohyb graf síla")).toEqual({ op: "ui", cmd: { op: "graph", key: "force" } });
    expect(ui("motion chart clearance")).toEqual({ op: "ui", cmd: { op: "graph", key: "clearance" } });
    expect(ui("bewegung diagramm geschwindigkeit")).toEqual({ op: "ui", cmd: { op: "graph", key: "vel" } });
    expect(ui("pohyb export zrušit")).toEqual({ op: "ui", cmd: { op: "exportCancel" } });
    expect(ui("motion export cancel")).toEqual({ op: "ui", cmd: { op: "exportCancel" } });
    expect(ui("bewegung export abbrechen")).toEqual({ op: "ui", cmd: { op: "exportCancel" } });
    expect(ui("pohyb přejít kolize")).toEqual({ op: "ui", cmd: { op: "goto", what: "clash", n: 1 } });
    expect(ui("pohyb na kolizi 2")).toEqual({ op: "ui", cmd: { op: "goto", what: "clash", n: 2 } });
    expect(ui("motion goto minimum")).toEqual({ op: "ui", cmd: { op: "goto", what: "min", n: 1 } });
    expect(ui("bewegung springe kollision")).toEqual({ op: "ui", cmd: { op: "goto", what: "clash", n: 1 } });
    // stávající zápisy beze změny: export formátu, kolize jako volba studie, smazat studii
    expect(ui("pohyb export csv")).toEqual({ op: "export", format: "csv" });
    expect(ui("pohyb kolize")).toMatchObject({ op: "set", collisions: true });
    expect(ui("pohyb smazat")).toEqual({ op: "clear" });
    // chybný zápis = chyba s nabídkou, nic se tiše neopraví
    expect(JSON.stringify(parseAgentText("pohyb panel nahoru").errors)).toMatch(/ukotvit \| plovoucí \| sbalit \| rozbalit \| zavřít/);
    expect(JSON.stringify(parseAgentText("pohyb graf teplota").errors)).toMatch(/neznámá veličina – poloha \| rychlost/);
    expect(JSON.stringify(parseAgentText("pohyb přejít kolize 0").errors)).toMatch(/pořadí kolize 1, 2/);
    expect(JSON.stringify(parseAgentText("pohyb zavřít hned").errors)).toMatch(/bez dalších voleb/);
  });
  it("rozložený pohled sestavy", () => {
    expect(api("sestava rozložit")).toEqual({ kind: "explode", pct: 120 });
    expect(api("sestava rozložit 150 %")).toEqual({ kind: "explode", pct: 150 });
    expect(api("assembly explode 80%")).toEqual({ kind: "explode", pct: 80 });
    expect(api("baugruppe explodieren 37,5")).toEqual({ kind: "explode", pct: 37.5 });
    expect(api("sestava složit")).toEqual({ kind: "explode", pct: 0 });
    expect(api("assembly collapse")).toEqual({ kind: "explode", pct: 0 });
    expect(JSON.stringify(parseAgentText("sestava rozložit 400").errors)).toMatch(/rozložení 0–300 %/);
    expect(JSON.stringify(parseAgentText("sestava rozložit hodně").errors)).toMatch(/rozložení 0–300 %/);
    // ostatní podpříkazy sestavy beze změny
    expect(parseAgentText("sestava vazby přepočítat").ops[0]).toMatchObject({ k: "asm", cmd: { k: "mates", resolve: true } });
  });
});

describe("se skutečným jádrem", async () => {
  setLang("cs");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const sigs: MotionSignal[] = [];
  const apis: ApiCmd[] = [];
  /** konzole aplikace: pokyny panelu studie a příkazy 3D okna se zachytí (jako cad-app.tsx); bez `app` = CLI */
  const hostOf = (app = false): EngineHost => ({
    kernel,
    files: memoryFileSink(),
    inputs: memoryFileSource({}),
    now: () => Date.now(),
    ...(app
      ? {
          ui: {
            motion: (s: MotionSignal) => void sigs.push(s),
            api: async (c: ApiCmd) => (apis.push(c), { log: [c.kind === "explode" ? (c.pct ? `✓ rozložený pohled ${c.pct} %` : "✓ sestava složena (rozložení 0 %)") : "✓"] }),
          },
        }
      : {}),
  });

  it("AS-526 (scénář 4. 12.): přejít kolize = mezipoloha t 0,5 s s polohami (kolík v desce), přejít minimum = vůle 0 mezi kroky 0 a 1", async () => {
    sigs.length = 0;
    const r = await runScript(new MemoryWorkspace(), `${PASS}\npohyb krok 2\npohyb přejít kolize\npohyb přejít minimum`, hostOf(true));
    const out = formatConsole(r);
    expect(out).toMatch(/Kolize 1\/1: Kolize mezi kroky 0 a 1: „Deska“ × „Kolík“ \(poloha 0,5\) – v krocích samotných není · t = 0,5 s, motory -10/);
    // mezipoloha: kolík Z 0 (spodek v rovině z = 0, deska 0–10 → průnik), ne krok 0 (Z 50) ani krok 2
    expect(out).toMatch(/Mezipoloha \(posuvník na kroku 0\):\n Deska \[0; 0; 0\]\n Kolík \[40; 30; 0\]/);
    expect(out).toMatch(/Minimum vůle „Deska“ × „Kolík“: 0 mm mezi kroky 0 a 1 \(t = 0,5 s\)/);
    // pokyny panelu = tlačítka „⚠ Kolize mezi kroky…“ a „Na minimum…“ (motion-panel.tsx → cad/motion-goto.ts)
    expect(sigs).toContainEqual({ open: true, goto: { what: "clash", n: 1 } });
    expect(sigs).toContainEqual({ open: true, goto: { what: "min", n: 1 } });
  }, 240_000);

  it("AS-526 v CLI: text stejný, okno ℹ ui.no-view; bez kolize / vůle = ✗ s návodem; N mimo rozsah = ✗", async () => {
    const r = await runScript(new MemoryWorkspace(), `${PASS}\npohyb přejít kolize\npohyb přejít kolize 2`, hostOf());
    const full = formatFull(r);
    expect(full).toMatch(/Kolík \[40; 30; 0\]/);
    expect(full).toMatch(/ℹ L11 ui\.no-view .*zobrazení mezipolohy ve 3D okně/);
    expect(full).toMatch(/✗ L12 .*kolizí mezi kroky je 1 – pohyb přejít kolize 1…1/);
    const none = await runScript(new MemoryWorkspace(), PASS.replace(" kolize", "").replace(/\npohyb vůle.*$/, "") + "\npohyb přejít kolize\npohyb přejít minimum", hostOf());
    const f2 = formatFull(none);
    expect(f2).toMatch(/✗ .*studie nemá kolizi mezi kroky – kolize v krocích ukáže pohyb krok N; kontrolu kolizí zapne pohyb kolize/);
    expect(f2).toMatch(/✗ .*studie nesleduje vůli – pohyb vůle "A" "B" \[min X\]/);
  }, 240_000);

  it("AS-458: pohyb graf vůle – hodnoty po krocích (40 → 0 zjemněno → 10 → 110 mm) + pokyn grafu; graf síly v kinematice = ✗ s výpisem grafů", async () => {
    sigs.length = 0;
    const r = await runScript(new MemoryWorkspace(), `${PASS}\npohyb graf\npohyb graf vůle\npohyb graf síla`, hostOf(true));
    const out = formatConsole(r);
    // vlna 25 kolo 17 (S17-13): kinematika má i graf polohy komponent (první v seznamu)
    expect(out).toMatch(/Grafy studie: poloha \(Poloha komponent, mm\) · vůle \(Vůle, mm\)/);
    // vlna 24 kolo 6 (REG4-3-2): graf má i zjemněné minimum mezi kroky (0 mm v t = 0,5 s) – dřív jen 40; 10; 110
    expect(out).toMatch(/Graf „Vůle“ \[mm\] – 4 hodnot, t 0–2 s:/);
    expect(out).toMatch(/„Deska“ × „Kolík“: min 0 \(t = 0,5 s\) · max 110 \(t = 2 s\) · začátek 40 · konec 110/);
    expect(out).toMatch(/ {4}40; 0 \(t = 0,5 s, zjemněno mezi kroky 0 a 1\); 10; 110/);
    expect(out).toMatch(/✗ .*graf „síla“ má jen dynamická studie \(pohyb dynamika\) – grafy této studie: poloha, vůle/);
    expect(sigs).toContainEqual({ open: true, graph: "clearance" });
  }, 240_000);

  it("AS-458: dynamická studie (desky lisu se šesti pružinami, korpus 43) – pohyb graf síla = síly pružin v protokolu i v panelu", async () => {
    sigs.length = 0;
    const corpus = fs.readFileSync(path.join(CORPUS, "43-springs.txt"), "utf8").split("\n").filter((l) => !/^(#|pružina tabulka|pohyb stav)/.test(l)).join("\n");
    const r = await runScript(new MemoryWorkspace(), `${corpus}\npohyb graf\npohyb graf síla`, hostOf(true));
    const out = formatConsole(r);
    expect(out).toMatch(/Grafy studie: poloha \(Poloha těžiště, mm\) · rychlost \(Rychlost, m\/s\) · zrychlení \(Zrychlení, m\/s²\) · síla \(Síla pružin, N\)/);
    expect(out).toMatch(/Graf „Síla pružin“ \[N\] – \d+ hodnot, t 0–0,5 s:/);
    const m = /: min ([\d,]+) \(t = [\d,]+ s\) · max ([\d,]+) \(t = [\d,]+ s\)/.exec(out.slice(out.indexOf("Graf „Síla pružin“")));
    expect(m, out).toBeTruthy();
    expect(Number(m![2].replace(",", "."))).toBeGreaterThan(Number(m![1].replace(",", ".")));
    expect(sigs).toContainEqual({ open: true, graph: "force" });
  }, 300_000);

  it("AS-470 až AS-472, AS-498: panel ukotvit / plovoucí / sbalit / rozbalit / zavřít, export zrušit – pokyny panelu; CLI ℹ", async () => {
    sigs.length = 0;
    const cmds = "pohyb panel ukotvit\npohyb panel plovoucí\npohyb panel sbalit\npohyb panel rozbalit\npohyb export zrušit\npohyb zavřít";
    const r = await runScript(new MemoryWorkspace(), `${PASS}\n${cmds}`, hostOf(true));
    expect(r.counts.errors, formatConsole(r)).toBe(0);
    expect(sigs.slice(-6)).toEqual([{ open: true, panel: "dock" }, { open: true, panel: "float" }, { open: true, panel: "collapse" }, { open: true, panel: "expand" }, { cancelExport: true }, { panel: "close" }]);
    expect(formatConsole(r)).toMatch(/▸ panel studie: ukotvit vpravo vedle 3D okna \(na okně užším než 768 px zůstává plovoucí\)/);
    const c = await runScript(new MemoryWorkspace(), `${PASS}\n${cmds}`, hostOf());
    const full = formatFull(c);
    // pět pokynů panelu (L11–L14 panel, L16 zavřít) v jednom seskupeném řádku ℹ, zrušení exportu zvlášť
    expect(full).toMatch(/ℹ L11,L12,L13,L14,L16 ×5 ui\.no-view .*panel pohybové studie/);
    expect(full).toMatch(/ℹ L15 ui\.no-view .*zrušení exportu v panelu studie \(v CLI se export zruší zrušením běhu\)/);
    expect(formatConsole(c)).not.toMatch(/^✓ L1[1-6]/m);
  }, 240_000);

  it("ASM-VIEW-001: sestava rozložit 150 % / složit = posuvník aplikace; v CLI ℹ ui.no-view; v dílu ✗", async () => {
    apis.length = 0;
    const r = await runScript(new MemoryWorkspace(), `${PASS}\nsestava rozložit 150 %\nsestava rozložit\nsestava složit`, hostOf(true));
    expect(apis).toEqual([{ kind: "explode", pct: 150 }, { kind: "explode", pct: 120 }, { kind: "explode", pct: 0 }]);
    expect(formatConsole(r)).toMatch(/✓ rozložený pohled 150 %/);
    const c = await runScript(new MemoryWorkspace(), `${PASS}\nsestava rozložit 150`, hostOf());
    expect(formatFull(c)).toMatch(/ℹ L11 ui\.no-view .*rozložený pohled sestavy/);
    const p = await runScript(new MemoryWorkspace(), 'nový díl "Blok"\nkvádr 10 10 10\nsestava rozložit', hostOf(true));
    expect(formatFull(p)).toMatch(/✗ L3 .*rozložený pohled má jen sestava – „Blok“ je díl/);
  }, 240_000);

  it("AS-050: sestava vazby přepočítat = tlačítko Přepočítat vazby (stav vazeb po přepočtu, v aplikaci i v CLI)", async () => {
    const r = await runScript(new MemoryWorkspace(), `${PASS}\nsestava vazby přepočítat`, hostOf());
    const out = formatConsole(r);
    expect(r.counts.errors, out).toBe(0);
    expect(out).toMatch(/POSUV/);
    expect(out).toMatch(/přepočt|splněn/i);
  }, 240_000);
});

describe("AS-531 – zrušení běhu uprostřed výpočtu kolizí", () => {
  it("kolize se zrušeným během: ✗ run.cancelled, dokument beze změny, výsledek kolizí se neuloží", async () => {
    setLang("cs");
    const ac = new AbortController();
    let started = false;
    const parts = [0, 1].map((i) => ({ id: `c${i}`, name: `Blok ${i}`, source: { kind: "part", doc: { app: "mnastrojarna-cad", version: 2, name: `Blok ${i}`, features: [] } }, placement: { position: [i * 5, 0, 0], rotation: [0, 0, 0] } }));
    const asm = { app: "mnastrojarna-cad", version: 2, kind: "assembly", name: "Zrušení", features: [], components: parts, mates: [] };
    const kernel = {
      generation: () => 1,
      build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: null, ms: 1 }) as unknown as BuildResult,
      asmParts: async () => [],
      stepSplit: async () => null,
      // výpočet průniků běží, dokud ho Zrušit (window.mncad.cancel / cancelRun / DELETE /run) neukončí – jádro pak hlásí zrušení
      interference: async () => {
        started = true;
        await new Promise<void>((res) => ac.signal.addEventListener("abort", () => res()));
        const { CadCancelled } = await import("../kernel-client");
        throw new CadCancelled();
      },
    } as unknown as KernelApi;
    const ws = new MemoryWorkspace();
    const p = runScript(ws, `${JSON.stringify(asm)}\nkolize`, { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() }, { signal: ac.signal });
    for (let i = 0; i < 100 && !started; i++) await new Promise((r) => setTimeout(r, 10));
    expect(started).toBe(true);
    ac.abort();
    const r = await p;
    const out = formatConsole(r);
    expect(out).toMatch(/✗ Výpočet zrušen – dokument zůstal beze změny\./);
    expect(r.entries.some((e) => e.code === "run.cancelled")).toBe(true);
    expect(out).not.toMatch(/^✓ .*kolize/im);
  });
});
