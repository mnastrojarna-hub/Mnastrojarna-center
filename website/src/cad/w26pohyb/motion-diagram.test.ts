/** Vlna 26 N22-11: diagram kanálů pohybového CSV – výběr, rozbalení úhlu, společný kurzor, soubor SVG; popisy grafu mimo limit poznámek. */
import { describe, expect, it } from "vitest";
import "../draft/index";
import { applyDraftText } from "../draft/agent";
import { isChartLabel } from "../draft/agent-notes";
import { emptyDraftDoc } from "../draft/doc";
import { draftStatusText } from "../draft/status";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import type { KernelApi } from "../engine/kernel";
import type { MemoryFileSink } from "../engine/host";
import { setLang } from "../i18n";
import { hostOf, realKernel, texts } from "../w26drobnosti/real-run";
import { diagramSvg, pickChannels, unwrapDeg, valueAt, type Channel } from "./motion-diagram";

const ch = (name: string, unit: string, v: number[]): Channel => ({ name, unit, t: v.map((_, i) => i), v });

describe("N22-11 diagram kanálů", () => {
  it("rozbalení úhlu, hodnota v kurzoru, výběr kanálů", () => {
    setLang("cs");
    expect(unwrapDeg([170, 179, -175, -10, 170, -170])).toEqual([170, 179, 185, 350, 530, 550]);
    expect(unwrapDeg([-170, 175, 10])).toEqual([-170, -185, -350]);
    const all = [ch("Klika RZ", "°", [170, -170]), ch("Píst X", "mm", [0, 10]), ch("Rám X", "mm", [0, 0])];
    expect(valueAt(all[1], 0.25)).toBe(2.5);
    expect(pickChannels(all, ["klika"], true)[0].v).toEqual([170, 190]);
    expect(() => pickChannels(all, ["Rotor"], false)).toThrow(/kanál „Rotor“ studie nemá – kanály: „Klika RZ“ \[°\], „Píst X“ \[mm\], „Rám X“ \[mm\] \(stálý\)/);
    expect(() => pickChannels(all, ["rám"], false)).toThrow(/se ve studii nemění/);
    const { svg } = diagramSvg(pickChannels(all, ["Klika RZ", "Píst X"], true), { title: "A & B", cursor: 0.5 });
    expect(svg.match(/data-band=/g)).toHaveLength(2);
    expect(svg.match(/data-cursor=/g)).toHaveLength(1); // jeden kurzor přes všechny pásy
    expect(svg).toMatch(/Klika RZ \[°\]: 180</);
    expect(svg).toMatch(/A &amp; B/);
  });
  it("příkaz pohyb diagram: výpis kanálů, soubor SVG s vybranými kanály, neznámý kanál ✗", async () => {
    const h = hostOf((await realKernel()) as unknown as KernelApi);
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, ['nový díl "Rám"', "kvádr 100 60 10", "otvor 10 skrz v 30 30", 'nový díl "Klika"', "válec 10 20", 'nová sestava "Diagram"', 'vložit "Rám" v 0 0 0 ukotvit', 'vložit "Klika" v 30 30 0', 'sestava vazba závěs "Klika" Ø10 "Rám" Ø10', 'pohyb motor rotační "Klika" 0..350 kroky 7', "pohyb diagram kanály", 'pohyb diagram kanály "Klika RZ" rozbalit'].join("\n"), h);
    const t = texts(r).join("\n");
    expect(t).toMatch(/Kanály diagramu \(\d+\): .*„Klika RZ“ \[°\]/);
    expect(t).toMatch(/diagram pohybu: kanálů 1, .*úhly rozbalené/);
    expect(t).toMatch(/Klika RZ \[°\]: min -350 .*max 0 /); // směr osy závěsu; bez rozbalení by hodnoty skákaly přes ±180°
    const f = [...(h.files as MemoryFileSink).files.values()].find((x) => x.name === "Diagram-diagram.svg");
    expect(f, t).toBeTruthy();
    expect(new TextDecoder().decode(f!.data)).toMatch(/<polyline data-channel="Klika RZ"/);
    const bad = texts(await runScript(ws, 'pohyb diagram kanály "Rotor"', h)).join("\n");
    expect(bad).toMatch(/error .*kanál „Rotor“ studie nemá/);
    expect(texts(await runScript(ws, "pohyb diagram kanály Rotor", h)).join("\n")).toMatch(/název kanálu patří do uvozovek/);
  }, 120_000);
  it("popis osy a legendy na hladině DIAGRAM se do poznámek nepočítá; pokyn a údaj razítka tam poznámkou zůstává", async () => {
    expect(isChartLabel("DIAGRAM", "Zdvih beranu [mm]")).toBe(true);
    expect(isChartLabel("0", "Zdvih beranu [mm]")).toBe(false);
    expect(isChartLabel("DIAGRAM", "Kalit 58 HRC")).toBe(false);
    const names = ["Zdvih beranu", "Úhel kliky", "Přidržovač", "Posuv pásu", "Čas cyklu", "Vyhazovač"];
    const text = (l: string) => [`hladina nová ${l}`, `hladina nastavit ${l}`, ...names.map((n, i) => `text 0,${i * 10} 3.5 0 "${n}"`)].join("; ");
    const st = async (l: string) => { const r = await applyDraftText(emptyDraftDoc("G"), text(l)); return draftStatusText(r.doc.draft!) + r.log.join("\n"); };
    expect(await st("DIAGRAM")).toMatch(/Poznámky nad razítkem: 0\/5/);
    expect(await st("POPIS")).not.toMatch(/Poznámky nad razítkem: 0\/5/);
  });
});
