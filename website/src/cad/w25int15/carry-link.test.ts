/**
 * Vlna 25 kolo 15 – integrace (souhra drw6 odkaz mezi běhy × msg4 převzetí verdiktů po předání).
 * Poctivá cesta MCP (start → run se `sdílet` + `odkaz ověřit` → run `předat pdf step odkaz` → `stav`) v témže procesu:
 * běh `stav` nese poslední výsledek ověření odkazu (link=verified), ale nic neexportoval. Převzetí verdiktů z podepsané
 * zprávy předání čekalo jen na `link=none`, takže `stav` hlásil `export=none` a P „předej příkazem předat“ – popíral
 * vydané výstupy a hotové předání. Teď: export se převezme vždy (táž zakázka, revize, těleso, zpráva nezastaralá),
 * odkaz jen když běh žádný výsledek nemá; poslední vlastní výsledek ověření odkazu má přednost (drw6 bod 1).
 */
import { describe, expect, it, vi } from "vitest";
import type { RunReport } from "../engine/protocol-types";
import { setLang, tr } from "../i18n";

const JOB = "Z20261218-0015";
const REV = "r·i15i15";
const msgText = `Stav: HOTOVO\nJ job=${JOB} verified=1 open=0 missing=0 cmd=ok solid=valid origin=native export=ok link=verified rev=${REV}`;

vi.mock("../w25r24m/handover-seal", async (orig) => ({
  ...(await orig<typeof import("../w25r24m/handover-seal")>()),
  latestHandover: () => ({ ok: true, stale: null, entry: { k: "msg", job: JOB, rev: REV, solid: "valid", text: msgText } }),
}));

const P_BEFORE_LINK = () => `P ${tr("R24: předej příkazem předat – odpověď uživateli = předávací zpráva MNCADu (predani.txt) beze změny a nic jiného (otázky ke kótám „?“ už ve zprávě jsou)")}`;
const P_DONE = () => `P ${tr("R24: předáno – odpověď uživateli = podepsaná předávací zpráva MNCADu (predani.txt, znovu ji vypíše mncad zprava) beze změny a nic jiného")}`;

function report(link: string): RunReport {
  const kv = `job=${JOB} kind=model ended=0 entries=11 cmd=ok solid=valid origin=native export=none link=${link} rev="${REV}"`;
  return {
    entries: [{ line: 1, level: "measure", code: "value", text: kv, doc: "Lišta" }],
    agent: {
      header: [`J job=${JOB} verified=${link === "verified" ? 1 : 0} open=0 missing=0 cmd=ok solid=valid origin=native export=none link=${link} rev=${REV}`, P_BEFORE_LINK()],
      verdicts: { command: "ok", solid: "valid", origin: "native", export: "none", link, lastValidRev: REV },
      verified: link === "verified",
    },
  } as unknown as RunReport;
}

describe("int15: MCP `stav` po předání v témže procesu (odkaz ověřený v běhu)", () => {
  it("link=verified z posledního ověření: export=ok převzat, P = předáno, výpis stavu = J", async () => {
    setLang("cs");
    const { carryHandoverVerdicts } = await import("../w25msg4/carry-handover");
    const r = report("verified");
    expect(carryHandoverVerdicts(r, "/neexistuje")).toBe(true);
    expect(r.agent!.header[0]).toMatch(/verified=1 .*export=ok link=verified/);
    expect(r.agent!.header[1]).toBe(P_DONE());
    expect(r.entries[0].text).toMatch(/export=ok link=verified/);
  });

  it("poslední ověření selhalo (link=unverified): odkaz zůstane unverified, verified=0, P není „předáno“", async () => {
    setLang("cs");
    const { carryHandoverVerdicts } = await import("../w25msg4/carry-handover");
    const r = report("unverified");
    carryHandoverVerdicts(r, "/neexistuje");
    const j = r.agent!.header[0];
    expect(j).toMatch(/link=unverified/);
    expect(j).toMatch(/verified=0/);
    expect(r.agent!.header[1]).not.toBe(P_DONE());
  });
});
