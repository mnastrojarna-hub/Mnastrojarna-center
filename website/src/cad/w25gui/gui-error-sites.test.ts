/**
 * Vlna 25, kolo 4 (stopa gui, A19 / HL-1): každé zobrazení chyby v GUI se samo nahlásí.
 * (1) Skener projde zdrojáky components/cad: řádek, který uživateli ukáže chybu (flash / setErr / setError / … s textem
 *     výjimky, ✗ nebo „nepodařilo / nezdařilo / selhal“), musí mít v témže catch / do 4 řádků volání hlášení
 *     (reportGuiError, reportGuiAction, reportDrawingMessage, guiBuildFailed, browserCrashReport), nebo zdůvodněnou
 *     výjimku v GUI_ERROR_EXEMPT. Výjimka, kterou žádný řádek nepotřebuje, je chyba testu (inventář nesmí zastarat).
 * (2) Každé místo inventáře v uvedeném souboru opravdu volá reportGuiError("id"); každá oblast má aspoň jedno místo.
 * (3) Hlášení míst projde AutoReporterem (podvržený přenos v paměti, nic neodchází): path=gui, kód oblasti, jednou na
 *     otisk, každé místo má vlastní otisk, žádný název ani text chyby.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AutoReporter, commandVocabulary, maskCommand, memoryStore, normalizeCommand } from "../auto-report";
import type { CadIssueRequest } from "../issue-report";
import { GUI_AREA_CODE, GUI_AREAS, GUI_ERROR_EXEMPT, GUI_ERROR_SITES, guiErrorRun, isUserCancel, type GuiSiteId } from "./gui-error-sites";

const ROOT = path.resolve(import.meta.dirname, "../../components/cad");
const SHOW = /\b(?:flash|onFlash|setErr|setError|setMsg|setOut|setLast|setRuleErr|setVecErr|setInfo|setNotice|askNotice|setSt|setPlan|setUlErr)\s*\(|window\.alert\(/;
const ERR = /\(e as Error\)\.message|\be\.message|instanceof Error|✗|nepodařil|nezdařil|selhal/;
const REPORT = /\b(?:reportGuiError|reportGuiAction|reportDrawingMessage|guiBuildFailed|browserCrashReport)\s*\(/;

function walk(d: string): string[] {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name)) : /\.tsx?$/.test(x.name) && !/\.test\./.test(x.name) ? [path.join(d, x.name)] : []));
}
const files = walk(ROOT).map((f) => ({ rel: path.relative(ROOT, f).split(path.sep).join("/"), lines: fs.readFileSync(f, "utf8").split("\n") }));

/** řádek zobrazení chyby má hlášení: v okně ±4 řádků, nebo od nejbližšího `catch` nad ním (do 30 řádků) po řádek + 4 */
function hasReport(lines: string[], i: number): boolean {
  let from = Math.max(0, i - 4);
  for (let k = i; k >= Math.max(0, i - 30); k--)
    if (/\bcatch\b/.test(lines[k])) {
      from = Math.min(from, k);
      break;
    }
  return lines.slice(from, Math.min(lines.length, i + 5)).some((l) => REPORT.test(l));
}

describe("A19 / HL-1: inventář chyb GUI", () => {
  it("každé zobrazení chyby v components/cad hlásí, nebo má zdůvodněnou výjimku; žádná výjimka navíc", () => {
    const missing: string[] = [];
    const used = new Set<number>();
    let shown = 0;
    for (const f of files)
      f.lines.forEach((l, i) => {
        if (!SHOW.test(l) || !ERR.test(l)) return;
        shown++;
        const ex = GUI_ERROR_EXEMPT.findIndex((x) => (x.file === "*" || x.file === f.rel) && l.includes(x.snippet));
        if (ex >= 0) return void used.add(ex);
        if (!hasReport(f.lines, i)) missing.push(`${f.rel}:${i + 1}: ${l.trim().slice(0, 140)}`);
      });
    expect(shown).toBeGreaterThan(60);
    expect(missing, "zobrazení chyby bez hlášení").toEqual([]);
    expect(GUI_ERROR_EXEMPT.filter((_, k) => !used.has(k)).map((x) => `${x.file}: ${x.snippet}`), "zastaralé výjimky").toEqual([]);
    for (const x of GUI_ERROR_EXEMPT) expect(x.reason.length).toBeGreaterThan(8);
  });

  it("každé místo inventáře je ve svém souboru; každá oblast má místo; volání mimo inventář nejsou", () => {
    const called = new Map<string, string>();
    for (const f of files) for (const m of f.lines.join("\n").matchAll(/reportGuiError\("([^"]+)"/g)) called.set(m[1], f.rel);
    for (const [id, site] of Object.entries(GUI_ERROR_SITES)) {
      const f = files.find((x) => x.rel === site.file);
      expect(f, `${id}: soubor ${site.file}`).toBeTruthy();
      expect(f!.lines.join("\n"), id).toContain(`reportGuiError("${id}"`);
    }
    expect([...called.keys()].filter((id) => !(id in GUI_ERROR_SITES)), "id mimo inventář").toEqual([]);
    for (const a of GUI_AREAS) expect(Object.values(GUI_ERROR_SITES).some((s) => s.area === a) || a === "export" || a === "import" || a === "drawing", `oblast ${a}`).toBe(true);
    // všech devět oblastí má v inventáři aspoň jedno místo (export / import / výkres navíc z kola 3 – reportGuiAction)
    expect(new Set(Object.values(GUI_ERROR_SITES).map((s) => s.area)).size).toBe(GUI_AREAS.length);
  });

  it("řádek místa je jen ze slovníku příkazů a každé místo má jiný otisk příkazu", () => {
    const vocab = commandVocabulary();
    const seen = new Map<string, string>();
    const bad: string[] = [];
    for (const [id, site] of Object.entries(GUI_ERROR_SITES)) {
      const masked = maskCommand(site.line, vocab);
      // kolo 17c: maskCommand už slova nemaskuje (rozhodnutí majitele) – slovník se kontroluje přímo
      const fold = (w: string) => w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
      const outside = (site.line.match(/\p{L}[\p{L}\p{M}_]*/gu) ?? []).filter((w) => w.length > 1 && !vocab.has(fold(w)));
      if (outside.length) bad.push(`${id}: „${site.line}“ – slova mimo slovník: ${outside.join(", ")}`);
      expect(masked, id).toBe(site.line);
      const key = `${GUI_AREA_CODE[site.area]}|${normalizeCommand(masked)}`;
      if (seen.has(key)) bad.push(`${id} má týž otisk jako ${seen.get(key)}`);
      seen.set(key, id);
    }
    expect(bad).toEqual([]);
  });

  it("hlášení míst: path=gui, kód oblasti, jednou na otisk, bez názvů a textu chyby", async () => {
    const sent: CadIssueRequest[] = [];
    let n = 0;
    const r = new AutoReporter({ source: "browser", version: "9.9.9-test", store: memoryStore(), transport: async (req) => (sent.push(req), { id: `id-${++n}` }), uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` });
    const ids = Object.keys(GUI_ERROR_SITES) as GuiSiteId[];
    for (const id of ids) {
      const g = guiErrorRun(id, "cs");
      await r.observe(g.report, { script: g.script, path: "gui" });
    }
    expect(sent).toHaveLength(ids.length);
    sent.forEach((s, k) => {
      const site = GUI_ERROR_SITES[ids[k]];
      expect(s.p_report.code).toBe(GUI_AREA_CODE[site.area]);
      expect(s.p_report.operation).toBe(`${site.line} · path=gui`);
      expect(s.p_report.kind).toBe("bug");
    });
    // táž chyba téhož místa znovu: jen započteno
    const again = guiErrorRun("share.create", "cs");
    expect((await r.observe(again.report, { script: again.script, path: "gui" })).repeated).toBe(1);
    expect(sent).toHaveLength(ids.length);
    const body = JSON.stringify(sent);
    for (const leak of ["message", "Error:", ".step\"", "Tajny"]) expect(body).not.toContain(leak);
  });

  it("zrušení uživatelem se nehlásí", () => {
    const named = (name: string) => Object.assign(new Error("x"), { name });
    for (const n of ["AbortError", "CadCancelled", "RunCancelled", "MotionSuperseded"]) expect(isUserCancel(named(n))).toBe(true);
    expect(isUserCancel(new Error("chyba jádra"))).toBe(false);
    expect(isUserCancel(undefined)).toBe(false);
  });
});
