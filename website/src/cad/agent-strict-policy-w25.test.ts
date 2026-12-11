/**
 * Vlna 25 (VS-1): jeden zdroj pravidel pro agenty (agent-strict-policy.ts). Krátká verze ≤ 600 znaků, úplná s R23 a R24;
 * každá kopie – AGENTS.md, public/cad/rezim-pro-agenty{,.en,.de}.md, public/llms.txt, public/cad/schema-pro-ai.md a návod
 * AGENT_GUIDE – nese TOTÉŽ znění se stejným otiskem `MNCAD-RULES <fp>`. Po změně pravidel: npm run docs:text a ruční úprava
 * AGENTS.md + bloku na začátku agent-guide.ts (test řekne, která kopie zastarala).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_GUIDE } from "./agent-guide";
import { AGENT_CHEATSHEET } from "./agent-cheatsheet";
import { AGENT_RULES_SHORT, AGENT_RULES_URL, AGENT_START, AGENT_STRICT_POLICY, rulesEntryBlock, rulesFingerprint, rulesStamp } from "./agent-strict-policy";
import { agentEntryBlock, agentPolicyInfo, jobStartLine } from "./agent-entry";
import { parseJobLine } from "./job";

const ROOT = path.resolve(__dirname, "../../..");
const PUB = path.resolve(__dirname, "../../public");
const read = (p: string) => fs.readFileSync(p, "utf8");
const LANGS = ["cs", "en", "de"] as const;

describe("pravidla pro agenty – jeden zdroj a otisk (VS-1)", () => {
  it("krátká verze ≤ 600 znaků ve všech jazycích, obsahuje R23 a R24 a hlášení", () => {
    for (const l of LANGS) {
      expect(AGENT_RULES_SHORT[l].length, l).toBeLessThanOrEqual(600);
      expect(AGENT_RULES_SHORT[l]).toMatch(/R23/);
      expect(AGENT_RULES_SHORT[l]).toMatch(/R24/);
      expect(AGENT_RULES_SHORT[l]).toMatch(/mncad report/);
    }
    expect(rulesFingerprint()).toMatch(/^[0-9a-f]{8}$/);
    expect(rulesStamp()).toBe(`MNCAD-RULES ${rulesFingerprint()}`);
  });
  it("úplná verze: R23 (chybějící kóta – zeptat se / „?“), R24 (zakázané „zkontrolujte si to“), zakázka a hlavička J / P", () => {
    const cs = AGENT_STRICT_POLICY.cs;
    expect(cs).toMatch(/R23/);
    expect(cs).toMatch(/„\?“/);
    expect(cs).toMatch(/zkontrolujte si to/);
    expect(cs).toMatch(/zakázka začít/);
    for (const l of LANGS) {
      expect(AGENT_STRICT_POLICY[l]).toContain(AGENT_RULES_SHORT[l]);
      expect(AGENT_STRICT_POLICY[l].trimEnd().endsWith(rulesStamp()), l).toBe(true);
    }
  });
  it("každá kopie nese stejné znění a otisk: AGENTS.md, rezim-pro-agenty*.md, llms.txt, schema-pro-ai.md, návod", () => {
    const copies: [string, string, (typeof LANGS)[number][]][] = [
      ["AGENTS.md", read(path.join(ROOT, "AGENTS.md")), ["cs"]],
      ["rezim-pro-agenty.md", read(path.join(PUB, "cad/rezim-pro-agenty.md")), ["cs"]],
      ["rezim-pro-agenty.en.md", read(path.join(PUB, "cad/rezim-pro-agenty.en.md")), ["en"]],
      ["rezim-pro-agenty.de.md", read(path.join(PUB, "cad/rezim-pro-agenty.de.md")), ["de"]],
      ["llms.txt", read(path.join(PUB, "llms.txt")), ["cs", "en"]],
      ["schema-pro-ai.md", read(path.join(PUB, "cad/schema-pro-ai.md")), ["cs"]],
      ["AGENT_GUIDE", AGENT_GUIDE.replace(/^> /gm, ""), ["cs"]],
    ];
    for (const [name, text, langs] of copies) {
      expect(text, `${name}: otisk (npm run docs:text)`).toContain(rulesStamp());
      for (const l of langs) expect(text, `${name}: krátká pravidla ${l}`).toContain(AGENT_RULES_SHORT[l]);
      // žádný jiný (zastaralý) otisk
      for (const m of text.matchAll(/MNCAD-RULES ([0-9a-f]{8})/g)) expect(m[1], name).toBe(rulesFingerprint());
    }
    // vstup llms.txt začíná pravidly (VS-7)
    expect(read(path.join(PUB, "llms.txt")).split("\n").slice(0, 6).join("\n")).toContain(rulesEntryBlock("cs"));
  });
  it("tahák jen větou a odkazem (≤ 5120 B), začátek zakázkou; vstupní blok a řádek začít v cs / en / de se přečtou", () => {
    for (const l of LANGS) {
      const t = AGENT_CHEATSHEET[l];
      expect(new TextEncoder().encode(t).length).toBeLessThanOrEqual(5120);
      expect(t).toContain(AGENT_RULES_URL[l]);
      expect(t).toContain(AGENT_START[l]);
      expect(t).not.toContain(AGENT_RULES_SHORT[l]); // jen věta + odkaz, ne celé znění
      expect(parseJobLine(AGENT_START[l].replace(/"[^"]*"/, '"X"'))).toMatchObject({ op: "start", kind: "model", title: "X" });
      expect(agentEntryBlock(l)).toContain(AGENT_RULES_SHORT[l]);
      expect(agentPolicyInfo(l)).toMatchObject({ short: AGENT_RULES_SHORT[l], url: AGENT_RULES_URL[l], stamp: rulesStamp() });
    }
    expect(jobStartLine("cs", "drawing", "A")).toBe('zakázka začít výkres "A"');
    expect(() => jobStartLine("cs", "trubka" as never)).toThrow();
  });
});
