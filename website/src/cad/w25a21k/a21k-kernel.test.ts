/**
 * Vlna 25 kolo 14 (A21, stopa a21k – ověření kola 13, bod 2): engine + skutečné jádro celou cestou textu
 * (`zakázka začít` → `zadání` → model → výkres → `předat`). Případy a21k-cases.ts (VER13, T05V) a vlastní a21k-dev.ts;
 * odložená sada a21k-holdout.ts jen s A21K_HOLD=1 (měřená jednou, výsledek připnutý v HOLD14_MEASURED). Žádná síť.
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
import type { Case } from "../w25a21g/a21g-cases";
import { T05V, VER13 } from "./a21k-cases";
import { DEV14 } from "./a21k-dev";
import { HOLD14 } from "./a21k-holdout";
import { HOLD14_MEASURED } from "./a21k-measured";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";
import { withMaterial } from "../w25pravda18/test-material";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";

describe("A21 kolo 14 (a21k): palce × materiál, ISO tolerance za Ø, násobné změny, více změn, přepis zadání, T05", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines0: string[]) => {
    const lines = withMaterial(lines0); // kolo 18 (pravda): materiál výrobního listu bez zdroje = R23 – zkouška jiné věci ho doplní (w25pravda18/test-material.ts)
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-14T10:00:00Z") };
    const r = await runScript(new MemoryWorkspace(), ['zakázka začít model "Deska"', ...lines].join("\n"), h);
    const t = formatConsole(r);
    const d = handoverDataOf(r);
    const msg = d ? handoverMessage(d, r.files, { file: "mncad-out/predani.txt" }) : "";
    return { t: `${t}\n${msg}`, p: last(t), state: stateOf(t) };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });

  const only = process.env.A21K_ONLY ? new RegExp(process.env.A21K_ONLY) : null;
  const hold = !!process.env.A21K_HOLD;
  const cases: Case[] = hold ? HOLD14 : [...VER13, ...T05V, ...DEV14];
  for (const [name, lines, want, why] of cases) {
    if (only && !only.test(name)) continue;
    // odložená sada: připnutý výsledek jediného měření (ne cíl) – případ, který při měření neprošel, se hlídá jako známý stav
    const pinned = hold ? HOLD14_MEASURED[name] : undefined;
    it(`${name} → ${want === "NOT" ? "ne HOTOVO" : want}${pinned && pinned !== "ok" ? ` (měření: ${pinned})` : ""}`, async () => {
      const x = await run(lines);
      if (process.env.A21K_DUMP) fs.appendFileSync(process.env.A21K_DUMP, `\n===== ${name} [${x.state}] want ${want}\n${x.t.split("\n").filter((l) => /^[✗⚠]/.test(l)).join("\n")}\n${x.p}`);
      if (pinned && pinned !== "ok") {
        expect(x.state, `${name}\n${x.p}`).toBe(pinned);
        return;
      }
      if (want === "NOT") expect(x.state, `${name}\n${x.p}`).not.toBe("HOTOVO");
      else expect(x.state, `${name}\n${x.p}`).toBe(want);
      // R23 / bod 7: nikdy NESHODA z věty, které kontrola nerozumí, a nikdy přepis zadání jako NESHODA
      if (want === "K POTVRZENÍ") expect(x.p, name).toMatch(/NESHODA 0|^(?![\s\S]*NESHODA)/);
      if (want === "HOTOVO") expect(x.p, name).not.toMatch(/nepřečten/);
      if (want === "HOTOVO") expect(x.t, name).not.toMatch(/^✗/m);
      if (why) expect(x.t, name).toMatch(why);
    }, 300_000);
  }
});
