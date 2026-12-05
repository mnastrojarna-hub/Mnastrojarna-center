/**
 * Vlna 24, kolo 8 (xb) – RES7-XV-PRUZINA: tlačná pružina s broušenými konci (výchozí) → export STEP ✓ věrná kopie.
 *
 * Dřív: model přesně platný, soubor STEP po zpětném načtení 1–2 vadné plochy drátu (d 2 De 20 L0 50 n 8 → 2/9,
 * d 2 De 16 L0 38 n 6 → 1/9, sestava s takovou pružinou 2/18) → ✗ out.reload-invalid. Příčina: průsečnice roviny broušení
 * s tažením drátu je aproximace s odchylkou 3D křivky od plochy až 7e-7 mm; STEP tolerance hran nenese a čtečka je
 * odhadne z 23 bodů na hranu – mezi nimi je odchylka větší. Oprava při stavbě pružiny (ext/springs-exact.ts): p-křivky na
 * rovinách se uloží do hran a průsečnice dostanou přesnou 3D křivku i obě p-křivky (zpřesnění z formats/step-pcurves beze
 * změny); hustě změřená odchylka hran je pod 1e-7 mm. Bez opravy tyto testy padají (soubor po načtení přesně neplatný).
 * Vlastní neutrální geometrie (pružiny, deska); tažná pružina byla platná už dřív – hlídá, že se nic nezhoršilo.
 */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { setLang } from "../i18n";
import { buildDoc } from "../build";
import { exactCheck, solidsVolume } from "../check";
import { writeStepFile } from "../formats/export";
import { compressionSolid, piecesSolid } from "../ext/springs-kernel";
import { compressionSpec, extensionPieces } from "../springs";
import { maxEdgeDeviation, SPRING_EDGE_DEV } from "../ext/springs-exact";
import { memoryFileSource, type EngineHost, type MemoryFiles } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const run = async (text: string, inputs: Record<string, Uint8Array> = {}) => {
  const ws = new MemoryWorkspace();
  const h = { ...host(), inputs: memoryFileSource(inputs) };
  const rep = finalizeReport(await runReport(ws, text, h), { full: true });
  return { r: rep, ws, h, out: (h.files as MemoryFiles).files };
};

/** soubor STEP tělesa po zpětném načtení: přesná kontrola + objem (bez přepočtu tolerancí – tak, jak ho načte příjemce) */
const reload = async (shape: r.AnyShape) => {
  const back = (await r.importSTEP(new Blob([writeStepFile(shape) as BlobPart]))) as r.Shape3D;
  const x = exactCheck(back);
  return { valid: x.valid, bad: x.badFaces ?? 0, faces: x.faces, vol: solidsVolume(back) };
};

const SPRINGS = [
  "pružina tlačná d 2 De 20 L0 50 n 8",
  "pružina tlačná d 2 De 16 L0 38 n 6",
  "pružina tlačná d 2 De 20 L0 50 n 8 levé",
];

describe("RES7-XV-PRUZINA: tlačná pružina s broušenými konci – soubor STEP po načtení přesně platný, týž objem", () => {
  it.each(SPRINGS)("%s → model i soubor přesně platné, 0 vadných ploch, objem souboru = objem modelu", { timeout: 300_000 }, async (line) => {
    const ws = new MemoryWorkspace();
    await runReport(ws, `nový díl "Pružina"\n${line}`, { ...host(), inputs: memoryFileSource({}) });
    const body = (await buildDoc(ws.present())).body as r.Shape3D;
    const model = exactCheck(body);
    expect(model.valid).toBe(true);
    const vm = solidsVolume(body);
    const f = await reload(body);
    expect(f, line).toMatchObject({ valid: true, bad: 0, faces: model.faces });
    expect(Math.abs(f.vol - vm) / vm).toBeLessThan(1e-3);
  });

  it("jádro: hrany broušené pružiny hustě (1 000 bodů) do 8e-8 mm – mez, kterou čtečka STEP pokryje i mezi 23 body", () => {
    const s = compressionSolid(compressionSpec({ d: 2, D: 18, n: 8, L0: 50, ends: "ground" }));
    expect(exactCheck(s).valid).toBe(true);
    expect(maxEdgeDeviation(s)).toBeLessThanOrEqual(SPRING_EDGE_DEV);
  });

  it("export step textem: ✓ věrná kopie modelu (check=ok), po otevření téhož souboru přesně platné a týž objem", { timeout: 300_000 }, async () => {
    const a = await run(`nový díl "Pružina A"\n${SPRINGS[0]}\nexport step "pa"`);
    const fa = a.r.full ?? "";
    expect(fa).toMatch(/→ věrná kopie modelu/);
    expect(fa).not.toMatch(/out\.reload-invalid|out\.check-failed/);
    expect(a.r.protocol).toMatch(/check=ok/);
    const file = [...a.out.values()].find((f) => /\.step$/i.test(f.file.name));
    expect(file, fa).toBeTruthy();
    const b = await run('otevřít "pa.step"\nkontrola přesně', { "pa.step": file!.data });
    expect(b.r.full ?? "").toMatch(/valid=1 vcheck=exact/);
  });

  it("sestava deska + pružina: export step ✓ věrná kopie, žádné out.reload-invalid", { timeout: 300_000 }, async () => {
    const text = [
      'nový díl "Deska"',
      "kvádr 100 80 10",
      'nový díl "Pružina B"',
      SPRINGS[0],
      'nová sestava "Sestava s pružinou"',
      'vložit "Deska" ukotvit',
      'vložit "Pružina B" v 50 40 10',
      'export step "sp"',
    ].join("\n");
    const a = await run(text);
    const fa = a.r.full ?? "";
    expect(fa).toMatch(/→ věrná kopie modelu/);
    expect(fa).not.toMatch(/out\.reload-invalid|out\.check-failed/);
  });

  it("tažná pružina (beze změny) – soubor po načtení přesně platný", { timeout: 120_000 }, async () => {
    const s = piecesSolid(extensionPieces({ d: 1.6, D: 10.4, turns: 12, loop: "german" }));
    expect(exactCheck(s).valid).toBe(true);
    const f = await reload(s);
    expect(f).toMatchObject({ valid: true, bad: 0 });
    expect(Math.abs(f.vol - solidsVolume(s)) / solidsVolume(s)).toBeLessThan(1e-3);
  });
});
