/**
 * Vlna 24, kolo 6, stopa tc1 – R4O2-2: export skriptu nesmí záviset na Nastavení toho, kdo exportuje / čte.
 * Nový list při čtení skriptu bere obecné tolerance, drsnost, hrany, šablonu razítka, promítání a (bez kreslil v dokumentu)
 * autora z Nastavení ČTENÁŘE – skript je proto zapíše vždy. Dřív se porovnávaly s Nastavením exportujícího: list s tolerancí
 * „ISO 2768-f“ z Nastavení se zapsal bez řádku tolerance a u čtenáře s výchozím nastavením dostal „ISO 2768-mK“.
 */
import { afterEach, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { docToScript } from "../doc-script";
import { newSheet } from "../drawing-agent";
import { DEFAULT_SETTINGS, saveSettings, withDefaultShortcuts, type Settings } from "../settings";
import { emptyDoc, type CadDoc } from "../types";

const fresh = (): Settings => ({ ...DEFAULT_SETTINGS, shortcuts: withDefaultShortcuts() });
afterEach(() => saveSettings(fresh()));

/** díl s kvádrem a výkresem založeným pod Nastavením `s` (jako `výkres` v aplikaci / CLI) */
function partWithSheet(s: Partial<Settings>): CadDoc {
  saveSettings({ ...fresh(), ...s });
  const d = emptyDoc("Deska");
  d.features = [{ id: "b1", type: "box", name: "Kvádr 1", size: [40, 30, 10], position: [0, 0, 0], centered: false, mode: "add" } as never];
  d.drawings = [newSheet(d)];
  return d;
}
/** pole razítka, která skript nastaví (všechny řádky `výkres razítko …`) */
function titleFields(text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const op of parseAgentText(text).ops) {
    const o = op as { k: string; cmd?: { k?: string; fields?: Record<string, unknown> } };
    if (o.k === "drawingCmd" && o.cmd?.k === "title") Object.assign(out, o.cmd.fields);
  }
  return out;
}

describe("R4O2-2 – skript nese údaje listu z Nastavení", () => {
  it("tolerance, drsnost a hrany z Nastavení jsou ve skriptu i když se shodují s Nastavením exportujícího", () => {
    const d = partWithSheet({ tolerance: "ISO 2768-f", roughness: "Ra 1,6", edges: "ISO 13715 -0,5", author: "Tester", projection: "A", titleTemplate: "compact" });
    const s = docToScript(d);
    expect(s.text).toMatch(/nepředepsané="ISO 2768-f"/);
    expect(s.text).toMatch(/drsnost="Ra 1,6"/);
    expect(s.text).toMatch(/hrany="ISO 13715 -0,5"/);
    expect(s.text).toMatch(/kreslil=Tester|kreslil="Tester"/);
    expect(s.text).toMatch(/šablona=kompaktní/);
    expect(s.text).toMatch(/promítání A/);
    // čtenář s výchozím nastavením přečte tytéž hodnoty z řádků (ne ze svého Nastavení)
    saveSettings(fresh());
    expect(titleFields(s.text)).toMatchObject({ tolerance: "ISO 2768-f", roughness: "Ra 1,6", edges: "ISO 13715 -0,5", author: "Tester" });
  });
  it("výchozí hodnoty firmy se zapíšou také – čtenář s jiným Nastavením je nepřepíše", () => {
    const d = partWithSheet({});
    const s = docToScript(d);
    expect(s.text).toMatch(/nepředepsané="ISO 2768-mK"/);
    expect(s.text).toMatch(/drsnost="Ra 3,2"/);
    expect(s.text).toMatch(/hrany="ISO 13715 -0,3"/);
    expect(s.text).toMatch(/šablona=iso7200/);
    expect(s.text).toMatch(/promítání E/);
    saveSettings({ ...fresh(), tolerance: "ISO 2768-c", roughness: "Ra 6,3", projection: "A" });
    expect(titleFields(s.text)).toMatchObject({ tolerance: "ISO 2768-mK", roughness: "Ra 3,2", edges: "ISO 13715 -0,3" });
  });
  it("list bez volby promítání (starší soubor) = promítání E na řádku listu, volby listu se nezahodí (žádné „formát auto“)", () => {
    const d = partWithSheet({});
    const o: Record<string, unknown> = { ...(d.drawings![0].options as Record<string, unknown>), sheet: "A4", orientation: "portrait" };
    delete o.projection;
    d.drawings = [{ ...d.drawings![0], options: o as never }];
    const s = docToScript(d);
    expect(s.text).toMatch(/^výkres A4 na výšku .*promítání E$/m);
    expect(s.text).not.toMatch(/formát auto/);
    expect(s.notes.join(" ")).not.toMatch(/se nepodařilo zapsat/);
  });
  it("revize bez autora: kreslil listu stojí před tabulkou revizí – revize nedostane autora z Nastavení čtenáře", () => {
    const d = partWithSheet({ author: "" });
    d.drawings![0].meta = { ...d.drawings![0].meta, revision: "A", revisions: [{ rev: "A", date: "1.1.2026", note: "první", author: "" }] } as never;
    const s = docToScript(d);
    const ls = s.text.split("\n");
    expect(ls.indexOf('výkres razítko kreslil=""')).toBeGreaterThan(-1);
    expect(ls.indexOf('výkres razítko kreslil=""')).toBeLessThan(ls.findIndex((l) => l.startsWith("výkres revize A")));
    expect(s.notes.filter((n) => /nemá autora/.test(n))).toEqual([]);
    // čtenář s vyplněným kreslil: řádek revize přečte až po kreslil="" – autor revize zůstane prázdný
    saveSettings({ ...fresh(), author: "Čtenář" });
    const ops = parseAgentText(s.text).ops as { k: string; cmd?: { k?: string; fields?: Record<string, unknown> } }[];
    const iAuthor = ops.findIndex((o) => o.k === "drawingCmd" && o.cmd?.k === "title" && o.cmd.fields?.author === "");
    const iRev = ops.findIndex((o) => o.k === "drawingCmd" && o.cmd?.k === "rev");
    expect(iAuthor).toBeGreaterThan(-1);
    expect(iAuthor).toBeLessThan(iRev);
  });
  it("skript je stejný bez ohledu na Nastavení exportujícího", () => {
    const d = partWithSheet({ tolerance: "ISO 2768-f", roughness: "Ra 1,6" });
    const a = docToScript(d).text;
    saveSettings({ ...fresh(), tolerance: "ISO 2768-c", roughness: "Ra 12,5", edges: "ISO 13715 +0,2", projection: "A", titleTemplate: "toolmaker", author: "Jiný" });
    const b = docToScript(d).text;
    expect(b).toBe(a);
  });
});
