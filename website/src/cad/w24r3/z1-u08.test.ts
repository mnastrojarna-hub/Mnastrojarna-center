/** QA3-U08: rovina Y = 40 se u Rozdělit těleso zadává stejně jako u Rozříznout (poloha +40), směr lze obrátit. */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "../build";
import { parseAgentText } from "../agent";
import { emptyDoc, type CadDoc, type Feature } from "../types";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const box: Feature = { id: "b", name: "Kvádr", type: "box", size: [100, 100, 20], position: [0, 0, 0], centered: false, mode: "new" };
const ext = (data: Record<string, unknown>): Feature => ({ id: "x", name: "Prvek", type: "ext", ext: "surf.split", data } as unknown as Feature);
const doc = (...features: Feature[]): CadDoc => ({ ...emptyDoc("Test"), features });
const fromText = (line: string): Record<string, unknown> => {
  const p = parseAgentText(line);
  expect(p.errors, JSON.stringify(p.errors)).toEqual([]);
  return (p.ops[0] as { feature: { data: Record<string, unknown> } }).feature.data;
};
const vol = async (...f: Feature[]) => {
  const res = await buildDoc(doc(...f));
  expect(res.status.every((s) => s.ok), JSON.stringify(res.status)).toBe(true);
  return res.metrics!.volume;
};

describe("QA3-U08 Rozdělit těleso – poloha roviny jako u Rozříznout", () => {
  it("nový prvek: XZ s odsazením 40 = rovina Y = 40, + strana = Y > 40; Obrátit směr prohodí strany", async () => {
    const d = fromText("prvek surf.split plane=XZ offset=40 keep=positive");
    expect(d.pos).toBe(1);
    expect(await vol(box, ext(d))).toBeCloseTo(100 * 60 * 20, 2);
    expect(await vol(box, ext({ ...d, flip: true }))).toBeCloseTo(100 * 40 * 20, 2);
    // Rozříznout (jádro) se stejnými čísly řeže na stejném místě
    const cut: Feature = { id: "c", name: "Řez", type: "split", plane: "XZ", offset: 40, keep: "positive" } as unknown as Feature;
    expect(await vol(box, cut)).toBeCloseTo(100 * 60 * 20, 2);
  });
  it("starší dokument bez `pos` drží původní význam (XZ: odsazení po normále −Y) – výsledek se nezmění", async () => {
    expect(await vol(box, ext({ plane: "XZ", offset: -40, keep: "positive" }))).toBeCloseTo(100 * 40 * 20, 2);
    expect(await vol(box, ext({ plane: "XZ", offset: -40, keep: "positive", flip: true }))).toBeCloseTo(100 * 60 * 20, 2);
    expect(await vol(box, ext({ plane: "XY", offset: 5, keep: "positive" }))).toBeCloseTo(100 * 100 * 15, 2);
  });
});
