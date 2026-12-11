/**
 * Vlna 25 (A14): ⚠ nálezy textu načteného 2D listu utříděné po skupinách (syntetický list – obdélník, kóty, volný text).
 * Načtení z disku dá souhrn po skupinách místo „N nálezů. První: <pořadí v souboru>“, `2d stav` vypíše každý nález
 * jednou v pevném pořadí (razítko → volný text → odkazy → kóty → drsnost → GD&T), stejný text z více entit = „×N“.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";
import { draftFindingsLines, draftFindingsSummary, sortDraftFindings } from "../draft/notes-sort";
import type { DraftNotesFinding } from "../draft/agent-notes";

let inputs: Record<string, Uint8Array> = {};
const host = (): EngineHost => ({ kernel: {} as KernelApi, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });

beforeAll(() => setLang("cs"));

describe("A14 – třídění nálezů textu 2D listu", () => {
  it("sortDraftFindings: skupiny v pevném pořadí, údaj razítka před stylem, abecedně, sloučení stejných textů", () => {
    const f = (kind: DraftNotesFinding["kind"], code: DraftNotesFinding["code"], text: string, key: string): DraftNotesFinding => ({ key, kind, code, text, by: "loaded" });
    const list = [
      f("dim", "drawing.note-style", "text kóty „cca“", "a"),
      f("free", "drawing.note-style", "„Zkontrolovat vše“ není heslovitý", "b"),
      f("free", "drawing.note-title-data", "„Kalit 58 HRC“ obsahuje údaj razítka", "c"),
      f("free", "drawing.note-title-data", "„Kalit 58 HRC“ obsahuje údaj razítka", "d"),
      f("attr", "drawing.note-style", "atribut razítka NAZEV", "e"),
      { key: "limit", count: 7, code: "drawing.notes-limit", text: "2D výkres by měl 7 řádků", by: "loaded" } as DraftNotesFinding,
    ];
    const s = sortDraftFindings(list);
    expect(s.map((x) => x.key)).toEqual(["limit", "e", "c", "b", "a"]);
    expect(s.find((x) => x.key === "c")!.times).toBe(2);
    expect(draftFindingsSummary(list)).toBe("limit výkresu 1 · razítko 1 (styl 1) · volný text 3 (údaj razítka 2, styl 1) · kóty 1 (styl 1)");
    const lines = draftFindingsLines(list);
    expect(lines[0]).toMatch(/^Nálezy textu \(6\) po skupinách: /);
    expect(lines.some((l) => /· \[volný text, ze souboru\] „Kalit 58 HRC“.*\(×2\)$/.test(l))).toBe(true);
  });

  it("načtený syntetický list: ⚠ notes-loaded se souhrnem po skupinách, 2d stav vypíše nálezy utříděně", async () => {
    const ws = new MemoryWorkspace();
    await runScript(ws, ["2d nový ListA14", "2d obdélník 0,0 100,60", "2d kóta-lineární 0,0 100,0 50,-15", "2d kóta-lineární 0,0 0,60 -15,30"].join("\n"), host());
    const d = ws.listDocs().find((x) => x.title === "ListA14")!.doc;
    const draft = d.draft as unknown as { entities: Array<Record<string, unknown>> };
    let dimN = 0;
    // soubor z disku bez původu textu (původ „agent“ z prvního běhu by dal ✗ – tady jde o cizí list)
    const ents = draft.entities.map(({ by: _by, ...e }) => (e.type === "dimension" ? { ...e, text: dimN++ ? "Kalit a popouštět 58 HRC" : "cca" } : e));
    const mt = (id: string, y: number, s: string) => ({ type: "mtext", p: [10, y], h: 3.5, s, id, layer: "0", w: 120 });
    const all = [...ents, mt("m1", 150, "Kalit 58-60 HRC"), mt("m2", 140, "Kalit 58-60 HRC"), mt("m3", 130, "Při jakékoli nejasnosti kontaktujte konstruktéra a vyžádejte si měrný protokol."), mt("m4", 120, "Ra 0,8")];
    expect(dimN).toBe(2);
    inputs = { "list-a14.mncad": new TextEncoder().encode(JSON.stringify({ ...d, draft: { ...draft, entities: all } })) };
    const ws2 = new MemoryWorkspace();
    const r = await runScript(ws2, ['otevřít "list-a14.mncad"', "2d stav"].join("\n"), host());
    const txt = formatConsole(r);
    const w = r.entries.filter((e) => e.code === "drawing.notes-loaded");
    expect(w.length).toBe(1);
    expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
    expect(txt).toMatch(/nálezů: [^)]*volný text \d+ \([^)]*\)[^)]*· kóty \d+ \(/);
    expect(txt).toMatch(/seznam po skupinách: 2d stav/);
    // první blok výpisu `2d stav` (souvislé řádky „  · […]“ za souhrnem)
    const ls = txt.split("\n");
    const at = ls.findIndex((l) => l.startsWith("Nálezy textu (6) po skupinách: volný text 4 (údaj razítka 3, styl 1) · kóty 2 (údaj razítka 1, styl 1)"));
    expect(at).toBeGreaterThan(0);
    const rows: string[] = [];
    for (let i = at + 1; i < ls.length && /^\s+· \[[^\]]*, ze souboru\]/.test(ls[i]); i++) rows.push(ls[i]);
    expect(rows.length).toBe(5);
    expect(rows.length).toBeGreaterThanOrEqual(4);
    const grp = rows.map((l) => /\[([^\],]+),/.exec(l)![1]);
    const order = ["limit výkresu", "razítko", "volný text", "odkazy", "kóty", "drsnost", "GD&T"];
    expect([...grp].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(grp);
    expect(grp).toContain("kóty");
    expect(rows.some((l) => /Kalit 58-60 HRC.*\(×2\)/.test(l))).toBe(true);
  }, 60000);
});
