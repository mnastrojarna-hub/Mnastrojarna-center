/**
 * Vlna 25, A08: velký díl zůstal s `valid=unchecked` (automatická kontrola po stavbě jen do 400 ploch).
 * Ověřeno, že přesná kontrola na vyžádání (`kontrola přesně`) běží i nad mezí automatické kontroly a stav dílu pak nese
 * `valid=1 vcheck=exact`; nad mezí přesné kontroly je důvod měřitelný (počet ploch > mez) a výsledek zůstane neověřený.
 * Vlastní syntetický rotační díl se zubatým obrysem (rotace jedné skici – bez booleovských operací).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { finalizeReport } from "../engine/protocol";
import type { CadDoc, Feature, SketchEntity } from "../types";
import { EXACT_AUTO_FACES, validityText } from "../validity";
import { validityOfDoc } from "../validity-kernel";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

/** rotační díl se zubatým obrysem (n úseček kolem osy Z): n + 2 plochy (válce a kužely, dvě čelní roviny) */
function ribbed(n: number): CadDoc {
  const pts: [number, number][] = [[10, 0]];
  for (let i = 0; i < n; i++) pts.push([i % 2 ? 22 : 20, (i + 1) * 0.5]);
  pts.push([10, (n + 1) * 0.5]);
  const ents = pts.map((a, k) => ({ id: `e${k}`, type: "line", a, b: pts[(k + 1) % pts.length] })) as SketchEntity[];
  const features = [
    { id: "sk", name: "Skica 1", type: "sketch", plane: { kind: "base", name: "XZ", offset: 0 }, entities: ents },
    { id: "rv", name: "Rotace 1", type: "revolve", sketchId: "sk", angle: 360, axis: "y", axisDef: { kind: "global", axis: "Z" }, mode: "new" },
  ] as Feature[];
  return { app: "mnastrojarna-cad", version: 2, name: "Hřídel", material: "ocel", features } as unknown as CadDoc;
}

describe("A08: přesná kontrola velkého dílu na vyžádání, měřitelný důvod nad mezí", () => {
  it("1 200 úseček obrysu (1 202 ploch): přesná kontrola na vyžádání proběhne – platné; nad zadanou mezí neověřeno s počtem ploch", { timeout: 300_000 }, async () => {
    const d = ribbed(1200);
    const v = await validityOfDoc(d);
    expect(v.faces).toBe(1202);
    expect(v).toMatchObject({ method: "exact", valid: true, solids: 1, badFaces: 0 });
    expect(validityText(v)).toMatch(/přesná kontrola platnosti \(BRepCheck přesnou metodou\) – platné, ploch 1202/);
    // nad mezí (tady 1000 ploch): bez výsledku, důvod měřitelný, ne ✓
    const over = await validityOfDoc(d, { maxFaces: 1000 });
    expect(over).toMatchObject({ method: "none", valid: null, faces: 1202, why: "faces" });
    expect(validityText(over, null, 1000)).toMatch(/přesná kontrola platnosti neprovedena \(1202 ploch > 1000\) – rychlá kontrola neproběhla/);
  });

  it("protokol: díl nad mezí automatické kontroly → valid=unchecked; po „kontrola přesně“ valid=1 vcheck=exact", { timeout: 300_000 }, async () => {
    const n = 1200;
    expect(n + 2).toBeGreaterThan(EXACT_AUTO_FACES);
    const ws = new MemoryWorkspace();
    const inputs = memoryFileSource({ "d.mncad": new TextEncoder().encode(JSON.stringify(ribbed(n))) });
    const rep = finalizeReport(await runReport(ws, 'otevřít "d.mncad"\nstav\nkontrola přesně\nstav', { ...host(), inputs }), { full: true });
    expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    const docLine = (line: number) => rep.entries.filter((e) => e.line === line).map((e) => e.text).join("\n");
    if (process.env.A08_LOG) console.log(rep.entries.map((e) => `${e.line} ${e.level} ${e.code ?? ""} ${e.text}`).join("\n"));
    expect(docLine(2)).toMatch(/valid=unchecked/);
    expect(docLine(3)).toMatch(/solids=1 valid=1 vcheck=exact/);
    expect(docLine(4)).toMatch(/valid=1 vcheck=exact/);
  });

  it("protokol nad mezí přesné kontroly (5 102 ploch > 5 000): „kontrola přesně“ řekne počet ploch a mez, díl zůstane valid=unchecked", { timeout: 300_000 }, async () => {
    const ws = new MemoryWorkspace();
    const inputs = memoryFileSource({ "d.mncad": new TextEncoder().encode(JSON.stringify(ribbed(5100))) });
    const rep = finalizeReport(await runReport(ws, 'otevřít "d.mncad"\nkontrola přesně\nstav', { ...host(), inputs }), { full: true });
    if (process.env.A08_LOG) console.log(rep.entries.map((e) => `${e.line} ${e.level} ${e.code ?? ""} ${e.text}`).join("\n"));
    expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    const all = (line: number) => rep.entries.filter((e) => e.line === line).map((e) => e.text).join("\n");
    expect(all(2)).toMatch(/přesná kontrola platnosti neprovedena \(5102 ploch > 5000\)/);
    expect(all(2)).not.toMatch(/vcheck=exact/);
    expect(all(3)).toMatch(/valid=unchecked/);
  });
});
