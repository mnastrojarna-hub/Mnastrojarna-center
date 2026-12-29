/** Vlna 26, dodělávky výkresu: R oka souosého s dírou, místo pro úchylky bez nového `výkres auto`, odkaz mimo jiné díry. */
import { describe, expect, it } from "vitest";
import { dimTextCrossings } from "../drawing-overlaps-dim";
import { readPdfPages } from "../drawing-readback";
import { throughHole } from "./leader-hole";
import { inlineDevs } from "./norm";
import { testKit } from "./testkit";

type Ann = { type: string; view: string; lines?: string[]; tip?: number[]; at?: number[] };
const anns = (x: { doc: { drawings?: { annotations: unknown[] }[] } }) => x.doc.drawings![0].annotations as Ann[];
const plate = (...holes: string[]) => ['nový díl "Lišta"', "kvádr 70 30 10 v 0 0 0", ...holes, "materiál 1.0570", "výkres auto"];

describe("w26 dodělávky výkresu", () => {
  it("oblouk přes celou šířku oka má R, i když je souosý s dírou; stupně nálitku kolem díry mají Ø v kontrole", async () => {
    const run = await testKit();
    const x = await run(['nový díl "Oko"', "skica XY: kružnice 30 v 60 0", "vysunout 12", "kvádr 60 30 12 v 0 -15 0", "díra 12 skrz v 60 0 12", "materiál 1.0570", "výkres auto", "výkres kontrola úplnosti", "výkres export pdf"]);
    expect(x.errors.map((e) => e.text)).toEqual([]);
    expect(anns(x).some((a) => JSON.stringify(a).includes("R15") || (a as { r?: number; kind?: string }).kind === "radius")).toBe(true);
    const y = await run(['nový díl "Nálitek"', "kvádr 80 50 10 v 0 -25 0", "válec 24 12 v 40 0 10", "díra 12 skrz v 40 0 22", "výkres A3 pohledy přední,horní řez ne", "výkres kontrola úplnosti"]);
    expect(y.txt).toMatch(/Ø24/);
  }, 200_000);
  it("tolerance všech kót a popisů bez nového výkres auto: žádný překryv, úchylky nad sebou, odkaz nevede jinou dírou", async () => {
    const x = await (await testKit())([...plate("díra 5 skrz v 8 8 10", "díra 5 skrz v 22 8 10", "díra 6 skrz v 36 16 10", "díra 8 skrz v 52 20 10", "díra 4 skrz v 62 8 10"), ...Array.from({ length: 14 }, (_, i) => `výkres tolerance a${i + 1} +0,021/-0,012`), "výkres stav", "výkres export pdf"]);
    expect(x.txt).toMatch(/Překryvy na listu: 0/);
    const pdf = [...x.files.entries()].find(([n]) => n.endsWith(".pdf"))![1];
    const page = (await readPdfPages(pdf.data))[0];
    expect(inlineDevs(page)).toEqual([]);
    expect(page.texts.filter((t) => t.s.includes("+0,021")).length).toBeGreaterThan(9);
  }, 200_000);
  it("odkaz přes jinou díru; čára přes první znak popisu je překryv, čára za odhadem jeho konce ne", () => {
    const arc = (c: [number, number], r: number) => ({ t: "arc", c, r, a0: 0, da: 2 * Math.PI });
    const v = { ents: [arc([0, 0], 3), arc([10, 0], 3)] } as never;
    expect(throughHole(v, { type: "callout", tip: [3, 0], at: [20, 0] } as never)).toBe(true);
    expect(throughHole(v, { type: "callout", tip: [0, 3], at: [0, 20] } as never)).toBe(false);
    const text = { x: 10, y: 10, s: "R15", size: 3.5, layer: "dim", u: "gen:dim:a" };
    const line = (x: number) => ({ polys: [{ layer: "dim", u: "dim:b", pts: [[x, 0], [x, 20]] }], texts: [text] }) as never;
    expect(dimTextCrossings(line(10.7)).length).toBe(1);
    expect(dimTextCrossings(line(15.9)).length).toBe(0);
  });
});
