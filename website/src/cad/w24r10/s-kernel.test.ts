/**
 * Vlna 24, kolo 10 – stopa s (text, sestava, pohyb) nad skutečným jádrem (OCCT v procesu). Vlastní neutrální geometrie.
 *
 *  * VER6-U6-TEXT – `upravit "Pole 1" spacingMode=total` (CZ / EN / DE / JSON řádek): `měřit díry` před i po = tytéž polohy.
 *  * VER6-SLOT-NACTENI – načtený model s vazbou Drážka, jejíž oba konce jsou tatáž plocha: načtení (JSON řádek / otevřít),
 *    `stav` i `kontrola sestava` vydají ⚠ mate.in-conflict s důvodem; řádek „Vazby:“ i text kontroly důvod uvedou.
 */
import { describe, expect, it } from "vitest";
import path from "node:path";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatFull, formatShort } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

/** sestava: deska s průchozí drážkou (konce = válcové plochy) a čep; vazba Drážka s oběma konci na TÉŽE ploše (F9 + F9) */
const slotDoc = (face2 = 8) =>
  JSON.stringify({
    app: "mnastrojarna-cad",
    version: 2,
    name: "Drazka_spor",
    material: "ocel",
    features: [],
    kind: "assembly",
    components: [
      {
        id: "dsk",
        name: "Deska",
        source: {
          kind: "part",
          doc: {
            app: "mnastrojarna-cad",
            version: 2,
            name: "Deska",
            material: "ocel",
            kind: "part",
            features: [
              { id: "k1", name: "Kvádr 1", type: "box", size: [100, 80, 10], position: [0, 0, 0], centered: false, mode: "new" },
              { id: "s1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "e1", type: "slot", cx: 50, cy: 40, length: 80, width: 20, angle: 0 }], constraints: [], dims: [] },
              { id: "v1", name: "Vysunutí 1", type: "extrude", sketchId: "s1", distance: 20, symmetric: false, reverse: false, mode: "cut", extent: { kind: "throughAll" } },
            ],
          },
        },
        placement: { position: [0, 0, 0], rotation: [0, 0, 0] },
        group: "Díly",
        fixed: true,
      },
      {
        id: "cep",
        name: "Čep",
        source: { kind: "part", doc: { app: "mnastrojarna-cad", version: 2, name: "Čep", material: "ocel", kind: "part", features: [{ id: "c1", name: "Válec 1", type: "cylinder", radius: 10, height: 40, position: [0, 0, 0], axis: "Z", mode: "new" }] } },
        placement: { position: [50, 40, 0], rotation: [0, 0, 0] },
        group: "Díly",
      },
    ],
    mates: [
      { id: "m1", type: "fixed", a: { compId: "dsk", face: -1 }, b: { compId: "dsk", face: -1 } },
      { id: "m2", type: "slot", a: { compId: "cep", face: 0 }, b: { compId: "dsk", face: 8 }, c: { compId: "dsk", face: face2 }, value: 0 },
    ],
  });

describe("stopa s10 nad jádrem", async () => {
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (text: string, files: Record<string, string> = {}) => {
    const ws = new MemoryWorkspace();
    const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, new TextEncoder().encode(v)]))), now: () => Date.now() };
    const r = await runScript(ws, text, host);
    return { r, ws, short: formatShort(r, { notes: true }), full: formatFull(r) };
  };
  const errs = (r: Awaited<ReturnType<typeof run>>["r"]) => r.entries.filter((e) => e.level === "error").map((e) => `${e.line} ${e.code} ${e.text}`);

  it("VER6-U6-TEXT: měřit díry před a po `upravit \"Pole 1\" spacingMode=total` (i EN / DE / JSON řádek) = tytéž polohy X 10/30/50/70/90", async () => {
    const doc = JSON.stringify({
      app: "mnastrojarna-cad",
      version: 2,
      name: "PoleU6",
      material: "ocel",
      features: [
        { id: "b", name: "Kvádr 1", type: "box", size: [120, 30, 10], position: [0, 0, 0], centered: false, mode: "new" },
        { id: "h", name: "Díra 1", type: "hole", position: [10, 15, 10], axis: "Z", flip: false, diameter: 5, depth: 0, cbDiameter: 0, cbDepth: 0 },
        { id: "pl", name: "Pole 1", type: "pattern", featureId: "h", kind: "linear", count: 5, spacing: 20, direction: [1, 0, 0] },
      ],
    });
    const xs = (full: string, line: number) => {
      const block = full.split("\n").slice(full.split("\n").findIndex((l) => l.startsWith(`= L${line} measure`)));
      return block
        .slice(1, 6)
        .map((l) => /from=([-\d.]+),/.exec(l)?.[1])
        .map(Number);
    };
    const { r, full } = await run([doc, "měřit díry", 'upravit "Pole 1" spacingMode=total', "měřit díry", 'edit "Pole 1" spacingMode=step', "měřit díry", 'bearbeiten "Pole 1" spacingMode=gesamt', JSON.stringify({ cmd: 'upravit "Pole 1" spacingMode=krok' }), "měřit díry"].join("\n"));
    expect(errs(r)).toEqual([]);
    for (const l of [2, 4, 6, 9]) expect(xs(full, l)).toEqual([10, 30, 50, 70, 90]);
  }, 120_000);

  it("VER6-SLOT-NACTENI: JSON řádek + stav + kontrola sestava → ⚠ mate.in-conflict s důvodem; stav i kontrola důvod uvedou", async () => {
    const { r, short, full } = await run([slotDoc(), "stav", "kontrola sestava"].join("\n"));
    expect(errs(r)).toEqual([]);
    const why = "vazba Drážka: oba konce drážky jsou tatáž plocha (osy splývají)";
    // ⚠ na řádku `stav` (jednou – kontrola ani konec běhu ji nezopakují)
    const w = r.entries.filter((e) => e.code === "mate.in-conflict");
    expect(w.map((e) => [e.line, e.level])).toEqual([[2, "warn"]]);
    expect(w[0].text).toMatch(/^vazba 2 Drážka „Čep“ F1 → „Deska“ F9\+F9 · poloha 0 mm v konfliktu: vazba Drážka: oba konce drážky jsou tatáž plocha/);
    expect(short).toMatch(/^MNCAD\/1 OK .* warn=1 /m);
    // řádek „Vazby:“ stavu a text kontroly sestavy nesou týž důvod (dřív jen „Vazby: 2 (1 ok, 1 konflikt)“ a „vazby 1 z 2 ok“)
    const st = r.entries.find((e) => e.line === 2 && e.level === "measure" && e.code === "status")?.detail ?? "";
    expect(st).toMatch(/Vazby: 2 \(1 ok, 1 konflikt\)\n ⚠ vazba 2 Drážka „Čep“ F1 → „Deska“ F9\+F9 · poloha 0 mm v konfliktu: vazba Drážka: oba konce/);
    expect(full).toMatch(new RegExp(`vazby 1 z 2 ok \\(vazba 2 Drážka „Čep“ F1 → „Deska“ F9\\+F9 · poloha 0 mm v konfliktu: ${why.replace(/[()]/g, "\\$&")}`));
  }, 120_000);

  it("VER6-SLOT-NACTENI: samotné načtení (JSON řádek / otevřít \"…mncad\") vydá ⚠ s důvodem; platná drážka (různé konce) bez ⚠; EN text", async () => {
    const a = await run(slotDoc());
    expect(a.r.entries.filter((e) => e.code === "mate.in-conflict").map((e) => [e.line, e.level, /tatáž plocha/.test(e.text)])).toEqual([[null, "warn", true]]);
    const b = await run('otevřít "spor.mncad"\nkontrola sestava', { "spor.mncad": slotDoc() });
    expect(b.r.entries.filter((e) => e.code === "mate.in-conflict").map((e) => [e.line, /tatáž plocha/.test(e.text)])).toEqual([[2, true]]);
    // druhý konec drážky = jiná válcová plocha: vazba ok, žádné ⚠ (pravidlo chytá jen skutečný konflikt)
    const ok = await run([slotDoc(6), "stav", "kontrola sestava"].join("\n"));
    expect(ok.r.entries.some((e) => e.code === "mate.in-conflict")).toBe(false);
    expect(ok.full).toMatch(/Vazby: 2 \(2 ok\)/);
    setLang("en");
    try {
      const en = await run([slotDoc(), "status"].join("\n"));
      expect(en.full).toMatch(/Mates: 2 \(1 ok, 1 conflict\)\n {2}⚠ mate 2 Slot „Čep“ F1 → „Deska“ F9\+F9 · position 0 mm in conflict: Slot mate: both slot ends are the same face/);
      expect(en.r.entries.find((e) => e.code === "mate.in-conflict")?.text).toMatch(/^mate 2 Slot .* in conflict: Slot mate: both slot ends are the same face/);
    } finally {
      setLang("cs");
    }
  }, 120_000);
});
