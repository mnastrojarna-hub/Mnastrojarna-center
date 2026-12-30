/**
 * ST28-16: řez na výkrese a svar u dílu z více těles, která sahají do sebe. Jádro u složeného tvaru takových těles vrátí průnik
 * i odečtení bez chyby a beze změny (viz solid-args.ts), proto se musí počítat po tělesech. Syntetické tvary, plochy ručně.
 */
import { describe, expect, it } from "vitest";
import * as r from "replicad";
import { makeDrawing } from "../drawing";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal, texts } from "../w26drobnosti/real-run";

type S = r.Shape3D;
/** dvě kolmé trubky Ø32, šikmá trubka a kostka 60 ve společném spoji */
const solids = (): S[] => [r.makeCylinder(16, 600, [0, 0, 0], [1, 0, 0]), r.makeCylinder(16, 400, [300, 0, -200], [0, 0, 1]), r.makeCylinder(16, 500, [50, 0, -200], [1, 0, 1]), r.makeBox([270, -30, -30], [330, 30, 30])] as S[];
const many = () => r.makeCompound(solids() as never) as unknown as S;
const one = () => solids().reduce((a, b) => a.fuse(b) as S);
const views = { front: true, top: true, left: false, right: false, back: false, bottom: false, iso: false };
/** součet délek šraf: plocha řezu / rozteč (v měřítku 1:1 rozteč 4 mm) */
const ink = (s: S, o: object) => {
  const d = makeDrawing(s, { name: "x", material: "" } as never, { sheet: "A1", scale: 1, views, hidden: false, ...o } as never);
  return d.polys.filter((p) => p.layer === "hatch").reduce((a, p) => a + Math.hypot(p.pts[1][0] - p.pts[0][0], p.pts[1][1] - p.pts[0][1]), 0);
};

describe("řez dílem z více těles", () => {
  it("rovina středem, mimo střed a poloviční řez: vyšrafovaná je celá plocha každého tělesa", async () => {
    await realKernel();
    const w8 = 2 * Math.sqrt(16 ** 2 - 8 ** 2); // šířka trubky 8 mm od osy
    expect(ink(many(), { section: { plane: "XZ", offset: 0 } }) * 4).toBeCloseTo((600 + 400 + 500) * 32 + 3600, -3);
    expect(ink(many(), { section: { plane: "XZ", offset: 8 } }) * 4).toBeCloseTo((600 + 400 + 500) * w8 + 3600, -3);
    const right = 50 + 500 / Math.SQRT2 - 300; // šikmá trubka vpravo od svislé osy
    expect(ink(many(), { section: { plane: "XZ", offset: 0, kind: "half" } }) * 4 / ((300 + 200 + right * Math.SQRT2) * 32 + 1800)).toBeCloseTo(1, 1);
  }, 120_000);

  it("zalomený a částečný řez: v poměru k témuž dílu slitému v jedno těleso chybí jen dvakrát započtený spoj", async () => {
    await realKernel();
    const ratio = (o: object) => ink(many(), o) / ink(one(), o);
    const full = ratio({ section: { plane: "XZ", offset: 0 } });
    expect(full).toBeCloseTo(1.155, 2);
    expect(ratio({ cuts: [{ id: "c", label: "B", parent: "top", pts: [[-10, 0], [300, 0], [300, 8], [620, 8]], kind: "stepped" }] })).toBeCloseTo(full, 1);
    expect(ratio({ brokenOut: [{ id: "b", view: "front", pts: [[200, -80], [400, -80], [400, 80], [200, 80]], depth: 30 }] })).toBeCloseTo(1.49, 1);
  }, 120_000);
});

const T = ['nový díl "K"', "kvádr 200 100 10", "kvádr 200 10 80 v 0 45 10 nové těleso Stojina"];
const weld = async (...l: string[]) => {
  const log = texts(await runReal([...T, ...l, "svar tabulka"].join("\n"))).join("\n");
  const m = /koutový[^|]*\| a5 \(z7,1\) \| (\d+) mm \| (\d) \| 25 mm² \| ([\d,]+) cm³/.exec(log);
  return { log, length: Number(m?.[1]), volume: Number(m?.[3].replace(",", ".")) };
};

describe("svar přes více těles", () => {
  it("žebro uprostřed hrany svar nezastaví a svarový kov v něm není (dřív svar nevznikl nebo žebrem procházel)", async () => {
    const plain = await weld("svar koutový a5 hrana u 100 45 10");
    expect([plain.length, plain.volume]).toEqual([200, 5]);
    for (const x of [95, 40]) {
      const w = await weld(`kvádr 10 45 50 v ${x} 0 10 nové těleso Zebro`, "svar koutový a5 hrana u 70 45 10");
      expect([w.length, w.volume], w.log).toEqual([190, 4.75]);
      expect(w.log).not.toContain("sahají do sebe");
    }
  }, 120_000);

  it("žebra, která sahají do sebe, a oboustranný svar", async () => {
    const two = await weld("kvádr 10 45 50 v 95 0 10 nové těleso Zebro", "kvádr 30 45 20 v 100 0 10 nové těleso Z2", "svar koutový a5 hrana u 60 45 10");
    expect([two.length, two.volume], two.log).toEqual([165, 4.125]);
    const both = await weld("kvádr 10 45 50 v 95 0 10 nové těleso Zebro", "kvádr 10 45 50 v 95 55 10 nové těleso Z2", "svar koutový a5 hrana u 60 45 10 oboustranně");
    expect([both.length, both.volume], both.log).toEqual([380, 9.5]);
  }, 120_000);

  it("tupý svar u tělesa ze dvou oddělených objemů: úprava i kov stejné jako bez druhého objemu", async () => {
    const vol = async (extra: string[]) => {
      const log = texts(await runReal(['nový díl "K"', "kvádr 100 100 10", ...extra, "kvádr 100 100 10 v 102 0 0 nové těleso B", "svar V plocha u 100 50 5", "kontrola"].join("\n"))).join("\n");
      return Number(/part V=([\d.]+)cm3/.exec(log)?.[1]);
    };
    const plain = await vol([]);
    expect(plain).toBeGreaterThan(200);
    expect((await vol(["kvádr 40 40 10 v -100 0 0"])) - plain).toBeCloseTo(16, 2);
  }, 120_000);

  it("značka svaru v sestavě: dotyk dílu z prolínajících se těles se měří ke všem jeho tělesům", async () => {
    const ws = new MemoryWorkspace();
    const a = await runReal(['nový díl "Ram"', "válec 32 600 v 0 0 0 směr 1 0 0", "válec 32 400 v 300 0 -200 směr 0 0 1 nové těleso T2", "nový díl Plech", "kvádr 100 100 10", 'nová sestava "S"', 'vložit "Ram"', 'vložit "Plech" v 250 -50 200', 'sestava svar "Ram" "Plech" koutový a5', "sestava svary"].join("\n"), {}, ws);
    expect(texts(a).join("\n")).not.toMatch(/ error |nedotýkají/);
    const b = await runReal(['sestava komponenta "Plech" v 250 -50 240', "sestava svary"].join("\n"), {}, ws);
    expect(texts(b).join("\n")).toMatch(/nedotýkají – vzdálenost (≥ )?40 mm/);
  }, 120_000);
});
