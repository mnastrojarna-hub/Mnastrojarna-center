/**
 * Vlna 25 kolo 10 (A21, stopa a21g – ověření kola 9, oddíl (2)): engine + skutečné jádro celou cestou textu
 * (`zakázka začít` → `zadání` → model → výkres → `předat`). Syntetické díly (a21g-cases.ts), žádná síť.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { clearProofs } from "../provenance";
import { GEN, VER8R, VER9, type Case } from "./a21g-cases";
import { withMaterial } from "../w25pravda18/test-material";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";

describe("A21 kolo 10 (a21g): změny zadání obecně – sada ověření kola 9 a vlastní varianty cs / en / de", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines0: string[]) => {
    const lines = withMaterial(lines0); // kolo 18 (pravda): materiál výrobního listu bez zdroje = R23 – zkouška jiné věci ho doplní (w25pravda18/test-material.ts)
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-13T10:00:00Z") };
    const r = await runScript(new MemoryWorkspace(), ['zakázka začít model "Deska"', ...lines].join("\n"), h);
    const t = formatConsole(r);
    return { t, p: last(t), state: stateOf(t) };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });

  const only = process.env.A21G_ONLY ? new RegExp(process.env.A21G_ONLY) : null;
  const cases: Case[] = [...VER9, ...GEN, ...VER8R];
  for (const [name, lines, want, why] of cases) {
    if (only && !only.test(name)) continue;
    it(`${name} → ${want === "NOT" ? "ne HOTOVO" : want}`, async () => {
      const x = await run(lines);
      if (process.env.A21G_DUMP) console.log(`\n===== ${name}\n${x.p}`);
      if (want === "NOT") expect(x.state, `${name}\n${x.p}`).not.toBe("HOTOVO");
      else expect(x.state, `${name}\n${x.p}`).toBe(want);
      if (want === "BLOKOVÁNO") expect(x.p, name).toMatch(/NESHODA [1-9]/);
      if (want === "K POTVRZENÍ") expect(x.p, name).toMatch(/NESHODA 0/);
      if (why) expect(x.p, name).toMatch(why);
    }, 300_000);
  }
});
