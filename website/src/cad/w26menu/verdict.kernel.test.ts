/** Vlna 26, stopa menu – AU26-03: list se zamítnutou změnou není „HOTOVO pro výrobu“ (syntetický kvádr). */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { writeDocFormat, type OutNote } from "../engine/files";
import { activeSheet } from "../drawing-agent";
import { docOpenPoints } from "../drawing-openpoints";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const READY = /HOTOVO pro výrobu/;

describe("AU26-03 – jeden pravdivý verdikt listu", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  beforeEach(() => activeSheet.set(null, false));
  afterEach(() => clearDrawingMemo());
  const run = async (lines: string[], ws = new MemoryWorkspace()) => {
    const host = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
    const r = await runScript(ws, lines.join("\n"), host);
    return { r, ws, txt: formatConsole(r), codes: r.entries.map((e) => e.code) };
  };
  const BASE = ['nový díl "Kvadr V"', "kvádr 60 40 20", "materiál 1.2311", "výkres A4 měřítko 1:1 pohledy přední,horní,levý", "výkres dokótovat"];
  const BAD = 'výkres razítko materiál="1.2311 58+2 HRC"';
  const GOOD = "výkres razítko materiál=1.2311 tvrdost=\"58+2 HRC\"";

  it("bez zamítnuté změny zůstává HOTOVO", async () => {
    const { txt } = await run([...BASE, GOOD, "výkres export pdf"]);
    expect(txt).toMatch(READY);
  }, 300_000);

  it("zamítnuté razítko: export, ověření výstupu i soubor konce běhu jsou PRACOVNÍ se jménem příkazu", async () => {
    const { r, ws, txt, codes } = await run([...BASE, BAD, "výkres export pdf", "výkres ověřit výstup pdf"]);
    expect(codes).toContain("drawing.note-title-data");
    expect(txt).not.toMatch(READY);
    expect(r.entries.filter((e) => e.code === "drawing.output-working").map((e) => e.text).join("\n")).toContain("58+2 HRC");
    const notes: OutNote[] = [];
    await writeDocFormat({ kernel, files: memoryFileSink() }, ws, ws.present(), "pdf", (n) => notes.push(n));
    expect(notes.map((n) => n.code)).toContain("drawing.output-working");
    expect(notes.map((n) => n.code)).not.toContain("drawing.output-ready");
  }, 300_000);

  it("pozdější oprava téhož pole bod uzavře; nový běh starý bod nenese", async () => {
    const { txt, ws } = await run([...BASE, BAD, GOOD, "výkres export pdf"]);
    expect(txt).toMatch(READY);
    await run([BAD], ws);
    expect((await run(["výkres export pdf"], ws)).txt).toMatch(READY);
  }, 300_000);

  it("se zakázkou bod platí i v dalším běhu (jen předat ≠ HOTOVO), i po zastaveném přísném běhu; zruší ho oprava nebo předat odblokovat", async () => {
    const JOB = ['zakázka začít model "Kvadr V"', 'zadání "Kvádr 60 × 40 × 20, materiál 1.2311."', ...BASE];
    const state = (x: Awaited<ReturnType<typeof run>>) => x.r.entries.map((e) => /\bstate=(hotovo|k-potvrzeni|blokovano)\b/.exec(e.text)?.[1]).filter(Boolean).pop();
    const clean = await run([...JOB, "předat"]);
    expect(state(clean), clean.txt).toBe("hotovo");
    for (const strict of [false, true]) {
      const { ws } = await run(JOB);
      await run([...(strict ? ["přísně"] : []), BAD], ws);
      const again = await run(["předat"], ws);
      expect(state(again), again.txt).not.toBe("hotovo");
      expect(again.txt).toContain("58+2 HRC");
      expect((await run(["výkres export pdf"], ws)).txt).not.toMatch(READY);
      if (strict) expect(state(await run([GOOD, "předat"], ws))).toBe("hotovo");
      else {
        const un = await run(["předat odblokovat"], ws);
        expect(un.txt).toMatch(/na listu NEJSOU: .*58\+2 HRC/);
        expect(state(un), un.txt).toBe("hotovo");
      }
      expect(state(await run(["předat"], ws))).toBe("hotovo");
    }
  }, 300_000);

  it("řádek výkresu, kterému zápis nerozuměl, a zamítnutá tolerance také nejsou HOTOVO", async () => {
    expect((await run([...BASE, "výkres tolerancee 60 H7", "výkres export pdf"])).txt).not.toMatch(READY);
    const t = await run([...BASE, "výkres tolerance 61,5 H7", "výkres export pdf"]);
    expect(t.r.entries.some((e) => e.level === "error"), t.txt).toBe(true);
    expect(t.txt).not.toMatch(READY);
  }, 300_000);

  it("zamítnutí na jiném listu export čistého listu neznehodnotí, celý výkres ano", async () => {
    const two = [...BASE, 'výkres list nový "Druhý"', BAD.replace("materiál", "poznámka") && 'výkres razítko název="Kalit 58+2 HRC"'];
    expect((await run([...two, "výkres export pdf list 1"])).txt).toMatch(READY);
    expect((await run([...two, "výkres export pdf vše"])).txt).not.toMatch(READY);
  }, 300_000);

  it("✗ auditu listu (text agenta v dokumentu) je otevřený bod i pro bránu v okně aplikace", async () => {
    const { ws } = await run(BASE);
    const d = ws.present();
    const s = d.drawings![0];
    const bad = { ...d, drawings: [{ ...s, meta: { ...s.meta, name: "Kalit 58+2 HRC", by: { ...(s.meta as { by?: object }).by, name: "agent" } } }] } as typeof d;
    expect((await docOpenPoints(d)).filter((x) => x.includes("✗"))).toEqual([]);
    expect((await docOpenPoints(bad)).join("\n")).toMatch(/✗ audit výkresu/);
  }, 300_000);
});
