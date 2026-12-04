/**
 * Vlna 24, kolo 4, stopa x2 – zpřesnění p-křivek a průsečnic hran při zápisu STEP (formats/step-pcurves.ts), jedno místo
 * pro všechny cesty exportu (writeStepFile: text, CLI, HTTP, JSON, window.mncad, menu).
 *
 * Čtečka STEP (OCCT) odhadne toleranci hrany z 23 vzorků p-křivky proti 3D křivce a přesnost uvedenou v souboru
 * (UNCERTAINTY) nepoužije; přesná kontrola pak mezi vzorky najde odchylku nad tolerancí → vadná plocha. Oprava: p-křivky
 * hran s odchylkou nad 7e-8 mm se před zápisem nahradí přesnějšími (B-splajn z projekce 3D křivky), hrana s geometrickou
 * mezerou mezi plochami dostane novou 3D křivku i obě p-křivky z bodů přesné průsečnice. Hrana, kde průsečnice neexistuje
 * (záplata rohu setbacku se zaoblení jen dotýká), zůstane – soubor dál ✗ s příčinou.
 * Neutrální geometrie: válec se závitem šroubovicí, válec s prvkem Závit, zkrut s kopulí (průnik), kvádr se zaoblením,
 * kvádr se setbackem.
 */
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import { setLang } from "../i18n";
import { buildDoc } from "../build";
import { exactCheck, solidsVolume } from "../check";
import { writeStepFile } from "../formats/export";
import { markStepRefine, readStepRefine, readStepUncertainty, refinePcurves } from "../formats/step-pcurves";
import { memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";
import type { CadDoc } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const docOf = async (text: string): Promise<CadDoc> => {
  if (text.startsWith("{")) return JSON.parse(text) as CadDoc;
  const ws = new MemoryWorkspace();
  await runReport(ws, text, { ...host(), inputs: memoryFileSource({}) });
  return ws.present();
};
const bodyOf = async (text: string) => (await buildDoc(await docOf(text))).body as r.Shape3D;
const stats = (s: r.AnyShape) => {
  const x = exactCheck(s);
  return { valid: x.valid, bad: x.badFaces, faces: x.faces, vol: solidsVolume(s) };
};
const reload = async (bytes: Uint8Array) => stats((await r.importSTEP(new Blob([bytes as BlobPart]))) as r.Shape3D);

const THREAD = 'nový díl "Válec A"\nválec 30 12\nprvek surf.helixSweep profile=thread60 thread=M30×2 side=external turns=5 lefthand=1 mode=cut';
const THREAD_FEATURE = 'nový díl "Válec B"\nválec 18 30\nzávit M18×1,5 délka 20 v 0 0 10 šroubovice';
const DOME = JSON.stringify({
  app: "mnastrojarna-cad", version: 2, kind: "part", name: "Zkrut K", material: "ocel",
  features: [
    { id: "s1", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XY", offset: 0 }, entities: [{ id: "r1", type: "rect", cx: 0, cy: 0, w: 12, h: 8, r: 0, angle: 0 }], constraints: [], dims: [] },
    { id: "t1", name: "Zkrut 1", type: "ext", ext: "adv.twist", data: { sketch: "s1", height: 40, angle: -180, mode: "add" } },
    { id: "d1", name: "Kopule 1", type: "ext", ext: "adv.dome", data: { faces: [5], height: 2, radius: 8, mode: "intersect" } },
  ],
});

describe("záznam o zpřesnění v hlavičce STEP", () => {
  const HEAD = "ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Open CASCADE Model'),'2;1');\nFILE_NAME('a','2026-01-01',(''),(''),'','','');\nENDSEC;\nDATA;\n#1=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(2.E-06),#2,'distance_accuracy_value','confusion accuracy');\n#3=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(5.E-06),#2,'x','y');\nENDSEC;\nEND-ISO-10303-21;\n";
  const bytes = new TextEncoder().encode(HEAD);
  it("markStepRefine / readStepRefine: hrany, p-křivky, odchylka před/po, počet nových 3D křivek (volitelný)", () => {
    expect(readStepRefine(bytes)).toBeNull();
    const a = markStepRefine(bytes, { edges: 11, pcurves: 21, devBefore: 6.84e-7, devAfter: 6.46e-8 });
    expect(new TextDecoder().decode(a)).toMatch(/FILE_DESCRIPTION\(\('Open CASCADE Model','MN CAD pcurve-refine edges=11 pcurves=21 dev-before=6\.84e-7 dev-after=6\.46e-8 mm'\),'2;1'\);/);
    expect(readStepRefine(a)).toEqual({ edges: 11, pcurves: 21, devBefore: 6.84e-7, devAfter: 6.46e-8, curves3d: 0 });
    const b = markStepRefine(bytes, { edges: 26, pcurves: 52, devBefore: 5.9e-5, devAfter: 6.4e-8, curves3d: 4 });
    expect(readStepRefine(b)).toEqual({ edges: 26, pcurves: 52, devBefore: 5.9e-5, devAfter: 6.4e-8, curves3d: 4 });
  });
  it("readStepUncertainty: přesnost uvedená v souboru = největší UNCERTAINTY (sestava: kontext na těleso)", () => {
    expect(readStepUncertainty(bytes)).toBe(5e-6);
    expect(readStepUncertainty(new TextEncoder().encode("DATA;\nENDSEC;\n"))).toBeNull();
  });
});

describe("x2: soubor STEP po zpětném načtení přesně platný (bez přepočtu tolerancí), objem beze změny", () => {
  it("závit šroubovicí M30×2 levý: bez zpřesnění vadné plochy, se zpřesněním 0; odchylka p-křivek pod 1e-7 mm; přesnost v souboru ≤ 0,01 mm", { timeout: 300_000 }, async () => {
    const body = await bodyOf(THREAD);
    const m = stats(body);
    expect(m.valid).toBe(true);
    const old = await reload(writeStepFile(body, undefined, { refine: false }));
    expect(old.valid).toBe(false); // stav před stopou x2 (8 z 12 vadných ploch)
    expect(old.bad).toBeGreaterThan(0);
    const bytes = writeStepFile(body);
    const f = await reload(bytes);
    expect(f).toMatchObject({ valid: true, bad: 0, faces: m.faces });
    expect(Math.abs(f.vol - m.vol) / m.vol).toBeLessThan(1e-7);
    const note = readStepRefine(bytes)!;
    expect(note.edges).toBeGreaterThan(0);
    expect(note.devBefore).toBeGreaterThan(1e-7);
    expect(note.devAfter).toBeLessThan(1e-7);
    expect(readStepUncertainty(bytes)!).toBeLessThanOrEqual(0.01);
  });
  it("prvek Závit M18×1,5 (mezera mezi plochami ~6e-5 mm): hrany dostanou novou 3D křivku průsečnice, soubor přesně platný", { timeout: 300_000 }, async () => {
    const body = await bodyOf(THREAD_FEATURE);
    const m = stats(body);
    const bytes = writeStepFile(body);
    const note = readStepRefine(bytes)!;
    expect(note.curves3d).toBeGreaterThan(0);
    expect(note.devBefore).toBeGreaterThan(1e-5);
    expect(note.devAfter).toBeLessThan(1e-7);
    const f = await reload(bytes);
    expect(f).toMatchObject({ valid: true, bad: 0, faces: m.faces });
    // nová průsečnice posune okraje ploch nejvýš o mezeru (~6e-5 mm): rozdíl objemu 2,0e-3 mm³ = 2,8e-7 relativně. To je pod
    // šumem výpočtu objemu jádra na plochách závitu – výchozí a adaptivní integrace (Gauss–Kronrod) téhož nezměněného
    // modelu se liší o 4e-7 relativně; brána exportu porovnává s mezí 1e-3 (CHECK_VOLUME_REL)
    expect(Math.abs(f.vol - m.vol) / m.vol).toBeLessThan(1e-6);
  });
  it("kopule průnikem na zkrutu: soubor přesně platný, objem beze změny", { timeout: 300_000 }, async () => {
    const body = await bodyOf(DOME);
    const m = stats(body);
    const bytes = writeStepFile(body);
    expect(readStepRefine(bytes)?.edges ?? 0).toBeGreaterThan(0);
    const f = await reload(bytes);
    expect(f).toMatchObject({ valid: true, bad: 0 });
    expect(Math.abs(f.vol - m.vol) / m.vol).toBeLessThan(1e-7);
  });
});

describe("x2: bez regrese – co už bylo ✓, se nemění; co opravit nejde, zůstane ✗", () => {
  it("kvádr se zaoblením: nic ke zpřesnění (refinePcurves null), soubor beze záznamu, stejná velikost, objem stejný", { timeout: 120_000 }, async () => {
    const body = await bodyOf('nový díl "Kvádr Z"\nkvádr 40 30 20\nzaoblit 2');
    expect(refinePcurves(body)).toBeNull();
    const a = writeStepFile(body);
    const b = writeStepFile(body, undefined, { refine: false });
    expect(readStepRefine(a)).toBeNull();
    expect(a.length).toBe(b.length);
    const [fa, fb] = [await reload(a), await reload(b)];
    expect(fa).toEqual(fb);
    expect(fa.valid).toBe(true);
  });
  // x3a (TXT-01): záplata rohu je Coonsova plocha s přesnými hranicemi a p-křivky se zpřesní už při stavbě – zápis nemá co
  // zpřesňovat a soubor je po načtení přesně platný (dřív: záplata se zaoblení jen dotýkala, soubor dál přesně neplatný)
  it("setback na všech hranách: p-křivky přesné už v modelu – soubor beze změny a po načtení přesně platný", { timeout: 300_000 }, async () => {
    const body = await bodyOf('nový díl "Kvádr S"\nkvádr 60 40 20\nzaoblit 3 setback 6');
    expect(refinePcurves(body)).toBeNull();
    const bytes = writeStepFile(body);
    expect(readStepRefine(bytes)).toBeNull();
    const f = await reload(bytes);
    expect(f.valid).toBe(true);
    expect(f.bad).toBe(0);
  });
});
