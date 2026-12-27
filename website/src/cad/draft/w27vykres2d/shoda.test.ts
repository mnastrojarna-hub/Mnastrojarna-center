/**
 * DD27-12: co jde klikem, jde i textem, a obojí je v návodu. Hlídá pro každé tlačítko pásu 2D výkresu a každý příkaz registru:
 *  1. tlačítko má textový zápis (příkaz v tipu nebo přiřazený níže),
 *  2. příkaz je v návodu pro AI (agent-guide), nové příkazy vlny 27 i v dokumentaci pro lidi,
 *  3. ukázky z obou návodů opravdu existují jako příkazy.
 */
import { describe, expect, it } from "vitest";
import "../index";
import { commands, findCommand, tokenize } from "../commands";
import { CAD_DOCS } from "../../../content/cad-docs";
import { AGENT_GUIDE } from "../../agent-guide";
import { MORE } from "../../../components/cad/draft/w27vykres2d/more-ribbon";
import tips from "../../help/tips/draft-domu.cs";

const guide = AGENT_GUIDE;
const docs = JSON.stringify(CAD_DOCS).replace(/\\"/g, '"');
/** příkaz je v textu, když je tam jeho jméno v některém jazyce jako samostatné slovo */
const names = (d: { id: string; names: { cs: string[]; en: string[]; de: string[] }; alias?: string[] }) => [...d.names.cs, ...d.names.en];
const has = (text: string, n: string) => new RegExp(`(^|[^\\p{L}\\p{N}-])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}\\p{N}-]|$)`, "iu").test(text);

describe("klik = text = návod", () => {
  it("každý příkaz 2D výkresu je v návodu pro AI", () => {
    const missing = commands().filter((d) => !names(d).some((n) => has(guide, n))).map((d) => `${d.id} (${d.names.cs[0]})`);
    expect(missing).toEqual([]);
  });
  it("každé nové tlačítko má příkaz, tip a řádek v dokumentaci pro lidi", () => {
    for (const [id, [label, , cmd]] of Object.entries(MORE)) {
      const d = findCommand(cmd)!;
      expect(d, id).toBeTruthy();
      expect((tips as Record<string, unknown>)[`draft/${id}`], id).toBeTruthy();
      expect(has(docs, label()), `popisek „${label()}“ v dokumentaci`).toBe(true);
      expect(names(d).some((n) => docs.includes(`2d ${n}`)), `příkaz ${d.names.cs[0]} v dokumentaci`).toBe(true);
    }
  });
  it("ukázky `2d …` v obou návodech začínají existujícím příkazem", () => {
    const bad = new Set<string>();
    for (const text of [guide, docs])
      for (const m of text.matchAll(/`2d ([^`]+)`/g)) {
        const w = tokenize(m[1].split(";")[0])[0] ?? "";
        if (/^(nový|new|neu|zpět|znovu|zdroj|účel|purpose|zweck|…|\.\.\.|příkaz|<)/.test(w)) continue;
        if (!findCommand(w)) bad.add(m[1].slice(0, 60));
      }
    expect([...bad]).toEqual([]);
  });
});
