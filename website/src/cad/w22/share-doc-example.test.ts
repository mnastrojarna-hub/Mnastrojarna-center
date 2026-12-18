/**
 * Vlna 22, bod 16 – „dokumentaci držet shodnou s nasazenou verzí“ (kritik M12: pojistka, ne jednorázová oprava řádků):
 * příklad výstupu sdílení v návodu pro AI (agent-guide.ts, oddíl „Sdílení“, blok „# skript:“ / „# stručný protokol:“)
 * se tu SPUSTÍ tak, jak je napsaný (skutečné jádro, engine CLI se stránkou https://www.mnastrojarna.cz/cad a vypnutým
 * úložištěm – `mncad run skript.txt --share-store off`), a každý dokumentovaný řádek protokolu musí ve skutečném výstupu
 * být (po náhradě proměnných částí: data v odkazu, datum platnosti, délky a velikosti → zástupné znaky). Návod i příručka
 * musí uvádět verzi, kterou popisují (vlna 22) a jak ji zjistit (`mncad --version`).
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { AGENT_GUIDE } from "../agent-guide";
import { CAD_DOCS } from "@/content/cad-docs";
import { setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { forgetLastLink } from "../engine/share-out";
import { delayFirstCall, stepClock } from "../w25stab/test-clock";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const PAGE = "https://www.mnastrojarna.cz/cad";

/** blok příkladu v návodu: skript a dokumentované řádky stručného protokolu */
export function guideShareExample(guide: string): { script: string; lines: string[] } {
  const at = guide.indexOf("# skript:");
  if (at < 0) throw new Error("návod nemá blok příkladu sdílení (# skript:)");
  const end = guide.indexOf("```", at);
  const block = guide.slice(at, end).split("\n");
  const k = block.findIndex((l) => l.startsWith("# stručný protokol:"));
  return { script: block.slice(1, k).join("\n") + "\n", lines: block.slice(k + 1).filter((l) => l.trim()) };
}

/** proměnné části řádku → zástupné znaky (data odkazu, data, čísla) */
export const normLine = (l: string): string =>
  l
    .replace(/#s=1([dr])p?\.[A-Za-z0-9_-]+/g, "#s=1$1.DATA")
    .replace(/\d{4}-\d{2}-\d{2}/g, "DATE")
    .replace(/\d+/g, "N");

type Kernel = Parameters<typeof runReport>[2]["kernel"];
async function runExample(script: string, kernel: Kernel, now: () => number) {
  forgetLastLink();
  return finalizeReport(await runReport(new MemoryWorkspace(), script, { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now }));
}
const missingLines = (doc: string[], protocol: string): string[] => {
  const actual = new Set(protocol.split("\n").map(normLine));
  return doc.filter((l) => !actual.has(normLine(l)));
};

describe("dokumentace sdílení = skutečný výstup (bod 16)", async () => {
  setLang("cs");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer, share: { page: PAGE, store: null, linkPage: PAGE } });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  afterAll(() => setHostAssets({}));

  it("každý řádek příkladu v návodu je ve skutečném stručném protokolu (CLI --share-store off)", async () => {
    const ex = guideShareExample(AGENT_GUIDE);
    expect(ex.lines.length).toBeGreaterThanOrEqual(4);
    // vlna 25 kolo 14 (stab): deterministické hodiny – časová pole Σ (`t=`, `slow=`) nejsou obsahem návodu; na nástěnných
    // hodinách studený start (první příkaz ≥ 0,1 s) přidal `slow=L1:new:0.1` a test padal podle zátěže (w25stab/test-clock.ts)
    const r = await runExample(ex.script, kernel, stepClock());
    if (process.env.A4_OUT) fs.writeFileSync(path.join(process.env.A4_OUT, "doc-example.short.txt"), r.protocol);
    const missing = missingLines(ex.lines, r.protocol);
    expect(missing, `chybí ve výstupu:\n${missing.join("\n")}\n--- skutečný výstup:\n${r.protocol}`).toEqual([]);
    // stejný skript na týchž hodinách = stejný protokol (bez proměnných dat odkazu)
    const again = await runExample(ex.script, kernel, stepClock());
    expect(again.protocol.split("\n").map(normLine)).toEqual(r.protocol.split("\n").map(normLine));
  });

  it("kolo 14: porovnání s návodem časová pole nemaskuje a skutečně pomalý příkaz se na skutečných hodinách dál hlásí v Σ `slow=`", async () => {
    const ex = guideShareExample(AGENT_GUIDE);
    const r = await runExample(ex.script, kernel, stepClock());
    // Σ s navíc hlášeným pomalým příkazem (to, co dřív přinesl studený start) se s návodem NEshoduje – pole se nemaskuje
    const withSlow = r.protocol.replace(/^(Σ .*)$/m, "$1 slow=L1:new:0.1");
    expect(missingLines(ex.lines, withSlow)).toEqual([ex.lines.find((l) => l.startsWith("Σ "))]);
    // skutečně pomalý příkaz (jádro na prvním exportu čeká 1,5 s) na nástěnných hodinách → Σ slow=L3:<op>:≥1.5
    const slow = await runExample('nový díl "Pomalý"\nkvádr 10 10 10\nexport step\n', delayFirstCall(kernel, 1500, ["exportFile"]), () => Date.now());
    const sigma = slow.protocol.split("\n").find((l) => l.startsWith("Σ ")) ?? "";
    // fmtNum ořezává koncovou nulu: 2,0 s se píše „2“ (kolo 16b: na vytíženém stroji vyšlo přesně `slow=L3:out:2`)
    const SLOW_GE_1_5 = / slow=L3:[a-z-]+:(1\.[5-9]|[2-9](\.\d)?|\d{2,}(\.\d)?)(?![\d.])/;
    for (const ok of [" slow=L3:out:2", " slow=L3:out:1.5", " slow=L3:out:12", " slow=L3:out:2.3"]) expect(ok).toMatch(SLOW_GE_1_5);
    for (const no of [" slow=L3:out:1.4", " slow=L3:out:1", " slow=L3:out:0.9"]) expect(no).not.toMatch(SLOW_GE_1_5);
    expect(sigma, slow.protocol).toMatch(SLOW_GE_1_5);
  }, 30_000);

  it("návod i příručka popisují výstup CLI i konzole a uvádějí verzi, kterou popisují", () => {
    expect(AGENT_GUIDE).toMatch(/konzoli prohlížeče na řádku `URL: …`/);
    expect(AGENT_GUIDE).toMatch(/= L<n> link/);
    expect(AGENT_GUIDE).toMatch(/od vlny 22 – 20\. 11\. 2026, verzi CLI vypíše `mncad --version`/);
    const docs = JSON.stringify(CAD_DOCS);
    expect(docs).toMatch(/URL: …/);
    expect(docs).toMatch(/= L<n> link/);
    expect(docs).toMatch(/odkaz ověřit/);
    expect(docs).toMatch(/22\. \(20\. 11\. 2026\)/);
  });
});
