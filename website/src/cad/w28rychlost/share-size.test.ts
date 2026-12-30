/**
 * Vlna 28 (VE28-12): sdílený odkaz nese opakovaný díl sestavy jen jednou a příjemce dostane tutéž sestavu.
 */
import { describe, expect, it } from "vitest";
import { createShareLink, openShareLink, parseShareHash } from "../share";
import type { CadDoc } from "../types";

const N = 1200;
/** díl s postupem, který se nevejde do okna komprese (32 kB) – právě tam se kopie dřív platily znovu */
const part = () => ({
  app: "mnastrojarna-cad",
  version: 2,
  name: "Lopatka",
  material: "ocel",
  features: Array.from({ length: 700 }, (_, i) => ({ id: `f${i}`, name: `Kvádr ${i}`, type: "box", x: Math.sin(i) * 100, y: Math.cos(i * 7) * 100, z: Math.sin(i * 3) * 100, w: 5, d: 5, h: 5 })),
});
const doc = {
  app: "mnastrojarna-cad",
  version: 2,
  name: "Kolo",
  material: "",
  kind: "assembly",
  features: [],
  components: Array.from({ length: N }, (_, i) => ({ id: `c${i}`, name: `Lopatka ${i}`, source: { kind: "part", doc: part() }, placement: { position: [i, 0, 0], rotation: [0, 0, 0] } })),
} as unknown as CadDoc;

describe("VE28-12: sdílený odkaz sestavy", () => {
  it("1 200 stejných dílů se vejde do odkazu a po otevření je sestava stejná", async () => {
    const r = await createShareLink(doc, { days: null, mode: "link" } as never);
    expect(r.bytes).toBeLessThan(80_000);
    const o = await openShareLink(parseShareHash(r.url.slice(r.url.indexOf("#")))!);
    if (!o.ok) throw new Error("odkaz se neotevřel");
    expect(JSON.stringify(o.payload.doc.components)).toBe(JSON.stringify(doc.components));
    // stejný díl je i v paměti příjemce jen jednou
    const [a, b] = o.payload.doc.components!;
    expect(a.source).toBe(b.source);
  }, 60_000);
});
