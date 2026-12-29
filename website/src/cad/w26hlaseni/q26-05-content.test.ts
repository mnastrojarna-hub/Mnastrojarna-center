/**
 * Vlna 26 (Q26-05): automatické hlášení nesmí ztratit text hlášky. Šablona kódu se doplňovala argumenty vytaženými z textu
 * regexem (`codeArgs`); vlastní text záznamu (konzolové „✗ …“ = msg.error, `scopedError`, `coded(…, { text })`) šabloně
 * neodpovídá a v hlášení zbylo „chyba: *“. Teď jde do hlášení celý text záznamu, maskovaný jen o tajemství a kontakty.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { candidatesFromRun } from "../auto-report";
import { codeEntry, scopedError, type Code } from "../engine/codes";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import type { Entry, RunReport } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";
import { filledTemplate } from "../w25g/report-template";

const run = (entries: Entry[]): RunReport =>
  ({ v: 1, ok: false, strict: false, ms: 10, lang: "cs", counts: { lines: 1, ops: 1, ok: 0, notes: 0, warnings: 1, errors: 1 }, entries, docs: [], files: [], timing: [], peakMB: 1, protocol: "" }) as unknown as RunReport;
const META = { script: "stav", path: "cli", source: "cli", version: "0.0.0" } as const;
const actualOf = (e: Entry) => candidatesFromRun(run([e]), META)[0].report.actual;
const host = (): EngineHost => ({ kernel: {} as KernelApi, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

beforeAll(() => setLang("cs"));

describe("Q26-05 – hlášení nese text hlášky", () => {
  it("✗ něco konkrétního (msg.error z konzole) → actual obsahuje „něco konkrétního“, žádné „chyba: *“", () => {
    const a = actualOf({ line: 1, level: "error", code: "msg.error", text: "něco konkrétního" });
    expect(a).toContain("chyba: něco konkrétního");
    expect(a).not.toMatch(/chyba: \*/);
  });

  it("⚠ msg.warn a záznam bez kódu: text zůstane", () => {
    expect(actualOf({ line: 1, level: "warn", code: "msg.warn", text: "zkušební varování 12,5 mm" })).toContain("varování: zkušební varování 12,5 mm");
    expect(actualOf({ line: 1, level: "error", text: "záznam bez kódu Ø8" } as Entry)).toContain("záznam bez kódu Ø8");
  });

  it("vlastní text kódu se zástupci (scopedError, coded text) neodpovídá šabloně → celý text místo „*“", () => {
    const err = scopedError("drawing.note-title-data" as Code, "materiál", "zkušební důvod s tvrdostí");
    const a = actualOf({ line: 1, level: "error", code: err.code, text: err.message });
    expect(a).toContain("zkušební důvod s tvrdostí");
    expect(a).toContain("materiál");
    expect(a).not.toMatch(/· [^·]*(?:^|[\s„:])\*(?:[\s“:]|$)[^·]*·/);
    const b = actualOf({ line: 1, level: "error", code: "feature.failed", text: "díl A · prvek Zkušební: profil není uzavřený" });
    expect(b).toContain("profil není uzavřený");
    expect(b).not.toContain("„*“");
  });

  it("kód bez zástupce s vlastním textem: text se připojí; shodný text šablonu nezdvojí", () => {
    const def = codeEntry("out.handover-blocked" as Code, { line: 1 });
    expect(filledTemplate("pevný text", "out.handover-blocked", def.text, (s) => s)).toBe("pevný text");
    expect(filledTemplate("pevný text", "out.handover-blocked", "vlastní podrobnost 42", (s) => s)).toBe("pevný text · vlastní podrobnost 42");
  });

  it("argumenty odpovídající šabloně: beze změny tvaru, dlouhý argument se neusekne na 80 znaků", () => {
    const long = `příčina ${"x".repeat(150)} konec`;
    const a = actualOf({ ...codeEntry("feature.failed" as Code, { line: 1, args: ["Zkušební", long] }), level: "error" });
    expect(a).toContain("prvek „Zkušební“ se nepostavil: příčina");
    expect(a).toContain("konec");
  });

  it("maskování zůstává: e-mail, telefon, token a domovská složka z vlastního textu do hlášení nejdou", () => {
    const text = "soubor /home/tester/a.step nejde číst, volat +420 603 123 456 nebo tester@example.test, Bearer abcdefghijklmnop123";
    for (const code of ["msg.error", "feature.failed", "drawing.note-style"]) {
      const a = actualOf({ line: 1, level: "error", code, text });
      expect(a).toContain("nejde číst");
      expect(a).not.toMatch(/tester|603 123 456|abcdefghijklmnop123/);
    }
  });

  it("celý běh: chybný příkaz 2D → hlášení msg.error nese důvod z konzole", async () => {
    const script = ["2d nový ListQ", "2d obdélník 0,0 10,10", "2d smazat e999"].join("\n"); // úspěšný příkaz mezi tím nesmí dát ✗
    const r = await runScript(new MemoryWorkspace(), script, host());
    const errs = r.entries.filter((e) => e.level === "error");
    expect(errs.length).toBe(1);
    const c = candidatesFromRun(r, { ...META, script }).filter((x) => x.trigger === "error");
    expect(c.length).toBe(1);
    expect(errs[0].text.length).toBeGreaterThan(5);
    expect(c[0].report.actual).toContain(errs[0].text);
    expect(c[0].report.actual).not.toMatch(/chyba: \*/);
  });
});

describe("Q26-05 – varování tisku z prostoru modelu má vlastní kód", () => {
  it("2d tisk z modelu s uloženým rozvržením → ⚠ draft.plot-space-mismatch (ne msg.warn), hlášení nese formát a příkaz", async () => {
    const { setPdfFont } = await import("../draft/layout/pdf");
    const { readFileSync } = await import("node:fs");
    setPdfFont(new Uint8Array(readFileSync("public/fonts/Roboto-Regular.ttf")));
    const script = ["2d nový KotoucQ", "2d kružnice 0,0 průměr 600", "2d rozvržení nové Hlavni A0", "2d výřez měřítko vše 1:1", "2d rozvržení model", "2d tisk"].join("\n");
    const r = await runScript(new MemoryWorkspace(), script, host());
    const warns = r.entries.filter((e) => e.level === "warn");
    expect(warns.map((e) => e.code)).toEqual(["draft.plot-space-mismatch"]);
    expect(warns[0].line).toBe(6);
    const c = candidatesFromRun(r, { ...META, script }).filter((x) => x.report.code === "draft.plot-space-mismatch");
    expect(c.length).toBe(1);
    expect(c[0].report.actual).toContain("prostor MODELU, 420×297 mm");
    expect(c[0].report.actual).toContain("tisk rozvržení Hlavni");
  }, 60_000);
});
