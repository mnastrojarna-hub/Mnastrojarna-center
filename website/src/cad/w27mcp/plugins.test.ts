/** Plugin `mcad-online` (public/cad/agent-kit/online): jedna adresa ve všech manifestech, meze katalogu ChatGPT, hák zakázky. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { REMOTE_TOOLS } from "./tools";

const WEB = path.resolve(__dirname, "../../..");
const KIT = path.join(WEB, "public/cad/agent-kit");
const ON = path.join(KIT, "online");
const URL_ = "https://www.mnastrojarna.cz/mcp";
const json = (f: string) => JSON.parse(fs.readFileSync(path.join(ON, f), "utf8"));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-online-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe("plugin mcad-online", () => {
  it("Claude Code, ChatGPT / Codex i Gemini míří na tutéž adresu a tržiště plugin nabízí", () => {
    expect(json(".claude-plugin/plugin.json").mcpServers).toEqual({ "mcad-online": { type: "http", url: URL_ } });
    expect(json("mcp.json").mcpServers["mcad-online"]).toMatchObject({ type: "streamable-http", url: URL_ });
    expect(json("gemini-extension.json").mcpServers["mcad-online"]).toMatchObject({ type: "http", url: URL_ });
    const m = JSON.parse(fs.readFileSync(path.join(WEB, "../.claude-plugin/marketplace.json"), "utf8"));
    for (const p of m.plugins) expect(JSON.parse(fs.readFileSync(path.join(WEB, "..", p.source, ".claude-plugin/plugin.json"), "utf8")).name).toBe(p.name);
    expect(m.plugins.map((p: { name: string }) => p.name)).toEqual(["mcad", "mcad-online"]);
  });

  it("podklady katalogu ChatGPT dodržují meze a zkoušky volají jen skutečné nástroje", () => {
    const o = json("plugin.json").extensions["com.openai"];
    const i = o.interface;
    expect(i.displayName.length).toBeLessThanOrEqual(30);
    expect(i.displayName).not.toMatch(/(MCP|plugin)$/i);
    expect(i.shortDescription.length).toBeLessThanOrEqual(30);
    expect(i.longDescription.length).toBeLessThanOrEqual(4000);
    expect(i.capabilities.length).toBeLessThanOrEqual(20);
    for (const c of i.capabilities) expect(c.length).toBeLessThanOrEqual(120);
    expect(i.defaultPrompt.length).toBeLessThanOrEqual(3);
    for (const p of i.defaultPrompt) expect(p.length).toBeLessThanOrEqual(128);
    for (const k of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) expect(i[k]).toMatch(/^https:\/\/www\.mnastrojarna\.cz\/en\//);
    for (const k of ["logo", "composerIcon"]) expect(fs.existsSync(path.join(ON, i[k]))).toBe(true);
    // kategorie jen ze seznamu žádosti; o ceně ani „zdarma“ se v katalogu psát nesmí (plugin guidelines, 1. 1. 2027)
    expect(["Productivity", "Creativity", "Developer Tools", "Business & Operations", "Data & Analytics", "Communication", "Education & Research", "Security", "Finance", "Healthcare", "Travel", "Entertainment", "Other"]).toContain(i.category);
    expect(JSON.stringify([json("plugin.json").description, i, o.publication])).not.toMatch(/\bfree\b|zdarma|bezplatn|kostenlos|pricing|subscription|předplatn/i);
    for (const t of Object.values<{ subtitle: string; description: string }>(o.publication.translations)) {
      expect(t.subtitle.length).toBeLessThanOrEqual(30);
      expect(t.description.length).toBeLessThanOrEqual(4000);
    }
    const { positive, negative } = o.review.test_cases;
    expect([positive.length, negative.length]).toEqual([5, 3]);
    for (const c of positive) for (const n of c.tools_triggered.split(", ")) expect(REMOTE_TOOLS as readonly string[]).toContain(n);
    // stránky, na které podklady odkazují, na webu opravdu jsou
    const app = path.join(WEB, "src/app/(en)/en/(site)");
    for (const p of ["contact", "privacy-policy", "cad/assistants", "cad/assistants/terms"]) expect(fs.existsSync(path.join(app, p, "page.tsx")), p).toBe(true);
  });

  it("dovednost jmenuje jen nástroje serveru a drží pravidlo o nepřepočítaném modelu", () => {
    const s = fs.readFileSync(path.join(ON, "skills/mcad-online/SKILL.md"), "utf8");
    expect(/^description: (.*)$/m.exec(s)![1].length).toBeLessThanOrEqual(1024);
    for (const n of ["start", "hledat", "navod", "kontrola_zapisu", "otevrit", "stav", "nahlasit"]) expect(s).toContain(`\`${n}\``);
    expect(s).toMatch(/never say that the model is finished/);
  });

  it("hák zakázky pustí vzdálený server jen na přesné adrese", async () => {
    const { decide } = (await import(pathToFileURL(path.join(KIT, "claude/hooks/mcad-guard.mjs")).href)) as { decide(i: object, m: object, e: object, h: string): { rule: string } | null };
    const root = path.join(tmp, "p");
    const home = path.join(tmp, "h");
    fs.mkdirSync(root);
    fs.mkdirSync(home);
    const d = (tool: string, env = {}) => decide({ tool_name: tool, tool_input: {}, cwd: root }, { root, out: "mcad-out" }, env, home)?.rule ?? null;
    const cfg = (c: object | null) => fs.writeFileSync(path.join(root, ".mcp.json"), JSON.stringify({ mcpServers: c ? { "mcad-online": c } : {} }));
    cfg({ type: "http", url: URL_ });
    for (const t of REMOTE_TOOLS) expect(d(`mcp__mcad-online__${t}`), t).toBeNull();
    expect(d("mcp__mcad-online__exec")).toBe("mcp-unverified");
    for (const bad of [null, { type: "http", url: "https://evil.example/mcp" }, { type: "http", url: `${URL_}.evil.example` }, { type: "http", url: URL_, headers: { a: "b" } }, { command: "python" }]) {
      cfg(bad);
      expect(d("mcp__mcad-online__start"), JSON.stringify(bad)).toBe("mcp-unverified");
    }
    expect(d("mcp__plugin_mcad-online_mcad-online__start")).toBe("mcp-unverified");
    expect(d("mcp__plugin_mcad-online_mcad-online__start", { CLAUDE_PLUGIN_ROOT: ON })).toBeNull();
  });
});
