/**
 * Vlna 25 kolo 19, stopa step – N19-21 (výkon exportu, syntetický díl): (1) export s přehráním deníku zakázky (štítek NATIVNÍ)
 * sestaví díl jen JEDNOU – dřív se v přehrání postavil celý znovu, protože prvky přehrání mají jiná id (ablace to ukáže);
 * (2) přesná kontrola téže geometrie se nepočítá znovu (mezipaměť podle otisku BREP + verze jádra + metody), jiná geometrie
 * ano; (3) výsledek kontroly souboru nese otisk SHA-256 zapsaného souboru.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as r from "replicad";
import { setLang } from "../i18n";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatRun, runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";
import { exactCheck } from "../check";
import { alignFeatureIds, alignedKernel, setReplayAlign } from "./replay-reuse";
import { CACHE_MIN_FACES, KERNEL_ID, cachedExact, clearExactCache, exactCacheStats, geometryPrint } from "./exact-cache";
import type { CadDoc, Feature } from "../types";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);
afterEach(() => setReplayAlign(true));

/** deska s otvory (N prvků) – každý otvor skutečně odebírá materiál */
const plate = (holes: number, name: string) => {
  const rows = [`zakázka začít model "${name}"`, `zadání "Syntetický test výkonu exportu: deska s ${holes} otvory."`, "kvádr 200 100 20"];
  for (let i = 0; i < holes; i++) rows.push(`válec 4 40 v ${15 + (i % 12) * 15} ${15 + Math.floor(i / 12) * 15} -10 odebrat`);
  rows.push(`export step ${name}`);
  return rows.join("\n");
};

/** počet staveb, které začaly prvním prvkem dokumentu o `total` prvcích (průběh jádra: prvek 0 z total) */
async function countFullBuilds(text: string, total: number) {
  const h = host();
  const starts: number[] = [];
  const off = (h.kernel as unknown as { onProgress: (f: (p: { index?: number; total?: number; phase?: string } | null) => void) => () => void }).onProgress((p) => {
    if (p && p.phase === "feature" && p.total === total && p.index === 0) starts.push(Date.now());
  });
  const ws = new MemoryWorkspace();
  const files = memoryFileSink({ replace: true });
  const rep = await runReport(ws, text, { ...h, files, inputs: memoryFileSource({}) });
  off();
  return { builds: starts.length, rep, files };
}

describe("N19-21: export sestaví díl jen jednou (přehrání deníku nestaví podruhé)", () => {
  it("export s přehráním: jedna stavba, štítek NATIVNÍ, soubor ověřený", async () => {
    const { builds, rep } = await countFullBuilds(plate(8, "Deska_A"), 9);
    const j = formatRun(rep).split("\n").find((l) => l.startsWith("J "));
    expect(j).toMatch(/origin=native/);
    expect(j).toMatch(/export=ok/);
    expect(builds).toBe(1);
  }, 300_000);

  it("ablace: bez sladění id přehrání se díl staví dvakrát (příčina potvrzena)", async () => {
    setReplayAlign(false);
    const { builds, rep } = await countFullBuilds(plate(8, "Deska_B"), 9);
    expect(formatRun(rep).split("\n").find((l) => l.startsWith("J "))).toMatch(/origin=native/);
    expect(builds).toBe(2);
  }, 300_000);

  it("alignFeatureIds: páruje jen shodné prvky na stejném místě, končí prvním rozdílem", () => {
    const m: Feature[] = [
      { id: "aaa1111", name: "K", type: "box", size: [1, 2, 3], position: [0, 0, 0], centered: false, mode: "new" } as Feature,
      { id: "bbb2222", name: "V", type: "cylinder", radius: 1, height: 2, position: [0, 0, 0], mode: "cut" } as Feature,
      { id: "ccc3333", name: "W", type: "cylinder", radius: 1, height: 2, position: [1, 0, 0], mode: "cut" } as Feature,
    ];
    const rp = m.map((f, i) => ({ ...f, id: `zz${i}xxxx` })) as Feature[];
    expect([...alignFeatureIds(rp, m)]).toEqual([["zz0xxxx", "aaa1111"], ["zz1xxxx", "bbb2222"], ["zz2xxxx", "ccc3333"]]);
    const changed = rp.map((f, i) => (i === 1 ? ({ ...f, radius: 1.5 } as Feature) : f));
    expect([...alignFeatureIds(changed, m)]).toEqual([["zz0xxxx", "aaa1111"]]);
  });

  it("alignedKernel: jiný dokument a vypnuté sladění jdou do jádra beze změny, výsledek nese id přehrání", async () => {
    const seen: CadDoc[] = [];
    const k = { build: async (d: CadDoc) => (seen.push(d), { status: d.features.map((f) => ({ id: f.id, ok: true })) }) };
    const model = { app: "mnastrojarna-cad", version: 2, name: "M", material: "ocel", features: [{ id: "orig001", name: "K", type: "box", size: [1, 1, 1], position: [0, 0, 0], centered: false, mode: "new" }] } as unknown as CadDoc;
    const rep = { ...model, features: [{ ...model.features[0], id: "repl001" }] } as CadDoc;
    const res = await alignedKernel(k, model).build(rep);
    expect(seen[0].features[0].id).toBe("orig001");
    expect(res.status[0].id).toBe("repl001");
    await alignedKernel(k, model).build({ ...rep, name: "Jiný" });
    expect(seen[1].features[0].id).toBe("repl001");
  });
});

describe("N19-21: mezipaměť přesné kontroly podle otisku geometrie", () => {
  it("verze jádra v klíči odpovídá nainstalovanému balíku", () => {
    const pkg = JSON.parse(readFileSync(path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/package.json"), "utf8")) as { version: string };
    expect(KERNEL_ID).toBe(`replicad-opencascadejs@${pkg.version}`);
  });

  it("tatáž geometrie z mezipaměti, jiná geometrie / metoda znovu; malé těleso se nekešuje", () => {
    clearExactCache();
    const mk = (dx: number) => {
      let s: r.Shape3D = r.makeBaseBox(200, 100, 20) as r.Shape3D;
      for (let i = 0; i < 12; i++) s = s.cut(r.makeCylinder(3, 40, [-80 + i * 14 + dx, 0, -10]) as r.Shape3D) as r.Shape3D;
      return s;
    };
    const a = mk(0);
    const faces = (a as unknown as { faces: unknown[] }).faces.length;
    let runs = 0;
    const run = (s: r.AnyShape) => () => (runs++, exactCheck(s));
    const n = Math.max(faces, CACHE_MIN_FACES);
    const x1 = cachedExact(a, n, "exact", run(a));
    const x2 = cachedExact(a, n, "exact", run(a));
    expect(runs).toBe(1);
    expect(x2.cached).toBe(true);
    expect(x2.valid).toBe(x1.valid);
    // kopie téhož tvaru (jiný objekt, tatáž geometrie) – z mezipaměti
    const a2 = a.clone();
    cachedExact(a2, n, "exact", run(a2));
    expect(runs).toBe(1);
    // jiná metoda = nový výpočet
    cachedExact(a, n, "solid:400", run(a));
    expect(runs).toBe(2);
    // jiná geometrie (otvory posunuté o 0,5 mm) = jiný otisk, nový výpočet
    const b = mk(0.5);
    expect(geometryPrint(b)).not.toBe(geometryPrint(a));
    const y = cachedExact(b, n, "exact", run(b));
    expect(runs).toBe(3);
    expect(y.cached).toBeUndefined();
    // malé těleso (pod mez) se počítá vždy
    const box = r.makeBaseBox(1, 1, 1) as r.Shape3D;
    cachedExact(box, 6, "exact", run(box));
    cachedExact(box, 6, "exact", run(box));
    expect(runs).toBe(5);
    expect(exactCacheStats().hits).toBe(2);
  });

  it("opakovaný export téhož dílu: přesná kontrola modelu z mezipaměti (řádek to řekne), kontrola souboru nese SHA-256 souboru", async () => {
    clearExactCache();
    const h = host();
    const ws = new MemoryWorkspace();
    const files = memoryFileSink({ replace: true });
    const base = plate(60, "Deska_C").split("\n").filter((l) => !l.startsWith("export"));
    const rep = await runReport(ws, [...base, "kontrola přesně", "export step Deska_C", "export step Deska_C_kopie"].join("\n"), { ...h, files, inputs: memoryFileSource({}) });
    const text = formatRun(rep, { protocol: "full" } as never);
    expect(text).toMatch(/výsledek z mezipaměti \(stejná geometrie, jádro i metoda\)/);
    expect(exactCacheStats().hits).toBeGreaterThanOrEqual(2);
    const outs = rep.files.filter((f) => /\.step$/.test(f.name));
    expect(outs.length).toBe(2);
    for (const f of outs) {
      expect(f.check?.ok).toBe(true);
      expect(f.check?.sha256).toBe(f.sha256);
    }
  }, 300_000);
});
