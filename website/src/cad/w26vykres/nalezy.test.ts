/** Vlna 26, stopa vykres: jednotlivé body plánu a nálezy agentů na syntetických dílech (engine + skutečné jádro). */
import { describe, expect, it } from "vitest";
import { docToScript } from "../doc-script";
import { sheetOptions } from "../drawing-agent";
import { lineWidthOf, readPdfPages } from "../drawing-readback";
import { testKit } from "./testkit";

const BUSH = ['nový díl "Pouzdro"', "válec 40 50", "válec 50 8", "díra 28 skrz v 0 0", 'funkční "Díra 1" H7', "materiál 1.2842"];
const GROOVE = ['nový díl "Hřídel"', "skica XZ: čára 0 0 0 10 30 10 30 8.5 31.1 8.5 31.1 12 90 12 90 0 0 0", "rotovat 360 osa X", "materiál 1.0503"];

describe("vlna 26 – výkres: body a nálezy", async () => {
  const run = await testKit();
  type Out = Awaited<ReturnType<typeof run>>;
  const total = (x: Out) => Number(/(\d+)\/100/.exec(x.r.entries.filter((q) => q.code === "drawing.score").pop()!.text)![1]);
  const pageOf = async (x: Out) => (await readPdfPages([...x.files].filter(([n]) => n.endsWith(".pdf")).pop()![1].data))[0];
  const anns = (x: Out) => x.doc.drawings![0].annotations;

  it("V26-02: zápich 1,1 mm na hlavním pohledu není nahuštěný – DETAIL s vlastními kótami a kružnicí s písmenem", async () => {
    const x = await run([...GROOVE, "výkres auto", "výkres export pdf"]);
    expect(x.errors.map((e) => e.text)).toEqual([]);
    const p = await pageOf(x);
    const T = p.texts.map((t) => t.s.trim());
    expect(T.some((t) => /^DETAIL A \((5|10):1\)$/.test(t)), T.join("|")).toBe(true);
    expect(T.filter((t) => t === "A").length).toBeGreaterThan(0);
    expect(T).toContain("1,1");
    const o = sheetOptions(x.doc.drawings![0]);
    expect(o.sheet).toBe("A4");
    expect(o.details).toHaveLength(1);
    // kóta zápichu leží v detailu (na papíře 1,1 mm × měřítko detailu), v hlavním pohledu žádná kóta 1,1 není
    const w11 = anns(x).filter((a) => a.type === "dim" && a.kind === "horizontal" && Math.abs(Math.abs(a.a[0] - a.b[0]) - 1.1) < 1e-6);
    expect(w11).toEqual([]);
  }, 240_000);

  it("V26-09: skóre rozlišuje – ručně pokažený list (velký formát, nenormalizované měřítko, bez kót) dostane pod 90", async () => {
    const good = await run([...GROOVE, "výkres auto"]);
    const bad = await run([...GROOVE, "výkres A1 měřítko 1:1 pohledy přední,horní,levý", "kótovat ne", "výkres hodnocení"]);
    expect(total(good)).toBeGreaterThanOrEqual(95);
    expect(total(bad)).toBeLessThan(90);
    // každá ztráta nese příkaz opravy (V26-10)
    expect(bad.txt).toMatch(/−\d+ formát: .* → výkres auto/);
  }, 240_000);

  it("V26-05 / V26-06: drsnost lícované díry je návrh K POTVRZENÍ, prázdné razítko „?“; po potvrzení a doplnění nic otevřeného", async () => {
    const x = await run([...BUSH, "výkres auto", "výkres stav", "výkres export pdf"]);
    expect(anns(x).filter((a) => a.type === "roughness").map((a) => (a as { ra: string }).ra)).toEqual(["Ra 1,6?"]);
    expect(x.r.entries.some((e) => e.code === "drawing.output-confirm")).toBe(true);
    expect(x.r.entries.some((e) => e.code === "drawing.output-ready")).toBe(false);
    const T = (await pageOf(x)).texts.map((t) => t.s.trim());
    expect(T.filter((t) => t === "?").length).toBeGreaterThanOrEqual(2);
    expect(T.some((t) => /Ra 3,2/.test(t))).toBe(true);
    const y = await run([...BUSH, "výkres auto", "výkres drsnost potvrdit", 'výkres razítko číslo="T-1" kreslil="Test"', "výkres stav", "výkres export pdf"]);
    expect(y.errors.map((q) => q.text)).toEqual([]);
    expect(anns(y).filter((a) => a.type === "roughness").map((a) => (a as { ra: string }).ra)).toEqual(["Ra 1,6"]);
    expect(y.r.entries.some((e) => e.code === "drawing.output-ready"), y.txt).toBe(true);
  }, 240_000);

  it("list z `výkres auto` se přenese skriptem (řez místo pohledu, náhled, otočení, detail)", async () => {
    for (const model of [BUSH.filter((l) => !l.startsWith("funkční")) /* tolerance vygenerované kóty skript nepřenáší (známé omezení, hlásí ho poznámkou) */, GROOVE]) {
      const x = await run([...model, "výkres auto"]);
      const s = docToScript(x.doc);
      const text = typeof s === "string" ? s : (s as { text: string }).text;
      const y = await run([text]);
      expect(y.errors.map((q) => q.text)).toEqual([]);
      const pick = (o: ReturnType<typeof sheetOptions>) => ({ sheet: o.sheet, scale: o.scale, orientation: o.orientation, sectionIn: o.sectionIn, rotation: o.rotation, isoAt: o.isoAt, isoNote: o.isoNote, views: o.views, details: o.details?.map((d) => [d.view, d.scale, Math.round(d.cx * 10), Math.round(d.cy * 10)]) });
      expect(pick(sheetOptions(y.doc.drawings![0]))).toEqual(pick(sheetOptions(x.doc.drawings![0])));
    }
  }, 240_000);

  it("V26-08: v PDF jsou tlusté čáry 0,5 a tenké pod polovinou (ISO 128), čteno ze souboru", async () => {
    const x = await run([...BUSH, "výkres auto", "výkres export pdf"]);
    const w = (await pageOf(x)).lines.map((l) => lineWidthOf(l) ?? 0);
    expect(w.filter((q) => Math.abs(q - 0.5) < 0.01).length).toBeGreaterThan(4);
    expect(w.filter((q) => Math.abs(q - 0.18) < 0.01).length).toBeGreaterThan(4);
  }, 240_000);

  it("N22-06: číselná tolerance na průměru s důvodem = doložená výjimka (ℹ), bez důvodu ⚠; m6 stejně; prázdný důvod se odmítne", async () => {
    const PIN = ['nový díl "Střižník"', "válec 16 5", "válec 5.4 60", "materiál 1.2379", "výkres auto"];
    const fit = (x: Out) => x.r.entries.filter((e) => e.code === "drawing.fit-nonstandard").pop();
    const no = await run([...PIN, "výkres tolerance Ø5,4 ±0,005", "výkres stav"]);
    expect(fit(no)?.level).toBe("warn");
    const yes = await run([...PIN, 'výkres tolerance Ø5,4 ±0,005 důvod "průstřih 0,05 na stranu"', "výkres stav"]);
    expect(yes.r.entries.filter((e) => e.code === "drawing.fit-nonstandard" && e.level === "warn")).toEqual([]);
    expect(yes.txt).toMatch(/doložená výjimka z R10 – průstřih 0,05 na stranu/);
    const m6 = await run([...PIN, 'výkres tolerance Ø16 m6 důvod "uložení v kotevní desce"', "výkres stav"]);
    expect(m6.r.entries.filter((e) => e.code === "drawing.fit-nonstandard" && e.level === "warn")).toEqual([]);
    const empty = await run([...PIN, 'výkres tolerance Ø5,4 ±0,005 důvod ""']);
    expect(empty.errors.some((e) => /důvod výjimky tolerance je prázdný/.test(e.text))).toBe(true);
  }, 240_000);

  it("N22-05: kontrola tolerancí vypíše počty tolerovaných, funkčních, převzatých a zkontrolovaných kót", async () => {
    const x = await run([...BUSH, "výkres auto", "výkres kontrola tolerancí"]);
    expect(x.txt).toMatch(/počty: tolerované kóty na listu 1 · funkční rozměry 0 · převzaté z předlohy 0 · skutečně zkontrolované kóty 0/);
    expect(x.txt).not.toMatch(/✓ kontrola tolerancí/);
  }, 240_000);

  it("N22-07: souosé dutiny v řezu – 0 falešných duplicit a výstup bez chyby", async () => {
    const x = await run(['nový díl "Pouzdro stupňovité"', "válec 60 60", "díra 30 hloubka 30 v 0 0", "díra 20 skrz v 0 0", "materiál 1.2842", "výkres auto", "výkres stav", "výkres export pdf"]);
    expect(x.errors.map((e) => e.text)).toEqual([]);
    expect(x.txt).toMatch(/Duplicity: žádné/);
    expect(x.r.entries.filter((e) => e.code === "drawing.dim-duplicate")).toEqual([]);
    expect(total(x)).toBeGreaterThanOrEqual(95);
  }, 240_000);
});
