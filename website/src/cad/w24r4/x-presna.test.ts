/**
 * Vlna 24, kolo 4, stopa x – TG2-PRESNA-KONTROLA, VER-TXT-01 / REG-3-2, REG-2-2: přesná kontrola exportovaného STEP po
 * zpětném načtení je JEDNA brána (agent-out.ts exportCheck) pro export (text, CLI, HTTP, JSON, GUI) i pro nový příkaz
 * `kontrola přesně step`. Rozhoduje soubor tak, jak ho načte příjemce: přesně neplatný soubor = ✗ out.reload-invalid,
 * nikdy „věrná kopie“ (dřív ✓ po přepočtu tolerancí → po otevření ⚠ geom.exact-invalid – dva různé verdikty téhož souboru).
 * Neutrální geometrie: válec se závitem, kvádr se setbackem, kvádr se synteticky poškozenou hranou v souboru STEP
 * (w24r8/step-damage.ts – vlna 24 kolo 8 xa), kvádr, kvádr s anuloidem.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { parseCheckLine } from "../agent-check";
import { exportCheck } from "../agent-out";
import { writeDocFormat } from "../engine/files";
import { memoryFileSink, memoryFileSource, type EngineHost, type MemoryFiles } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";
import { damagedStepKernel } from "../w24r8/step-damage";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const run = async (text: string, inputs: Record<string, Uint8Array> = {}, damaged = false) => {
  const ws = new MemoryWorkspace();
  const base = host();
  const h = { ...base, kernel: damaged ? damagedStepKernel(base.kernel) : base.kernel, inputs: memoryFileSource(inputs) };
  const r = finalizeReport(await runReport(ws, text, h), { full: true });
  return { r, ws, h, out: (h.files as MemoryFiles).files };
};

const THREAD = 'nový díl "Válec se závitem"\nválec 30 12\nprvek surf.helixSweep profile=thread60 thread=M30×2 side=external turns=5 lefthand=1 mode=cut';
const SETBACK = 'nový díl "Kvádr se setbackem"\nkvádr 60 40 20\nzaoblit 3 setback 6';
/**
 * Vzorek přesně neplatného souboru (model přesně platný, STEP po načtení ne): kvádr, jehož zápis STEP synteticky poškodí
 * jednu hranu (`damagedStepKernel`, 2 z 6 ploch vadné). Dřív skutečné díly – setback (do x3a), zaoblený kužel (do kola 8
 * xa, RES7-XV-KUZEL: vřetenový anuloid se teď zapíše přesně a soubor projde) – test brány by s každou opravou zápisu
 * přišel o vstup; záměrně poškozený soubor zůstane vadný vždy.
 */
const DAMAGED = 'nový díl "Kvádr V"\nkvádr 40 30 20';

describe("parser: kontrola přesně step", () => {
  it("volba step / stp zapne i přesnou kontrolu tělesa; EN / DE", () => {
    const cmd = (l: string) => parseCheckLine(l)?.cmd as { exact?: boolean; step?: boolean; target?: unknown };
    expect(cmd("kontrola přesně step")).toMatchObject({ exact: true, step: true });
    expect(cmd("kontrola step")).toMatchObject({ exact: true, step: true });
    expect(cmd("kontrola sestava přesně step")).toMatchObject({ exact: true, step: true, target: "assembly" });
    expect(cmd("check exact step")).toMatchObject({ exact: true, step: true });
    expect(cmd("prüfen genau stp")).toMatchObject({ exact: true, step: true });
    expect(cmd("kontrola přesně").step).toBeUndefined();
  });
});

describe("TG2-PRESNA-KONTROLA: jedna brána – soubor, jak ho načte příjemce", () => {
  // vlna 24 kolo 4, x2 (QA3-B26, DA-008): p-křivky hran závitu se při zápisu STEP zpřesní (formats/step-pcurves.ts) – soubor
  // po zpětném načtení přesně platný; dřív ✗ out.reload-invalid (8 z 12 vadných ploch). Táž brána, týž verdikt obou cest.
  it("závit M30×2: export i kontrola přesně step ✓ věrná kopie se zpřesněnými p-křivkami (check=ok), soubor po načtení přesně platný", { timeout: 300_000 }, async () => {
    const { r, ws, h } = await run(`${THREAD}\nexport step\nkontrola přesně step`);
    const full = r.full ?? "";
    const ok = full.match(/^✓ L\d kontrola STEP: .* → věrná kopie modelu · p-křivky zpřesněny při zápisu: hran \d+ \(odchylka 3D křivek od ploch [\d,]+e-7 → [\d,]+e-8 mm\), přesnost uvedená v souboru [\d,]+e-\d mm/gm);
    expect(ok?.length, full).toBe(2);
    expect(full).not.toMatch(/out\.reload-invalid|out\.check-failed/);
    expect(r.protocol).toMatch(/check=ok/);
    // doklad z geometrie: model i soubor po načtení (bez přepočtu tolerancí) přesně platné, objem souboru = objem modelu
    const d = ws.present();
    const { model, file } = await h.kernel.exportStats(d, new Uint8Array(await h.kernel.exportFile(d, "step")), "step");
    expect(model.validExact).toBe(true);
    expect(file.validExact).toBe(true);
    expect(file.badFaces ?? 0).toBe(0);
    expect(file.refinedEdges).toBeGreaterThan(0);
    expect(file.refinedDevAfter!).toBeLessThan(1e-7);
    expect(Math.abs(file.volume - model.volume) / model.volume).toBeLessThan(1e-8);
  });

  // vlna 24 kolo 4, x3a (TXT-01): záplata rohu setbacku = Coonsova plocha s přesnými hranicemi – soubor po načtení přesně
  // platný → ✓ ve všech cestách (dřív ✗ 8/26). Vzorek přesně neplatného souboru pro jednu bránu je teď synteticky poškozený
  // soubor (DAMAGED; kolo 8 xa – zaoblený kužel už projde).
  it("VER-TXT-01 (x3a): setback na všech hranách – export ✓ věrná kopie, po otevření téhož souboru přesně platné, opakovaný export ✓", { timeout: 300_000 }, async () => {
    const a = await run(`${SETBACK}\nexport step "sb"\nkontrola přesně step`);
    const fa = a.r.full ?? "";
    expect(fa.match(/→ věrná kopie modelu/g)?.length, fa).toBe(2);
    expect(fa).not.toMatch(/out\.reload-invalid|out\.check-failed/);
    expect(a.r.protocol).toMatch(/check=ok/);
    const d = a.ws.present();
    const { model, file: st } = await a.h.kernel.exportStats(d, new Uint8Array(await a.h.kernel.exportFile(d, "step")), "step");
    expect(model.validExact).toBe(true);
    expect(st.validExact).toBe(true);
    expect(st.badFaces ?? 0).toBe(0);
    expect(st.faces).toBe(26);
    const file = [...a.out.values()].find((f) => /\.step$/i.test(f.file.name));
    expect(file, fa).toBeTruthy();
    const b = await run('otevřít "sb.step"\nkontrola přesně', { "sb.step": file!.data });
    expect(b.r.full ?? "").toMatch(/valid=1 vcheck=exact/);
    const c = await run('otevřít "sb.step"\nexport step', { "sb.step": file!.data });
    expect(c.r.full ?? "").toMatch(/→ věrná kopie modelu/);
    expect(c.r.full ?? "").not.toMatch(/out\.reload-invalid/);
  });

  it("REG-3-2: přesně neplatný soubor (synteticky poškozený zápis) – export ✗ a po otevření téhož souboru ✗ (jeden pravdivý verdikt, nikdy ✓ a pak ✗)", { timeout: 300_000 }, async () => {
    const a = await run(`${DAMAGED}\nexport step "kz"`, {}, true);
    const fa = a.r.full ?? "";
    expect(fa).toMatch(/✗ L\d+ out\.reload-invalid /);
    expect(fa).not.toMatch(/→ věrná kopie modelu/);
    expect(a.r.protocol).toMatch(/files=0/);
    expect(fa).toMatch(/valid=1 vcheck=exact/); // model přesně platný – vadný je soubor
    expect(a.out.size).toBe(0);
    // Stejná brána pro souhrnný výstup --formats step.
    const files = memoryFileSink();
    const notes: string[] = [];
    expect(await writeDocFormat({ ...a.h, files }, a.ws, a.ws.present(), "step", (n) => notes.push(n.code))).toEqual([]);
    expect(files.files.size).toBe(0);
    expect(notes).toContain("out.reload-invalid");
    // Výslovný režim bez kontroly dovolí získat vzorek pro ověření v cílovém CADu.
    const probe = await run(`${DAMAGED}\nexport step "kz" bez kontroly`, {}, true);
    const file = [...probe.out.values()].find((f) => /\.step$/i.test(f.file.name));
    expect(file, fa).toBeTruthy();
    const b = await run('otevřít "kz.step"\nkontrola přesně', { "kz.step": file!.data });
    expect(b.r.full ?? "").toMatch(/valid=0 vcheck=exact/);
    const c = await run('otevřít "kz.step"\nexport step', { "kz.step": file!.data });
    expect(c.r.full ?? "").toMatch(/✗ L\d+ out\.reload-invalid /);
    expect(c.r.full ?? "").not.toMatch(/→ věrná kopie modelu/);
  });

  it("kvádr: export ✓ věrná kopie a kontrola přesně step ✓ věrná kopie (žádný nález)", { timeout: 300_000 }, async () => {
    const { r } = await run('nový díl "Kvádr"\nkvádr 40 30 20\nexport step\nkontrola přesně step');
    const full = r.full ?? "";
    expect(full.match(/→ věrná kopie modelu/g)?.length, full).toBe(2);
    expect(full).not.toMatch(/out\.reload-invalid|out\.check-failed/);
    expect(r.protocol).toMatch(/check=ok/);
  });

  it("REG-2-2: kvádr + anuloid sjednocené jako dvě tělesa – STEP nese obě tělesa (plocha anuloidu bez hran se v souboru neztratí)", { timeout: 300_000 }, async () => {
    const { r, ws, h } = await run('nový díl "Kvádr a anuloid"\nkvádr 20 20 20\nskica XY: kružnice 4 v 40 0\nrotovat 360 osa Y\nexport step');
    const d = ws.present();
    const { model, file } = await h.kernel.exportStats(d, new Uint8Array(await h.kernel.exportFile(d, "step")), "step");
    expect(model.solids).toBe(2);
    expect(file.solids).toBe(2);
    expect(Math.abs(file.volume - model.volume) / model.volume).toBeLessThan(1e-3);
    expect(r.full ?? "").toMatch(/→ věrná kopie modelu/);
  });
});

describe("TV-049 / TG2-PRESNA-KONTROLA: kopule – plocha rotace elipsy přežije zpětné načtení STEP", () => {
  it("kopule odebrat / přidat (R 2, h 2 i 3) na kvádru: STEP = model (objem, obálka) a přesně platný → ✓ věrná kopie; dřív plocha kopule po načtení vadná a objem jiný", { timeout: 300_000 }, async () => {
    const { r } = await run(
      [
        'nový díl "Kvádr s důlkem"\nkvádr 20 20 10\nprvek adv.dome faces=[5] height=2 radius=2 mode="cut"\nkontrola přesně step',
        'nový díl "Kvádr s důlkem B"\nkvádr 20 20 10\nprvek adv.dome faces=[5] height=3 radius=2 mode="cut"\nkontrola přesně step',
        'nový díl "Kvádr s kopulí"\nkvádr 20 20 10\nprvek adv.dome faces=[5] height=2 radius=2 mode="add"\nkontrola přesně step',
      ].join("\n"),
    );
    const full = r.full ?? "";
    expect(full.match(/^✓ L\d+ kontrola STEP: .* → věrná kopie modelu$/gm)?.length, full).toBe(3);
    expect(full).not.toMatch(/out\.check-failed|out\.reload-invalid/);
    // kopule přidat: obálka souboru nese vrchol kopule (20 × 20 × 12), dřív 20 × 20 × 10
    expect(full).toMatch(/objem 4\s017 mm³ \(rozdíl 0,0000 %\), obálka 20,00 × 20,00 × 12,00 mm/);
  });
  it("objem kopule beze změny (přesná kuželosečka jako racionální B-splajn): úběr = 2/3·π·R²·h", { timeout: 300_000 }, async () => {
    const { ws, h } = await run('nový díl "Kvádr s důlkem"\nkvádr 20 20 10\nprvek adv.dome faces=[5] height=3 radius=2 mode="cut"');
    const m = await h.kernel.build(ws.present());
    expect(Math.abs(m.metrics!.volume - (4000 - (2 / 3) * Math.PI * 4 * 3))).toBeLessThan(1e-4);
  });
});

describe("TG2-PRESNA-KONTROLA: přesná kontrola souboru má přednost před výstrahou o volných plochách", () => {
  const box: [[number, number, number], [number, number, number]] = [[0, 0, 0], [60, 60, 22]];
  const m = { solids: 1, freeShells: 0, freeFaces: 2, volume: 20_785, bbox: box, valid: true, validExact: true, faces: 9, maxTol: 1e-5 };
  it("těleso + volné plochy, soubor přesně neplatný (výplň / CV) → ✗ out.reload-invalid i s údajem o volných plochách; přesně platný → ⚠ out.free-surfaces", () => {
    const f = { solids: 1, freeShells: 2, freeFaces: 0, volume: 20_785, bbox: box, valid: true, validExact: false, badFaces: 1, badFaceIds: [9], faces: 9 };
    const c = exportCheck(m, f, "STEP");
    expect(c).toMatchObject({ ok: false, level: "error", code: "out.reload-invalid", validCheck: "exact" });
    expect(c.line).toMatch(/^✗ kontrola STEP: .*vadných ploch 1 z 9 .*\[v souboru: plochy F9\] · soubor obsahuje vedle těles \(1\) i plochy mimo tělesa/);
    const ok = exportCheck(m, { ...f, validExact: true, badFaces: 0, badFaceIds: undefined }, "STEP");
    expect(ok).toMatchObject({ ok: false, level: "warn", code: "out.free-surfaces" });
  });
  it("jen plochy (bez tělesa), soubor přesně neplatný → ✗ out.no-solid s údajem o vadných plochách", () => {
    const c = exportCheck({ ...m, solids: 0, volume: 0 }, { solids: 0, freeShells: 1, freeFaces: 0, volume: 0, bbox: box, valid: true, validExact: false, badFaces: 1, badFaceIds: [1], faces: 1 }, "STEP");
    expect(c).toMatchObject({ level: "error", code: "out.no-solid" });
    expect(c.line).toMatch(/plochy souboru po zpětném načtení navíc NEPROJDOU úplnou přesnou kontrolou platnosti: vadných ploch 1 z 1 \[v souboru: plochy F1\]$/);
  });
});
