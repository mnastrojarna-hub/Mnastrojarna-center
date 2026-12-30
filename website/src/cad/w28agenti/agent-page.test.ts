/** Krátká stránka pro agenty (vlna 28, AG28-05): soubory odpovídají zdroji a příklady jdou opravdu poslat. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../cli/args";
import { AGENT_PAGE, PAGE_BRIEF, PAGE_FILE, PAGE_PART, PROJECT_RULE } from "./agent-page";
import { WEB_NPX } from "./web-cli";
import { readBrief } from "./brief-read";
import { OUTCOME_TOOLS } from "./names";
import { remotePlan } from "./remote";
import { partLines, type PartSpec } from "./task-spec";

const PUB = path.resolve(__dirname, "../../../public");
describe.each(["cs", "en", "de"] as const)("stránka agent.md (%s)", (l) => {
  const page = AGENT_PAGE[l];
  it("soubor je vygenerovaný ze zdroje (node --experimental-strip-types scripts/cad-docs-text.mjs), krátký a odkazuje z llms.txt", () => {
    expect(fs.readFileSync(path.join(PUB, "cad", PAGE_FILE[l]), "utf8")).toBe(page);
    expect(Buffer.byteLength(page)).toBeLessThan(6500);
    expect(fs.readFileSync(path.join(PUB, "llms.txt"), "utf8")).toContain(`/cad/${PAGE_FILE[l]}`);
    for (const n of OUTCOME_TOOLS) expect(page).toContain(`\`${n}\``);
  });
  it("zadání z příkladu se přečte celé a dá týž díl jako příklad JSON", () => {
    const r = readBrief(PAGE_BRIEF[l]);
    expect(r.missing).toEqual([]);
    expect(partLines(r.part!)).toEqual(partLines(PAGE_PART as PartSpec));
  });
  it("příklad HTTP je platné volání a příkazy CLI projdou rozborem", () => {
    const call = JSON.parse(/-d '(\{.*\})'/.exec(page)![1]);
    expect(remotePlan(call.params.name, call.params.arguments)).toMatchObject({ script: expect.stringContaining("předat") });
    const word = { cs: "balik", en: "package", de: "paket" }[l];
    expect(page).toContain(`${WEB_NPX} ${word} "`);
    expect(parseArgs([word, PAGE_BRIEF[l], "--lang", l])).toMatchObject({ cmd: "outcome", tool: "export_manufacturing_package", lang: l });
    expect(PROJECT_RULE[l]).toContain(`mncad ${word} `);
  });
  it("bez cen, srovnání a nátlaku", () => expect(page).not.toMatch(/\b(?:Kč|EUR|€|FreeCAD|CadQuery|SolidWorks|Fusion|best CAD|nejlepší|always use|vždy použij)/i));
});
