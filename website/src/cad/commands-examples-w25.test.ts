/**
 * Vlna 25 (VS-6): dokumentace = test. Každý řádek tabulky textových příkazů (AGENT_COMMANDS) má v návodu pro AI
 * (AGENT_GUIDE) ukázku, která začíná hlavou příkazu a přečte se parserem bez chyby. Výjimky (co ukázku mít nemůže) jsou
 * vyjmenované v UNFIXABLE s důvodem – dnes žádná.
 */
import { describe, expect, it } from "vitest";
import "./ext/index";
import { AGENT_COMMANDS, parseAgentText } from "./agent";
import { AGENT_GUIDE } from "./agent-guide";

/** řádky tabulky bez ukázky v návodu (hlava → důvod) */
const UNFIXABLE: Record<string, string> = {};

const fold = (s: string) => s.toLowerCase().normalize("NFC");
/** hlava příkazu: první varianta, nejvýš dvě slova; slovo s alternativami `a|b` = kterákoli z nich */
export function commandHead(cmd: string): string[][] {
  const first = cmd.split(" · ")[0].trim();
  if (first.startsWith("{")) return [["{"]];
  const out: string[][] = [];
  for (const x0 of first.split(/\s+/)) {
    const alts = x0.replace(/:$/, "").split("|");
    const word = out.length === 0 ? /^[\p{Ll}\d][\p{Ll}\d-]*$/u : /^[\p{Ll}][\p{Ll}-]*$/u;
    if (!alts.every((a) => word.test(a)) || out.length >= 2) break;
    out.push(alts);
    if (x0.endsWith(":")) break;
  }
  return out;
}
const matchesHead = (f: string, h: string[][]): boolean => {
  const w = f.split(/[\s:]+/);
  return h.every((alts, i) => alts.includes(w[i]));
};
function examples(): string[] {
  const out: string[] = [];
  for (const m of AGENT_GUIDE.matchAll(/```[^\n]*\n([\s\S]*?)```/g)) {
    if (m[1].trim().startsWith("{")) out.push(m[1].trim());
    for (const l of m[1].split("\n")) if (l.trim() && !l.trim().startsWith("#")) out.push(l.trim());
  }
  for (const m of AGENT_GUIDE.matchAll(/`([^`\n]+)`/g)) out.push(m[1].trim());
  return out;
}
const parses = (e: string): boolean => {
  try {
    const p = parseAgentText(e);
    return !p.errors.length && p.ops.length > 0;
  } catch {
    return false;
  }
};

describe("každý příkaz má v návodu ukázku, která se přečte (VS-6)", () => {
  it("AGENT_COMMANDS × AGENT_GUIDE", () => {
    const ex = examples();
    const missing: string[] = [];
    for (const c of AGENT_COMMANDS) {
      const h = commandHead(c.cmd);
      const name = h.map((a) => a.join("|")).join(" ");
      expect(h.length, c.cmd).toBeGreaterThan(0);
      if (UNFIXABLE[name]) continue;
      const ok = ex.some((e) => {
        const f = fold(e);
        return (name === "{" ? f.startsWith("{") : matchesHead(f, h)) && parses(e);
      });
      if (!ok) missing.push(`${name} ⟵ ${c.cmd.slice(0, 80)}`);
    }
    expect(missing, `příkazy bez ukázky v návodu:\n${missing.join("\n")}`).toEqual([]);
    expect(AGENT_COMMANDS.length).toBeGreaterThan(150);
  });
});
