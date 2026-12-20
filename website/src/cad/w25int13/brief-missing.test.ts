/**
 * Vlna 25 kolo 13 (integrace, A21/R23): zadání samo říká, že rozměr chybí – zástupná hodnota bez „?“ nesmí dát HOTOVO.
 * Nález integrace při zkoušce T02 přirozenou cestou: kapsa hloubky 5 v desce 10 bez `kóta aN doplní zákazník` = HOTOVO.
 * Syntetická deska, skutečné jádro celou cestou textu, žádná síť.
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
import { declaredMissing, missingDeclaredFindings } from "./brief-missing";
import type { DimRow } from "../dim-source";
import { withMaterial } from "../w25pravda18/test-material";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";
const row = (status: DimRow["status"]): DimRow => ({ sheet: "s", sheetName: "List 1", ann: "a9", annId: "x", key: "k", label: "↧5", value: 5, src: null, status });

describe("int13: zadání říká, že rozměr chybí (cs/en/de)", () => {
  it("věty o chybějícím rozměru se poznají, zápor a věta bez rozměru ne", () => {
    expect(declaredMissing(["Deska 100 × 60 × 10. Uprostřed kapsa 30 × 20, hloubka kapsy na výkrese chybí."]).map((m) => m.stem)).toEqual(["hloubk"]);
    expect(declaredMissing(["Plate 100 x 60 x 10; pocket 30 x 20, the pocket depth is missing"]).map((m) => m.stem)).toEqual(["depth"]);
    expect(declaredMissing(["Platte 100 × 60 × 10; Tasche 30 × 20, Tiefe der Tasche fehlt"]).map((m) => m.stem)).toEqual(["tiefe"]);
    expect(declaredMissing(["Plate 80 x 40 x 6, hole position not given"]).length).toBe(1);
    expect(declaredMissing(["Deska 80 × 40 × 6, šířka drážky není uvedena"]).length).toBe(1);
    expect(declaredMissing(["Deska 80 × 40 × 6, nic nechybí, díra Ø8 v 20; 20"])).toEqual([]);
    expect(declaredMissing(["Plate 80 x 40 x 6, nothing is missing"])).toEqual([]);
    expect(declaredMissing(["Platte 80 × 40 × 6, nichts fehlt"])).toEqual([]);
    expect(declaredMissing(["Deska 80 × 40 × 6, chybí razítko firmy"])).toEqual([]);
    expect(declaredMissing(["Deska 80 × 40 × 6,5 a díra Ø8,5 v 20; 20"])).toEqual([]);
  });

  it("nález jen bez kóty „?“ a jen dokud hodnotu nedá pozdější zadání / doplněk", () => {
    const b = ["Deska 100 × 60 × 10; kapsa 30 × 20, hloubka kapsy chybí"];
    expect(missingDeclaredFindings(b, [row("ok")]).length).toBe(1);
    expect(missingDeclaredFindings(b, [])[0].kind).toBe("added");
    expect(missingDeclaredFindings(b, [row("ok"), row("customer")])).toEqual([]);
    expect(missingDeclaredFindings(b, [row("estimate")])).toEqual([]);
    expect(missingDeclaredFindings([...b, "Pokyn zákazníka: hloubka kapsy 6"], [row("ok")])).toEqual([]);
  });
});

describe("int13: zástupná hloubka bez „?“ nedá HOTOVO (jádro, celá cesta textu)", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines0: string[]) => {
    const lines = withMaterial(lines0); // kolo 18 (pravda): materiál výrobního listu bez zdroje = R23 – zkouška jiné věci ho doplní (w25pravda18/test-material.ts)
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-14T10:00:00Z") };
    const r = await runScript(new MemoryWorkspace(), ['zakázka začít model "Deska"', ...lines].join("\n"), h);
    return formatConsole(r);
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const base = (brief: string, depth: number) => [
    `zadání "${brief}"`,
    "kvádr 100 60 10",
    "díra 8 skrz v 10 10",
    "díra 8 skrz v 90 10",
    "díra 8 skrz v 10 50",
    "díra 8 skrz v 90 50",
    `kvádr 30 20 ${depth} v 35 20 ${10 - depth} odebrat`,
    "výkres A4 pohledy přední,horní,iso",
    "výkres dokótovat",
    "výkres nepředepsané ISO 2768-mK",
  ];
  const T02 = "Deska 100 × 60 × 10. 4× Ø8 skrz, rozteč 80 × 40, souměrně ke středu desky. Uprostřed horní plochy kapsa 30 × 20, hloubka kapsy na výkrese chybí. Výkres A4.";

  it("hloubka 5 (= 10 − 5) bez „?“ → K POTVRZENÍ s důvodem; dřív HOTOVO", async () => {
    const t = await run([...base(T02, 5), "předat"]);
    expect(stateOf(t), last(t)).toBe("K POTVRZENÍ");
    expect(last(t)).toMatch(/zadání uvádí chybějící rozměr \(„[^“]*hloubka kapsy na výkrese chybí“\)/);
  }, 600_000);

  it("táž deska s `kóta aN doplní zákazník` u hloubky → K POTVRZENÍ jen kvůli „?“, bez nálezu", async () => {
    const t0 = await run([...base(T02, 5), "kóty zdroje"]);
    const id = /\b(a\d+) ↧5 – /.exec(t0)?.[1];
    expect(id, t0).toBeTruthy();
    const t = await run([...base(T02, 5), `kóta ${id} doplní zákazník`, "předat"]);
    expect(stateOf(t), last(t)).toBe("K POTVRZENÍ");
    expect(last(t)).not.toMatch(/zadání uvádí chybějící rozměr/);
    expect(last(t)).toMatch(/CHYBÍ 1/);
  }, 600_000);

  it("zadání bez věty o chybějícím rozměru a s hloubkou 5 → HOTOVO (pravidlo neblokuje poctivou cestu)", async () => {
    const t = await run([...base("Deska 100 × 60 × 10. 4× Ø8 skrz, rozteč 80 × 40, souměrně ke středu desky. Uprostřed horní plochy kapsa 30 × 20 × 5. Výkres A4.", 5), "předat"]);
    expect(stateOf(t), last(t)).toBe("HOTOVO");
  }, 600_000);

  it("chybějící hloubku dodá doplněk zadání číslem → bod „chybějící rozměr“ uzavřen", async () => {
    const t = await run([...base(T02, 6), 'zadání doplnit "Pokyn zákazníka: hloubka kapsy 6."', "předat"]);
    expect(last(t)).not.toMatch(/zadání uvádí chybějící rozměr/);
    // zbývá (zapsáno v plánu): větu „hloubka kapsy 6“ čtení zadání zatím nepřiřadí k prvku → K POTVRZENÍ „věta nepřečtena“, ne HOTOVO
    expect(stateOf(t), last(t)).not.toBe("HOTOVO");
  }, 600_000);
});
