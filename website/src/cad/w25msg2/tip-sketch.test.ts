/**
 * Vlna 25 kolo 10 (stopa msg2, odloženo z a18b): tip „Žebro“ radil `prvek rib thickness=3` bez skici → „Chybí skica žebra“.
 * Každý tip `prvek <typ> …` (cs / en / de) musí vyplnit povinná pole skici (sketchId, profileId, pathId …), jinak příkaz z tipu
 * selže hned po zkopírování. Kontrola je statická (parser + tabulka polí), běh na jádře ověří žebro z tipu.
 */
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { fieldsOf } from "../feature-fields";
import { TIP_PACKAGES, loadTipPackage } from "../help/tips/index";
import type { FeatureType } from "../types";
import { engine } from "../w25replay/fresh-session";
import "../ext/index";

describe("w25 msg2 – tipy prvek s povinnou skicou", () => {
  it("žádný tip `prvek <typ>` nevynechá povinnou skicu", async () => {
    const bad: string[] = [];
    for (const l of ["cs", "en", "de"] as const)
      for (const p of TIP_PACKAGES)
        for (const [k, t] of Object.entries(await loadTipPackage(l, p))) {
          if (!t.cmd || !/^(prvek|feature|element)\s/.test(t.cmd)) continue;
          const r = parseAgentText(t.cmd);
          for (const op of r.ops as { k: string; feature?: Record<string, unknown> & { type: FeatureType } }[]) {
            if (op.k !== "feature" || !op.feature) continue;
            let fs: ReturnType<typeof fieldsOf> = [];
            try {
              fs = fieldsOf(op.feature.type);
            } catch {
              continue;
            }
            for (const [name, s] of fs) if (s.k === "sketch" && !s.opt && !s.only && op.feature[name] === undefined) bad.push(`${l} ${p}.${k}: „${t.cmd}“ bez ${name}`);
          }
        }
    expect(bad).toEqual([]);
  });

  it("žebro z tipu projde na desce s otevřenou skicou čáry", async () => {
    const tip = (await loadTipPackage("cs", "create")).rib.cmd!;
    const E = await engine(true);
    const r = await E.runReport(E.newWorkspace(), ['nový díl "Uhelnik"', "skica XZ: čára 0 0 80 0 80 10 10 10 10 60 0 60 uzavřít", "vysunout 50 symetricky", "skica XZ: čára 10 40 50 10", tip].join("\n"), E.host());
    const out = E.formatRun(r, { protocol: "full" });
    expect(out, out).not.toMatch(/Chybí skica žebra/);
    expect(out).toMatch(/^✓ L5 .*těleso platné/m);
  }, 300_000);
});
