/** MG27-07: počty sestavy s jednotkou – vložené komponenty, podsestavy, různé díly a výskyty v celém stromu. */
import { describe, expect, it } from "vitest";
import { asmCounts, countsText } from "./asm-counts";
import { docKv } from "./engine/protocol";
import { docSummaryOf } from "./engine/kv";
import { shareContent, shareContentKv } from "./engine/share-content";
import { emptyDoc, type CadDoc } from "./types";

const part = (name: string, s: number): CadDoc => ({ ...emptyDoc(name), features: [{ id: `f${s}`, name: "Kvádr", type: "box", size: [s, 1, 1], position: [0, 0, 0], centered: false, mode: "new" }] }) as CadDoc;
const asm = (name: string, ...src: CadDoc[]): CadDoc => ({ ...emptyDoc(name), kind: "assembly", components: src.map((d, i) => ({ id: `${name}${i}`, name: d.name, source: { kind: d.kind === "assembly" ? "asm" : "part", doc: d }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } })) }) as CadDoc;

describe("MG27-07 počty sestavy", () => {
  const [a, b] = [part("A", 1), part("B", 2)];
  const sub = asm("Rám", a, a, b);
  const top = asm("Celek", sub, sub, asm("Patro", sub, b), a);
  it("vložené × různé × výskyty; řádek D, sdílení i text říkají totéž", () => {
    expect(asmCounts(top)).toEqual({ inserted: 4, subs: 3, parts: 2, occ: 11 });
    expect(docKv(docSummaryOf(top, null))).toMatch(/^asm comp=4 subs=3 parts=2 occ=11 /);
    expect(shareContentKv(shareContent(top))).toMatch(/comp=4 subs=3 parts=2 occ=11 /);
    expect(countsText(asmCounts(top))).toBe("vloženo komponent 4 (z toho podsestav 3) · různých dílů 2 · výskytů dílů celkem 11");
  });
  it("bez podsestav beze změny řádku", () => {
    expect(docKv(docSummaryOf(asm("S", a, a, b), null))).toMatch(/^asm comp=3 parts=2 V\.sum/);
    expect(countsText(asmCounts(asm("S", a, a, b)))).toBe("3 komponent (2 různých dílů)");
  });
});
