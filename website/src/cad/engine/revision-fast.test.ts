/** VE28-02: rychlejší otisk revize sestavy musí dát přesně týž řetězec jako prohledání celého textu – jinak by zastaraly vydané výkresy */
import { describe, expect, it } from "vitest";
import { flattenLeaves } from "../asm-flatten";
import { modelId } from "../doc-outputs";
import type { AsmComponent, CadDoc } from "../types";
import { geometrySig, modelRev, revisionSig } from "./result-key";

const file = (data: string) => ({ kind: "file", format: "step", data }) as unknown as AsmComponent["source"];
const comp = (id: string, source: AsmComponent["source"], x = 0): AsmComponent => ({ id, name: id, source, placement: { position: [x, 0.5, -12], rotation: [0, 33, 0] } }) as AsmComponent;
const asm = (components: AsmComponent[]): CadDoc => ({ kind: "assembly", name: "S", features: [], variables: [], components, mates: [] }) as unknown as CadDoc;

/** původní postup: každé slovo celého textu, které je id komponenty, nahradit pořadím */
function slow(doc: CadDoc): string {
  const ids = new Map<string, string>();
  const walk = (l: readonly AsmComponent[]) => l.forEach((c) => {
    if (c.id && !ids.has(c.id)) ids.set(c.id, `#${ids.size}`);
    if (c.source.kind === "asm") walk(c.source.doc.components ?? []);
  });
  walk(doc.components ?? []);
  const q = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
  const s = JSON.stringify(flattenLeaves(doc).map((l) => [l.id, l.key, l.hidden ? 1 : 0, l.matrix.map(q)]));
  return `asm:${s.replace(/[A-Za-z0-9_-]+/g, (m) => ids.get(m) ?? m)}`;
}

describe("otisk revize sestavy", () => {
  const sub = (ids: string[]) => ({ kind: "asm", doc: asm(ids.map((i, n) => comp(i, file(`mnblob:${i}`), n * 7.25))) }) as unknown as AsmComponent["source"];
  const key = flattenLeaves(asm([comp("a", file("mnblob:x"))]))[0].key;
  const word = key.match(/[A-Za-z0-9_-]+/)![0];
  const cases: [string, CadDoc][] = [
    ["prázdná", asm([])],
    ["podsestavy", asm([comp("k-1a", sub(["b2", "c3"]), 10), comp("d4", file("mnblob:y"), -3)])],
    ["id jako číslo v matici", asm([comp("12", file("mnblob:x"), 12), comp("0", sub(["1", "5"]), 1e-7)])],
    ["id shodné se slovem klíče dílu", asm([comp(word, file("mnblob:x"), 1), comp("z", file("mnblob:x"), 2)])],
  ];
  it.each(cases)("%s", (_n, doc) => {
    expect(revisionSig(doc)).toBe(slow(doc));
    const leaves = flattenLeaves(doc);
    expect(revisionSig(doc, leaves)).toBe(slow(doc));
    expect(modelRev(doc, leaves)).toBe(modelRev(doc));
  });
  it("otisk záznamu se společným rozkladem je týž", () => {
    const doc = cases[1][1];
    expect(modelId(doc).rev).toBe(modelRev(doc));
    expect(geometrySig(doc)).toContain("k-1a/b2");
  });
});
