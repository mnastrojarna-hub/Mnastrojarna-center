/**
 * Vlna 25 kolo 19, N19-19 (c): `2d tisk` mimo prohlížeč (CLI / serve / MCP) psal PDF Helveticou bez diakritiky (i razítko)
 * – písmo teď dává hostitel enginu; bez písma ⚠ místo tiché náhrady. Syntetický 2D výkres, neutrální texty.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { applyDraftText } from "../draft/agent";
import { setPdfFont } from "../draft/layout/pdf";
import type { CadDoc } from "../types";

const LINES = ["nový Deska", "kružnice 0,0 průměr 60", 'text 10,10 5 0 "Šedá příčná ŽĚŠČŘ ůú"', "rozvržení nové Výroba A3 NAZEV=Příčná_deska MATERIAL=ČSN", "výřez měřítko vše 1:1", "tisk mono název Deska"];

async function plot(): Promise<{ pdf: string; log: string[] }> {
  let doc = { app: "mnastrojarna-cad", version: 2, name: "x", material: "ocel", features: [] } as unknown as CadDoc;
  const log: string[] = [];
  let file: { base64: string } | undefined;
  for (const l of LINES) {
    const r = await applyDraftText(doc, l);
    log.push(...r.log);
    for (const x of r.results) if (x.data?.file) file = x.data.file as { base64: string };
    doc = r.newDoc ?? r.doc;
  }
  return { pdf: new TextDecoder("latin1").decode(Uint8Array.from(atob(file!.base64), (c) => c.charCodeAt(0))), log };
}

describe("N19-19c – česká diakritika v PDF tisku 2D výkresu mimo prohlížeč", () => {
  afterEach(() => setHostAssets({}));
  it("písmo od hostitele (CLI): vložené Roboto (Identity-H, ToUnicode), žádná Helvetica", async () => {
    setLang("cs");
    setPdfFont(null);
    setHostAssets({ font: async (n) => new Uint8Array(readFileSync(`public/fonts/${n}`)).buffer });
    const { pdf, log } = await plot();
    expect(pdf).toMatch(/Identity-H/);
    expect(pdf).toMatch(/ToUnicode/);
    expect(pdf).not.toMatch(/Helvetica/);
    expect(log.join("\n")).not.toMatch(/písmo Roboto se nenačetlo/);
  }, 60_000);
  it("bez písma: náhradní Helvetica se ohlásí ⚠ (žádná tichá ztráta diakritiky)", async () => {
    setLang("cs");
    setPdfFont(null);
    const { pdf, log } = await plot();
    expect(pdf).toMatch(/Helvetica/);
    expect(log.join("\n")).toMatch(/⚠ písmo Roboto se nenačetlo – PDF má náhradní písmo bez diakritiky \(\d+ textů změněno/);
  }, 60_000);
});
