/** Vlna 26 (N22-08): list sestavy – mapa viditelnosti, odkazy mimo cizí díly, pozice dílů podsestav, připojení listů, náhled */
import { beforeAll, describe, expect, it } from "vitest";
import { layoutBalloons, type BView } from "../drawing-balloons";
import { parseDrawing } from "../agent-drawing";
import { parseOutLine } from "../agent-out";
import { rasterize } from "./owner";
import { listPages } from "./check-preview";
import { testKit } from "./testkit";
import type { Vec2, Vec3 } from "../types";

/** kvádr jako síť 12 trojúhelníků s normálami ven */
function box(item: number, a: Vec3, b: Vec3) {
  const p = [0, 1, 2, 3, 4, 5, 6, 7].map((i): Vec3 => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]]);
  const t = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
  return { item, v: Float32Array.from(p.flat()), t: Uint32Array.from(t) };
}
const FRONT = { d: [0, -1, 0] as Vec3, x: [1, 0, 0] as Vec3 };

describe("mapa viditelnosti (owner.ts)", () => {
  const plate = box(0, [0, 0, 0], [100, 60, 20]);
  const inner = box(1, [40, 20, 5], [60, 40, 15]); // uvnitř desky
  const view = { x0: 0, y0: -20, w: 100, h: 20 };
  it("schovaný díl v pohledu vidět není, v řezu ano a kotva leží na něm", () => {
    const m = rasterize([plate, inner], FRONT, view);
    expect(m.at([50, -10])).toBe(0);
    expect(m.spots(1)).toEqual([]);
    const s = rasterize([plate, inner], FRONT, view, { depth: -30, keep: () => false, sig: "" });
    const q = s.spots(1)[0].p;
    expect(q[0]).toBeGreaterThan(42);
    expect(q[0]).toBeLessThan(58);
    expect(s.at(q)).toBe(1);
    expect(s.area(1)).toBeGreaterThan(170);
  });
  it("dutá skříň: v řezu míří pozice do přeříznuté stěny, ne do dutiny za ní", () => {
    const outer = box(0, [0, 0, 0], [100, 60, 20]);
    const hole = box(0, [-1, 5, 4], [101, 55, 16]); // průchozí dutina = stěny otočené dovnitř
    const t = Uint32Array.from([...outer.t, ...Array.from({ length: 12 }, (_, i) => [hole.t[3 * i] + 8, hole.t[3 * i + 2] + 8, hole.t[3 * i + 1] + 8]).flat()]);
    const shell = { item: 0, v: Float32Array.from([...outer.v, ...hole.v]), t };
    const m = rasterize([shell], FRONT, view, { depth: -30, keep: () => false, sig: "" });
    expect(m.at([50, -10])).toBe(0); // zadní stěna dutiny je vidět
    expect(m.spots(0).length).toBeGreaterThan(1);
    for (const q of m.spots(0)) expect(q.p[1] > -4 || q.p[1] < -16).toBe(true);
  });
  it("neřezaná součást celá před rovinou řezu není vidět, protnutá ano", () => {
    const front = box(1, [40, 5, 5], [60, 25, 15]); // celá před rovinou y = 30
    const cut = { depth: -30, keep: (i: number) => i === 1, sig: "" };
    expect(rasterize([plate, front], FRONT, view, cut).spots(1)).toEqual([]);
    expect(rasterize([plate, inner], FRONT, view, cut).spots(1).length).toBeGreaterThan(0);
  });
});

describe("odkazy pozic mimo cizí díly (layoutBalloons)", () => {
  /** díl 2 stojí v misce: zdola by odkaz vedl přes díl 1, shora je volno */
  const own = (q: Vec2) => (q[0] > 90 && q[0] < 110 && q[1] > 100 && q[1] < 130 ? 1 : q[0] > 60 && q[0] < 140 && q[1] >= 130 && q[1] < 160 ? 0 : -1);
  const view = (seen: boolean): BView => ({
    key: "front",
    rect: { x: 60, y: 100, w: 80, h: 60 },
    project: (p) => [p[0], p[2]],
    ...(seen ? { seen: { at: own, spots: (i: number) => (i ? [{ p: [100, 115] as Vec2, d: 10 }] : [{ p: [80, 145] as Vec2, d: 12 }, { p: [120, 145] as Vec2, d: 12 }]), area: () => 100 } } : {}),
  });
  const items = [
    { pos: 1, name: "miska", boxes: [[[60, 0, 130], [140, 1, 160]]] as [Vec3, Vec3][] },
    { pos: 2, name: "čep", boxes: [[[90, 0, 100], [110, 1, 130]]] as [Vec3, Vec3][] },
  ];
  const run = (seen: boolean) => layoutBalloons({ items, views: [view(seen)], obstacles: [], bounds: { x: 0, y: 0, w: 210, h: 260 }, R: 4 });
  it("odkaz pozice 2 nevede přes díl 1", () => {
    const b = run(true).placed.find((x) => x.pos === 2)!;
    for (let k = 0; k <= 100; k++) expect(own([b.x + ((b.a[0] - b.x) * k) / 100, b.y + ((b.a[1] - b.y) * k) / 100])).not.toBe(0);
  });
});

describe("příkazy", () => {
  it("připojit díly a kontrolní náhled ve třech jazycích", () => {
    for (const s of ["připojit díly", "attach parts", "anhängen teile"]) expect(parseDrawing(s.split(" "))).toEqual({ k: "attach" });
    for (const s of ["výkres náhled kontrolní", "drawing preview check", "zeichnung vorschau prüfung"]) expect(parseOutLine(s.split(" "))).toEqual({ kind: "checkPreview" });
    // 3D náhled na listu zůstává volbou listu
    expect(parseOutLine(["výkres", "náhled", "auto"])).toBeNull();
  });
});

describe("seznam náhledu", () => {
  it("dlouhý seznam přejde na další stranu a nic nevynechá", () => {
    const parts = Array.from({ length: 90 }, (_, i) => ({ name: `Díl ${i + 1}`, qty: 1, state: "missing" as const, inSub: false, pos: i + 1 }));
    const p = listPages("S", true, parts, ["bod"]);
    expect(p.length).toBeGreaterThan(1);
    const all = p.flatMap((x) => x.texts.map((t) => t.s));
    expect(parts.every((x) => all.includes(x.name))).toBe(true);
    expect(Math.max(...p.flatMap((x) => x.texts.map((t) => t.y)))).toBeLessThan(287);
  });
});

const ASM = `nový díl "Deska"
kvádr 80 60 15
díra 20 skrz v 40 30
materiál 1.0570
nový díl "Pouzdro"
válec 20 25
díra 12 skrz v 0 0
materiál 1.2842
nový díl "Kolík"
válec 12 50
materiál 1.7131
nová sestava "Spodek"
vložit "Deska" ukotvit
vložit "Pouzdro" v 40 30 0
nová sestava "Celek"
vložit "Spodek" ukotvit
vložit "Kolík" v 40 30 0
záložka "Pouzdro"
výkres auto
záložka "Celek"
výkres auto`.split("\n");

describe("list sestavy se skutečným jádrem", () => {
  let run: Awaited<ReturnType<typeof testKit>>;
  beforeAll(async () => void (run = await testKit()), 180_000);

  it("díl podsestavy má pozici, výkres auto připojí jeho list, náhled vyjmenuje zbylé; výrobní export je dál zakázaný", async () => {
    const x = await run([...ASM, "výkres stav", "výkres náhled kontrolní", "výkres export pdf"]);
    expect(x.txt).toContain("připojeny výkresy dílů: Pouzdro");
    expect(x.txt).toMatch(/Pozice: 3 .*nevešlo se 0 · křížení odkazů 0/);
    expect([...x.files.keys()]).toEqual(["Celek_JEN-PRO-KONTROLU.pdf"]);
    expect(x.txt).toMatch(/díly bez platného výkresu \(2\): .*Deska – výkres chybí/);
    expect(x.errors.map((e) => e.code)).toContain("drawing.asm-incomplete");
    // náhled není výstup pro výrobu: do záznamu exportů dokumentu se nepíše
    expect(JSON.stringify((x.doc as unknown as { exports?: unknown }).exports ?? [])).not.toContain("KONTROLU");
  }, 180_000);

  it("list dílu s jinou geometrií ani zastaralý list se nepřipojí", async () => {
    const x = await run([...ASM.slice(0, -4), "záložka \"Pouzdro\"", "výkres auto", "válec 24 3", "záložka \"Celek\"", "výkres připojit díly"]);
    expect(x.txt).not.toContain("připojeny výkresy dílů");
    expect(x.txt).toMatch(/nepřipojeno – (?:díl v záložce má jinou geometrii|výkres je starší)[^\n]*Pouzdro/);
    expect(x.doc!.drawings ?? []).toHaveLength(0); // příkaz list sestavy nezakládá
  }, 180_000);
});

describe("přehledový list sestavy (MG27-12)", () => {
  it("příkaz ve třech jazycích, výkres auto přehled", () => {
    for (const s of ["přehled ano", "overview yes", "übersicht ja", "přehled"]) expect(parseDrawing(s.split(" "))).toMatchObject({ k: "set", opts: { overview: true } });
    expect(parseDrawing(["přehled", "ne"])).toMatchObject({ opts: { overview: false } });
    expect(parseDrawing(["auto", "A3", "přehled"])).toEqual({ k: "auto", sheet: "A3", overview: true });
  });

  it("bez výkresů dílů: výrobní list se nevydá, přehledový ano, s větou v patičce a otevřeným bodem", async () => {
    const { runReal } = await import("../w26drobnosti/real-run");
    const { MemoryWorkspace } = await import("../engine/memory-workspace");
    const build = 'nový díl "Trám"\nkvádr 300 40 40\nnová sestava "Rám"\nvložit "Trám" ukotvit\nvložit "Trám" v 0 0 40\n';
    const a = await runReal(`${build}výkres auto\nvýkres export dxf`, {}, new MemoryWorkspace());
    expect(a.entries.filter((e) => e.level === "error").map((e) => e.code)).toEqual(["drawing.asm-incomplete"]);
    const ws = new MemoryWorkspace();
    const b = await runReal(`${build}výkres auto přehled\nvýkres export dxf`, {}, ws);
    expect(b.entries.filter((e) => e.level === "error")).toEqual([]);
    expect(b.entries.some((e) => e.code === "drawing.overview" && e.level === "warn")).toBe(true);
    expect(b.entries.some((e) => e.code === "drawing.output-working")).toBe(true); // zapsáno, jako pracovní
    // list dílu přehledový být nemůže
    const c = await runReal('nový díl "Trám"\nkvádr 300 40 40\nvýkres přehled', {}, new MemoryWorkspace());
    expect(c.entries.some((e) => e.level === "error")).toBe(true);
  }, 120_000);

  it("plochá sestava hranou k nárysu dostane bokorys místo půdorysu", async () => {
    const { planAssembly } = await import("./plan");
    const v = (x: number, y: number, z: number) => [{ key: "front", x0: 0, y0: -z, w: x, h: z }, { key: "top", x0: 0, y0: -y, w: x, h: y }];
    expect(planAssembly(v(60, 2300, 2600)).list[0]).toMatchObject({ views: ["front", "left"], sectionIn: "front" });
    expect(planAssembly(v(2300, 60, 2600)).list[0].views).toEqual(["front", "top"]);
    expect(planAssembly(v(1400, 780, 64)).list[0].views).toEqual(["front", "top"]);
  });
});
