/** TR28-08 – výkres trubky: tabulka na listu a úplné okótování podle automatické kontroly; cizí prvek se kótuje dál. */
import { describe, expect, it } from "vitest";
import { runReal, texts } from "../w26drobnosti/real-run";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { drawTubeTables, tubeDrawTables, tubeTableHeight } from "./table";
import * as r from "replicad";
import { makeDrawing, type DText, type Poly } from "../drawing";
import type { CadDoc } from "../types";

const TUBE = "trubka ohýbaná 30 26 r 90 body 0 0 0; 0 0 300; 300 0 300; 300 250 300";
const run = async (tube: string, more = "") => texts(await runReal(`nový díl "Trubka výkres"\n${tube}\n${more}\nmateriál S235JR\nvýkres nový\nvýkres kontrola kót`, {}, new MemoryWorkspace())).join("\n");

describe("TR28-08 výkres", () => {
  it.each([
    ["ohnutá se sedlem a dírami", `${TUBE} konec sedlo 48 pod 60 díry 8 100 90 skrz; 6 262 0`],
    ["šikmý řez a lem", `${TUBE} začátek šikmo 30 konec lem 50`],
    ["hranatá", `${TUBE.replace("30 26", "obdélník 40 20 2 roh 4")} konec šikmo 45`],
    ["zploštění a rozšíření", "trubka ohýbaná 30 26 r 90 body 0 0 0; 0 0 300; 300 0 400 začátek zploštit 30 30 konec rozšířit 36 25 15"],
  ])("%s: nic nechybí", async (_n, cmd) => {
    const t = await run(cmd);
    expect(t).not.toMatch(/dims-incomplete|error/);
  }, 120000);
  it("deska přivařená k trubce s vlastní dírou se kótovat musí", async () => {
    const t = await run(`${TUBE}`, 'kvádr 80 80 10 na -40 -40 -10\ndíra 30 na 25 25 0 skrz');
    expect(t).toMatch(/Ø30/);
    expect(t).toMatch(/80 \(/);
  }, 120000);
  it("závit na konci trubky se okótuje", async () => {
    const t = await run("trubka ohýbaná 33 27 r 110 body 0 0 0; 0 0 300; 300 0 300", "závit M33x2 délka 25 v 0 0 0 osa Z");
    expect(t).not.toMatch(/dims-incomplete|error/);
    const doc = { kind: "part", features: [{ id: "t", type: "ext", ext: "tube.bent", name: "T", data: { outer: 33, inner: 27, radius: 110, path: "0 0 0; 0 0 300; 300 0 300" } }, { id: "z", type: "thread", name: "Závit 1", designation: "M33×2", length: 25, position: [0, 0, 0], axis: "Z", internal: false }] } as unknown as CadDoc;
    expect(tubeDrawTables(doc)[0].wide[0][1]).toBe("rovný řez; závit M33×2-6g, délka 25");
  }, 120000);
  it("TR28-11: zábradlí 1,2 × 0,9 m se zmenší na 1:5, list nenaroste na A0", async () => {
    await runReal('nový díl "K"\nkvádr 1 1 1', {}, new MemoryWorkspace()); // nastartuje jádro
    // tvar zábradlí v hrubé podobě – o listu rozhoduje jen obrys
    const d = makeDrawing(r.makeBaseBox(1233.7, 33.7, 933.7), { name: "Zábradlí", material: "" }, { dimensions: "none",  sheet: "auto", scale: "auto" });
    expect(`${d.sheet.name} ${d.scale}`).toBe("A2 1:5");
  }, 120000);
  it("bez tabulky se trubka kótovat musí", async () => {
    const r = await runReal(`nový díl "T"\n${TUBE}\nmateriál S235JR\nvýkres nový\nvýkres tabulka trubky ne\nvýkres kontrola kót`, {}, new MemoryWorkspace());
    expect(texts(r).join("\n")).toMatch(/dims-incomplete/);
  }, 120000);
  it("tabulka: hodnoty z výpočtu, texty uvnitř rámečku, výška sedí", () => {
    const doc = { id: "d", name: "T", kind: "part", features: [{ id: "t", type: "ext", ext: "tube.bent", name: "Rám", data: { outer: 30, inner: 26, radius: 90, path: "0 0 0; 0 0 300; 300 0 300", allowA: 50, bEnd: "miter", bAng: 45 } }], materialName: "S235JR", material: "ocel" } as unknown as CadDoc;
    const l = tubeDrawTables(doc);
    expect(l).toHaveLength(1);
    expect(Object.fromEntries(l[0].pairs)).toEqual({ průřez: "Ø30 × 2", "rozvinutá délka": "576,37 mm", polotovar: "626,37 mm (přídavky 50 + 0)", ohyby: "1× R90" });
    expect(l[0].bends[1]).toEqual(["1", "260", "0°", "90°", "90,83°", "R90", "141,37"]);
    const [polys, tx]: [Poly[], DText[]] = [[], []];
    drawTubeTables(10, 200, 180, l, polys, tx);
    const h = tubeTableHeight(l);
    expect(tx.every((t) => t.x >= 10 && t.x <= 190 && t.y > 200 - h && t.y < 200)).toBe(true);
    expect(polys.flatMap((p) => p.pts).every((p) => p[0] >= 10 - 1e-9 && p[0] <= 190 + 1e-9 && p[1] >= 200 - h - 1e-9 && p[1] <= 200)).toBe(true);
  });
});
