/**
 * Vlna 25 kolo 19 (pravda, N19-15, P0): přesné měření (`měřit těleso`) má u téže revize přednost před odhadem ze sítě ve `stav`;
 * metoda a revize veličin strojově (`V.src=exact:r·… bbox.src=…`, odhad `V.src=mesh:…`); změna geometrie měření zneplatní.
 * Syntetický rotační díl se zubatým obrysem nad mezí sítě (1 002 ploch > BIG_FACES → objem a obálka stavby ze sítě).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { finalizeReport } from "../engine/protocol";
import type { CadDoc, Feature, SketchEntity } from "../types";
import { realHost } from "../w22/real-host";
import { EXACT_MASS } from "../w28motor/big-mass";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  EXACT_MASS.faces = 0; // díl z postupu má od MO28-83 přesný objem hned; tady jde o zacházení s odhadem ze sítě
  host = await realHost();
}, 120_000);

function ribbed(n: number): CadDoc {
  const pts: [number, number][] = [[10, 0]];
  for (let i = 0; i < n; i++) pts.push([i % 2 ? 22 : 20, (i + 1) * 0.5]);
  pts.push([10, (n + 1) * 0.5]);
  const ents = pts.map((a, k) => ({ id: `e${k}`, type: "line", a, b: pts[(k + 1) % pts.length] })) as SketchEntity[];
  const features = [
    { id: "sk", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XZ", offset: 0 }, entities: ents },
    { id: "rv", name: "Rotace 1", type: "revolve", sketchId: "sk", angle: 360, axis: "y", axisDef: { kind: "global", axis: "Z" }, mode: "new" },
  ] as Feature[];
  return { app: "mnastrojarna-cad", version: 2, name: "Hridel", material: "ocel", features } as unknown as CadDoc;
}

describe("N19-15: přesné měření × odhad ze sítě ve stav", () => {
  it("stav po měřit těleso nese přesnou obálku a objem téže revize s V.src=exact; po změně geometrie zpět odhad (mesh) a measure.stale", { timeout: 600_000 }, async () => {
    const ws = new MemoryWorkspace();
    const inputs = memoryFileSource({ "d.mcad": new TextEncoder().encode(JSON.stringify(ribbed(1000))) });
    const script = 'otevřít "d.mcad"\nstav\nměřit těleso\nstav\nválec 50 5 v 0 0 -5\nstav';
    const rep = finalizeReport(await runReport(ws, script, { ...host(), inputs }), { full: true });
    const kv = (line: number) => rep.entries.filter((e) => e.line === line && e.level === "measure").map((e) => e.text).join("\n");
    if (process.env.N1915_LOG) console.log(rep.entries.map((e) => `${e.line} ${e.level} ${e.code ?? ""} ${e.text}`).join("\n"));
    expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    // 1) před měřením: odhad ze sítě se značkou
    expect(kv(2)).toMatch(/V\.src=mesh:r·\S+ bbox\.src=mesh:r·/);
    // 2) měření: přesná obálka 44 × 44
    expect(kv(3)).toMatch(/bbox=44x44x/);
    // 3) stav téže revize: přesné hodnoty, metoda exact a revize
    const s3 = kv(4);
    expect(s3).toMatch(/bbox=44x44x/);
    expect(s3).toMatch(/V\.src=exact:(r·\S+) bbox\.src=exact:\1/);
    const rev = /V\.src=exact:(r·\S+)/.exec(s3)![1];
    expect(kv(2)).toContain(`V.src=mesh:${rev}`);
    // objem stavu = objem měření
    const vol = (t: string) => Number(/\bV=([\d.]+)cm3/.exec(t)?.[1]);
    expect(vol(s3)).toBeCloseTo(vol(kv(3)), 1);
    expect(vol(kv(2))).not.toBeCloseTo(vol(kv(3)), 1); // odhad ze sítě se liší
    // 4) změna geometrie: měření neplatí – zpět odhad ze sítě nové revize, measure.stale=1
    const s6 = kv(6);
    expect(s6).not.toMatch(/V\.src=exact/);
    expect(s6).toMatch(/V\.src=mesh:r·/);
    expect(s6).toMatch(/measure\.stale=1/);
    expect(s6).not.toContain(rev);
  });
});
