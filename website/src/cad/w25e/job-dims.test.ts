/**
 * Vlna 25 kolo 5 (stopa job, nálezy cizího agenta T02 – deska s kapsou, hloubka kapsy jen v řezu):
 *  – bod 3: „Kvádr 2: rozměr 5 (Z) … kótujte ručně“ zůstalo i po ruční kótě hloubky v řezu → list PRACOVNÍ, předání BLOKOVÁNO;
 *    teď hlášení odpadne, jakmile kontrola kót (R8) rozměr má (cad/w25e/ax-skip.ts);
 *  – bod 4: id kót (a1…) se po `výkres smazat` a po přegenerování Chytrých kót (změna měřítka) neposouvají (cad/w25e/ann-ids.ts);
 *  – bod 5: smazaná kóta s „?“ se do počtu chybějících (J missing=) nepočítá.
 * Syntetická geometrie, neutrální názvy, bez sítě.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatRun, runReport } from "../engine/run-protocol";
import { annIndexOf, annNos, annRef, freezeAnnNos, keepOrder } from "./ann-ids";
import { axSkipCovered } from "./ax-skip";
import type { DimCompleteResult } from "../dim-complete";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const MODEL = [
  "kvádr 100 60 10",
  "díra 8 skrz v 10 10 10",
  "díra 8 skrz v 90 10 10",
  "díra 8 skrz v 10 50 10",
  "díra 8 skrz v 90 50 10",
  "kvádr 30 20 5 v 35 20 5 odebrat",
  "výkres A4 pohledy přední,horní,iso",
  "výkres dokótovat",
  "výkres stav vše",
].join("\n");
const SKIP = /kótujte ručně/;
/** „a1 osa … · a4 30 (přední) · …“ → mapa id → popis */
function idMap(out: string): Map<string, string> {
  const line = [...out.matchAll(/^ {2}Id \(výkres upravit[^:]*: (.*)$/gm)].pop()?.[1] ?? "";
  return new Map(line.split(" · ").map((x) => [x.slice(0, x.indexOf(" ")), x.slice(x.indexOf(" ") + 1)]));
}
const idOf = (m: Map<string, string>, label: string) => [...m].find(([, v]) => v === label)?.[0];
const missing = (out: string) => Number(/^J .* missing=(\d+) /m.exec(out)?.[1] ?? NaN);

describe("stálá id kót a ruční kóta hloubky v řezu", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });
  const run = async (ws: MemoryWorkspace, h: EngineHost, text: string) => formatRun(await runReport(ws, text, h), { protocol: "full" });

  it("bod 3: „kótujte ručně“ odpadne, když R8 hloubku kapsy má (dokótovat i ruční kóta v řezu)", async () => {
    const ws = new MemoryWorkspace();
    const h = host();
    await run(ws, h, 'zakázka začít model "Deska"');
    const r0 = await run(ws, h, MODEL);
    // dokótovat dalo hloubku dna kapsy – rozměr je na listu, hlášení „kótujte ručně“ by bylo falešné
    // (vlna 25 kolo 10, msg2: hloubka ↧5 je v pohledu, ke kterému se kapsa otevírá – horní, dřív „5“ v předním)
    expect(r0).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(r0).not.toMatch(SKIP);
    const ids = idMap(r0);
    const floor = idOf(ids, "↧5 (horní)");
    expect(floor, r0).toBeTruthy();
    // bez kóty dna rozměr na listu chybí → hlášení je oprávněné
    const r1 = await run(ws, h, `výkres smazat ${floor}\nvýkres stav vše`);
    // kolo 10 (msg2): hloubku dala už Chytré kóty (↧5 v horním pohledu), nic se nevynechalo – po smazání chybějící rozměr
    // hlásí R8 (✗ drawing.dims-incomplete s polohou dna kapsy), ne „kótujte ručně“
    expect(r1).toMatch(/drawing\.dims-incomplete.*chybí 1 .*poloha plochy F\d+ – Z 5/);
    // ruční kóta hloubky kapsy v řezu (scénář T02) rozměr doplní → hlášení odpadne, list není kvůli němu PRACOVNÍ
    // kolo 10 (integrace): řez YZ napříč kapsou (X = 50). Řez XZ středem kapsy (Y = 30) dnes zablokuje stopou řezu s písmeny
    // místo pro šířku kapsy 20 v horním pohledu (⚠ „nevešlo se“ + ✗ R8 – poctivě, otevřený bod v CAD-PLAN-VLNA-25 A18);
    // dřív to zakrývala chybná „↧20“ v předním pohledu (T02, opraveno msg2)
    const r2 = await run(ws, h, "výkres řez YZ odsazení 50\nvýkres kóta svisle pohled řez -30 5 -30 10\nvýkres stav vše");
    expect(r2).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(r2).not.toMatch(SKIP);
  }, 300_000);

  it("bod 4 + 5: id po smazání a po změně měřítka zůstanou, smazaná kóta s „?“ se nepočítá", async () => {
    const ws = new MemoryWorkspace();
    const h = host();
    await run(ws, h, 'zakázka začít model "Deska"');
    const before = idMap(await run(ws, h, MODEL));
    expect(before.size).toBeGreaterThan(8);
    // smazat první poznámku: ostatní id se nemění (dřív se všechna posunula o jedno)
    const r1 = await run(ws, h, "výkres smazat a1\nvýkres stav vše");
    expect(r1).toMatch(/id ostatních poznámek se nemění/);
    const after1 = idMap(r1);
    expect(after1.has("a1")).toBe(false);
    for (const [id, label] of after1) if (before.has(id)) expect(label, id).toBe(before.get(id));
    // změna měřítka přegeneruje Chytré kóty (některá se nemusí vejít) – zbylá id beze změny
    const r2 = await run(ws, h, "výkres měřítko 1:1\nvýkres stav vše");
    const after2 = idMap(r2);
    let same = 0;
    for (const [id, label] of after2) {
      if (!after1.has(id)) continue;
      expect(label.replace(/\?$/, ""), `${id}\n${r2}`).toBe(after1.get(id));
      same++;
    }
    expect(same).toBeGreaterThan(6);
    // nová kóta dostane další volné číslo, ne id smazané
    const r3 = await run(ws, h, "výkres řez XZ odsazení -30\nvýkres kóta svisle pohled řez 40 5 40 10\nvýkres stav vše");
    const newId = /kóta 5 \(řez, svisle[^)]*\) · (a\d+)/.exec(r3)?.[1];
    expect(newId, r3).toBeTruthy();
    expect(Number(newId!.slice(1))).toBeGreaterThan(Math.max(...[...before.keys()].map((x) => Number(x.slice(1)))));
    // bod 5: kóta s „?“ → missing=1; po jejím smazání missing=0
    const r4 = await run(ws, h, `kóta ${newId} doplní zákazník\nvýkres stav vše`);
    expect(missing(r4), r4).toBe(1);
    const r5 = await run(ws, h, `výkres smazat ${newId}\nvýkres stav vše`);
    expect(missing(r5), r5).toBe(0);
  }, 300_000);

  it("ann-ids: zmrazení, další volné číslo, pořadí po přegenerování", () => {
    type A = { id: string; no?: number; auto?: string };
    const a: A[] = [{ id: "x" }, { id: "y" }, { id: "z" }];
    expect(annNos(a)).toEqual([1, 2, 3]);
    const f = freezeAnnNos(a).filter((x) => x.id !== "x");
    expect(f.map((x, i) => annRef(f, i))).toEqual(["a2", "a3"]);
    const g: A[] = [...f, { id: "n" }];
    expect(annRef(g, 2)).toBe("a4");
    expect(annIndexOf(g, "a3")).toBe(1);
    expect(annIndexOf(g, "a1")).toBe(-1);
    // přegenerování: vygenerované kóty jsou nové objekty bez `no`; vypadlá kóta nezpůsobí posun
    const before: A[] = [{ id: "u1" }, { id: "g1", auto: "k1" }, { id: "g2", auto: "k2" }, { id: "g3", auto: "k3" }];
    const out = keepOrder(before, [{ id: "u1" }, { id: "g1", auto: "k1" }, { id: "g3", auto: "k3" }] as A[], true);
    expect(out.map((x, i) => `${x.id}=${annRef(out, i)}`)).toEqual(["u1=a1", "g1=a2", "g3=a4"]);
    const again = keepOrder(out, [{ id: "u1" }, { id: "g1", auto: "k1" }, { id: "g3", auto: "k3" }] as A[], true);
    expect(again.map((x, i) => `${x.id}=${annRef(again, i)}`)).toEqual(["u1=a1", "g1=a2", "g3=a4"]);
  });

  it("ax-skip: položka velikosti kvádru nebo plochy kapsy uvnitř dílu", () => {
    const sk = [{ featureId: "f", axis: 2 as const, lo: 5, hi: 10, text: "T" }];
    const dc = (items: object[]) => ({ items }) as unknown as DimCompleteResult;
    expect([...axSkipCovered(sk, dc([{ id: "box:f:2", status: "ok" }]))]).toEqual(["T"]);
    expect([...axSkipCovered(sk, dc([{ id: "box:f:2", status: "missing" }]))]).toEqual([]);
    const ov = { id: "overall:2", span: [0, 10], status: "ok" };
    expect([...axSkipCovered(sk, dc([ov, { id: "brep:plane:2:5", axis: 2, value: 5, status: "ok" }]))]).toEqual(["T"]);
    expect([...axSkipCovered(sk, dc([ov, { id: "brep:plane:2:5", axis: 2, value: 5, status: "missing" }]))]).toEqual([]);
    expect([...axSkipCovered(sk, dc([ov]))]).toEqual([]);
    expect([...axSkipCovered(sk, null)]).toEqual([]);
  });
});
