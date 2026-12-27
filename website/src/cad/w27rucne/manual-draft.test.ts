/** MG27-13: ručně kreslený výkres modelu se zastaví, 2D práce bez modelu, s účelem a na načteném výkresu jde dál */
import { describe, expect, it } from "vitest";
import { applyDraftText } from "../draft/agent";
import { emptyDraftDoc } from "../draft/doc";
import { plotPages } from "../draft/layout/cmd-plot";
import { emptyDoc, type CadDoc } from "../types";
import { HAND_ALONE, HAND_WITH_MODEL, MANUAL_CODE, PURPOSE_CODE } from "./manual-draft";
import { nearModel } from "./near-model";

const box: CadDoc = { ...emptyDoc("Deska"), features: [{ id: "b", name: "K", type: "box", size: [30, 20, 10], position: [0, 0, 0], centered: false, mode: "new" }] } as never;
const asm: CadDoc = { ...emptyDoc("Celek"), kind: "assembly", components: [{ id: "c", name: "Deska", source: { kind: "part", doc: box } }] } as never;
const draw = (n: number) => Array.from({ length: n }, (_, i) => (i % 3 ? `čára ${i},0 ${i},50` : `obdélník ${i},0 ${i + 5},9`)).join("\n");
const entities = (d: CadDoc) => d.draft!.entities.length;
const run = (text: string, docs: CadDoc[] = [], more: Partial<Parameters<typeof applyDraftText>[2]> = {}, doc: CadDoc = emptyDraftDoc("List")) => applyDraftText(doc, text, { docs: () => [doc, ...docs], ...more });
const codes = (r: Awaited<ReturnType<typeof run>>) => Object.values(r.logCode ?? {});

describe("ruční kreslení modelu", () => {
  it("model v relaci: STOP po mezi, jednou, s přesným příkazem; výstup se odmítne", async () => {
    const r = await run(`${draw(30)}\nexport dxf`, [box]);
    expect(entities(r.doc)).toBe(HAND_WITH_MODEL);
    expect(codes(r)).toEqual([MANUAL_CODE, MANUAL_CODE]);
    const stop = r.log.find((l) => l.startsWith("✗"))!;
    expect(stop).toContain("„Deska“");
    expect(stop).toContain('záložka "Deska" · výkres auto · výkres export pdf');
    expect(r.results.some((x) => x.data?.file)).toBe(false);
  });

  it("sestava dostane přehledový list, model v souboru příkaz otevřít", async () => {
    expect((await run(draw(12), [box, asm])).log.join("\n")).toContain('záložka "Celek" · výkres auto přehled · výkres export pdf');
    const r = await run(draw(12), [], { nearModel: async () => ({ name: "Celek", assembly: true, file: "celek.mncad" }) });
    expect(r.log.join("\n")).toContain('otevřít "celek.mncad" · výkres auto přehled');
  });

  it("bez modelu platí vyšší mez a zakázka nebo předloha ji ruší", async () => {
    expect(entities((await run(draw(HAND_ALONE + 5))).doc)).toBe(HAND_ALONE);
    const job = { ...emptyDraftDoc("List"), job: { id: "Z", kind: "drawing", journal: [] } } as never as CadDoc;
    expect(entities((await run(draw(HAND_ALONE + 5), [], {}, job)).doc)).toBe(HAND_ALONE + 5);
    expect(codes(await run(draw(HAND_ALONE - 1)))).toEqual([]);
  });

  it("účel listu: kreslení i výstup jdou, výjimka je v protokolu i na papíře", async () => {
    const r = await run(`účel schéma "zapojení čidel, není v modelu"\n${draw(30)}\nexport dxf`, [box]);
    expect(entities(r.doc)).toBe(30);
    expect(codes(r)).toEqual([PURPOSE_CODE, PURPOSE_CODE]);
    expect(r.results.at(-1)!.data?.file).toBeTruthy();
    const text = plotPages(r.doc.draft!, { target: { kind: "model" }, format: "pdf" } as never)[0].items.flatMap((i) => (i.k === "text" ? [i.s] : []));
    expect(text).toContain("ručně kreslený 2D list bez vazby na model – schéma: zapojení čidel, není v modelu");
    for (const l of ['purpose sketch "layout idea only"', 'zweck skizze "nur eine Idee"']) expect((await run(l)).doc.draft!.ext?.purpose?.kind).toBe("sketch");
    expect((await run("účel schéma")).log[0]).toMatch(/^✗ účel:/);
  });

  it("úprava načteného výkresu a texty se nepočítají", async () => {
    const d = (await run(draw(9))).doc;
    const loaded: CadDoc = { ...d, draftHand: undefined, draft: { ...d.draft!, ext: { source: { format: "dxf" } } } };
    expect(entities((await run(draw(30), [box], {}, loaded)).doc)).toBe(39);
    expect(codes(await run(Array.from({ length: 4 }, (_, i) => `text ${i},0 5 0 "P${i}"`).join("\n") + `\n${draw(10)}`, [box]))).toEqual([]);
  });

  it("model ve složce: sestava má přednost, 2D výkres modelem není", async () => {
    const enc = (d: unknown) => new TextEncoder().encode(JSON.stringify(d));
    const src = (files: Record<string, Uint8Array>) => ({ list: () => Object.keys(files), read: async (n: string) => ({ name: n, data: files[n] }) });
    const none = src({});
    expect(await nearModel({ inputs: src({ "a.mncad": enc(emptyDraftDoc("V")), "b.txt": enc(1) }), outModels: none })).toBeNull();
    expect(await nearModel({ inputs: src({ "d.mncad": enc(box), "s.mncad": enc(asm) }) })).toEqual({ name: "Celek", assembly: true, file: "s.mncad" });
    expect(await nearModel({ inputs: none, outModels: src({ "x.step": enc(1) }) })).toEqual({ name: "x", file: "x.step" });
  });
});
