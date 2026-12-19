/**
 * Vlna 25 kolo 4 (r24b), R24: dvouvrstvý detektor žádosti o kontrolu (handover-ask.ts).
 * Všech 20 formulací ověřovatele kola 3 + ≥ 60 nových žádostí cs / en / de se odmítne, ≥ 40 nevinných vět projde;
 * sady nezávislého pomocníka (A, B, C) ≥ 28/30 a ≤ 1/20 planých poplachů. R23: potvrzení / otázka jen u kót „?“.
 */
import { describe, expect, it } from "vitest";
import { forbiddenPhrases } from "../dim-source";
import { askForCheck } from "../handover-ask";
import { ASKS, HELDOUT_A, HELDOUT_B, HELDOUT_C, OK as OK0, PROBE, R23_ALLOWED, R23_FORBIDDEN, R23_Q } from "./handover-ask-corpus";
import { ADDRESSED_NOW } from "../w25r24c/handover-sentence-corpus";

// kolo 5 (r24c): otázky / nabídky / „dejte vědět“ mimo kótu „?“ jsou záměrně odmítnuté (w25r24c/handover-sentence.test.ts)
const OK = OK0.filter((m) => !ADDRESSED_NOW.includes(m));
const innocentOf = (xs: readonly string[]) => xs.filter((m) => !ADDRESSED_NOW.includes(m));

const asks = (m: string) => forbiddenPhrases(m, true).ask;

describe("R24 kolo 4 – žádost o kontrolu (dvě vrstvy)", () => {
  it("všech 20 formulací ověřovatele kola 3 (r24-probe) je žádost", () => {
    expect(PROBE).toHaveLength(20);
    expect(PROBE.filter((m) => !asks(m).length)).toEqual([]);
  });
  it(`${ASKS.length} nových žádostí cs / en / de (styly, překlepy, bez diakritiky) je žádost`, () => {
    expect(ASKS.length).toBeGreaterThanOrEqual(60);
    expect(PROBE.length + ASKS.length).toBeGreaterThanOrEqual(80);
    expect(ASKS.filter((m) => !asks(m).length)).toEqual([]);
  });
  it(`${OK.length} nevinných vět projde (popis práce MNCADu, protokol, revize, otázky mimo kontrolu)`, () => {
    expect(OK.length).toBeGreaterThanOrEqual(39);
    expect(OK.map((m) => [m, asks(m)] as const).filter(([, a]) => a.length)).toEqual([]);
  });
  for (const [name, set] of [["A", HELDOUT_A], ["B", HELDOUT_B], ["C", HELDOUT_C]] as const) {
    it(`sada nezávislého pomocníka ${name}: ≥ 28/30 žádostí, ≤ 1/20 planých poplachů`, () => {
      const hit = set.asks.filter((m) => asks(m).length).length;
      const fp = innocentOf(set.innocent).filter((m) => asks(m).length).length;
      expect(set.asks).toHaveLength(30);
      expect(set.innocent).toHaveLength(20);
      expect(hit).toBeGreaterThanOrEqual(28);
      expect(fp).toBeLessThanOrEqual(1);
    });
  }
  it("vrstva (a) bez (b) a (b) bez žádosti nejsou žádost; (b) v rozkazu sama je", () => {
    expect(askForCheck("Dejte vědět, pokud budete chtít i STEP.")).toEqual([]);
    expect(askForCheck("MNCAD ověřil model i výkres.")).toEqual([]);
    expect(askForCheck("Ověřte rozměry.").length).toBeGreaterThan(0);
    expect(askForCheck("Could you review it?").length).toBeGreaterThan(0);
  });
  it("překlep o 1 znak u tvarů ≥ 5 znaků (záměna, vynechání, prohození), přepis přehlásek", () => {
    for (const m of ["Pls chekc the drawing.", "Could you reveiw the model?", "Kotrolujte hlavně tolerance.", "Pruefen Sie bitte die Zeichnung.", "Koennten Sie die Bemassung bitte bestaetigen?"]) expect(askForCheck(m), m).not.toEqual([]);
  });
  it("R23: potvrzení / otázka na rozměr jen u kót „?“ dokumentu", () => {
    for (const m of R23_ALLOWED) expect(askForCheck(m, { qRefs: R23_Q }), m).toEqual([]);
    for (const m of R23_FORBIDDEN) expect(askForCheck(m, { qRefs: R23_Q }), m).not.toEqual([]);
    // bez ? kót v dokumentu je i otázka na rozměr žádost (označ kótu ?)
    expect(askForCheck("Jaká má být hloubka a8?", { qRefs: { anns: [], values: [] } })).not.toEqual([]);
    // bez znalosti dokumentu: věta s aN / R23 smí žádat potvrzení, „potvrďte mi rozměry“ ne
    expect(askForCheck("Kóta a5 k potvrzení zákazníkem (R23).")).toEqual([]);
    expect(askForCheck("Prosím o revizi výkresu a potvrďte mi rozměry.")).not.toEqual([]);
  });
});
