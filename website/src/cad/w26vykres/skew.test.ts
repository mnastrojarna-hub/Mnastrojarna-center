/** Vlna 26 (Q26-01): šikmé díry a stupňovitý vývrt – `výkres auto` je okótuje celé, bez zásahu a bez uzavřeného řetězce. */
import { describe, expect, it } from "vitest";
import { ETALON } from "./etalon";
import { crossedNotes } from "./norm";
import { testKit } from "./testkit";

const part = (id: string) => [...ETALON.find((x) => x.id === id)!.model, "výkres auto", "výkres hodnocení", "výkres export pdf"];
type Ann = { type: string; view: string; lines?: string[]; kind?: string; prefix?: string; a?: number[]; b?: number[] };
const anns = (x: { doc: { drawings?: { annotations: unknown[] }[] } }) => x.doc.drawings![0].annotations as Ann[];
const width = (a: Ann) => (a.a && a.b ? Math.round(Math.abs(a.a[0] - a.b[0]) * 100) / 100 : 0);

describe("w26 šikmé díry a stupňovité vývrty", () => {
  it("díra 45° z horní plochy: pomocný pohled s popisem „Ø6 ↧15“, úhel osy i poloha vstupu 70", async () => {
    const x = await (await testKit())(part("sikma-dira"));
    const o = x.doc.drawings![0].options as { aux?: { dir?: number[] }[] };
    expect(o.aux?.length).toBe(1);
    expect(anns(x).some((a) => a.type === "callout" && a.view.startsWith("aux:") && a.lines?.[0] === "Ø6 ↧15")).toBe(true);
    expect(anns(x).some((a) => a.kind === "angle")).toBe(true);
    expect(anns(x).some((a) => a.kind === "horizontal" && width(a) === 70)).toBe(true);
    expect(x.txt).not.toMatch(/dims-incomplete|šikmá díra – osa není/);
    expect(x.txt).toMatch(/strojařskost listu \(měřeno z PDF\): 100\/100/);
  }, 200_000);
  it("díra kolmá na šikmou plochu: řez rovinou osy; úhel osy určuje sklon plochy a list jde exportovat", async () => {
    const x = await (await testKit())(part("klin"));
    expect(x.doc.drawings![0].options).toMatchObject({ section: { plane: "XZ" } });
    expect(x.txt).not.toMatch(/dims-incomplete/);
    expect(x.txt).toMatch(/strojařskost listu \(měřeno z PDF\): 100\/100/);
  }, 200_000);
  it("vývrty 5 + 10 + 5 přes díl 20: jeden stupeň je pomocný „(10)“, řetězec není uzavřený", async () => {
    const x = await (await testKit())(part("vyvrty"));
    expect(anns(x).some((a) => a.kind === "horizontal" && width(a) === 10 && a.prefix === "(")).toBe(true);
    expect(x.txt).not.toMatch(/dim-chain-closed|uzavřený řetězec/);
  }, 200_000);
  it("kótovací čára přes nadpis řezu je nález hodnocení", () => {
    const page = (y: number) => ({ w: 210, h: 297, texts: [{ s: "A–A", x: 100, y: 50, size: 5 }], lines: [[[80, y], [140, y]]], fills: [], heads: [] }) as unknown as Parameters<typeof crossedNotes>[0];
    expect(crossedNotes(page(48))).toBe(true);
    expect(crossedNotes(page(56))).toBe(false);
  });
});
