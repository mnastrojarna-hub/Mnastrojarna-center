/** Stejné názvy v CLI, místním MCP i vzdáleném MCP pluginu (vlna 28, AG28-03) a odkaz místo „hotovo“. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../cli/args";
import { mcpToolDefs } from "../cli/mcp";
import { MemoryStore } from "../live/php";
import { callRemoteTool, LOCAL_ONLY, REMOTE_TOOLS, remoteToolDefs } from "../w27mcp/tools";
import { getJob } from "../w27mcp/link";
import { OUTCOME_TEXT, OUTCOME_TOOLS } from "./names";
import { REMOTE_OUTCOME } from "./remote";

const deps = () => ({ store: new MemoryStore(), site: "https://www.mnastrojarna.cz", now: () => 1_800_000_000_000, report: async () => null });
const BRIEF = "Deska 120 × 80 × 15, 4× díra Ø9 skrz 12 mm od okrajů, materiál S235";

describe("názvy podle výsledku", () => {
  it("jsou stejné v MCP, CLI, pluginu a ve třech jazycích", () => {
    for (const l of ["cs", "en", "de"] as const) expect((mcpToolDefs(l) as { name: string }[]).slice(0, OUTCOME_TOOLS.length).map((d) => d.name)).toEqual([...OUTCOME_TOOLS]);
    for (const n of OUTCOME_TOOLS) {
      expect([...REMOTE_TOOLS, ...LOCAL_ONLY] as string[], n).toContain(n);
      expect(parseArgs([n, "Deska"])).toMatchObject({ cmd: "outcome", tool: n });
      for (const l of ["cs", "en", "de"] as const) expect(OUTCOME_TEXT[n].text[l].length).toBeGreaterThan(80);
    }
  });
  it("dovednost a pravidlo pro agenty je jmenují", () => {
    const kit = path.resolve(__dirname, "../../../public/cad/agent-kit");
    const online = fs.readFileSync(path.join(kit, "online/skills/mcad-online/SKILL.md"), "utf8");
    for (const n of REMOTE_OUTCOME) expect(online, n).toContain(n);
  });
  it("popisy nic neslibují a neporovnávají", () => {
    const all = JSON.stringify([remoteToolDefs(), mcpToolDefs("en"), mcpToolDefs("cs"), mcpToolDefs("de")]);
    expect(all).not.toMatch(/\b(?:the best|best CAD|better than|always prefer|cheaper|nejlepší|besser als|SolidWorks|Fusion|FreeCAD|CadQuery)\b/i);
  });
});

describe("vzdálené volání", () => {
  it("ze zadání vrátí odkaz a skript, nikdy ověřený výsledek", async () => {
    for (const lang of ["cs", "en", "de"] as const) {
      const d = deps();
      const r = await callRemoteTool("export_manufacturing_package", { brief: BRIEF, lang }, "cs", d);
      expect(r.isError, r.text).toBeUndefined();
      expect(r.structured).toMatchObject({ ok: true, verified: false, status: "link_ready", url: expect.stringContaining("#m=") });
      const job = await getJob(d.store, r.structured.code as string);
      expect(job?.script).toContain(`zadání "${BRIEF}"`);
      expect(job?.script).toMatch(/\npředat$/);
      expect(r.text).not.toMatch(/HOTOVO/);
    }
  });
  it("model bez výkresu, sestava, oprava skriptu", async () => {
    const m = await callRemoteTool("create_3d_cad_model", { part: { shape: "disc", diameter: 60, thickness: 5 } }, "cs", deps());
    expect(m.structured.script).not.toContain("výkres");
    const parts = [{ name: "Deska", shape: "plate", length: 80, width: 60, thickness: 12, at: [0, 0, 0] }, { name: "Čep", shape: "disc", diameter: 10, thickness: 30, at: [40, 30, 12] }];
    const a = await callRemoteTool("create_assembly", { parts }, "cs", deps());
    expect(a.isError, a.text).toBeUndefined();
    expect(a.structured.script).toContain("kolize");
    const r = await callRemoteTool("repair_drawing", { script: 'zakázka začít model "A"\nkvadr 80 50 10\nvýkres z modelu\npředat' }, "cs", deps());
    expect(r.isError, r.text).toBeUndefined();
    expect((r.structured.script as string).match(/předat/g)).toHaveLength(1);
  });
  it("chybějící údaj a špatný vstup vrátí větu, ne výjimku ani odkaz", async () => {
    for (const a of [{}, { brief: "Držák podle představy" }, { brief: 5 }, { part: { shape: "koule" } }, { file: "a.step" }, { parts: [null] }] as Record<string, unknown>[]) {
      const r = await callRemoteTool("export_manufacturing_package", a, "cs", deps());
      expect(r.isError, JSON.stringify(a)).toBe(true);
      expect(r.structured).toMatchObject({ status: "needs_input", verified: false });
      expect(r.structured.url).toBeUndefined();
    }
  });
  it("soubor přes vzdálené připojení: odpověď řekne, co poslat místo něj", async () => {
    for (const a of [{ file: "/home/x/sestava.step" }, { dir: "balik" }]) {
      const r = await callRemoteTool("check_interferences", a, "cs", deps());
      expect(r.text).toMatch(/vzdálené připojení.*pošli script/);
      expect(r.text).not.toContain("sestava.step");
    }
  });
});
