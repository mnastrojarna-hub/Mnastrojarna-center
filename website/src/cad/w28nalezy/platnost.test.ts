/** MT28-17 a MT28-21: „platné“ až po přesné kontrole; zesílení ostře zalomené plochy se odmítne hned. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runReal } from "../w26drobnosti/real-run";

const sample = (n: string) => fs.readFileSync(path.join(__dirname, "vzorky", n), "utf8");
type Run = Awaited<ReturnType<typeof runReal>>;
const lines = (r: Run) => r.entries.map((e) => `L${e.line ?? "-"} ${e.level} ${e.code ?? ""} ${e.text}`);

describe("MT28-17: platnost tělesa", () => {
  it("sedlo s dutinou: ⚠ je u prvku, kde vada vznikla, a běh není OK", async () => {
    const r = await runReal(sample("sedlo.txt").replace(/\nkontrola přesně\s*$/, "\nstav"));
    const t = lines(r).join("\n");
    expect(t).toMatch(/warn feature\.warning prvek „Vysunutí 2“.*neplatnou geometrii.*přesná kontrola: vadných ploch 6 z 71/);
    expect(t).toMatch(/valid=0 vcheck=exact/);
    expect(t).not.toMatch(/těleso platné/);
  }, 200_000);

  it("přísný běh se zastaví už na vadném prvku", async () => {
    const r = await runReal(sample("sedlo.txt"), { strict: true });
    const bad = r.entries.find((e) => e.code === "feature.warning");
    expect(bad?.text).toContain("Vysunutí 2");
    expect(lines(r).join("\n")).not.toContain("Vysunutí 3");
  }, 200_000);

  it("zdravé těleso je platné přesně, velké jen zběžně", async () => {
    const ok = lines(await runReal('nový díl "D"\nkvádr 40 30 10\nválec 8 20 v 20 15 -5 odebrat')).join("\n");
    expect(ok).toContain("těleso platné");
    expect(ok).not.toContain("zběžně");
    const big = lines(await runReal('nový díl "D"\nkvádr 420 420 4\nválec 6 10 v 10 10 -3 odebrat\npole 20 rozteč 20 směr X 20 rozteč 20 směr Y')).join("\n");
    expect(big).toMatch(/zběžně platné|nekontrolov/);
  }, 200_000);
});

describe("MT28-21: zesílení plochy", () => {
  it("plochu z lomených profilů odmítne u zesílení a poradí", async () => {
    const r = await runReal(sample("kryt-ruky.txt"));
    const t = lines(r).join("\n");
    expect(t).toMatch(/error feature\.failed prvek „Zesílit plochu“.*ostrou hranu.*vnější a vnitřní těleso/);
  }, 100_000);

  const arc = (R: number, t: number, side: string) => runReal(`nový díl "D"\nskica XZ: oblouk ${-R} 0 0 ${R} ${R} 0\nprvek surf.extrude sketchId="Skica 1" distance=60\nprvek surf.thicken thickness=${t} side=${side} mode=new\nstav`);
  it("oblouk užší než tloušťka odmítne jen na vnitřní straně", async () => {
    const both = [lines(await arc(3, 4, "normal")).join("\n"), lines(await arc(3, 4, "reverse")).join("\n")];
    expect(both.filter((t) => /protnula sama sebe/.test(t)).length, both.join("\n\n")).toBe(1);
    expect(both.filter((t) => /těleso platné/.test(t)).length).toBe(1);
  }, 100_000);
  it("pozvolný oblouk zesílí na obě strany", async () => {
    for (const s of ["normal", "reverse"]) expect(lines(await arc(20, 4, s)).join("\n")).toMatch(/Zesílit plochu \(ext\).*těleso platné/);
  }, 100_000);
});
