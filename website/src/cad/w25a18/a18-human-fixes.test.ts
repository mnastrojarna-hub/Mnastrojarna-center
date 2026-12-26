/**
 * Vlna 25, stopa a18 (A18): opravy lidského zadání nalezené maticí (scripts/cad-a18-lib.mjs) – přímo na parseru.
 *   - „koule Ø20 mm“: samostatné „mm“ za průměrem / poloměrem (dřív ✗ neznámé slovo „mm“);
 *   - „vyvrtej díru 8 …“: předmět za rozkazovacím tvarem (dřív ✗ „díru“ – myslíte „dira“?);
 *   - „rozdělit ZY“: neznámá rovina = ✗ (dřív ⚠ parse.unused a tiše rovina XY);
 *   - „rozdělit tělesa [podle] YZ“ = „rozdělit YZ“ (dřív „podle YZ“ jako název zdrojového tělesa).
 */
import { describe, expect, it } from "vitest";
import { parseAgentText, type AgentProgram } from "../agent";

const norm = (p: AgentProgram) => JSON.stringify(p.ops, (k, v) => (k === "id" || k === "line" || k === "lines" ? undefined : v));
const same = (a: string, b: string) => {
  const pa = parseAgentText(a);
  const pb = parseAgentText(b);
  expect(pa.errors, a).toEqual([]);
  expect(pb.errors, b).toEqual([]);
  expect(norm(pa), `${a} = ${b}`).toBe(norm(pb));
};

describe("A18: lidské zadání – opravy z matice", () => {
  it("samostatné mm za Ø / R", () => {
    same("koule Ø20 mm v 0 0 10", "koule 20 v 0 0 10");
    same("válec Ø20 mm 30 mm", "válec 20 30");
  });
  it("vyvrtej díru / navrtej otvor / drill hole", () => {
    same("vyvrtej díru 8 hloubka 6 v 20 15", "díra 8 hloubka 6 v 20 15");
    same("navrtej otvor 5 skrz v 1 2", "díra 5 skrz v 1 2");
  });
  it("rozdělit: neznámá rovina = ✗ s návodem, nic se nepřidá", () => {
    for (const l of ["rozdělit ZY odsazení 15", "rozdělit XX", "teilen QQ"]) {
      const p = parseAgentText(l);
      expect(p.ops, l).toEqual([]);
      expect(p.errors[0]?.message, l).toMatch(/neznámá rovina .*rozdělit XY\|XZ\|YZ/);
    }
  });
  it("rozdělit tělesa [podle] YZ = rozdělit YZ; rozdělit … těleso 2 zůstane volbou zdrojového tělesa", () => {
    same("rozdělit tělesa YZ odsazení 15", "rozdělit YZ odsazení 15");
    same("rozdělit tělesa podle YZ odsazení 15", "rozdělit YZ odsazení 15");
    same("rozdělit podle YZ", "rozdělit YZ");
    const p = parseAgentText("rozdělit YZ těleso 2");
    expect(p.errors).toEqual([]);
    expect(JSON.stringify(p.ops)).toMatch(/"body":"Těleso 2"/);
  });
});
