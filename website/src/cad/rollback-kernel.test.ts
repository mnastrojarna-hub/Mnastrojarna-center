/**
 * Kolo 18 – posuvník stromu prvků (rollback.ts) se skutečným jádrem celou cestou textu (engine `runScript`, stejně jako CLI,
 * HTTP, MCP i konzole GUI): stavba jen po posuvník, vkládání na místo posuvníku, úprava prvku při vráceném posuvníku a dopočet
 * po `strom na konec`, stav (D `roll=k/n`, J `roll=k/n`, řádek „Posuvník stromu“), ⚠ out.rolled-back u exportu, BLOKOVÁNO
 * u předání, uložení do .mncad a obnova, zpět / znovu. Syntetická deska s neutrálním názvem, žádná síť.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang } from "./i18n";
import { setHostAssets } from "./host-assets";
import { makeKernelClient } from "./kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./engine/host";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { formatConsole, formatFull } from "./engine/protocol";
import { agentState, headerLines } from "./engine/agent-state";
import { runScript } from "./engine/run";
import { clearDrawingMemo } from "./engine/sheet-eval";
import { clearProofs } from "./provenance";
import { rollIndex, rollToEnd } from "./rollback";
import { docToScript } from "./doc-script";
import type { CadDoc } from "./types";

const WASM = path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../public/fonts");
const BOX = 100 * 60 * 20;
const rollEnd = (d: CadDoc) => rollToEnd(d);
const HOLE = (d: number) => Math.PI * (d / 2) ** 2 * 20;

describe("kolo 18: posuvník stromu se skutečným jádrem", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("./kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-19T10:00:00Z") });
  const session = () => {
    const ws = new MemoryWorkspace();
    const h = host();
    return {
      ws,
      h,
      run: async (lines: string[]) => {
        setLang("cs");
        const r = await runScript(ws, lines.join("\n"), h);
        const agent = agentState(r, ws.present());
        // text konzole + strojový protokol (řádek D) + hlavička J / P / ? (jako CLI a `window.mncad.run`)
        return { r, agent, t: `${formatConsole(r)}\n${formatFull(r)}\n${headerLines(agent).join("\n")}`, doc: ws.present() as CadDoc };
      },
    };
  };
  const volumeOf = async (d: CadDoc) => (await kernel.build(d)).metrics!.volume;
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });

  it("vrátit za prvek: staví se jen prvky nad posuvníkem, vrácené prvky ℹ (vrácen), stav a hlavička J nesou roll=k/n", async () => {
    const s = session();
    await s.run(["nový díl Deska", "kvádr 100 60 20", "díra 10 skrz v 30 30", "díra 10 skrz v 70 30"]);
    const a = await s.run(['strom vrátit za "Kvádr 1"', "stav"]);
    expect(a.t).toMatch(/posuvník stromu vrácen za prvek „Kvádr 1“ \(1 z 3 prvků se staví\)/);
    expect(rollIndex(a.doc.features)).toBe(1);
    expect(await volumeOf(a.doc)).toBeCloseTo(BOX, 0);
    expect(a.t).toMatch(/Posuvník stromu: vrácen za prvek „Kvádr 1“/);
    expect(a.t).toMatch(/2 ℹ vráceno/);
    expect(a.t).toMatch(/Díra 1 \[hole, id \S+\] ℹ \(vrácen – pod posuvníkem stromu\)/);
    expect(a.t).toMatch(/ roll=1\/3/); // řádek D
    expect(a.t).toMatch(/^J .* roll=1\/3/m);
    expect(a.t).toMatch(/^J .*verified=0/m);
    expect(a.t).toMatch(/^P model je vrácen posuvníkem stromu/m);
    expect(a.agent.roll).toBe("1/3");
    // nic ✗: vrácený prvek není chyba
    expect(a.t).not.toMatch(/^✗/m);
  });

  it("nový prvek se vloží na místo posuvníku; úprava prvku nad posuvníkem a strom na konec dopočítá zbytek s novými vstupy", async () => {
    const s = session();
    await s.run(["nový díl Deska", "kvádr 100 60 20", "díra 10 skrz v 30 30", "díra 10 skrz v 70 30"]);
    const a = await s.run(['strom vrátit za "Kvádr 1"', "díra 6 skrz v 50 15"]);
    expect(a.doc.features.map((f) => f.name)).toEqual(["Kvádr 1", "Díra 3", "Díra 1", "Díra 2"]);
    expect(a.doc.features.map((f) => !!f.rolled)).toEqual([false, false, true, true]);
    expect(await volumeOf(a.doc)).toBeCloseTo(BOX - HOLE(6), 0);
    // „poslední“ = právě vložená díra nad posuvníkem
    const b = await s.run(["upravit poslední diameter=8"]);
    expect(b.doc.features[1]).toMatchObject({ name: "Díra 3", diameter: 8 });
    const before = await volumeOf(rollEnd(b.doc));
    // úprava prvku v čase posuvníku: kvádr vyšší → díry pod posuvníkem se po posunu dopočítají s novou výškou
    const e = await s.run(['upravit "Kvádr 1" size=100;60;30']);
    expect(rollIndex(e.doc.features)).toBe(2); // úprava posuvník nepohnula
    const c = await s.run(["strom na konec", "stav"]);
    expect(c.t).toMatch(/posuvník stromu na konci – dopočítáno 2 vrácených prvků/);
    expect(rollIndex(c.doc.features)).toBe(4);
    const v = await volumeOf(c.doc);
    expect(v).not.toBeCloseTo(before, 0);
    // dopočítaný model = tentýž dokument přehraný v čisté relaci od nuly (žádný starý výsledek z doby před úpravou)
    const s2 = session();
    const replay = await s2.run([docToScript(c.doc, { comments: false }).text]);
    expect(await volumeOf(replay.doc)).toBeCloseTo(v, 0);
    expect(c.t).not.toMatch(/roll=/);
    expect(c.t).not.toMatch(/^✗/m);
  });

  it("export z vráceného modelu = ⚠ out.rolled-back s radou; předat = BLOKOVÁNO s bodem „posuňte posuvník na konec“", async () => {
    const s = session();
    await s.run(['zakázka začít model "Deska"', "nový díl Deska", "kvádr 100 60 20", "díra 10 skrz v 30 30"]);
    const a = await s.run(['strom vrátit za "Kvádr 1"', "export step"]);
    expect(a.t).toMatch(/⚠ .*model je vrácen posuvníkem stromu za prvek „Kvádr 1“ \(1 z 2 prvků se staví\) – výstup „STEP“ nese jen prvky nad posuvníkem/);
    expect(a.r.entries.some((e) => e.code === "out.rolled-back" && e.level === "warn")).toBe(true);
    expect(a.t).toMatch(/^\? out\.rolled-back .*strom na konec/m);
    const b = await s.run(["předat"]);
    expect(b.t).toMatch(/PROTOKOL PŘEDÁNÍ \(R24\)[^\n]*stav BLOKOVÁNO/);
    expect(b.t).toMatch(/model je vrácen posuvníkem stromu za prvek „Kvádr 1“/);
    // po posunu na konec bod zmizí
    const c = await s.run(["strom na konec", "předat"]);
    expect(c.t.slice(c.t.lastIndexOf("PROTOKOL PŘEDÁNÍ"))).not.toMatch(/vrácen posuvníkem/);
  });

  it("výkres z vráceného modelu: výstup PRACOVNÍ s bodem posuvníku (R21), nikdy tiše hotový", async () => {
    const s = session();
    await s.run(["nový díl Deska", "kvádr 100 60 20", "díra 10 skrz v 30 30", "výkres A4 měřítko 1:2 pohledy přední,horní"]);
    const a = await s.run(['strom vrátit za "Kvádr 1"', "výkres export pdf"]);
    expect(a.r.entries.some((e) => e.code === "out.rolled-back")).toBe(true);
    expect(a.t).toMatch(/model je vrácen posuvníkem stromu za prvek „Kvádr 1“ \(1 z 2 prvků se staví\) – výstup by nebyl úplný/);
  });

  it("uložení .mncad a obnova: poloha posuvníku zůstane; skript dokumentu ji přenese; zpět / znovu krokuje posuvník", async () => {
    const s = session();
    await s.run(["nový díl Deska", "kvádr 100 60 20", "díra 10 skrz v 30 30", "díra 10 skrz v 70 30"]);
    const a = await s.run(['strom vrátit za "Díra 1"']);
    const json = JSON.stringify(a.doc);
    // nová relace: dokument z JSON (jako otevření .mncad)
    const s2 = session();
    const b = await s2.run([json, "stav"]);
    expect(rollIndex(b.doc.features)).toBe(2);
    expect(b.t).toMatch(/ roll=2\/3/);
    expect(await volumeOf(b.doc)).toBeCloseTo(BOX - HOLE(10), 0);
    // skript dokumentu → přehrání v čisté relaci = táž poloha posuvníku i objem
    const script = docToScript(a.doc, { comments: false }).text;
    expect(script).toMatch(/strom vrátit před @3\s*$/);
    const s3 = session();
    const c = await s3.run([script]);
    expect(c.doc.features.map((f) => !!f.rolled)).toEqual([false, false, true]);
    expect(await volumeOf(c.doc)).toBeCloseTo(BOX - HOLE(10), 0);
    // zpět vrátí posuvník na konec, znovu ho vrátí zpět
    const u = await s.run(["zpět"]);
    expect(rollIndex(u.doc.features)).toBe(3);
    const r = await s.run(["znovu"]);
    expect(rollIndex(r.doc.features)).toBe(2);
  });

  it("chybný prvek: posuvník těsně nad něj – model platný, chybný prvek zůstane označený jako vrácený, po posunu zpět ✗", async () => {
    const s = session();
    await s.run(["nový díl Deska", "kvádr 100 60 20", "díra 10 skrz v 30 30"]);
    const bad = await s.run(["zaoblit 40 hrany svislé"]); // poloměr větší než deska → ✗
    expect(bad.t).toMatch(/✗/);
    const a = await s.run(['strom vrátit před "Zaoblení 1"', "stav"]);
    expect(a.t).not.toMatch(/^✗/m);
    expect(a.t).toMatch(/Zaoblení 1 \[fillet, id \S+\] ℹ \(vrácen – pod posuvníkem stromu\)/);
    const b = await s.run(["strom na konec"]);
    expect(b.t).toMatch(/✗/);
  });
});
