import { describe, expect, it } from "vitest";
import { AGENT_GUIDE } from "../agent-guide";
import { guideNow, loadGuide } from "./guide-lazy";
import { chainTo, startFiles } from "../w28start/start-graf";
import { loadTextEngine } from "./text-engine";

describe("start stránky bez stroje textových příkazů a návodu pro AI (VE28-11)", () => {
  it("cad-app.tsx je nenačítá ani přes jiné soubory", () => {
    const from = startFiles("components/cad/cad-app.tsx");
    expect(from.size).toBeGreaterThan(500); // průchod opravdu prošel program stránky
    for (const f of ["cad/agent-guide.ts", "cad/job-start.ts", "cad/engine/run-protocol.ts", "cad/engine/run.ts", "cad/doc-script.ts", "cad/w27rozvin/draft.ts", "components/cad/motion-panel.tsx", "components/cad/library-dialog.tsx", "components/cad/settings-dialog.tsx", "components/cad/share-dialog.tsx", "components/cad/compare-dialog.tsx", "components/cad/agent-console.tsx"]) {
      expect(chainTo(from, f), `${f} se stahuje při startu`).toEqual([]);
    }
  });
  it("guide(): než se návod stáhne, vrátí hned veřejnou textovou verzi; potom návod z programu", async () => {
    const asked: string[] = [];
    const read = (u: string) => (asked.push(u), "# veřejná verze");
    expect(guideNow(read)).toBe("# veřejná verze");
    expect(asked).toEqual(["/cad/schema-pro-ai.md"]);
    expect(await loadGuide()).toBe(AGENT_GUIDE);
    expect(guideNow(read)).toBe(AGENT_GUIDE);
    expect(asked.length).toBe(1);
  });
  it("stroj příkazů se stáhne jednou", async () => {
    expect(loadTextEngine()).toBe(loadTextEngine());
    expect(typeof (await loadTextEngine()).runReport).toBe("function");
  });
});
