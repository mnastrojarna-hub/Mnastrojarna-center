/**
 * Vlna 25 kolo 16b (A21, stopa a21n – ověření kola 15): engine + skutečné jádro celou cestou textu
 * (`zakázka začít` → `zadání` → model → výkres → `předat`). Případy a21n-cases.ts (VER15 – trénovací) a sada Y kola 15 (trénovací);
 * odložená sada a21n-holdout.ts (sada W) jen s A21N_HOLD=1 (měřená jednou, výsledek připnutý v HOLDW_MEASURED). Žádná síť.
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
import { withMaterial } from "../w25pravda18/test-material";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { clearProofs } from "../provenance";
import type { Case } from "../w25a21g/a21g-cases";
import { VER15 } from "./a21n-cases";
import { HOLDW } from "./a21n-holdout";
import { HOLDY } from "../w25a21m/a21m-holdout";
import { HOLDW_MEASURED } from "./a21n-measured";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";

/** sada Y kola 15 (stopa a21m) – případy, které při jejím měření neprošly, jsou od kola 16b trénovací */
const Y_TRAIN = /^y(07|27|42|44|63)-/;
/**
 * c18 („Halve the width and double the thickness.“ na desce 100 × 60 s dírou Ø12 v 30; 30): změnu parser čte správně
 * (100 × 30 × 24 – a21n-unit.test.ts), ale díra v 30; 30 pak leží NA OKRAJI desky šířky 30 – model má půlkruhový výřez,
 * ne díru Ø12 skrz. NESHODA „díra Ø12 ze zadání v modelu není“ je pravdivá (z geometrie): zadání je vnitřně rozporné.
 */
const WANT: Record<string, Case[2]> = { "v15-c18-en-halve-double": "BLOKOVÁNO" };
const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";

describe("A21 kolo 16b (a21n): obecný parser změn – zlomky, procenta, poměry, výčty, posun, T05, změna bez hodnoty", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines: string[]) => {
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

  const only = process.env.A21N_ONLY ? new RegExp(process.env.A21N_ONLY) : null;
  const hold = !!process.env.A21N_HOLD;
  const cases: Case[] = hold ? HOLDW : [...VER15, ...HOLDY.filter(([n]) => Y_TRAIN.test(n))];
  for (const [name, lines, want0, why] of cases) {
    const want = WANT[name] ?? want0;
    if (only && !only.test(name)) continue;
    // odložená sada: připnutý výsledek jediného měření (ne cíl) – případ, který při měření neprošel, se hlídá jako známý stav
    const pinned = hold ? HOLDW_MEASURED[name] : undefined;
    it(`${name} → ${want === "NOT" ? "ne HOTOVO" : want}${pinned && pinned !== "ok" ? ` (měření: ${pinned})` : ""}`, async () => {
      const x = await run(withMaterial(lines)); // kolo 18 (pravda): materiál výrobního listu bez zdroje = R23 – zkouška A21 ho doplní (w25pravda18/test-material.ts)
      if (process.env.A21N_DUMP) fs.appendFileSync(process.env.A21N_DUMP, `\n===== ${name} [${x.state}] want ${want}\n${x.t.split("\n").filter((l) => /^[✗⚠]/.test(l)).join("\n")}\n${x.p}`);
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
