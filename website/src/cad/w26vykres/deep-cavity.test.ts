/** LT28-19: dlouhé dutiny a příčné náboje (díly podvozku letadla) – podélný řez, pravdivá hloubka děr a kóty jen na viditelných hranách. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { DrawingAnnotation, DrawingDoc } from "../types";
import { testKit } from "./testkit";

// tvar dílů je zmrazený: podvozek v testdata se dál vyvíjí
const script = (n: string) => fs.readFileSync(path.join(__dirname, "__podvozek__", `${n}.txt`), "utf8").split("\n").filter((l) => l && !/^(#|export|výkres stav)/.test(l));

describe("výkres dlouhých dutin", async () => {
  const run = await testKit();
  const sheet = async (n: string) => {
    const x = await run(script(n));
    expect(x.errors).toEqual([]);
    const s = (x.doc as unknown as { drawings: DrawingDoc[] }).drawings[0];
    const anns = (s as unknown as { annotations: DrawingAnnotation[] }).annotations;
    return { s: s.options as unknown as { sectionIn?: string; section?: { plane?: string } | null }, anns, calls: anns.flatMap((a) => (a.type === "callout" ? a.lines : [])) };
  };
  it("vahadlo: podélný řez v horním pohledu, uzavřená dutina bez hloubky", async () => {
    const { s, calls } = await sheet("vahadlo");
    expect(s.sectionIn).toBe("top");
    expect(calls).toContain("Ø190");
    expect(calls.join(" ")).not.toMatch(/473/);
  }, 300_000);
  it("vnitřní válec: dno hluboké díry ukazuje podélný řez a popis nese hloubku", async () => {
    const { s, calls } = await sheet("valec-vnitrni");
    expect(s.section).toBeTruthy();
    expect(calls.some((t) => /Ø200 ↧1150$/.test(t))).toBe(true);
  }, 300_000);
  it("vnější válec: slepé vrty nejsou „skrz“ a tloušťka ok je v pohledu, kde jsou oka vidět", async () => {
    const { s, anns, calls } = await sheet("valec-vnejsi");
    expect(calls.join("|")).toMatch(/Ø260 ↧1380/);
    expect(calls.join("|")).toMatch(/Ø110 ↧339/);
    expect(s.sectionIn).toBeTruthy();
    const inSection = anns.filter((a) => a.type === "dim" && a.view === s.sectionIn && a.kind === "vertical" && Math.abs(Math.abs(a.a[1] - a.b[1]) - 30) < 0.01);
    // podélný řez vede oky pro válec zatahování (x 1930): jen na nich smí tloušťka být, oka za rovinou řezu v něm vidět nejsou
    expect(inSection.length).toBeGreaterThan(0);
    for (const a of inSection) expect("a" in a && (a.a as number[])[0]).toBe(1930);
  }, 300_000);
  it("konec dříku schovaný v oku se nekótuje a poloha čela oka nevede od okraje díry", async () => {
    const lens = async (n: string) => (await sheet(n)).anns.flatMap((a) => (a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") ? [Math.round(Math.abs(a.a[a.kind === "horizontal" ? 0 : 1] - a.b[a.kind === "horizontal" ? 0 : 1]) * 10) / 10] : []));
    const strut = await lens("vzpera-horni");
    expect(strut).toContain(600); // rozteč děr
    expect(strut).not.toContain(440); // dřík končí uvnitř hlavy
    const cyl = await lens("valec-vnejsi");
    for (const x of [55, 90]) expect(cyl).not.toContain(x);
    expect(cyl).toContain(1600);
  }, 300_000);
});
