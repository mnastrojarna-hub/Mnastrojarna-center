/** KT28-18: řetěz po dráze v sestavě – počet článků, přebytek, zuby v článcích a pohyb s koly. */
import { describe, expect, it } from "vitest";
import { emptyAssembly } from "../assembly";
import { docToScript } from "../doc-script";
import type { AsmComponent, CadDoc } from "../types";
import { emptyDoc, uid } from "../types";
import { chainLines, applyChain, parseChain } from "./chain-cmd";
import { chainReport } from "./chain-drive";
import { chainFollower } from "./chain-follow";
import { asmTokens, AsmCursor } from "../agent-asm";

const wheel = (z: number, x: number, turn = 0, y = 0): AsmComponent => ({
  id: `k${z}-${x}`, name: `Kolo ${z} ${x}`, placement: { position: [x, y, 0], rotation: [0, 0, turn] },
  source: { kind: "part", doc: { ...emptyDoc(`Kolo ${z}`), features: [{ id: uid(), name: "kolo", type: "ext", ext: "gear.sprocket", data: { chain: "08B", z } }] } },
});
const asm = (...c: AsmComponent[]): CadDoc => ({ ...emptyAssembly("Převod"), components: c });
const host = { findComp: (d: CadDoc, r: string) => d.components!.find((c) => c.name === r)!, findMate: () => { throw new Error("-"); }, solve: async (d: CadDoc) => d };
const run = (d: CadDoc, t: string) => applyChain(d, parseChain(new AsmCursor(asmTokens(t).slice(2))), host);
const P = 12.7;

describe("KT28-18: řetěz po dráze", () => {
  it("dvě kola z20 ve vzdálenosti 40 roztečí: 2·40 + 20 = 100 článků, přebytek 0, zuby druhého kola se srovnají", async () => {
    const r = await run(asm(wheel(20, 0), wheel(20, 40 * P, 5)), 'sestava řetěz "Kolo 20 0" "Kolo 20 508"');
    expect(r.doc.components).toHaveLength(102);
    const rep = chainReport(r.doc, r.doc.chains![0])!;
    expect(rep.links).toBe(100);
    expect(rep.slack).toBeCloseTo(0, 6);
    expect(rep.phase[1]).toBeCloseTo(0, 6);
    // z = 20: mezera ±9°; druhé kolo stálo pootočené o 5° – teď je vůči prvnímu zase v mezeře (násobek 18°)
    const turn = r.doc.components![1].placement.rotation[2];
    expect(Math.abs(turn / 18 - Math.round(turn / 18))).toBeLessThan(1e-6);
    // rozteč mezi čepy na přímém úseku i na kole je p, na přechodu jen nepatrně jiná
    expect(rep.pitchErr).toBeLessThan(0.002 * P);
    expect(r.codes).toBeUndefined();
    // článek vnitřní a vnější se střídají
    expect(new Set(r.doc.components!.slice(2).map((c) => c.name)).size).toBe(2);
  });
  it("MT28-11: bez vazby mezi koly leží články na dráze hned po založení, ne všechny v počátku", async () => {
    const r = await run(asm(wheel(20, 0), wheel(20, 40 * P)), 'sestava řetěz "Kolo 20 0" "Kolo 20 508"');
    const pos = r.doc.components!.slice(2).map((c) => c.placement.position);
    expect(new Set(pos.map((q) => q.map((v) => v.toFixed(3)).join(" "))).size).toBe(100);
    pos.forEach((q, k) => expect(Math.hypot(...q.map((v, i) => v - pos[(k + 1) % 100][i]))).toBeCloseTo(P, 1));
  });
  it("přebytek délky je číslo a říká, o kolik napnout: osa o 5 mm blíž → řetěz o 10 mm delší", async () => {
    const r = await run(asm(wheel(20, 0), wheel(20, 40 * P - 5)), 'sestava řetěz "Kolo 20 0" "Kolo 20 503" článků 100');
    const rep = chainReport(r.doc, r.doc.chains![0])!;
    expect(rep.slack).toBeCloseTo(10, 6);
    expect(rep.tension!.move).toBeCloseTo(5, 4);
    expect(r.codes![0].code).toBe("chain.check");
    expect(chainLines(r.doc).join("\n")).toMatch(/délka je o 10 mm větší než dráha – posuň „Kolo 20 503“ o 5 mm/);
    await expect(run(asm(wheel(20, 0), wheel(20, 40 * P)), 'sestava řetěz "Kolo 20 0" "Kolo 20 508" článků 98')).rejects.toThrow(/nestačí – potřeba je 100/);
    await expect(run(asm(wheel(20, 0), wheel(20, 40 * P)), 'sestava řetěz "Kolo 20 0" "Kolo 20 508" článků 101')).rejects.toThrow(/sudý/);
  });
  it("napínák zvenku prodlouží dráhu, řetěz jde znovu založit a smazat", async () => {
    const d0 = asm(wheel(20, 0), wheel(20, 40 * P), wheel(12, 254, 0, 55));
    const a = await run(d0, 'sestava řetěz "Kolo 20 0" "Kolo 20 508"');
    const b = await run(a.doc, 'sestava řetěz "Kolo 20 0" "Kolo 20 508" napínák "Kolo 12 254" zvenku');
    expect(b.doc.chains).toHaveLength(1);
    const rep = chainReport(b.doc, b.doc.chains![0])!;
    expect(rep.path).toBeGreaterThan(1270);
    expect(b.doc.components).toHaveLength(3 + rep.links);
    expect(rep.tension!.name).toBe("Kolo 12 254");
    const c = await run(b.doc, "sestava řetěz smazat");
    expect(c.doc.components).toHaveLength(3);
    expect(c.doc.chains).toBeUndefined();
  });
  it("AU28-14: pootočení kol se vypíše; „držet fáze“ je nechá, jak jsou, a drží i ve skriptu", async () => {
    const d = asm(wheel(20, 0), wheel(20, 40 * P - 3, 0), wheel(12, 254, 0, 55));
    const cmd = 'sestava řetěz "Kolo 20 0" "Kolo 20 505" napínák "Kolo 12 254" zvenku';
    const a = await run(d, cmd);
    expect(a.kv).toMatch(/ turned="[^"]*:-?[\d.]+deg/);
    expect(a.log.join("\n")).toContain("natočení změněno");
    for (const w of ["držet fáze", "keep phase", "phase halten"]) {
      const b = await run(d, `${cmd} ${w}`);
      expect(b.doc.components!.slice(0, 3).map((c) => c.placement)).toEqual(d.components!.map((c) => c.placement));
      expect(b.kv).not.toContain("turned");
      expect(b.codes?.[0].code).toBe("chain.check");
      expect(docToScript(b.doc).text).toMatch(/článků \d+ držet fáze$/m);
    }
  });
  it("pohyb: první kolo o 1 zub (18°) = každý článek o jednu rozteč na místo sousedního; o celou otáčku o 20 článků", async () => {
    const r = await run(asm(wheel(20, 0), wheel(20, 40 * P)), 'sestava řetěz "Kolo 20 0" "Kolo 20 508"');
    const links = r.doc.chains![0].links;
    const f = chainFollower(r.doc);
    const place = (deg: number, keep?: boolean) => {
      const p = Object.fromEntries(r.doc.components!.map((c) => [c.id, c.placement]));
      for (const c of r.doc.components!.slice(0, 2)) p[c.id] = { ...c.placement, rotation: [0, 0, c.placement.rotation[2] + deg] };
      f(p, keep);
      return p;
    };
    const p0 = place(0);
    const p1 = place(18);
    links.forEach((id, k) => {
      const want = p0[links[(k + 1) % 100]].position;
      p1[id].position.forEach((v, i) => expect(v).toBeCloseTo(want[i], 5));
    });
    for (let a = 36; a <= 360; a += 18) place(a);
    const pe = place(360);
    pe[links[0]].position.forEach((v, i) => expect(v).toBeCloseTo(p0[links[20]].position[i], 5));
  });
  it("export skriptu: články se nevkládají po jednom, řetěz založí jeden řádek", async () => {
    const r = await run(asm(wheel(20, 0), wheel(20, 40 * P)), 'sestava řetěz "Kolo 20 0" "Kolo 20 508"');
    const text = docToScript(r.doc).text;
    expect(text).toMatch(/^sestava řetěz #1 #2 článků 100$/m);
    expect(text).not.toMatch(/Článek/);
    expect(text.split("\n").filter((l) => l.startsWith("vložit"))).toHaveLength(2);
  });
  it("kolo bez ozubení, různé řetězy", async () => {
    const box = emptyDoc("Kvádr");
    const c = { ...wheel(20, 0), id: "x", name: "Kvádr", source: { kind: "part" as const, doc: box } };
    await expect(run(asm(wheel(20, 0), c), 'sestava řetěz "Kolo 20 0" "Kvádr"')).rejects.toThrow(/není řetězové kolo ani řemenice/);
  });
});
