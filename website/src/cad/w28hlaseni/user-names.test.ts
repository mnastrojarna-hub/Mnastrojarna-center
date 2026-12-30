/** Vlna 28: hlášení nenese jména uživatele, ale příkaz, rozměry, kód a důvod chyby v něm zůstanou. */
import { describe, expect, it } from "vitest";
import { AutoReporter, memoryStore } from "../auto-report";
import type { RunReport } from "../engine/protocol-types";
import type { CadIssueRequest } from "../issue-report";
import { emptyDoc } from "../types";
import type { CadDoc } from "../types";
import { hideNames, modelNames, scriptNames } from "./user-names";

const part = (name: string, x: Partial<CadDoc> = {}): CadDoc => ({ ...emptyDoc(name), kind: "part", ...x }) as CadDoc;
const asm = (name: string, parts: CadDoc[]): CadDoc =>
  ({ ...emptyDoc(name), kind: "assembly", components: parts.map((d, i) => ({ id: `c${i}`, name: `${d.name} kus`, source: { kind: d.kind === "assembly" ? "asm" : "part", doc: d }, placement: {} })) }) as unknown as CadDoc;

describe("jména uživatele v hlášení", () => {
  it("jména z celého stromu sestavy", () => {
    const n = modelNames([asm("Lis Alfa", [asm("Horní část", [part("Držák Novák", { props: { number: "XK-77" } } as Partial<CadDoc>)])])]);
    expect(n).toEqual(expect.arrayContaining(["Lis Alfa", "Horní část", "Horní část kus", "Držák Novák", "Držák Novák kus", "XK-77"]));
  });
  it("jména z příkazů a razítka; technické údaje razítka zůstanou", () => {
    const n = scriptNames('díl "Držák Novák"\nvlož "Čep zákazníka" [0; 0; 0]\nvýkres razítko číslo="XK-77" kreslil="Jan Novák" materiál="1.2379" tolerance="ISO 2768-mK"\ndíra d=10');
    expect(n).toEqual(["Držák Novák", "Čep zákazníka", "XK-77", "Jan Novák"]);
  });
  it("stejný díl má stejné číslo, příkazy a rozměry se nemění, jméno souboru zmizí a přípona zůstane", () => {
    const h = hideNames(["Držák", "Držák Novák", "díra", "12", "X"], (w) => w === "díra");
    expect(h('díra d=12 v "Držák Novák" · Držák Novák × Držák · Držáky')).toBe('díra d=12 v "<díl 1>" · <díl 1> × <díl 2> · Držáky');
    expect(h('otevřít "C:/zak/Novák 5/lis alfa.STEP" x novak_lis.stp')).toBe("otevřít <soubor>.step x <soubor>.stp");
    expect(h("zaoblení 2.5 hrany svislé ISO 2768-mK 1.2379")).toBe("zaoblení 2.5 hrany svislé ISO 2768-mK 1.2379");
  });
  it("co opravdu odejde: varování kusovníku bez jmen, kód a rada zůstanou", async () => {
    const sent: CadIssueRequest[] = [];
    const text = 'vyráběné díly bez čísla výkresu: Držák Novák, Čep zákazníka – číslo: výkres razítko číslo="…" v dílu';
    const run = {
      v: 1, ok: true, strict: false, ms: 1, lang: "cs", counts: { lines: 2, ops: 2, ok: 1, notes: 0, warnings: 2, errors: 0 },
      entries: [
        { line: 1, level: "warn", code: "bom.make-incomplete", text },
        { line: 2, level: "error", code: "feature.failed", text: "prvek Zaoblení Novák se nepostavil: poloměr 5 je větší než hrana 3" },
      ],
      docs: [{ ref: "a", name: "Lis Alfa", kind: "assembly", main: true }], files: [], timing: [], peakMB: 0, protocol: "", userNames: ["Držák Novák", "Čep zákazníka", "Zaoblení Novák"],
    } as unknown as RunReport;
    let i = 0;
    const rep = new AutoReporter({ source: "cli", version: "1", store: memoryStore(), transport: async (r) => (sent.push(r), { id: r.p_request_id }), uuid: () => `00000000-0000-4000-8000-${String(++i).padStart(12, "0")}` } as ConstructorParameters<typeof AutoReporter>[0]);
    await rep.observe(run, { script: 'kusovník "Lis Alfa"\nzaoblení 5 název "Zaoblení Novák"', path: "cli" });
    const all = JSON.stringify(sent);
    expect(sent.length).toBeGreaterThanOrEqual(2);
    for (const s of ["Novák", "zákazníka", "Lis Alfa"]) expect(all).not.toContain(s);
    for (const s of ["bom.make-incomplete", "bez čísla výkresu", "feature.failed", "poloměr 5 je větší než hrana 3", "zaoblení 5"]) expect(all).toContain(s);
  });
});
