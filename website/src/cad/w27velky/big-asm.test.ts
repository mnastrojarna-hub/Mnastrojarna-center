/** Vlna 27 (MG27-06): `výkres auto` syntetické sestavy s 1 980 tělesy – pozice, kusovník a model souhlasí na obou úrovních */
import { beforeAll, describe, expect, it } from "vitest";
import { projectionStats, type BalloonItem, type BomItem, type DrawingOptions } from "../drawing";
import { emptyDoc, type CadDoc } from "../types";
import { testKit } from "../w26vykres/testkit";
import { bomAuto, ONE_SHEET_ROWS } from "./bom-auto";
import { posCheck, posCheckLine } from "./pos-check";

const bom = (...q: [number, number][]) => q.map(([pos, qty]) => ({ pos, qty, name: `D${pos}` })) as BomItem[];
const items = (...q: [number, number][]) => q.map(([pos, n]) => ({ pos, name: `D${pos}`, bbox: [[0, 0, 0], [1, 1, 1]], boxes: Array.from({ length: n }, () => [[0, 0, 0], [1, 1, 1]]) })) as BalloonItem[];

describe("kontrola pozice × kusovník × model", () => {
  it("shoda, chybějící, přebývající, jiný počet, pozice smazaná člověkem", () => {
    expect(posCheck(bom([1, 2], [2, 1]), items([1, 2], [2, 1]), [1, 2])).toEqual({ rows: 2, missing: [], extra: [], counts: [], qty: 3 });
    expect(posCheck(bom([1, 2], [2, 1]), items([1, 3], [2, 1]), [1, 5])).toMatchObject({ missing: [2], extra: [5], counts: [{ pos: 1, qty: 2, model: 3 }] });
    expect(posCheck(bom([1, 2], [2, 1]), items([1, 2], [2, 1]), [1], ["pos:2"]).missing).toEqual([]);
  });
  it("řádek protokolu; skrytá komponenta počty neporovná", () => {
    const doc = { ...emptyDoc("S"), kind: "assembly", components: [{ id: "a", hidden: true, source: { kind: "part", doc: emptyDoc("A") } }] } as unknown as CadDoc;
    const o = { balloons: true } as Partial<DrawingOptions>;
    const on = (...p: number[]) => ({ balloons: p.map((pos) => ({ pos })) }) as unknown as Parameters<typeof posCheckLine>[2];
    const x = { bom: bom([1, 2]), balloons: items([1, 3]) } as unknown as Parameters<typeof posCheckLine>[3];
    expect(posCheckLine(doc, o, on(1), x)?.ok).toBe(true);
    const seen = { ...doc, components: [] };
    expect(posCheckLine(seen, o, on(1), x)?.line).toBe("! pozice a kusovník nesouhlasí: jiný počet než v modelu 1 (2 × 3)");
    expect(posCheckLine(seen, o, on(), x)?.line).toContain("bez pozice na listu 1");
    expect(posCheckLine(seen, { ...o, bomTable: false }, on(), x)).toBeNull();
  });
});

/** 10 druhů modulů po 8 různých deskách a 25 stejných kolících; každý modul v sestavě 6× = 60 podsestav, 1 980 těles, 81 různých dílů */
const [KINDS, PLATES, PINS, COPIES] = [10, 8, 25, 6];
function script(): string[] {
  const L = ['nový díl "Kolík"', "válec 6 20", "materiál 1.7131"];
  for (let k = 0; k < KINDS; k++)
    for (let p = 0; p < PLATES; p++) L.push(`nový díl "Deska ${k + 1}-${p + 1}"`, `kvádr ${100 + 4 * k} ${60 + 3 * p} ${6 + (p % 3)}`, "materiál 1.0570");
  for (let k = 0; k < KINDS; k++) {
    L.push(`nová sestava "Modul ${k + 1}"`);
    for (let p = 0; p < PLATES; p++) L.push(`vložit "Deska ${k + 1}-${p + 1}" ${p ? `v 0 0 ${p * 30}` : "ukotvit"}`);
    for (let i = 0; i < PINS; i++) L.push(`vložit "Kolík" v ${10 + 18 * (i % 5)} ${10 + 10 * Math.floor(i / 5)} ${8 + 30 * (i % (PLATES - 1))}`);
  }
  L.push('nová sestava "Hala"');
  for (let k = 0; k < KINDS; k++) for (let c = 0; c < COPIES; c++) L.push(`vložit "Modul ${k + 1}" v ${k * 170} ${c * 130} 0${k + c ? "" : " ukotvit"}`);
  return L;
}

describe("velká sestava se skutečným jádrem", () => {
  let run: Awaited<ReturnType<typeof testKit>>;
  beforeAll(async () => void (run = await testKit()), 180_000);

  it("pozice a kusovník po podsestavách i po dílech souhlasí s modelem, díl se promítá jednou", async () => {
    const n0 = projectionStats.hlr;
    const x = await run([...script(), "výkres auto", "výkres stav", "výkres kusovník díly", "výkres auto"]);
    const n = KINDS * COPIES * (PLATES + PINS);
    expect(n).toBe(1980);
    expect(x.errors.filter((e) => e.code !== "drawing.asm-incomplete").map((e) => e.text)).toEqual([]);
    // podsestavy: 10 řádků, 60 kusů; díly: 81 řádků, 1 980 kusů
    expect(x.txt).toContain(`kusovník a pozice po podsestavách (${KINDS} řádků): ${KINDS * PLATES + 1} dílů`);
    expect(x.txt.match(new RegExp(`pozice a kusovník souhlasí: řádků ${KINDS}, kusů ${KINDS * COPIES}`, "g"))!.length).toBeGreaterThanOrEqual(2); // výkres auto i stav
    expect(x.txt).toContain(`pozice a kusovník souhlasí: řádků ${KINDS * PLATES + 1}, kusů ${n}`);
    expect(x.txt).not.toContain("nesouhlasí");
    // dlouhý kusovník dílů má vlastní list, pohledy si nechaly svůj
    const s = x.doc!.drawings!.map((d) => d.options as Partial<DrawingOptions>);
    expect(s.map((o) => !!o.bomOnly)).toEqual([false, true]);
    expect(s[0]).toMatchObject({ bomLevel: "parts", bomPlace: "sheet" });
    // 81 dílů ve 3 směrech (nárys, půdorys, 3D náhled) + díly rozříznuté rovinou řezu – ne 1 980 těles v každém pohledu
    expect(projectionStats.hlr - n0).toBeLessThan(81 * 4 + 400);
  }, 900_000);
});

it("volba úrovně kusovníku", () => {
  const rows = (n: number) => bom(...Array.from({ length: n }, (_, i): [number, number] => [i + 1, 1]));
  const sub = { kind: "assembly", components: [{ source: { kind: "asm", doc: emptyDoc("P") } }] } as unknown as CadDoc;
  const flat = { ...sub, components: [{ source: { kind: "part", doc: emptyDoc("P") } }] } as unknown as CadDoc;
  const x = (a: number, b: number) => ({ bom: rows(a), balloons: [], level: "parts" as const, atLevel: (l: string) => ({ bom: rows(l === "subs" ? b : a), balloons: [] }) });
  const big = ONE_SHEET_ROWS + 1;
  expect(bomAuto(sub, {}, x(ONE_SHEET_ROWS, 3))).toEqual({ log: [] });
  expect(bomAuto(sub, {}, x(big, 3))).toMatchObject({ level: "subs" });
  expect(bomAuto(sub, { bomLevel: "parts" }, x(big, 3))).toEqual({ sheet: true, log: [] }); // ruční volba platí
  expect(bomAuto(flat, {}, x(big, big))).toEqual({ sheet: true, log: [] });
  expect(bomAuto(flat, { bomPlace: "columns" }, x(big, big))).toEqual({ log: [] });
});
