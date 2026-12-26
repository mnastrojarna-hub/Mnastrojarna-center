/**
 * Vlna 24 kolo 9, stopa xc – RES8-XA-POL, RES8-XA-K1, RES8-XA-K9: platný model → STEP po znovuotevření přesně platný
 * (0 vadných ploch), týž objem – ověřeno čtečkou jádra (STEPControl_Reader přes replicad) i druhou čtečkou
 * (occt-import-js, objem sítě). Opravy jsou v jednom místě exportu (writeStepFile), obecně podle geometrie:
 *  - POL (formats/step-seams.ts): koule s otvorem přes šev – drát plochy jde „výběžky“ po švu k pólům; zapisovač póly
 *    nezapíše a čtečka výběžky zahodí (objem 790 místo 13 347 mm³). Teď dostane plocha šev mimo otvory.
 *  - K1 (formats/step-tori.ts + tečný dotyk v step-pcurves.ts): zaoblení kvádr/koule je v jádře B-splajn s mezerou ke kouli
 *    až 3,3e-6 mm (kmitá po obvodu, čtečka ji z 23 bodů podcení) – teď se zapíše přesný anuloid dotýkající se obou sousedů.
 *  - K9 (formats/step-cusps.ts): hrot – okraj otvoru tečný k horní kružnici kužele; zaokrouhlení souboru (12 desetinných
 *    míst, polovrcholový úhel) posune p-křivku o 4e-12 a průsečík p-křivek se vzdálí 2e-6 mm od vrcholu. Teď se p-křivka
 *    těsně u vrcholu odkloní o 2e-3 rad (posun do 2e-8 mm).
 * Každá oprava je doložena ablací: táž cesta zápisu bez dané úpravy dává po načtení vadný soubor / jiný objem.
 * Neutrální geometrie a názvy.
 */
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { setLang } from "../i18n";
import { buildDoc } from "../build";
import { exactCheck, solidsVolume } from "../check";
import { writeStepFile } from "../formats/export";
import { conditionCusps } from "../formats/step-cusps";
import { refinePcurves } from "../formats/step-pcurves";
import { reseamSpheres } from "../formats/step-seams";
import { exactStepSurfaces } from "../formats/step-surfaces";
import { exactFilletTori } from "../formats/step-tori";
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

const bodyOf = async (text: string) => {
  const ws = new MemoryWorkspace();
  await runReport(ws, text, { ...host(), inputs: memoryFileSource({}) });
  return (await buildDoc(ws.present())).body as r.Shape3D;
};
const stats = (s: r.AnyShape) => {
  const x = exactCheck(s);
  return { valid: x.valid, bad: x.badFaces, faces: x.faces, vol: solidsVolume(s) };
};
const reload = async (bytes: Uint8Array) => stats((await r.importSTEP(new Blob([bytes as BlobPart]))) as r.Shape3D);
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
/** druhá čtečka: occt-import-js (jen síť) → objem sítě */
const occtVolume = async (bytes: Uint8Array) => {
  const require = createRequire(import.meta.url);
  const occt = await require("occt-import-js")();
  const res = occt.ReadStepFile(bytes, { linearUnit: "millimeter", linearDeflectionType: "absolute_value", linearDeflection: 0.001, angularDeflection: 0.05 });
  expect(res.success).toBe(true);
  let vol = 0;
  for (const m of res.meshes) {
    const p = m.attributes.position.array as number[];
    const ix = m.index.array as number[];
    for (let i = 0; i < ix.length; i += 3) {
      const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3];
      vol += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
    }
  }
  return vol;
};
/** cesta zápisu writeStepFile s vynechanou jednou úpravou (ablace) – tvar se zapíše bez dalších úprav */
const without = (body: r.AnyShape, skip: "tori" | "seam" | "cusp"): Uint8Array => {
  const surf = exactStepSurfaces(body);
  const tori = skip === "tori" ? null : exactFilletTori(surf?.shape ?? body);
  const base = tori?.shape ?? surf?.shape ?? body;
  const ref = refinePcurves(base);
  const seam = skip === "seam" ? null : reseamSpheres(ref?.shape ?? base);
  const cusp = skip === "cusp" ? null : conditionCusps(seam?.shape ?? ref?.shape ?? base);
  return writeStepFile(cusp?.shape ?? seam?.shape ?? ref?.shape ?? base, undefined, { refine: false });
};
const run = async (text: string, inputs: Record<string, Uint8Array> = {}) => {
  const ws = new MemoryWorkspace();
  const h = { ...host(), inputs: memoryFileSource(inputs) };
  const rep = finalizeReport(await runReport(ws, text, h), { full: true });
  return { r: rep, ws, h, out: (h.files as MemoryFiles).files };
};

const D2 = 'nový díl "Koule s otvorem"\nkoule 30\nválec 6 40 v 5 0 -20 odebrat';
const V6 = 'nový díl "Koule se dvěma otvory"\nkoule 30\nválec 6 40 v 5 0 -20 odebrat\nválec 6 40 v -5 0 -20 odebrat';
const K1 = 'nový díl "Kvádr s koulí"\nkvádr 20 20 10\nkoule 16 v 10 10 10\nzaoblit 1';
const K9 = 'nový díl "Kužel s otvorem"\nkužel 30 10 30\nválec 6 40 v 8 0 -5 odebrat';

describe("RES8-XA-POL: koule s otvorem přes šev – STEP po načtení přesně platný, týž objem (obě čtečky)", () => {
  for (const [name, text, vol] of [
    ["jeden otvor (D2)", D2, 13_347.1],
    ["dva otvory (V6)", V6, 12_557.0],
  ] as const) {
    it(name, { timeout: 300_000 }, async () => {
      const body = await bodyOf(text);
      const m = stats(body);
      expect(m.valid).toBe(true);
      expect(Math.abs(m.vol - vol)).toBeLessThan(0.5);
      const fix = reseamSpheres(body);
      expect(fix?.faces).toBe(1);
      fix?.shape.delete();
      const bytes = writeStepFile(body);
      const f = await reload(bytes);
      expect(f, JSON.stringify(f)).toMatchObject({ valid: true, bad: 0 });
      expect(rel(f.vol, m.vol)).toBeLessThan(1e-6);
      expect(rel(await occtVolume(bytes), m.vol)).toBeLessThan(1e-3);
      // ablace: bez nového švu čtečka jádra výběžky k pólům zahodí – objem jiný (D2 ≈ 790, V6 ≈ 1 580 mm³); occt-import-js
      // (jen síť) u D2 také, u V6 síť dopočte
      const g = await reload(without(body, "seam"));
      expect(rel(g.vol, m.vol), JSON.stringify(g)).toBeGreaterThan(0.5);
    });
  }
});

describe("RES8-XA-K1: kvádr + koule + zaoblit – zaoblení jako přesný anuloid, STEP po načtení přesně platný", () => {
  it("anuloid tečný k rovině i kouli; soubor 0 z 28 vadných, objem = model; bez anuloidu 1 vadná plocha (koule)", { timeout: 300_000 }, async () => {
    const body = await bodyOf(K1);
    const m = stats(body);
    expect(m).toMatchObject({ valid: true, bad: 0, faces: 28 });
    const fix = exactFilletTori(body);
    expect(fix?.faces).toBe(1);
    expect(rel(solidsVolume(fix!.shape), m.vol)).toBeLessThan(1e-6);
    fix?.shape.delete();
    const bytes = writeStepFile(body);
    // velký poloměr √80 (střed trubice: rovina z = 11 ∩ koule R 9), malý = poloměr zaoblení
    const tor = /TOROIDAL_SURFACE\('',#\d+,([0-9.]+),([0-9.]+)\)/.exec(new TextDecoder().decode(bytes));
    expect(tor).not.toBeNull();
    expect(Math.abs(Number(tor![1]) - Math.sqrt(80))).toBeLessThan(1e-6);
    expect(Math.abs(Number(tor![2]) - 1)).toBeLessThan(1e-6);
    const f = await reload(bytes);
    expect(f, JSON.stringify(f)).toMatchObject({ valid: true, bad: 0, faces: 28 });
    expect(rel(f.vol, m.vol)).toBeLessThan(1e-6);
    expect(rel(await occtVolume(bytes), m.vol)).toBeLessThan(1e-3);
    const g = await reload(without(body, "tori"));
    expect(g, JSON.stringify(g)).toMatchObject({ valid: false, bad: 1, faces: 28 });
  });
});

describe("RES8-XA-K9: kužel + otvor tečný k horní kružnici – hrot p-křivek, STEP po načtení přesně platný", () => {
  it("dva hroty odkloněny; soubor 0 ze 4 vadných, objem = model; bez odklonu vadné plochy", { timeout: 300_000 }, async () => {
    const body = await bodyOf(K9);
    const m = stats(body);
    expect(m).toMatchObject({ valid: true, bad: 0, faces: 4 });
    const fix = conditionCusps(body);
    expect(fix?.cusps).toBe(2);
    expect(stats(fix!.shape)).toMatchObject({ valid: true, bad: 0 });
    fix?.shape.delete();
    const bytes = writeStepFile(body);
    const f = await reload(bytes);
    expect(f, JSON.stringify(f)).toMatchObject({ valid: true, bad: 0, faces: 4 });
    expect(rel(f.vol, m.vol)).toBeLessThan(1e-6);
    expect(rel(await occtVolume(bytes), m.vol)).toBeLessThan(1e-3);
    const g = await reload(without(body, "cusp"));
    expect(g.valid, JSON.stringify(g)).toBe(false);
    expect(g.bad).toBeGreaterThan(0);
  });
});

describe("úpravy se netýkají dílů bez té vady (null = zapíše se tvar beze změny)", () => {
  it("kvádr, celá koule, válec se zaoblením, kužel s otvorem v ose", { timeout: 300_000 }, async () => {
    for (const text of ['nový díl "A"\nkvádr 20 20 10', 'nový díl "B"\nkoule 30', 'nový díl "C"\nválec 20 30\nzaoblit 2', 'nový díl "D"\nkužel 30 10 30\nválec 4 40 v 0 0 -5 odebrat']) {
      const body = await bodyOf(text);
      expect(reseamSpheres(body), text).toBeNull();
      expect(exactFilletTori(body), text).toBeNull();
      expect(conditionCusps(body), text).toBeNull();
    }
  });
});

describe("doklad otevřením: export → otevřít → kontrola přesně (0 vadných ploch), týž objem; export z otevřeného souboru ✓", () => {
  for (const [name, text, vol] of [
    ["koule s otvorem", D2, 13_347.1],
    ["kvádr s koulí a zaoblením", K1, 5040],
    ["kužel s otvorem", K9, 9628.4],
  ] as const) {
    it(name, { timeout: 300_000 }, async () => {
      const a = await run(`${text}\nexport step "dil"`);
      const fa = a.r.full ?? "";
      expect(fa, fa).toMatch(/→ věrná kopie modelu/);
      expect(fa).not.toMatch(/out\.reload-invalid|out\.check-failed/);
      const file = [...a.out.values()].find((f) => /\.step$/i.test(f.file.name));
      expect(file, fa).toBeTruthy();
      const b = await run('otevřít "dil.step"\nkontrola přesně\nexport step', { "dil.step": file!.data });
      const fb = b.r.full ?? "";
      expect(fb, fb).toMatch(/valid=1 vcheck=exact/);
      expect(fb).toMatch(/→ věrná kopie modelu/);
      expect(fb).not.toMatch(/out\.reload-invalid|out\.check-failed|geom\.exact-invalid/);
      const built = await b.h.kernel.build(b.ws.present());
      expect(Math.abs(built.metrics!.volume - vol)).toBeLessThan(1);
    });
  }
});
