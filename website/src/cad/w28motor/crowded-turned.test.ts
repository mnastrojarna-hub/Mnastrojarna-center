import { describe, expect, it } from "vitest";
import { realKernel, runReal } from "@/cad/w26drobnosti/real-run";
import { dropOrdinateDupes, ordinateRows } from "./ordinate-rows";
import type { DrawingAnnotation } from "../types";
import type { PlacedView } from "../drawing";

const dim = (x: Record<string, unknown>) => ({ type: "dim", view: "front", kind: "horizontal", ...x }) as unknown as DrawingAnnotation;
const view = { key: "front", label: "", px: 100, py: 100, s: 1, x0: 0, y0: -50, w: 400, h: 100, ents: [] } as unknown as PlacedView;
const rows = (n: number, x: Record<string, unknown> = {}) => Array.from({ length: n }, (_, i) => dim({ id: `d${i}`, auto: `len:${i}`, a: [0, 50], b: [10 * (i + 1), 40], offset: 20 + 7 * i, ...x }));

describe("MO28-29: dlouhý rotační díl s desítkami délek", () => {
  it("řady od čela se změní na jednu souřadnicovou řadu od společné nuly, celkový rozměr zůstane", () => {
    const whole = dim({ id: "w", auto: "len:w", a: [0, 50], b: [400, 50], offset: 300 });
    const r = ordinateRows({ views: [view] }, [...rows(35), whole])!;
    const ord = r.anns.filter((a) => (a as { ord?: boolean }).ord) as unknown as { a: number[]; b: number[] }[];
    expect(ord.map((o) => o.b[0]).sort((a, b) => a - b)).toEqual([0, ...Array.from({ length: 35 }, (_, i) => 10 * (i + 1))]);
    expect(new Set(ord.map((o) => o.a[0]))).toEqual(new Set([0]));
    expect(r.anns.filter((a) => !(a as { ord?: boolean }).ord).map((a) => a.id)).toEqual(["w"]);
    expect(r.off).toHaveLength(35);
  });
  it("málo kót, ručně umístěné kóty a kóty s tolerancí se nemění", () => {
    expect(ordinateRows({ views: [view] }, rows(12))).toBeNull();
    expect(ordinateRows({ views: [view] }, rows(35, { placed: "user" }))).toBeNull();
    const tol = dim({ id: "t", auto: "len:t", a: [0, 50], b: [355, 50], offset: 9, tolerance: { plus: "0,1", minus: "-0,1" } });
    expect(ordinateRows({ views: [view] }, [...rows(35), tol])!.anns.some((a) => a.id === "t")).toBe(true);
  });
  it("přegenerovaná kóta, kterou řada už nese, se nezdvojí", () => {
    const r = ordinateRows({ views: [view] }, rows(35))!;
    const other = dim({ id: "o", auto: "len:o", a: [20, 50], b: [50, 50], offset: 9 });
    expect(dropOrdinateDupes([...rows(3), other], r.anns).map((a) => a.id)).toEqual(["o"]);
  });
});

describe("MO28-33: skříň s děrami v zadní stěně", () => {
  it("automatický výkres přidá pohled zezadu a okótuje je", async () => {
    await realKernel();
    const r = JSON.stringify(await runReal(`nový díl "Skříň"\nmateriál S235\nkvádr 270 640 140 v 0 -320 0\nkvádr 254 624 124 v 8 -312 8 odebrat\nválec 50 40 v 65 0 120 osa Z odebrat\n${[-224, -112, 0, 112, 224].map((y) => `válec 32 40 v 245 ${y} 70 osa X odebrat`).join("\n")}\nvýkres auto\nvýkres stav\n`));
    expect(r).toContain("5× Ø32");
    expect(r).not.toContain("dims-incomplete");
  }, 180_000);
});

describe("MO28-37/38: díly ložisek a gondoly", () => {
  it("kulička má jednu kótu SØ v jednom pohledu", async () => {
    await realKernel();
    const r = JSON.stringify(await runReal(`nový díl "Kulička"\nmateriál C45\nkoule 34 v 100 0 50\nvýkres auto\nvýkres stav\n`));
    expect(r).toContain("přední: SØ34");
    expect(r).not.toContain("dims-incomplete");
    expect(r).not.toContain("levý:");
  }, 120_000);
  it("válec s okny je pořád celý válec – Ø bez zbytečného R a šířka okna souměrně k ose", async () => {
    await realKernel();
    const r = JSON.stringify(await runReal(`nový díl "Klec"\nmateriál CuZn39Pb3\nskica XZ: čára 0 40 0 43 30 43 30 40 uzavřít\nrotovat osa X\nkvádr 20 12 10 v 5 -6 36 odebrat\npole kruhové 10 osa X\nvýkres auto\nvýkres stav\n`));
    expect(r).not.toContain("dims-incomplete");
    expect(r).toContain("Ø86");
    expect(r).not.toMatch(/R43/);
  }, 120_000);
  it("díl s vnějškem jen z kuželů se řeže rovinou osy", async () => {
    await realKernel();
    const r = JSON.stringify(await runReal(`nový díl "Tryska"\nmateriál C45\nskica XZ: čára 0 80 60 100 120 70 120 65 60 95 0 75 uzavřít\nrotovat osa X\nválec 5 20 v -5 0 77.5 osa X odebrat\npole kruhové 12 osa X\nvýkres auto\nvýkres stav\n`));
    expect(r).not.toContain("dims-incomplete");
    expect(r).toContain("řez XZ odsazení 0 ");
  }, 120_000);
});
