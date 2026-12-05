/**
 * Vlna 24, kolo 10 – stopa s (text, sestava, pohyb) nad skutečným jádrem (OCCT v procesu). Vlastní neutrální geometrie.
 *
 *  * VER6-U6-TEXT – `upravit "Pole 1" spacingMode=total` (CZ / EN / DE / JSON řádek): `měřit díry` před i po = tytéž polohy.
 *  * VER6-SLOT-NACTENI – načtený model s vazbou Drážka, jejíž oba konce jsou tatáž plocha: načtení (JSON řádek / otevřít),
 *    `stav` i `kontrola sestava` vydají ⚠ mate.in-conflict s důvodem; řádek „Vazby:“ i text kontroly důvod uvedou.
 *  * VER6-VULE-MINIMUM – nulová vůle mezi kroky (jádro zlomek dráhy nevrátí): graf vůle i `pohyb přejít minimum` = místo
 *    kontaktu (s kolizemi = mezipoloha z clash.real, bez nich = první dotyk), ne střed úseku (t = 1 s, skutečná vůle 10 mm).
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

  it("VER6-VULE-MINIMUM: graf vůle i `pohyb přejít minimum` v místě kontaktu (s kolizemi = clash.real, bez nich = první dotyk)", async () => {
    const script = (kolize: boolean) =>
      [
        'nový díl "Podložka"',
        "kvádr 100 80 10",
        'nový díl "Trn"',
        "kvádr 20 20 40",
        'nová sestava "Zdvih"',
        'vložit "Podložka" ukotvit',
        'vložit "Trn" v 40 30 50',
        'sestava vazba vzdálenost "Trn" spodní "Podložka" horní hodnota 40 název "POSUV"',
        "sestava vazby přepočítat",
        `pohyb motor lineární vazba "POSUV" 40..-160 kroky 1${kolize ? " kolize" : ""}`,
        'pohyb vůle "Podložka" "Trn" min 1',
        "pohyb graf vůle",
        "pohyb přejít minimum",
      ].join("\n");
    const zOf = (full: string) => Number(/\n\s*Trn \[40; 30; (-?[\d,]+)\]/.exec(full)?.[1].replace(",", "."));
    // s kolizemi: kontrola zjemní průnik do t = 0,5 s (motor -10) – minimum vůle grafu i skok tamtéž (dřív t = 1 s, Trn Z -50)
    const a = await run(script(true));
    expect(errs(a.r)).toEqual([]);
    const clash = a.r.entries.find((e) => e.code === "clash.real")?.text ?? "";
    expect(clash).toMatch(/zjemněno: poloha 0,25, t = 0,5 s, motory -10/);
    expect(a.full).toMatch(/„Podložka“ × „Trn“: min 0 \(t = 0,5 s\)/);
    expect(a.full).toMatch(/\n\s*40; 0 \(t = 0,5 s, zjemněno mezi kroky 0 a 1\); 110/);
    expect(a.full).toMatch(/Minimum vůle „Podložka“ × „Trn“: 0 mm mezi kroky 0 a 1 \(t = 0,5 s\)/);
    expect(zOf(a.full)).toBe(0);
    expect(a.full).not.toMatch(/t = 1 s/);
    // bez kolizí: první dotyk (motor 0 → t = 0,4 s, Trn Z 10, místo na horní ploše podložky)
    const b = await run(script(false));
    expect(errs(b.r)).toEqual([]);
    expect(b.full).toMatch(/„Podložka“ × „Trn“: min 0 \(t = 0,4 s\)/);
    expect(b.full).toMatch(/nejmenší 0 mm mezi kroky 0 a 1 \(po přímé dráze: poloha 0,2, t = 0,4 s, motory 0\) – místo \[40; 30; 10\]/);
    expect(zOf(b.full)).toBeCloseTo(10, 3);
  }, 180_000);
});
