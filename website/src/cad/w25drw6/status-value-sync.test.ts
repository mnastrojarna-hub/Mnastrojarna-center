/**
 * Vlna 25 kolo 15 (drw6, bod 4): výpis `zakázka stav` (nástroj MCP `stav`) a J téže odpovědi = jeden zdroj pravdy.
 * Případ z ověření kola 14 (mcp-cs): po předání HOTOVO `= value … export=none link=none` × `J … export=ok link=verified`.
 */
import { describe, expect, it, vi } from "vitest";
import type { RunReport } from "../engine/protocol-types";
import { setLang, tr } from "../i18n";

const JOB = "Z20261218-0001";
const REV = "r·abc123";
const msgText = `Stav: HOTOVO\nJ job=${JOB} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok link=verified rev=${REV}`;

vi.mock("../w25r24m/handover-seal", async (orig) => ({
  ...(await orig<typeof import("../w25r24m/handover-seal")>()),
  latestHandover: () => ({ ok: true, stale: null, entry: { k: "msg", job: JOB, rev: REV, solid: "valid", text: msgText } }),
}));

const verdictLine = (o: string, e: string, l: string) => tr("verdikty: příkaz {0} · těleso {1} · původ {2} · export {3} · odkaz {4} · poslední platná revize {5}", "ok", "valid", o, e, l, REV);

function report(origin: string, rev = REV): RunReport {
  const kv = `job=${JOB} kind=model ended=0 entries=10 cmd=ok solid=valid origin=${origin} export=none link=none rev="${rev}"`;
  return {
    entries: [
      { line: 1, level: "measure", code: "value", text: kv, doc: "Deska", detail: ["zakázka …", verdictLine(origin, "none", "none"), "deník: …"].join("\n") },
      { line: 2, level: "measure", code: "value", text: `job=JINA kind=model export=none link=none origin=undetermined rev="${rev}"` },
    ],
    agent: {
      header: [`J job=${JOB} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=none link=none rev=${REV}`, "P x"],
      verdicts: { command: "ok", solid: "valid", origin: "native", export: "none", link: "none", lastValidRev: REV },
      verified: true,
    },
  } as unknown as RunReport;
}

describe("drw6 bod 4: výpis zakázka stav = J", () => {
  it("po převzetí verdiktů z předání má výpis stavu tytéž export / odkaz / původ jako J (strojová část i text)", async () => {
    setLang("cs");
    const { carryHandoverVerdicts } = await import("../w25msg4/carry-handover");
    const r = report("undetermined");
    expect(carryHandoverVerdicts(r, "/neexistuje")).toBe(true);
    const j = r.agent!.header[0];
    expect(j).toMatch(/export=ok link=verified/);
    const v = r.entries[0];
    for (const k of ["export", "link", "origin", "cmd", "solid"]) expect(new RegExp(`\\b${k}=(\\S+)`).exec(v.text)?.[1], k).toBe(new RegExp(`\\b${k}=(\\S+)`).exec(j)?.[1]);
    expect(v.detail).toContain(verdictLine("native", "ok", "verified"));
    expect(v.detail).not.toContain(verdictLine("undetermined", "none", "none"));
    // výpis jiné zakázky zůstane beze změny
    expect(r.entries[1].text).toContain("export=none link=none origin=undetermined");
  });

  it("výpis jiné revize modelu původ z J nepřebírá (mluví o jiném stavu)", async () => {
    const { alignJobStatusWithJ } = await import("./status-value-sync");
    const r = report("undetermined", "r·jina00");
    expect(alignJobStatusWithJ(r)).toBe(0);
    expect(r.entries[0].text).toContain("origin=undetermined");
  });

  it("bez předání (export/odkaz běhu nejsou none) se export/odkaz výpisu nepřepisují", async () => {
    const { syncJobStatusValues } = await import("./status-value-sync");
    const r = report("native");
    expect(syncJobStatusValues(r, JOB, {})).toBe(0);
    expect(r.entries[0].text).toContain("export=none link=none");
  });
});
