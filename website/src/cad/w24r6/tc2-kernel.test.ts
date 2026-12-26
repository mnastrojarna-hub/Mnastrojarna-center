/**
 * Vlna 24, kolo 6 – stopa tc2: textové cesty nad skutečným jádrem (OCCT v procesu). Vlastní neutrální geometrie.
 * RPL-05_telesa (těleso číslem, zrcadlení celého tělesa přes díru, pravidlo hran na zkrutu), RPL-68_prurez_cv (sražení
 * s referenční plochou pravidlem), R4O2-14 (formařské nástroje i bez aplikace), R4O2-16 (jméno zrcadlového dílu),
 * RPL-PA_08 (rod hlášky o ztraceném vrcholu).
 */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatFull, formatShort } from "../engine/protocol";
import { runScript } from "../engine/run";
import type { CadDoc } from "../types";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");

describe("tc2 nad jádrem", async () => {
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const run = async (text: string) => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, text, host());
    return { r, ws, short: formatShort(r, { notes: true }), full: formatFull(r) };
  };
  const errs = (r: Awaited<ReturnType<typeof run>>["r"]) => r.entries.filter((e) => e.level === "error").map((e) => `${e.line} ${e.code} ${e.text}`);

  it("RPL-05_telesa a): `kopie těleso 2`, `sloučit 1 2` – číslo = pořadí tělesa (jako v návodu), ℹ které těleso to je", async () => {
    const { r, ws } = await run('nový díl "Blok"\nkvádr 60 40 20\nrozdělit XY odsazení 10 jako Vrch\nkopie těleso 2 posun 0 0 35 jako Navic\ntěleso 1\nsloučit 1 2\ntěleso 3');
    // po sloučení zbývají dvě tělesa – číslo mimo rozsah = ✗ se seznamem s čísly (ne „Těleso 3 v dílu není“ bez vodítka)
    expect(errs(r)).toEqual(["7 op.failed příkaz selhal: těleso „Těleso 3“ v dílu není – tělesa: 1 „Těleso 1“, 2 „Navic“"]);
    expect(formatShort(r, { notes: true })).toMatch(/^ℹ L4,L6 ×2 body\.by-number "Blok": těleso 2 = „Vrch“ \(2\. těleso dílu\)$/m);
    const f = ws.present().features;
    const copy = f.find((x) => x.type === "copyBody") as unknown as { source: string };
    const comb = f.find((x) => x.type === "combine") as unknown as { target: string; tool: string };
    expect(copy.source).toBe("Vrch");
    expect([comb.target, comb.tool]).toEqual(["Těleso 1", "Vrch"]);
  }, 120000);

  it("RPL-05_telesa b): zrcadlení celého souměrného tělesa zaplní díru – ⚠ přímo u zrcadlení s radou adv.mirrorFeatures", async () => {
    const { r, short } = await run('nový díl "Deska"\nkvádr 100 50 12 střed\ndíra 6 v 20 0 skrz\nzrcadlit YZ');
    expect(errs(r)).toEqual([]);
    const w = r.entries.find((e) => e.code === "feature.warning" && /zaplnilo díru/.test(e.text));
    expect(w?.line).toBe(4);
    expect(w?.text).toMatch(/Zrcadlení celého tělesa zaplnilo díru: „Díra 1“ .*Zrcadlit jen díru: prvek adv\.mirrorFeatures features="Díra 1" plane=YZ\./);
    // bez díry (nebo díra, kterou zrcadlený materiál nepřekryje) se nic nehlásí
    const ok = await run('nový díl "Deska2"\nkvádr 100 50 12\ndíra 6 v 20 25 skrz\nzrcadlit YZ');
    expect(ok.r.entries.some((e) => /zaplnilo díru/.test(e.text))).toBe(false);
    void short;
  }, 120000);

  it("RPL-05_telesa c): zkrut – pravidlo `horní;rovné` najde 4 horní hrany (hrany B-spline mají střed a směr)", async () => {
    const { r, short } = await run('nový díl "Zkrut"\nskica XY: obdélník 20 20\nprvek adv.twist sketch=$last height=30 angle=45\nprvek chamfer distance=1 edges=horní;rovné');
    expect(errs(r)).toEqual([]);
    expect(short).toMatch(/4 hran podle pravidla „horní rovné“|4 hran podle pravidla „horni rovne“/);
  }, 120000);

  it("RPL-68_prurez_cv: `srazit 2 úhel 30 plocha horní hrany horní` – referenční plocha pravidlem, ne chyba zápisu", async () => {
    const { r, ws, short } = await run('nový díl "Hranol"\nkvádr 40 30 20\nsrazit 2 úhel 30 plocha horní hrany horní');
    expect(errs(r)).toEqual([]);
    expect(short).toMatch(/Sražení 1 \(chamfer\) – 4 hran podle pravidla „horni“/);
    const ch = ws.present().features.find((f) => f.type === "chamfer") as unknown as { faceRef?: { kind: string; index: number } };
    expect(ch.faceRef?.kind).toBe("face");
    // plocha, která pravidlu neodpovídá jednoznačně, = ✗ s kandidáty (nic tiše)
    const amb = await run('nový díl "Hranol2"\nkvádr 40 30 20\nsrazit 2 úhel 30 plocha boční');
    expect(errs(amb.r).join("\n")).toMatch(/plocha|ploch/);
  }, 120000);

  it("R4O2-14: dělicí rovina, vyhazovače (seznam, díry, sestava) a chlazení počítá engine i bez aplikace – řez je ℹ ui.no-view", async () => {
    const { r, ws, short, full } = await run('nový díl "Forma"\nkvádr 100 60 20\ndělicí rovina\nvyhazovače\nvyhazovače Ø 6 rozteč 60 díry\nchlazení sestava');
    expect(errs(r)).toEqual([]);
    expect(r.entries.some((e) => e.code === "host.app-only")).toBe(false);
    expect(full).toMatch(/^✓ L3 Dělicí rovina: Z = 0 mm \(největší obvod průřezu 320 mm\)$/m);
    expect(short).toMatch(/^ℹ L3 ui\.no-view "Forma": bez 3D okna nemá příkaz účinek: řez dělicí rovinou$/m);
    expect(full).toMatch(/^✓ L4 Vyhazovače: \d+× Ø\d+ ve směru \+Z/m);
    expect(full).toMatch(/^✓ L6 Chladicí okruh: /m);
    const forma = ws.listDocs().find((d) => d.title === "Forma")!.doc;
    expect(forma.features.filter((f) => f.type === "hole").length).toBeGreaterThan(0);
    expect(ws.tabs().map((t) => t.title)).toContain("Sestava – Forma");
  }, 120000);

  it("R4O2-16: zrcadlový díl má stejné jméno v kusovníku i jako komponenta – rada hlášky jde provést", async () => {
    const { r, short, full } = await run('nový díl "Uchyt"\nkvádr 30 20 10\nnová sestava "Sx"\nvložit "Uchyt" v 10 10 10\nsestava zrcadlit "Uchyt" YZ odsazení 50 tvar\nkusovník\nsestava komponenta "Uchyt (zrcadlový díl)" v 60 10 10');
    expect(errs(r)).toEqual([]);
    expect(short).toMatch(/2 \| Uchyt \(zrcadlový díl\) \|/);
    expect(short).not.toMatch(/Uchyt \(zrcadlový\)[^ ]/);
    expect(full).toMatch(/^✓ L7 komponenta „Uchyt \(zrcadlový díl\)“: poloha \[60; 10; 10\]$/m);
  }, 120000);

  it("RPL-PA_08: ztracený vrchol odkazu – „Odkazovaný vrchol … vyberte ho znovu“ (rod podle druhu entity)", async () => {
    const doc = {
      app: "mnastrojarna-cad",
      version: 2,
      material: "ocel",
      kind: "part",
      name: "Kuzel",
      features: [
        { id: "k1", name: "Kužel 1", type: "cone", radius1: 20, radius2: 0, height: 40, position: [0, 0, 0], axis: "Y", mode: "new" },
        { id: "s1", name: "Koule 1", type: "sphere", radius: 5, position: [0, 0, 0], mode: "add", positionRef: { kind: "vertex", index: 7, sig: { t: "V", c: [500, 500, 500], s: 0 } } },
      ],
    } as unknown as CadDoc;
    const { r } = await run(JSON.stringify(doc));
    expect(errs(r)).toEqual(["1 feature.failed prvek „Koule 1“ se nepostavil: Odkazovaný vrchol už v modelu není – vyberte ho znovu."]);
  }, 120000);
});
