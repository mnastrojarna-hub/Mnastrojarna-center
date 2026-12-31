/** VE28-02: rozklad velké sestavy z paměti dává totéž co čerstvý a pozná každou změnu, i na místě. */
import { describe, expect, it } from "vitest";
import { emptyAssembly, partComponent } from "../assembly";
import { flattenLeaves } from "../asm-flatten";
import { clashSig } from "../clash-class";
import { modelRev, revisionSig, warmRev } from "../engine/result-key";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";
import { cloneDoc } from "./clone-doc";

const part = (r: number): CadDoc => ({ ...emptyDoc(), name: `D${r}`, features: [{ id: `f${r}`, type: "box", name: "K", w: r, d: 2, h: 3 }] }) as unknown as CadDoc;
const [A, B] = [part(1), part(2)];
const comp = (d: CadDoc, id: string, x: number): AsmComponent => ({ ...partComponent(d), id, name: id, source: { kind: "part", doc: d }, placement: { position: [x, 0.1234567 * x, 0], rotation: [x % 7, 0, x % 360] } });
const asm = (): CadDoc => {
  const top: AsmComponent[] = [];
  for (let g = 0; g < 8; g++) {
    const sub = { ...emptyAssembly(`P${g}`), components: Array.from({ length: 60 }, (_, i) => comp(i % 3 ? A : B, `l${g}x${i}`, i + g)) };
    top.push({ ...comp(A, `s${g}`, g), source: { kind: "asm", doc: sub } });
  }
  return { ...emptyAssembly("S"), components: [...top, comp(B, "volny", 5)] };
};
/** totéž bez paměti: hluboká kopie má nové objekty, na které si paměť nic nepamatuje */
const fresh = (d: CadDoc) => {
  const c = JSON.parse(JSON.stringify(d)) as CadDoc;
  return { ids: flattenLeaves(c).map((l) => [l.id, l.topId, l.key, l.hidden, l.path, l.matrix]), sig: clashSig(c), rev: revisionSig(c), short: modelRev(c) };
};
const seen = (d: CadDoc) => ({ ids: flattenLeaves(d).map((l) => [l.id, l.topId, l.key, l.hidden, l.path, l.matrix]), sig: clashSig(d), rev: revisionSig(d), short: modelRev(d) });

describe("paměť rozkladu sestavy", () => {
  it("podruhé tytéž listy, otisk je JSON jako dřív", () => {
    const d = asm();
    const a = flattenLeaves(d);
    const b = flattenLeaves(d);
    expect(a).toHaveLength(481);
    expect(b).not.toBe(a);
    expect(b.every((l, i) => l === a[i])).toBe(true);
    const q = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
    expect(clashSig(d)).toBe(JSON.stringify(a.map((l) => [l.id, l.key, l.hidden ? 1 : 0, l.matrix.map(q)])));
  });
  const changes: [string, (d: CadDoc) => void][] = [
    ["posun komponenty na místě", (d) => void (d.components![0].placement.position[1] = 9)],
    ["otočení uvnitř podsestavy na místě", (d) => void ((d.components![3].source as { doc: CadDoc }).doc.components![7].placement.rotation[2] = 45)],
    ["skrytí", (d) => void (d.components![2].hidden = true)],
    ["jiný díl", (d) => void (d.components![8].source = { kind: "part", doc: A })],
    ["přidání", (d) => void d.components!.push(comp(A, "novy", 3))],
    ["přidání do podsestavy", (d) => void (d.components![1].source as { doc: CadDoc }).doc.components!.push(comp(A, "novy", 3))],
    ["smazání", (d) => void d.components!.splice(4, 1)],
    ["přehození pořadí", (d) => void d.components!.reverse()],
    ["název", (d) => void (d.components![5].name = "jiný")],
    ["id", (d) => void (d.components![5].id = "jine")],
  ];
  for (const [name, f] of changes)
    it(name, () => {
      const d = asm();
      const before = seen(d);
      f(d);
      expect(seen(d)).toEqual(fresh(d));
      expect(seen(d)).not.toEqual(before);
    });
  it("kopie převezme hotové, listy ukazují na její komponenty a změna kopie předlohu nemění", () => {
    const d = asm();
    const before = seen(d);
    const c = cloneDoc(d);
    expect(seen(c)).toEqual(before);
    const own = new Set((c.components ?? []).flatMap((x) => (x.source.kind === "asm" ? x.source.doc.components! : [x])));
    expect(flattenLeaves(c).every((l) => own.has(l.comp))).toBe(true);
    c.components![0].placement.position[0] = 77;
    expect(seen(c)).toEqual(fresh(c));
    expect(seen(c)).not.toEqual(before);
    expect(seen(d)).toEqual(before);
  });
  it("předloha změněná po rozkladu se do kopie nepřenese stará", () => {
    const d = asm();
    seen(d);
    d.components![0].placement.position[0] = 50;
    expect(seen(cloneDoc(d))).toEqual(fresh(d));
  });
});

describe("revize po kouscích", () => {
  it("dá totéž co naráz", async () => {
    const d = asm();
    let pauses = 0;
    await warmRev(d, () => void pauses++);
    expect(pauses).toBeGreaterThan(2);
    expect(modelRev(d)).toBe(fresh(d).short);
  });
  it("sestava změněná během výpočtu starou revizi nedostane", async () => {
    const d = asm();
    let n = 0;
    await warmRev(d, () => void (++n === 2 && (d.components![0].placement.position[0] = 999)));
    expect(modelRev(d)).toBe(fresh(d).short);
  });
});
