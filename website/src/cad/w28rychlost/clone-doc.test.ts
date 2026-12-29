/** VE28-13: kopie dokumentu = kopie přes JSON, opakovaný díl zůstane jedním objektem a nedá se změnit na místě. */
import { describe, expect, it } from "vitest";
import { internBlobs } from "../blobs";
import { emptyAssembly, partComponent } from "../assembly";
import { emptyDoc, type CadDoc } from "../types";
import { cloneDoc } from "./clone-doc";

const comp = (part: CadDoc, name: string) => ({ ...partComponent(part), name, source: { kind: "part" as const, doc: part } });
const doc = (): CadDoc => {
  const part = { ...emptyDoc(), name: "L", note: undefined, x: [1, undefined, NaN, -0, 1e-7, { a: null, b: undefined }] } as unknown as CadDoc;
  const sub = { ...emptyAssembly("P"), components: [comp(part, "a"), comp(part, "b")] };
  const top = [0, 1].map((i) => ({ ...comp(part, `s${i}`), source: { kind: "asm" as const, doc: sub } }));
  return { ...emptyAssembly("S"), components: [comp(part, "c"), ...top] };
};
const partsOf = (d: CadDoc): object[] => (d.components ?? []).flatMap((c) => (c.source.kind === "asm" ? partsOf(c.source.doc) : c.source.kind === "part" ? [c.source.doc] : []));

describe("cloneDoc", () => {
  it("obsah jako přes JSON", () => {
    const d = doc();
    expect(JSON.stringify(cloneDoc(d))).toBe(JSON.stringify(d));
    expect(cloneDoc(d)).toStrictEqual(JSON.parse(JSON.stringify(d)));
  });
  it("opakovaný díl i podsestava zůstanou jedním objektem, předloha se nedotkne", () => {
    const d = doc();
    const c = cloneDoc(d);
    const parts = partsOf(c);
    expect(parts).toHaveLength(5);
    expect(new Set(parts).size).toBe(1);
    expect(parts[0]).not.toBe(partsOf(d)[0]);
    c.components!.push(c.components![0]); // sama sestava se měnit smí
    expect(d.components).toHaveLength(3);
    expect(() => ((parts[0] as CadDoc).name = "jiný")).toThrow();
  });
  it("převod dat importů sdílení nerozbije", () => {
    const d = cloneDoc(doc());
    const imp = { ...d.components![0].source, doc: { ...emptyDoc(), features: [{ id: "i", type: "import", name: "I", format: "step", data: "QUJD".repeat(20000) }] } } as never;
    const c = internBlobs({ ...d, components: d.components!.map((x) => ({ ...x, source: imp })) });
    expect(new Set(partsOf(c)).size).toBe(1);
    expect(partsOf(c)[0]).not.toBe((imp as { doc: object }).doc);
  });
});
