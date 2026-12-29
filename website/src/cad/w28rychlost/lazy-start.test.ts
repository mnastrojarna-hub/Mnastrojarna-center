import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_GUIDE } from "../agent-guide";
import { guideNow, loadGuide } from "./guide-lazy";
import { loadTextEngine } from "./text-engine";

const SRC = path.resolve(__dirname, "../..");
const file = (base: string): string | null => [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((f) => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null;

/** soubory, které stránka stáhne hned (běhové importy na začátku souboru; `import type` a `import()` se nepočítají) */
function startFiles(entry: string): Map<string, string> {
  const from = new Map<string, string>([[entry, ""]]);
  const queue = [entry];
  for (let f = queue.pop(); f; f = queue.pop()) {
    const text = fs.readFileSync(f, "utf8");
    for (const m of text.matchAll(/^(?:import|export)\s+(?!type\b)([^;]*?\sfrom\s+)?"([^"]+)"/gm)) {
      const names = /^\{([^}]*)\}\s*from\s*$/.exec((m[1] ?? "").trim());
      if (names && names[1].split(",").map((x) => x.trim()).filter(Boolean).every((x) => x.startsWith("type "))) continue;
      const base = m[2].startsWith("@/") ? path.join(SRC, m[2].slice(2)) : m[2].startsWith(".") ? path.resolve(path.dirname(f), m[2]) : null;
      const to = base && file(base);
      if (to && !from.has(to)) {
        from.set(to, f);
        queue.push(to);
      }
    }
  }
  return from;
}

describe("start stránky bez stroje textových příkazů a návodu pro AI (VE28-11)", () => {
  it("cad-app.tsx je nenačítá ani přes jiné soubory", () => {
    const from = startFiles(path.join(SRC, "components/cad/cad-app.tsx"));
    expect(from.size).toBeGreaterThan(500); // průchod opravdu prošel program stránky
    for (const f of ["cad/agent-guide.ts", "cad/job-start.ts", "cad/engine/run-protocol.ts", "cad/engine/run.ts", "cad/doc-script.ts", "cad/w27rozvin/draft.ts", "components/cad/motion-panel.tsx", "components/cad/library-dialog.tsx", "components/cad/settings-dialog.tsx", "components/cad/share-dialog.tsx", "components/cad/compare-dialog.tsx", "components/cad/agent-console.tsx"]) {
      const chain: string[] = [];
      for (let x = path.join(SRC, f); from.has(x) && x; x = from.get(x)!) chain.push(path.relative(SRC, x));
      expect(chain, `${f} se stahuje při startu`).toEqual([]);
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
