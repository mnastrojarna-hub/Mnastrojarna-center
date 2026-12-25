/**
 * Vlna 26, AU26-06: panel Zakázka a předání posílá skutečné textové příkazy. (1) každý příkaz panelu přečte parser agenta,
 * (2) celý postup zakázky proběhne enginem a panel z protokolu JSON přečte stav, chyby, kóty i předávací zprávu,
 * (3) díry na kružnici jsou jeden prvek se správnými polohami. Syntetická geometrie.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { activeSheet } from "../drawing-agent";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { toJson } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { setHostAssets } from "../host-assets";
import { jobOf } from "../job";
import { makeKernelClient } from "../kernel-client";
import { boltAngles, boltCircleCmd, CMD, dimRowsOf, parseAngles, quote, readResult, strictText, type BoltCircle } from "./panel-cmd";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const BC: BoltCircle = { d: 9, pitch: 60, count: 6, start: 11.25, depth: "through", axis: "Z" };

describe("příkazy panelu", () => {
  const all: string[] = [
    ...(["model", "drawing", "assembly", "redraw"] as const).map((k) => CMD.start(k, "Zkouška A")),
    CMD.start("model", ""), CMD.status(), CMD.end(), CMD.journal(), CMD.journal("denik.txt"), CMD.origin(), CMD.origin("a.step", "denik.txt"),
    CMD.brief('deska 80 × 50\ndíra "H7"'), CMD.amend("díra Ø9 místo Ø8"),
    CMD.deliver({ pdf: true, step: true, link: true, note: "hotovo" }), CMD.deliver({}), CMD.block("chybí výkres protikusu"), CMD.unblock(),
    CMD.dimSources(), ...(["user", "derived", "estimate", "customer", "customer-tol", "customer-pos", "change", "clear"] as const).map((a) => CMD.dimSource("a4", a, a === "change" ? "50→45, přání, Novák" : "majitel 1. 1.")),
    CMD.sheet(2), CMD.verifyOutput("pdf", "active"), CMD.verifyOutput("dxf", "all"), CMD.verifyOutput("", "doc", "vykres.pdf"),
    CMD.verifyLink(), CMD.verifyLink("https://example.test/cad?s=abc", "tajne"), CMD.exact(false), CMD.exact(true), CMD.assembly(),
    CMD.redraw("predloha.dxf"), CMD.modelFrom("predloha.pdf"), ...(["holes", "cylinders", "datums", "body"] as const).map(CMD.measure),
    boltCircleCmd(BC), boltCircleCmd({ ...BC, thread: "M8", depth: 20, axis: "X" }), boltCircleCmd({ ...BC, head: { kind: "cb", d: 15, depth: 8.5 } }), boltCircleCmd({ ...BC, angles: [0, 45, 180], head: { kind: "cs", d: 18 } }),
  ];
  it("každý příkaz přečte skutečný parser bez chyby (i v přísném režimu)", () => {
    for (const c of all) {
      expect(c.includes("\n"), c).toBe(false);
      expect(parseAgentText(c).errors, c).toEqual([]);
      expect(parseAgentText(strictText(c, true, "hole., drawing.overlap")).errors, c).toEqual([]);
    }
    expect(strictText("x", false)).toBe("x");
  });
  it("zadávací pole: uvozovky, víceřádkový text, úhly", () => {
    expect(quote("a\nb")).toBe('"a b"');
    expect(quote('díra "H7"')).toBe('„díra "H7"“');
    expect(parseAngles("0; 45,5; 180°")).toEqual([0, 45.5, 180]);
    expect(parseAngles("0 90 a*2", { a: 90 })).toEqual([0, 90, 180]);
    expect(parseAngles("0; 360/8")).toEqual([0, 45]);
    expect(parseAngles("")).toEqual([]);
    expect(parseAngles("0; x")).toBeNull();
    expect(boltAngles(BC)).toEqual([11.25, 71.25, 131.25, 191.25, 251.25, 311.25]);
  });
  it("odpověď, která není JSON, se ukáže celá jako chyba", () => {
    expect(readResult("Běh se nespustil: něco", "x")).toMatchObject({ ok: false, lines: [{ level: "error", text: "Běh se nespustil: něco" }] });
  });
});

describe("postup zakázky enginem", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  beforeEach(() => activeSheet.set(null, false));
  afterEach(() => clearDrawingMemo());
  const session = () => {
    const ws = new MemoryWorkspace();
    const go = async (cmd: string) => readResult(toJson(await runScript(ws, cmd, { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() })), "panelu Předání");
    return { ws, go };
  };

  it("začít → zadání → doplnit → model → předat → blokovat → odblokovat → konec", async () => {
    const { ws, go } = session();
    await go('nový díl "Panel"');
    const st = await go(CMD.start("model", "Panel"));
    expect(st.ok).toBe(true);
    // pravidla pro AI agenta a strojový počet řádků člověk v panelu nevidí
    expect(st.lines.map((x) => x.text).join("\n")).not.toMatch(/Pravidla \(závazná|^lines=/m);
    expect(jobOf(ws.present())?.title).toBe("Panel");
    expect((await go(CMD.brief("Deska 80 × 50 × 10 z oceli S235."))).ok).toBe(true);
    expect((await go(CMD.amend("Díra Ø8 skrz uprostřed."))).ok).toBe(true);
    await go("kvádr 80 50 10\ndíra 8 skrz v 0 0\nmateriál S235");
    const h = await go(CMD.deliver({}));
    expect(h.handover, JSON.stringify(h.lines.slice(0, 4))).toBeTruthy();
    expect(h.message!.length).toBeGreaterThan(80);
    const b = await go(CMD.block("chybí tolerance díry"));
    expect(jobOf(ws.present())?.blocked?.reason).toContain("chybí tolerance díry");
    expect(b.message).toContain("chybí tolerance díry");
    await go(CMD.unblock());
    expect(jobOf(ws.present())?.blocked).toBeUndefined();
    await go(CMD.end());
    expect(jobOf(ws.present())?.ended).toBeTruthy();
  }, 300_000);

  it("zdroje kót: řádky s id, zápis zdroje otevřený bod změní; měření vypíše díry; chyba je první", async () => {
    const { ws, go } = session();
    await go('nový díl "Koty"\nkvádr 60 40 20\ndíra 8 skrz v 10 5\nmateriál 1.2311\nvýkres A4 měřítko 1:1 pohledy přední,horní\nvýkres dokótovat');
    const list = async () => dimRowsOf((await go(CMD.dimSources())).lines.map((x) => x.more ?? "").join("\n"), false);
    const rows = await list();
    expect(rows.length).toBeGreaterThan(2);
    const a = rows[0].ann;
    expect((await go(CMD.dimSource(a, "customer"))).ok).toBe(true);
    expect((await list()).find((x) => x.ann === a)).toMatchObject({ open: true });
    const holes = await go(CMD.measure("holes"));
    expect(holes.lines.every((x) => !/^lines=/.test(x.text) && x.text.trim())).toBe(true);
    expect(holes.lines.map((x) => `${x.text}\n${x.more ?? ""}`).join("\n")).toMatch(/Ø ?8/);
    const bad = await go("díra 8 skrz polárně Ø0 úhel 0");
    expect(bad.ok).toBe(false);
    expect(bad.lines[0].level).toBe("error");
    expect(ws.present().features.length).toBe(2);
  }, 300_000);

  it("díry na kružnici: jeden prvek, polohy na zadané kružnici, objem odpovídá", async () => {
    const { ws, go } = session();
    await go('nový díl "Priruba"\nválec 90 10');
    expect((await go(boltCircleCmd(BC))).ok).toBe(true);
    const f = ws.present().features;
    expect(f.length).toBe(2);
    const m = await go("měřit díry");
    const txt = m.lines.map((x) => `${x.text}\n${x.more ?? ""}`).join("\n");
    expect(txt).toMatch(/Ø ?9/);
    const body = (await go("měřit těleso")).lines.map((x) => `${x.text}\n${x.more ?? ""}`).join("\n");
    const v = (Math.PI / 4) * 10 * (90 ** 2 - 6 * 9 ** 2);
    const nums = [...body.replace(/[\s\u00a0\u202f](?=\d{3}\b)/g, "").matchAll(/\d+(?:[.,]\d+)?/g)].map((x) => Number(x[0].replace(",", ".")));
    expect(nums.some((x) => Math.abs(x - v) < 2 || Math.abs(x - v / 1000) < 0.01), body).toBe(true);
  }, 300_000);
});
