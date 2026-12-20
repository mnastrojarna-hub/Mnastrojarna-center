/**
 * Vlna 25 kolo 12 (A21, stopa a21i – vyvrácení ověření kola 11 a cizí T04): engine + skutečné jádro celou cestou textu
 * (`zakázka začít` → `zadání` → model → výkres → `předat`). Syntetické díly (a21i-cases.ts; odložená sada a21i-holdout.ts jen s A21I_HOLD=1), žádná síť.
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
import { T01, T05, type Case } from "../w25a21g/a21g-cases";
import { GEN12, VER11 } from "./a21i-cases";
import { HOLD12 } from "./a21i-holdout";
import { withMaterial } from "../w25pravda18/test-material";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";

describe("A21 kolo 12 (a21i): relativní posun se směrem, další díra, změna materiálu, navýšit o, pojmenovaný prvek bez nativní podpory", async () => {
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

  const only = process.env.A21I_ONLY ? new RegExp(process.env.A21I_ONLY) : null;
  const cases: Case[] = process.env.A21I_HOLD ? HOLD12 : [...VER11, ...GEN12, ["T01", T01.slice(), "HOTOVO"], ["T05", T05.slice(), "HOTOVO"]];
  for (const [name, lines, want, why] of cases) {
    if (only && !only.test(name)) continue;
    it(`${name} → ${want === "NOT" ? "ne HOTOVO" : want}`, async () => {
      const x = await run(lines);
      if (process.env.A21I_DUMP) fs.appendFileSync(process.env.A21I_DUMP, `\n===== ${name}\n${x.p}`); // soubor pro ruční kontrolu
      if (want === "NOT") expect(x.state, `${name}\n${x.p}`).not.toBe("HOTOVO");
      else expect(x.state, `${name}\n${x.p}`).toBe(want);
      if (want === "BLOKOVÁNO") expect(x.p, name).toMatch(/NESHODA [1-9]/);
      if (want === "K POTVRZENÍ") expect(x.p, name).toMatch(/NESHODA 0/);
      if (want === "HOTOVO") expect(x.p, name).not.toMatch(/17,7|nepřečten/);
      if (why) expect(x.p, name).toMatch(why);
    }, 300_000);
  }
});
