/**
 * Vlna 24, kolo 4, stopa nq – GUI-B09: chyběla akce „Svařenec / odvozený díl ze sestavy“ (obcházelo se kopií a překreslením).
 * Nově `sestava odvozený díl [jako "…"] [oddělené]` (v aplikaci tlačítko Svařenec / odvozený díl na kartě Sestava): nový díl
 * v záložce s prvkem Odvozený díl ze sestavy – komponenty na svých místech, sloučené do jednoho tělesa. Vazba na zdroj: změna
 * dílu → `sestava obnovit vše` v sestavě → odvozený díl hlásí zastaralý stav a `sestava odvozený obnovit` převezme nový stav.
 * Ověřeno skutečným jádrem (objem, počet objemových těles, obálka). Neutrální geometrie: deska a žebro.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { parseAgentText } from "../agent";
import { derivedPartDoc, derivedStates, derivedStateText, isDerived, refreshDerived } from "../derived-part";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { emptyDoc, type BuildResult, type CadDoc } from "../types";
import { realHost } from "../w22/real-host";
import { partComponent } from "../assembly";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const box = (name: string, size: [number, number, number]): CadDoc => ({ ...emptyDoc(name), features: [{ id: "b", name: "Kvádr 1", type: "box", size, position: [0, 0, 0], centered: false, mode: "new" }] });
const build = async (d: CadDoc) => (await host().kernel.build(d)) as BuildResult;
const op = (t: string) => {
  const p = parseAgentText(t);
  expect(p.errors, t).toEqual([]);
  return (p.ops[0] as unknown as { cmd: unknown }).cmd;
};

describe("GUI-B09 – svařenec / odvozený díl ze sestavy", () => {
  it("rozbor česky, anglicky, německy", () => {
    expect(op("sestava odvozený díl")).toEqual({ k: "derive", join: "fuse" });
    expect(op('sestava odvozený díl jako "Rám" oddělené')).toEqual({ k: "derive", join: "keep", name: "Rám" });
    expect(op("sestava svařenec")).toEqual({ k: "derive", join: "fuse" });
    expect(op("sestava odvozený obnovit")).toEqual({ k: "derive", join: "fuse", refresh: true });
    expect(op("assembly derived part")).toEqual({ k: "derive", join: "fuse" });
    expect(op("baugruppe abgeleitet teil")).toEqual({ k: "derive", join: "fuse" });
    expect(parseAgentText("sestava odvozený díl xyz").errors[0]?.message).toMatch(/neznámá volba „xyz“/);
  });

  it("jádro: deska + žebro na svých místech → jedno těleso se součtem objemů; „oddělené“ = dva objemy", async () => {
    const asm: CadDoc = { ...emptyDoc("Rám"), kind: "assembly", components: [partComponent(box("Deska", [100, 50, 10])), partComponent(box("Žebro", [10, 50, 40]), { position: [45, 0, 10] })] };
    const fused = await build(derivedPartDoc(asm));
    expect(fused.status.every((s) => s.ok), JSON.stringify(fused.status)).toBe(true);
    expect(fused.metrics!.volume).toBeCloseTo(100 * 50 * 10 + 10 * 50 * 40, 3);
    expect(fused.metrics!.solids).toBe(1);
    expect(fused.metrics!.bbox).toEqual([[0, 0, 0], [100, 50, 50]]);
    const kept = await build(derivedPartDoc(asm, { join: "keep" }));
    expect(kept.metrics!.volume).toBeCloseTo(70000, 3);
    expect(kept.metrics!.solids).toBe(2);
    // stav vazby na zdroj: stejná / změněná / neotevřená sestava (GUI hláška radí tlačítko, ne text – B10d)
    const part = derivedPartDoc(asm);
    const moved = { ...asm, components: [asm.components![0], { ...asm.components![1], placement: { position: [0, 0, 10] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] } }] };
    expect(derivedStates(part, () => asm)[0].state).toBe("current");
    const st = derivedStates(part, () => moved)[0];
    expect(st.state).toBe("stale");
    expect(derivedStateText(st, true)).toMatch(/tlačítko „Obnovit ze sestavy“/);
    expect(derivedStateText(st, true)).not.toMatch(/sestava odvozený/);
    expect(derivedStates(part, () => null)[0].state).toBe("missing");
    const r = refreshDerived(part, () => moved);
    expect(r.refreshed).toEqual(["Rám"]);
    expect((await build(r.doc)).metrics!.bbox).toEqual([[0, 0, 0], [100, 50, 50]]);
  }, 120_000);

  it("text celou cestou: změna dílu se promítne (díl → sestava obnovit vše → sestava odvozený obnovit)", async () => {
    const ws = new MemoryWorkspace();
    const script = [
      'nový díl "Deska"',
      "kvádr 100 50 10",
      'nový díl "Žebro"',
      "kvádr 10 50 40",
      'nová sestava "Rám"',
      'vložit "Deska" ukotvit',
      'vložit "Žebro" v 45 0 10',
      "sestava odvozený díl",
    ].join("\n");
    const r = await runScript(ws, script, host());
    const errs = r.entries.filter((e) => e.level === "error");
    expect(errs, JSON.stringify(errs)).toEqual([]);
    const l8 = r.entries.find((e) => e.line === 8 && e.level === "ok")?.text ?? "";
    expect(l8).toMatch(/odvozený díl „Rám – svařenec“ ze sestavy „Rám“ v nové záložce: 2 komponent sloučeno do jednoho tělesa/);
    const p1 = ws.present();
    expect(p1.name).toBe("Rám – svařenec");
    expect(p1.features.filter(isDerived).length).toBe(1);
    expect((await build(p1)).metrics!.volume).toBeCloseTo(70000, 3);
    // díl Žebro vyšší (přidaný kvádr) → sestava převezme díl → odvozený díl je zastaralý → obnovit
    const r2 = await runScript(ws, ['záložka "Žebro"', "kvádr 10 50 20 v 0 0 40", 'záložka "Rám"', "sestava obnovit vše", 'záložka "Rám – svařenec"', "sestava odvozený obnovit", "sestava odvozený obnovit"].join("\n"), host());
    const errs2 = r2.entries.filter((e) => e.level === "error");
    expect(errs2, JSON.stringify(errs2)).toEqual([]);
    expect(r2.entries.find((e) => e.line === 6 && e.level === "ok")?.text).toMatch(/odvozený díl obnoven ze sestavy „Rám“ \(2 komponent\)/);
    expect(r2.entries.find((e) => e.line === 7 && e.level === "ok")?.text).toMatch(/už odpovídá sestavě „Rám“/);
    const p2 = ws.present();
    expect(p2.name).toBe("Rám – svařenec");
    const b2 = await build(p2);
    expect(b2.metrics!.volume).toBeCloseTo(100 * 50 * 10 + 10 * 50 * 60, 3);
    expect(b2.metrics!.bbox[1][2]).toBeCloseTo(70, 6);
    // v dílu bez odvozeného prvku: srozumitelná chyba, ne tichý průchod
    const r3 = await runScript(ws, ['záložka "Deska"', "sestava odvozený obnovit"].join("\n"), host());
    expect(r3.entries.find((e) => e.level === "error")?.text).toMatch(/nemá prvek Odvozený díl ze sestavy/);
  }, 180_000);
});

describe("R14 – nové příkazy stopy nq v návodu pro AI a v nápovědě CLI", () => {
  it("sestava zrcadlit … tvar a sestava odvozený díl / obnovit", async () => {
    const { AGENT_GUIDE } = await import("../agent-guide");
    const { AGENT_COMMANDS } = await import("../agent");
    const help = AGENT_COMMANDS.map((c) => `${c.cmd} ${c.en} ${c.de} ${c.desc}`).join("\n");
    for (const t of ["sestava zrcadlit", "[tvar|poloha]", "sestava odvozený díl", "sestava odvozený obnovit"]) {
      expect(AGENT_GUIDE, t).toContain(t);
      expect(help, t).toContain(t);
    }
    expect(help).toContain("assembly derived part");
    expect(help).toContain("baugruppe abgeleitet teil");
  });
});
