/**
 * Vlna 24, kolo 4, stopa nq – Q-U07: zrcadlení komponenty zrcadlilo jen polohu počátku, ne geometrii.
 * Přesný scénář reportu (neutrálně): pouzdro X0…5 umístěné na X−60, zrcadlit podle YZ → dřív X60…65, správně X55…60.
 * Nově volba „tvar“ (zrcadlový díl): kopie je přesný zrcadlový obraz; „poloha“ (výchozí) zůstává a hlásí, že se tvar nezrcadlí.
 * Ověřeno skutečným jádrem: obálka a vrcholy kopie = zrcadlený obraz originálu (i nesouměrný díl natočený o 30°), objem stejný.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { parseAgentText } from "../agent";
import { boxRangeText, mirrorComponent, mirrorPreviewBox, partComponent, transformPoint } from "../assembly";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { emptyDoc, type AsmComponent, type BuildResult, type CadDoc, type Vec3 } from "../types";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const bushing = (): CadDoc => ({ ...emptyDoc("Pouzdro"), features: [{ id: "b", name: "Kvádr 1", type: "box", size: [5, 10, 10], position: [0, 0, 0], centered: false, mode: "new" }] });
/** nesouměrný díl (L v půdorysu) – zrcadlový obraz se od natočené kopie liší */
const ell = (): CadDoc => ({
  ...emptyDoc("Úhelník"),
  features: [
    { id: "a", name: "Kvádr 1", type: "box", size: [30, 8, 6], position: [0, 0, 0], centered: false, mode: "new" },
    { id: "b", name: "Kvádr 2", type: "box", size: [8, 20, 6], position: [0, 0, 0], centered: false, mode: "add" },
  ],
});
const asmOf = (comps: AsmComponent[]): CadDoc => ({ ...emptyDoc("S"), kind: "assembly", components: comps });

async function built(c: AsmComponent): Promise<BuildResult> {
  if (c.source.kind !== "part") throw new Error("díl");
  return (await host().kernel.build(c.source.doc)) as BuildResult;
}
/** vrcholy sítě v souřadnicích sestavy */
function worldVerts(r: BuildResult, c: AsmComponent): Vec3[] {
  const v = r.mesh!.vertices;
  const out: Vec3[] = [];
  for (let i = 0; i < v.length; i += 3) out.push(transformPoint(c.placement, [v[i], v[i + 1], v[i + 2]]));
  return out;
}
const hausdorff = (a: Vec3[], b: Vec3[]) => {
  const one = (p: Vec3[], q: Vec3[]) => Math.max(...p.map((x) => Math.min(...q.map((y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])))));
  return Math.max(one(a, b), one(b, a));
};
const bboxOf = (pts: Vec3[]): [Vec3, Vec3] => [0, 1].map((m) => [0, 1, 2].map((k) => (m ? Math.max : Math.min)(...pts.map((p) => p[k])))) as [Vec3, Vec3];

describe("Q-U07 – zrcadlení komponenty: zrcadlový díl × kopie se zrcadlenou polohou", () => {
  it("repro: pouzdro X0…5 na X−60, YZ → „tvar“ dá X55…60 (dřív X60…65), objem stejný; „poloha“ zůstává X60…65", async () => {
    const a = asmOf([partComponent(bushing(), { position: [-60, 0, 0] })]);
    const geo = mirrorComponent(a, a.components![0].id, "YZ", 0, "geometry");
    const copy = geo.components![1];
    expect(copy.name).toBe("Pouzdro (zrcadlový díl)");
    expect(copy.number).toBeUndefined();
    const r0 = await built(a.components![0]);
    const r1 = await built(copy);
    expect(r1.status.every((s) => s.ok), JSON.stringify(r1.status)).toBe(true);
    const bb = bboxOf(worldVerts(r1, copy));
    expect(bb[0][0]).toBeCloseTo(55, 6);
    expect(bb[1][0]).toBeCloseTo(60, 6);
    expect(r1.metrics!.volume).toBeCloseTo(r0.metrics!.volume, 6);
    // náhled před potvrzením počítá totéž z obálky dílu
    expect(boxRangeText(mirrorPreviewBox(r0.metrics!.bbox, a.components![0].placement, "YZ", 0, "geometry"))).toBe("X 55…60 · Y 0…10 · Z 0…10");
    // kopie se zrcadlenou polohou (dosavadní chování, výslovně) – tvar se nezrcadlí
    const pos = mirrorComponent(a, a.components![0].id, "YZ", 0, "position").components![1];
    const bp = bboxOf(worldVerts(await built(pos), pos));
    expect([bp[0][0], bp[1][0]]).toEqual([60, 65]);
    expect(boxRangeText(mirrorPreviewBox(r0.metrics!.bbox, a.components![0].placement, "YZ", 0, "position"))).toBe("X 60…65 · Y 0…10 · Z 0…10");
  }, 120_000);

  it("nesouměrný díl natočený o 30° s odsazením roviny: vrcholy kopie = zrcadlený obraz originálu (Hausdorff < 1e-6)", async () => {
    for (const [plane, k, off] of [["YZ", 0, 15], ["XZ", 1, -7], ["XY", 2, 4]] as const) {
      const a = asmOf([partComponent(ell(), { position: [12, 5, 3], rotation: [10, 20, 30] })]);
      const copy = mirrorComponent(a, a.components![0].id, plane, off, "geometry").components![1];
      const orig = worldVerts(await built(a.components![0]), a.components![0]).map((p) => {
        const q = [...p] as Vec3;
        q[k] = 2 * off - q[k];
        return q;
      });
      const got = worldVerts(await built(copy), copy);
      expect(hausdorff(orig, got), plane).toBeLessThan(1e-6);
      // kopie se zrcadlenou polohou NENÍ zrcadlový obraz nesouměrného dílu
      const pc = mirrorComponent(a, a.components![0].id, plane, off, "position").components![1];
      expect(hausdorff(orig, worldVerts(await built(pc), pc))).toBeGreaterThan(1);
    }
  }, 180_000);

  it("text: `sestava zrcadlit \"Pouzdro\" YZ tvar` – protokol s rozsahem, bez volby jen poloha s upozorněním", async () => {
    const op = (t: string) => {
      const p = parseAgentText(t);
      expect(p.errors, t).toEqual([]);
      return (p.ops[0] as unknown as { cmd: unknown }).cmd;
    };
    expect(op('sestava zrcadlit "A" XZ odsazení 10 tvar')).toEqual({ k: "mirror", comp: "A", plane: "XZ", offset: 10, mode: "geometry" });
    expect(op('assembly mirror "A" YZ geometry')).toMatchObject({ mode: "geometry" });
    expect(op('baugruppe spiegeln "A" YZ geometrisch')).toMatchObject({ mode: "geometry" });
    expect(op('sestava zrcadlit "A" YZ poloha')).toMatchObject({ mode: "position" });
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, ['nový díl "Pouzdro"', "kvádr 5 10 10", 'nová sestava "S"', 'vložit "Pouzdro" v -60 0 0', 'sestava zrcadlit "Pouzdro" YZ tvar', 'sestava zrcadlit "Pouzdro" YZ'].join("\n"), host());
    const errs = r.entries.filter((e) => e.level === "error");
    expect(errs, JSON.stringify(errs)).toEqual([]);
    const l5 = r.entries.find((e) => e.line === 5 && e.level === "ok")?.text ?? "";
    expect(l5).toMatch(/zrcadlový díl „Pouzdro \(zrcadlový díl\)“ .*rozsah X 55…60 · Y 0…10 · Z 0…10/);
    const l6 = r.entries.find((e) => e.line === 6 && e.level === "ok")?.text ?? "";
    expect(l6).toMatch(/rozsah X 60…65 .*tvar dílu se nezrcadlí/);
    const comps = ws.present().components ?? [];
    // kopie se vkládá hned za originál
    expect(comps.map((c) => c.name)).toEqual(["Pouzdro", "Pouzdro (zrcadlo)", "Pouzdro (zrcadlový díl)"]);
    expect(comps[2].source.kind === "part" && comps[2].source.doc.name).toBe("Pouzdro (zrcadlový díl)"); // R4O2-16 (kolo 6): díl = název komponenty
  }, 120_000);
});
