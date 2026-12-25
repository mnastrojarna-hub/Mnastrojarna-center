/** N22-15: příklady nové kapitoly návodu se opravdu spustí; tvrzení o poznámkách, řezu a podkladech platí */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_GUIDE } from "../agent-guide";
import { parseAgentText } from "../agent";
import { CliFileSource } from "../cli/file-sink";
import { runReal, texts } from "../w26drobnosti/real-run";
import { MemoryWorkspace } from "../engine/memory-workspace";

const from = AGENT_GUIDE.indexOf("## Od sestavy přes výkresy po protokol");
const chapter = AGENT_GUIDE.slice(from, AGENT_GUIDE.indexOf("\n## ", from + 5));
const blocks = [...chapter.matchAll(/```mncad\n([\s\S]*?)```/g)].map((m) => m[1]);

describe("návod vlny 26", () => {
  it("malý příklad od sestavy po předání skončí HOTOVO", async () => {
    const r = await runReal(blocks[0]);
    const t = texts(r).join("\n");
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    expect(t).toContain("handover.ready");
    expect(t).toContain("rovina Y = 30");
  }, 300000);
  it("soustředné oblouky s poloměrem", async () => {
    const r = await runReal(blocks[1]);
    const t = texts(r).join("\n");
    expect(r.entries.filter((e) => e.level === "error" || e.level === "warn").map((e) => e.text)).toEqual([]);
    expect(t).toMatch(/Poloměr: 25[.,]0/);
  }, 120000);
  it("poznámka přidat = další řádek; bez přidat nahradí; 61 znaků je ✗", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('kvádr 40 30 10\nvýkres z modelu\nvýkres poznámka "Lapovat"\nvýkres poznámka přidat "Bez rysek"\nvýkres poznámka přidat "Bez rysek"', {}, ws);
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    expect(JSON.stringify(ws.present())).toContain("Lapovat\\\\nBez rysek".replace("\\\\", "\\"));
    const r2 = await runReal('výkres poznámka "Rovnat"', {}, ws);
    expect(texts(r2).join("\n")).toMatch(/nahrazuje „Lapovat \/ Bez rysek“/);
    const long = `Rovnat ${"a".repeat(54)}`;
    expect(long.length).toBe(61);
    expect(texts(await runReal(`výkres poznámka "${long}"`, {}, ws)).join("\n")).toMatch(/note-style/);
  }, 120000);
  it("příkazy v textu kapitoly se přečtou", () => {
    const heads = /^(kolize|pohyb|výkres (řez|poznámka|kontrola)|druh|předloha pohled|zakázka stav|předat|otevřít)/;
    const cmds = [...chapter.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]).filter((c) => heads.test(c) && !c.includes("…"));
    expect(cmds.length).toBeGreaterThan(15);
    const bad = cmds.filter((c) => { try { const p = parseAgentText(c); return p.errors.length > 0 || !p.ops.length; } catch { return true; } });
    expect(bad).toEqual([]);
  });
  it("--files: soubor v podsložce podkladů se najde relativní cestou", async () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-pod-"));
    fs.mkdirSync(path.join(d, "vykresy/2026"), { recursive: true });
    fs.writeFileSync(path.join(d, "vykresy/2026/deska.step"), "x");
    const f = await new CliFileSource([d]).read("vykresy/2026/deska.step");
    expect(f).toBeTruthy();
    fs.rmSync(d, { recursive: true });
  });
});
