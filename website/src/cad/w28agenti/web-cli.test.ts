import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, it, describe } from "vitest";
import * as assistants from "../../content/cad-assistants";
import { AGENT_GUIDE } from "../agent-guide";
import { AGENT_PAGE, PROJECT_RULE } from "./agent-page";
import { WEB_NPX, WEB_REGISTRY } from "./web-cli";
// @ts-expect-error – skript sestavení bez typů
import { writeRegistry } from "../../../scripts/cad-cli-registry.mjs";
// @ts-expect-error – hák kitu bez typů
import * as guard from "../../../public/cad/agent-kit/claude/hooks/mcad-guard.mjs";

const WEB = path.resolve(__dirname, "../../..");
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
/** příkazy, které balík na npm nezná */
const NEW = /(?:mcad|mncad)(?:@\S+)?\s+(?:balik|balík|package|paket|repair_drawing|export_manufacturing_package|create_\w+|inspect_step_file|check_interferences|simulate_mechanism)/u;

describe("rady pro agenty vedou na balík z našeho webu (AG28-05)", () => {
  const files = [...["agent.md", "agent.en.md", "agent.de.md", "schema-pro-ai.md"].map((f) => path.join(WEB, "public/cad", f)), path.join(WEB, "public/llms.txt"), ...walk(path.join(WEB, "public/cad/agent-kit")).filter((f) => /\.(md|json|toml)$/.test(f))];
  it("žádný návod nepíše npx mncad bez adresy webu", () => {
    const texts: [string, string][] = [...files.map((f): [string, string] => [path.relative(WEB, f), fs.readFileSync(f, "utf8")]), ["agent-guide", AGENT_GUIDE], ["agent-page", JSON.stringify([AGENT_PAGE, PROJECT_RULE])], ["asistenti", JSON.stringify(assistants)]];
    for (const [name, t] of texts)
      for (const line of t.split("\n")) {
        for (const m of line.matchAll(/npx[^`"\n]*?\bmncad\b[^`\n]{0,40}/gu)) if (NEW.test(m[0])) expect(m[0], name).toContain(`--registry=${WEB_REGISTRY}`);
        if (/npm (?:i|install) (?:-g )?mncad/.test(line)) expect.fail(`${name}: ${line.slice(0, 120)}`);
      }
    for (const f of ["agent.md", "agent.en.md", "agent.de.md"]) expect(fs.readFileSync(path.join(WEB, "public/cad", f), "utf8"), f).not.toMatch(/npx -y mncad/);
  });
  it("server MCP v nastaveních kitu je z webu a hák ho pustí; jiný registr ne", () => {
    const kit = path.join(WEB, "public/cad/agent-kit");
    for (const [f, get] of [["claude/mcp.json", (j: { mcpServers: { mcad: { args: string[] } } }) => j], ["claude/.claude-plugin/plugin.json", (j) => j], ["gemini/gemini-extension.json", (j) => j]] as [string, (j: never) => { mcpServers: { mcad: { args: string[] } } }][]) {
      const s = get(JSON.parse(fs.readFileSync(path.join(kit, f), "utf8")) as never).mcpServers.mcad;
      expect(s.args.slice(0, 3), f).toEqual(["-y", `--registry=${WEB_REGISTRY}`, "mncad"]);
    }
    expect(fs.readFileSync(path.join(kit, "codex/config.toml"), "utf8")).toContain(`"--registry=${WEB_REGISTRY}", "mncad", "mcp"`);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-reg-"));
    const ok = (reg: string) => guard.mcpServerOk({ command: "npx", args: ["-y", `--registry=${reg}`, "mncad", "mcp"] }, root, {}) as boolean;
    expect(ok(WEB_REGISTRY)).toBe(true);
    for (const bad of ["https://registry.example.com/", "http://www.mnastrojarna.cz/cad/cli/", "https://www.mnastrojarna.cz/cad/cli/../share/", `${WEB_REGISTRY}x/`, "https://www.mnastrojarna.cz.example.com/cad/cli/"]) expect(ok(bad), bad).toBe(false);
    fs.rmSync(root, { recursive: true, force: true });
  });
  it("registr: latest = sestavená verze, .tgz pod adresou registru (npm 12), otisk; bez .tgz žádný popis", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-reg-"));
    for (const v of ["0.1.0-aaaaaaaa", "0.1.0-bbbbbbbb"]) {
      fs.mkdirSync(path.join(root, v));
      fs.writeFileSync(path.join(root, v, "package.json"), JSON.stringify({ name: "mncad", version: v, bin: { mcad: "mcad.mjs" } }));
      fs.writeFileSync(path.join(root, v, `mncad-${v}.tgz`), v);
    }
    const p = JSON.parse(fs.readFileSync(writeRegistry(root, "0.1.0-bbbbbbbb") as string, "utf8"));
    expect(p["dist-tags"]).toEqual({ latest: "0.1.0-bbbbbbbb" });
    for (const v of Object.values(p.versions) as { dist: { tarball: string; integrity: string } }[]) {
      expect(v.dist.tarball.startsWith(WEB_REGISTRY)).toBe(true);
      expect(v.dist.integrity).toMatch(/^sha512-/);
    }
    expect(WEB_NPX).toBe(`npx -y --registry=${WEB_REGISTRY} mncad`);
    fs.rmSync(path.join(root, "0.1.0-bbbbbbbb", "mncad-0.1.0-bbbbbbbb.tgz"));
    expect(writeRegistry(root, "0.1.0-bbbbbbbb")).toBeNull();
    expect(fs.existsSync(path.join(root, "mncad"))).toBe(false);
    fs.rmSync(root, { recursive: true, force: true });
  });
});
