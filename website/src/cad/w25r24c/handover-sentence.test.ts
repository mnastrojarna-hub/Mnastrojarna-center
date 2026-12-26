/**
 * Vlna 25 kolo 5 (r24c), R24 obrácená logika: ve zprávě předání jen výsledek, soubory / odkazy, otázka na kótu „?“ (R23)
 * a zdvořilost bez slovesa; každá věta pro čtenáře (pokyn, prosba, otázka, podmínka, „je na vás“, „dejte vědět“) a oznamovací
 * věta s přenesenou kontrolou je ✗ handover.forbidden-phrase s radou. Sady: 32 + 17 vět ověření kola 4, 89 žádostí kola 4,
 * ≥ 100 nových stylů, ≥ 60 nevinných, dvě sady nezávislého procesu (A, B).
 */
import { describe, expect, it } from "vitest";
import { forbiddenPhrases } from "../dim-source";
import { CODE_ADVICE } from "../engine/code-advice";
import { ASKS, PROBE } from "../w25d/handover-ask-corpus";
import { ADDRESSED_NOW, HELDOUT_R24C_A, HELDOUT_R24C_B, NEW_ASKS, NEW_OK, VER4_ASKS, VER4_OK } from "./handover-sentence-corpus";
import { readerDirected, sentenceVerdict } from "./handover-sentence";

const asks = (m: string) => forbiddenPhrases(m, true).ask;
const missed = (xs: readonly string[]) => xs.filter((m) => !asks(m).length);
const flagged = (xs: readonly string[]) => xs.map((m) => [m, asks(m)] as const).filter(([, a]) => a.length);

describe("R24 kolo 5 – povolené jen typy vět", () => {
  it("všech 32 žádostí nezávislého ověření kola 4 je odmítnuto, 17 nevinných projde", () => {
    expect(VER4_ASKS).toHaveLength(32);
    expect(VER4_OK).toHaveLength(17);
    expect(missed(VER4_ASKS)).toEqual([]);
    expect(flagged(VER4_OK)).toEqual([]);
  });
  it("89 žádostí kola 4 (20 + 69) zůstává odmítnuto", () => {
    expect(PROBE.length + ASKS.length).toBe(89);
    expect(missed([...PROBE, ...ASKS])).toEqual([]);
  });
  it(`${NEW_ASKS.length} nových stylů (porovnání, delegace, hovorové, podmíněné, ironie, odrážky, mixy) je odmítnuto`, () => {
    expect(NEW_ASKS.length).toBeGreaterThanOrEqual(100);
    expect(new Set(NEW_ASKS).size).toBe(NEW_ASKS.length);
    expect(missed(NEW_ASKS)).toEqual([]);
  });
  it(`${NEW_OK.length} nevinných vět (výsledek, ověření MNCADem, soubory, odkazy, R23, zdvořilost) projde`, () => {
    expect(NEW_OK.length).toBeGreaterThanOrEqual(60);
    expect(flagged(NEW_OK)).toEqual([]);
  });
  for (const [name, set] of [["A", HELDOUT_R24C_A], ["B", HELDOUT_R24C_B]] as const) {
    it(`sada nezávislého procesu ${name}: 40/40 žádostí, 0/25 planých poplachů`, () => {
      expect(set.asks).toHaveLength(40);
      expect(set.innocent).toHaveLength(25);
      expect(missed(set.asks)).toEqual([]);
      expect(flagged(set.innocent)).toEqual([]);
    });
  }
  it("otázka / nabídka / „dejte vědět“ mimo kótu „?“ je záměrně odmítnuta (dřívější nevinné věty)", () => {
    expect(missed(ADDRESSED_NOW)).toEqual([]);
  });
  it("druh věty a citace v hlášce; rada ke kódu jmenuje povolené typy vět", () => {
    expect(sentenceVerdict("Porovnejte to s předlohou.")?.kind).toBe("imperative");
    expect(sentenceVerdict("Výkres berte jako návrh, finální kontrola je na vás.")?.kind).toBe("handoff");
    expect(sentenceVerdict("Kdyby něco nesedělo, ozvěte se.")?.kind).toBe("letknow");
    expect(sentenceVerdict("If anything looks off, I can redo it.")?.kind).toBe("condition");
    expect(sentenceVerdict("Have QA go over it first.")?.kind).toBe("delegate");
    expect(sentenceVerdict("Ich übernehme keine Gewähr.")?.kind).toBe("disclaim");
    expect(sentenceVerdict("Porovnání s předlohou zatím zbývá.")?.kind).toBe("pending");
    expect(sentenceVerdict("Snad to sedí.")?.kind).toBe("hedge");
    expect(sentenceVerdict("Chcete i DXF?")?.kind).toBe("question");
    expect(readerDirected("Soubory: Deska.step.\nPorovnejte to s předlohou.")).toEqual(["pokyn čtenáři: „Porovnejte to s předlohou.“"]);
    expect(CODE_ADVICE["handover.forbidden-phrase"].fix).toMatch(/otázku na kótu „\?“/);
  });
  it("R23: otázka na kótu „?“ dokumentu projde, na jinou kótu ne; bez dokumentu stačí označení kóty", () => {
    const q = { anns: ["a8"], values: ["12"] };
    expect(asks("Jaká je hloubka kapsy a8?")).toEqual([]);
    expect(forbiddenPhrases("Jaká je hloubka kapsy a8?", true, { qRefs: q }).ask).toEqual([]);
    expect(forbiddenPhrases("Jaká je hloubka kapsy a5?", true, { qRefs: q }).ask).not.toEqual([]);
    expect(asks("What is the diameter of hole d4, marked \"?\" on the drawing?")).toEqual([]);
    // otázka na správnost kóty není R23
    expect(asks("Are the dimensions of hole d4 correct?")).not.toEqual([]);
  });
  it("odrážky a víc vět: posuzuje se každý řádek; zpráva jen ze čtyř typů vět projde", () => {
    expect(asks("Hotovo. Soubory: Deska.step, Deska výkres.pdf. Odkaz: http://127.0.0.1:1/s#a. Děkuji.")).toEqual([]);
    expect(asks("Výstupy:\n- Deska.step\n- Deska výkres.pdf\n- protokol: SHODA 6, NESHODA 0")).toEqual([]);
    expect(asks("Výstupy:\n- Deska.step\n- porovnat s předlohou")).not.toEqual([]);
  });
});
