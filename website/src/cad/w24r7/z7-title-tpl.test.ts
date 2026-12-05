/**
 * Vlna 24, kolo 7, stopa z7 – RES6-R4O2-2: export skriptu přehraje u čtenáře s jiným Nastavením TÝŽ list – i šablonu hlavičky.
 * Nový list (`výkres …` při čtení skriptu, drawing-agent.ts newSheet) bere výchozí POJMENOVANOU šablonu hlavičky z Nastavení
 * toho, kdo skript čte (logo, firma, kontroloval, druh razítka, …) – skript ji dřív nenesl ani neneutralizoval. Teď první list
 * výkresu dostane `výkres hlavička žádná` (odebere šablonu čtenáře), list pak nese jen šablonu a pole ze skriptu.
 * Přehrání: všechny řádky výkresu ze skriptu přes applyDrawingCmd (výpočet listu bez jádra – drawing-fixture.ts).
 */
import { afterEach, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import type { DrawingCmd } from "../agent-drawing";
import { docToScript } from "../doc-script";
import { applyDrawingCmd, newSheet, newSheetTitle } from "../drawing-agent";
import { fixtureCompute, plateDoc } from "../drawing-fixture";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, withDefaultShortcuts, type Settings } from "../settings";
import { applyTemplate, TEMPLATE_FIELDS, type TitleTemplateRec } from "../title-templates";
import type { CadDoc } from "../types";

const fresh = (): Settings => ({ ...DEFAULT_SETTINGS, shortcuts: withDefaultShortcuts() });
afterEach(() => saveSettings(fresh()));

const LOGO = { src: "data:image/png;base64,iVBORw0KGgo=", w: 40, h: 20 };
/** výchozí šablona hlavičky čtenáře (jiná firma, kontroloval, kreslil, druh razítka, logo) */
const READER_TPL: TitleTemplateRec = { name: "Hlavička čtenáře", template: "toolmaker", logo: LOGO, fields: { company: "Čtenář s.r.o.", customer: "Odběratel B", checkedBy: "K. Malý", author: "R. Čtenář" } };
const readerSettings = (): Settings => ({ ...fresh(), titleTemplates: [READER_TPL], titleTemplateDefault: READER_TPL.name });

/** údaje razítka, které nese šablona hlavičky (+ druh, logo, název šablony); prázdné = undefined */
function tplView(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of [...TEMPLATE_FIELDS, "template", "titleTpl", "tolTable", "name", "number", "revision", "roughness"]) {
    const v = meta[k];
    out[k] = v === "" || v === undefined || (Array.isArray(v) && !v.length) ? undefined : v;
  }
  const logo = meta.logo as { src?: string } | undefined;
  out.logo = logo?.src || undefined;
  return out;
}

/** všechny řádky výkresu skriptu přehrané nad dílem bez výkresu (pod Nastavením, které právě platí) */
async function replay(text: string, base: CadDoc): Promise<{ doc: CadDoc; errors: string[] }> {
  let d: CadDoc = { ...base, drawings: undefined, titleTemplates: undefined };
  const errors: string[] = [];
  for (const op of parseAgentText(text).ops) {
    if (op.k !== "drawingCmd") continue;
    try {
      d = (await applyDrawingCmd(d, op.cmd as DrawingCmd, fixtureCompute)).doc;
    } catch (e) {
      errors.push(String((e as Error).message ?? e));
    }
  }
  return { doc: d, errors };
}

describe("RES6-R4O2-2 – výchozí šablona hlavičky čtenáře se do přehraného listu nepromítne", () => {
  it("list bez šablony: čtenář s výchozí šablonou (firma, logo, kontroloval, kreslil, druh) dostane týž list", async () => {
    saveSettings(fresh());
    const d = plateDoc("Deska");
    d.drawings = [newSheet(d)];
    const s = docToScript(d);
    expect(s.text).toMatch(/^výkres hlavička žádná$/m);
    saveSettings(readerSettings());
    const r = await replay(s.text, d);
    expect(r.errors).toEqual([]);
    const got = tplView(r.doc.drawings![0].meta as Record<string, unknown>);
    expect(got).toEqual(tplView(d.drawings[0].meta as Record<string, unknown>));
    expect(got.company).toBeUndefined();
    expect(got.logo).toBeUndefined();
    expect(got.titleTpl).toBeUndefined();
  });
  it("list se šablonou dokumentu: přehraný list nese jen ji – pole navíc z výchozí šablony čtenáře nezůstanou", async () => {
    saveSettings(fresh());
    const d = plateDoc("Deska");
    const tpl: TitleTemplateRec = { name: "Firma", template: "compact", fields: { company: "Firma a.s." } };
    const sh = newSheet(d);
    const m = { ...(sh.meta as Record<string, unknown>) };
    applyTemplate(m, tpl);
    d.drawings = [{ ...sh, meta: m }];
    d.titleTemplates = [tpl];
    const s = docToScript(d);
    const ls = s.text.split("\n");
    expect(ls.indexOf("výkres hlavička žádná")).toBeGreaterThan(-1);
    expect(ls.indexOf("výkres hlavička žádná")).toBeLessThan(ls.indexOf('výkres hlavička použít "Firma"'));
    saveSettings(readerSettings());
    const r = await replay(s.text, d);
    expect(r.errors).toEqual([]);
    const got = tplView(r.doc.drawings![0].meta as Record<string, unknown>);
    expect(got).toEqual(tplView(d.drawings[0].meta as Record<string, unknown>));
    expect(got).toMatchObject({ company: "Firma a.s.", template: "compact", titleTpl: "Firma", customer: undefined, checkedBy: undefined, logo: undefined });
  });
  it("revize bez autora dostane kreslil listu, ne autora výchozí šablony čtenáře (žádná stojí před tabulkou revizí)", async () => {
    saveSettings(fresh());
    const d = plateDoc("Deska");
    d.props = { ...(d.props ?? {}), author: "J. Novák" };
    const sh = newSheet(d);
    d.drawings = [{ ...sh, meta: { ...(sh.meta as Record<string, unknown>), revision: "A", revisions: [{ rev: "A", date: "1.1.2026", note: "první vydání" }] } as never }];
    const s = docToScript(d);
    const ls = s.text.split("\n");
    expect(ls.indexOf("výkres hlavička žádná")).toBeLessThan(ls.findIndex((l) => l.startsWith("výkres revize A")));
    saveSettings(readerSettings());
    const r = await replay(s.text, d);
    expect(r.errors).toEqual([]);
    const meta = r.doc.drawings![0].meta as { author?: string; revisions?: { author?: string }[] };
    expect(meta.author).toBe("J. Novák");
    expect(meta.revisions?.[0]?.author ?? "J. Novák").toBe("J. Novák");
  });
  it("výkres hlavička žádná: odebere jen to, co šablona listu nastavila; list bez šablony = ℹ beze změny", async () => {
    saveSettings(readerSettings());
    const d = plateDoc("Deska");
    d.drawings = [newSheet(d)];
    const m0 = d.drawings[0].meta as Record<string, unknown>;
    expect(m0).toMatchObject({ company: "Čtenář s.r.o.", titleTpl: READER_TPL.name, template: "toolmaker" });
    // ručně doplněné pole, které šablona nenese, zůstane
    d.drawings = [{ ...d.drawings[0], meta: { ...m0, project: "Projekt X" } }];
    const cmd = parseAgentText("výkres hlavička žádná").ops[0] as { k: string; cmd: DrawingCmd };
    expect(cmd.cmd).toEqual({ k: "views", cmd: { op: "tpl", act: "none" } });
    const r1 = await applyDrawingCmd(d, cmd.cmd, fixtureCompute);
    const m1 = r1.doc.drawings![0].meta as Record<string, unknown>;
    const base = newSheetTitle(d);
    expect(tplView(m1)).toEqual(tplView({ ...base, project: "Projekt X" }));
    expect(r1.log.join("\n")).toMatch(/✓ razítko bez šablony hlavičky „Hlavička čtenáře“/);
    const r2 = await applyDrawingCmd(r1.doc, cmd.cmd, fixtureCompute);
    expect(r2.log.join("\n")).toMatch(/ℹ list nemá šablonu hlavičky/);
    expect(r2.doc.drawings![0].meta).toEqual(m1);
    // EN / DE a chybný zápis
    expect((parseAgentText("drawing title-template none").ops[0] as { cmd: DrawingCmd }).cmd).toEqual({ k: "views", cmd: { op: "tpl", act: "none" } });
    expect((parseAgentText("zeichnung kopfvorlage keine").ops[0] as { cmd: DrawingCmd }).cmd).toEqual({ k: "views", cmd: { op: "tpl", act: "none" } });
    expect(parseAgentText('výkres hlavička žádná "X"').errors.length).toBe(1);
    expect(loadSettings().titleTemplateDefault).toBe(READER_TPL.name); // Nastavení čtenáře se nemění
  });
});

// int4 (vlna 24 kolo 6/7): souhra z7 × tc1 – tc1 píše do skriptu hodnoty z Nastavení exportujícího (tolerance, drsnost, hrany,
// promítání, kreslil), z7 neutralizuje výchozí šablonu hlavičky čtenáře; po sloučení obou se do listu nepromítne nic z Nastavení čtenáře
describe("souhra s tc1 (zkušební sloučení): jiné Nastavení čtenáře VČETNĚ výchozí šablony", () => {
  it("tolerance, drsnost, hrany, druh, promítání, kreslil i šablona čtenáře se do listu nepromítnou", async () => {
    saveSettings({ ...fresh(), tolerance: "ISO 2768-f", roughness: "Ra 1,6", edges: "ISO 13715 -0,5", author: "Tester", projection: "A", titleTemplate: "compact" });
    const d = plateDoc("Deska");
    d.drawings = [newSheet(d)];
    const s = docToScript(d);
    saveSettings({ ...readerSettings(), tolerance: "ISO 2768-c", roughness: "Ra 12,5", edges: "ISO 13715 +0,2", author: "Jiný", projection: "E", titleTemplate: "iso7200" });
    const r = await replay(s.text, d);
    expect(r.errors).toEqual([]);
    expect(tplView(r.doc.drawings![0].meta as Record<string, unknown>)).toEqual(tplView(d.drawings[0].meta as Record<string, unknown>));
    expect((r.doc.drawings![0].options as { projection?: string }).projection).toBe("A");
  });
});
