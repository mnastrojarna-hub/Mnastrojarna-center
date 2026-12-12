/**
 * Vlna 25, stopa a18 (A18, plán kap. 4b): matice modelovacích příkazů – textová cesta na skutečném jádře.
 *
 * Pro každý scénář (scripts/cad-a18-lib.mjs) se porovná VÝSLEDEK (objem, obálka, počet ploch / hran / těles, strom
 * prvků), ne jen to, že nepřišla chyba:
 *   - kanonický řádek cs = en = de;
 *   - lidské varianty (jiné pořadí, jednotky, čárka / tečka, bez diakritiky, rozkazovací tvary, synonyma) = kanonický;
 *   - překlep = ✗ s radou a model beze změny (strom prvků jako výchozí stav) – nikdy tiše jiný výsledek.
 * Referenční metriky (A18_WRITE=1 → testdata/matice/a18-text.json) porovnávají GUI (e2e/cad-w25-a18.e2e.cjs) a
 * CLI + MCP (scripts/cad-a18-api.mjs). Test hlídá i to, že JSON odpovídá scénářům.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SCENARIOS, fmtMetrics, hasAdvice, parseMetrics, sameMetrics, scriptFor, setupScript, type Metrics } from "../../../scripts/cad-a18-lib.mjs";
import { runText } from "./text-run";

const OUT = path.resolve(__dirname, "../../../testdata/matice/a18-text.json");
type Cell = { path: string; kind: string; line: string; status: "prošlo" | "selhalo"; detail?: string };
const results: Record<string, { ref: Metrics | null; cells: Cell[] }> = {};

describe("A18 matice: textová cesta (cs / en / de, lidské zadání, překlep)", () => {
  for (const s of SCENARIOS) {
    it(`${s.id}: ${s.title}`, async () => {
      const cells: Cell[] = [];
      const refText = await runText(scriptFor(s, s.cmd.cs));
      const ref = parseMetrics(refText);
      const refOk = !ref.errors.length && Number.isFinite(ref.V) && ref.V > 0 && ref.tree.length > 0;
      cells.push({ path: "text-cs", kind: "kanonický", line: s.cmd.cs, status: refOk ? "prošlo" : "selhalo", detail: refOk ? fmtMetrics(ref) : `${ref.errors.join(" | ")} ${fmtMetrics(ref)}`.trim() });
      const same = async (p: string, kind: string, line: string) => {
        const m = parseMetrics(await runText(scriptFor(s, line)));
        const c = sameMetrics(m, ref);
        const ok = c.ok && !m.errors.length;
        cells.push({ path: p, kind, line, status: ok ? "prošlo" : "selhalo", ...(ok ? {} : { detail: [...m.errors, ...c.diff].join(" | ").slice(0, 400) }) });
      };
      await same("text-en", "kanonický", s.cmd.en);
      await same("text-de", "kanonický", s.cmd.de);
      for (const v of s.human) await same("lidské", v.kind, v.line);
      for (const v of s.typo) {
        const base = parseMetrics(await runText(setupScript(s, v.line)));
        const m = parseMetrics(await runText(scriptFor(s, v.line)));
        const err = m.errors[0];
        const unchanged = m.tree.join(",") === base.tree.join(",");
        const ok = !!err && hasAdvice(err) && unchanged;
        cells.push({ path: "překlep", kind: v.kind, line: v.line, status: ok ? "prošlo" : "selhalo", detail: ok ? err.slice(0, 200) : `${err ? `✗ ${err.slice(0, 160)}` : "bez ✗ (tiše přijato)"}${unchanged ? "" : ` · strom ${m.tree.join(",")} ≠ výchozí ${base.tree.join(",")}`}` });
      }
      results[s.id] = { ref: refOk ? ref : null, cells };
      expect(cells.filter((c) => c.status === "selhalo").map((c) => `${c.path} [${c.kind}] ${c.line.replace(/\n/g, " ⏎ ")} → ${c.detail}`)).toEqual([]);
    }, 240_000);
  }

  it("referenční JSON pro GUI / CLI / MCP odpovídá scénářům (A18_WRITE=1 ho přepíše)", () => {
    if (process.env.A18_WRITE) {
      fs.mkdirSync(path.dirname(OUT), { recursive: true });
      fs.writeFileSync(OUT, JSON.stringify({ generated: "A18_WRITE=1 npx vitest run src/cad/w25a18/a18-parity.test.ts", scenarios: SCENARIOS.map((s) => ({ id: s.id, ...results[s.id] })) }, null, 1) + "\n");
    }
    const j = JSON.parse(fs.readFileSync(OUT, "utf8")) as { scenarios: { id: string; ref: Metrics | null }[] };
    expect(j.scenarios.map((x) => x.id)).toEqual(SCENARIOS.map((s) => s.id));
    for (const s of SCENARIOS) {
      const got = results[s.id]?.ref;
      if (!got) continue; // selhání ukáže test scénáře
      const want = j.scenarios.find((x) => x.id === s.id)?.ref;
      expect(sameMetrics(got, want ?? null), `${s.id}: a18-text.json je zastaralý – A18_WRITE=1`).toMatchObject({ ok: true });
    }
  });
});
