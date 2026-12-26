/**
 * Vlna 25 kolo 19, N19-20: tisk 2D dokumentu z prostoru modelu, který má uložené rozvržení – dřív tiše A3 1:2,17,
 * teď ⚠ s prostorem, formátem, měřítkem a příkazem pro tisk rozvržení; tisk rozvržení beze změny. Syntetický výkres.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyDraftText } from "../draft/agent";
import { setPdfFont } from "../draft/layout/pdf";
import { setLang } from "../i18n";
import type { CadDoc } from "../types";

async function run(lines: string[]) {
  let doc = { app: "mnastrojarna-cad", version: 2, name: "x", material: "ocel", features: [] } as unknown as CadDoc;
  const out: { log: string[]; plot: unknown[] }[] = [];
  for (const l of lines) {
    const r = await applyDraftText(doc, l);
    out.push({ log: r.log, plot: r.results.map((x) => x.data?.plot).filter(Boolean) });
    doc = r.newDoc ?? r.doc;
  }
  return out;
}

describe("N19-20 – tisk: aktivní prostor, formát, měřítko a nesoulad s uloženým rozvržením", () => {
  it("prostor modelu s uloženým rozvržením A0 1:1 → ⚠ s příkazem; rozvržení → bez varování", async () => {
    setLang("cs");
    setPdfFont(new Uint8Array(readFileSync("public/fonts/Roboto-Regular.ttf")));
    const r = await run(["nový Kotouc", "kružnice 0,0 průměr 600", "rozvržení nové Hlavni A0", "výřez měřítko vše 1:1", "rozvržení model", "tisk", "tisk model", "rozvržení Hlavni", "tisk"]);
    const implicit = r[5].log.join("\n");
    expect(implicit).toMatch(/⚠ tisk: prostor MODELU, 420×297 mm, měřítko 1:2\.\d+ \(Vejít na papír – nenormalizované\) – dokument má uložené rozvržení „Hlavni“ A0 s vlastním formátem a měřítkem; aktivní je prostor modelu, tisk tedy NEodpovídá uloženému výkresu – tisk rozvržení: tisk rozvržení Hlavni/);
    expect((r[5].plot[0] as { space: string }[])[0].space).toBe("model");
    expect(r[6].log.join("\n")).toMatch(/^ℹ tisk: prostor MODELU, .* – dokument má uložené rozvržení „Hlavni“ A0; tisk rozvržení: tisk rozvržení Hlavni$/m);
    const lay = r[8].log.join("\n");
    expect(lay).not.toMatch(/prostor MODELU/);
    expect((r[8].plot[0] as { space: string; ratio: string; w: number }[])[0]).toMatchObject({ space: "layout", ratio: "1:1", w: 1189 });
  }, 60_000);
  it("2D výkres bez rozvržení: tisk modelu bez varování", async () => {
    setLang("cs");
    const r = await run(["nový Deska", "kružnice 0,0 průměr 60", "tisk"]);
    expect(r[2].log.join("\n")).not.toMatch(/prostor MODELU/);
  }, 60_000);
});
