/**
 * Vlna 25 kolo 6 (stopa replay): třídy přehrání deníku (replay-class.ts) – bez jádra.
 *  - každý řádek AGENT_COMMANDS má parsovatelnou ukázku a každá parsovatelná ukázka návodu má třídu (nový příkaz bez ukázky
 *    nebo s neznámým druhem operace test shodí; korpus replay-corpus-*.test.ts ji pak skutečně přehraje ve dvou procesech);
 *  - příkazy závislé na stavu mimo dokument (QR posledního odkazu, dnešní datum) jsou `external` a deník nese vyřešený tvar;
 *  - replayScript použije `rec` a `external` řádek bez něj nevykoná.
 */
import { describe, expect, it } from "vitest";
import "../ext/index"; // rozšíření (plech, svar, soukolí …) registrují své příkazy
import { parseAgentText } from "../agent";
import { journalReplayable, replayScript } from "../provenance";
import type { JobLogEntry } from "../job";
import { guideExamples, parses, rowExamples } from "./command-examples";
import { lineReplayClass, type ReplayClass } from "./replay-class";
import { resolveDrawingLine } from "./resolve-drawing";
import type { CadDoc } from "../types";

const cls = (t: string): ReplayClass => lineReplayClass(parseAgentText(t).ops);

describe("třída přehrání pro každý příkaz", () => {
  it("každý řádek AGENT_COMMANDS má parsovatelnou ukázku v návodu a jeho ukázka má třídu", () => {
    const rows = rowExamples();
    expect(rows.length).toBeGreaterThan(150);
    expect(rows.filter((r) => !r.example).map((r) => r.row)).toEqual([]);
    for (const r of rows) expect(["model", "output", "external", "import"]).toContain(cls(r.example!));
  });
  it("každá parsovatelná ukázka návodu se zařadí (žádný druh operace bez třídy)", () => {
    const ex = guideExamples().filter((e) => !e.includes("\n") && parses(e));
    expect(ex.length).toBeGreaterThan(1000);
    const bad = ex.filter((e) => !["model", "output", "external", "import"].includes(cls(e)));
    expect(bad).toEqual([]);
    // integrace kola 11: >1000 ukázek trvá samostatně ~4,5 s – výchozích 5 s pod zátěží celé sady nestačí (časový rozpočet, ne aserce)
  }, 60_000);
  it("výstupy a pozorování se nepřehrávají, model ano, import se vyjmenuje", () => {
    expect(cls("sdílet výkres")).toBe("output");
    expect(cls("odkaz ověřit")).toBe("output");
    expect(cls("odkaz qr")).toBe("output");
    expect(cls("export step")).toBe("output");
    expect(cls("předat step")).toBe("output");
    expect(cls('předat blokováno "chybí podklad"')).toBe("output");
    expect(cls("předat odblokovat")).toBe("output");
    expect(cls("zakázka stav")).toBe("output");
    expect(cls("kvádr 10 10 10")).toBe("model");
    expect(cls("přepočítat vše")).toBe("model");
    expect(cls('výkres revize B "díra" datum "1. 2. 2026"')).toBe("model");
    expect(cls('výkres qr odkaz "https://mnastrojarna.cz/s#Ab3kZ9xQ2m"')).toBe("model");
    expect(cls("výkres qr smazat")).toBe("model");
    expect(cls('otevřít "díl.step"')).toBe("import");
  });
  it("stav mimo dokument = external: QR bez adresy, revize a vydání bez data", () => {
    expect(cls("výkres qr")).toBe("external");
    expect(cls("výkres qr vpravo dole")).toBe("external");
    expect(cls('výkres revize B "díra"')).toBe("external");
    expect(cls("výkres vydat")).toBe("external");
    expect(cls("drawing qr")).toBe("external");
  });
});

describe("vyřešený tvar řádku (resolve-drawing.ts) a přehrání", () => {
  const doc = {
    name: "D",
    features: [],
    drawings: [{ id: "s1", name: "List 1", options: {}, annotations: [], meta: { qr: { url: "https://mnastrojarna.cz/s#Ab3kZ9xQ2m", kind: "doc" }, revisions: [{ rev: "B", date: "12. 12. 2026", note: "díra", author: "" }] }, issued: { rev: "B", modelRev: "r·1", at: "x" } }],
  } as unknown as CadDoc;
  const op = (t: string) => {
    const o = parseAgentText(t).ops[0] as Extract<ReturnType<typeof parseAgentText>["ops"][number], { k: "drawingCmd" }>;
    return o.cmd;
  };
  it("QR bez adresy → s adresou listu; poloha zůstane; tvar je model a parsuje se zpět na totéž", () => {
    const r = resolveDrawingLine(op("výkres qr vpravo dole"), "výkres qr vpravo dole", doc, 0)!;
    expect(r).toBe('výkres qr vpravo dole odkaz "https://mnastrojarna.cz/s#Ab3kZ9xQ2m"');
    expect(cls(r)).toBe("model");
    expect(op(r)).toMatchObject({ k: "qr", url: "https://mnastrojarna.cz/s#Ab3kZ9xQ2m", pos: "bottom-right" });
  });
  it("revize a vydání bez data → s datem z listu", () => {
    expect(resolveDrawingLine(op('výkres revize B "díra"'), 'výkres revize B "díra"', doc, 0)).toBe('výkres revize B "díra" datum "12. 12. 2026"');
    expect(op('výkres revize B "díra" datum "12. 12. 2026"')).toMatchObject({ k: "rev", date: "12. 12. 2026" });
    expect(resolveDrawingLine(op("výkres vydat"), "výkres vydat", doc, 0)).toBe('výkres vydat datum "12. 12. 2026"');
    expect(cls('výkres vydat datum "12. 12. 2026"')).toBe("model");
  });
  it("řádek s více příkazy ani příkaz s adresou se nepřepisuje", () => {
    expect(resolveDrawingLine(op("výkres qr"), "výkres qr; výkres vydat", doc, 0)).toBeNull();
    expect(resolveDrawingLine(op('výkres qr odkaz "https://a.cz/s#Ab3kZ9xQ2m"'), 'výkres qr odkaz "https://a.cz/s#Ab3kZ9xQ2m"', doc, 0)).toBeNull();
  });
  it("replayScript: rec místo původního řádku; external bez rec se vynechá (nikdy proti stavu procesu)", () => {
    const j = (cmd: string, rec?: string): JobLogEntry => ({ line: 1, at: "x", cmd, result: "ok", ...(rec ? { rec } : {}) });
    const s = replayScript([j("kvádr 10 10 10"), j("výkres z modelu"), j("výkres qr", 'výkres qr odkaz "https://a.cz/s#Ab3kZ9xQ2m"'), j('výkres revize B "x"'), j("předat step")]);
    const text = JSON.stringify(s);
    expect(text).toContain('výkres qr odkaz \\"https://a.cz/s#Ab3kZ9xQ2m\\"');
    expect(text).not.toMatch(/výkres revize B/);
    expect(text).not.toMatch(/předat step/);
  });

  it("řádek s ✗ feature.failed (prvek zapsán, nepostavil se) se přehrává – další proces má strom stejně dlouhý; op.failed a STOP ne", () => {
    const j: JobLogEntry[] = [
      { line: 1, at: "t1", cmd: "kvádr 80 50 10", result: "ok" },
      { line: 2, at: "t1", cmd: "plech křížový zlom úhel 1,5", result: "error", codes: ["feature.failed"] },
      { line: 3, at: "t1", cmd: "díra 8 skrz v 20 20", result: "error", codes: ["op.failed"] },
      { line: 4, at: "t1", cmd: "díra 9 skrz v 30 20", result: "stop", codes: ["feature.failed"] },
    ];
    expect(replayScript(j).runs.flatMap((r) => r.lines)).toEqual(["kvádr 80 50 10", "plech křížový zlom úhel 1,5"]);
    expect(journalReplayable(j[1])).toBe(true);
    expect(journalReplayable({ result: "error", codes: ["feature.failed", "op.failed"] })).toBe(false);
  });
});
