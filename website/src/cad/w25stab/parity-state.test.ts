/**
 * Vlna 25 kolo 14 (stab, bod 3): parita korpusu v prohlížeči odděluje stavový blok J/P/? a patičku hlášení z KONCE výstupu
 * `window.mncad.run` a obsah porovná se zlatým snímkem beze změny (e2e/lib/engine-parity-state.cjs). Tady: oddělí se
 * jen správně utvořený blok na konci, obsah zůstane celý, rozbitý nebo chybějící blok je nález – a hlavička, kterou
 * opravdu skládá engine (`withHeader`), projde.
 */
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { withHeader } from "../engine/agent-header";
import type { AgentState } from "../engine/agent-state";

type Split = { content: string; state: string[]; problems: string[] };
const SP = createRequire(import.meta.url)("../../../e2e/lib/engine-parity-state.cjs") as { splitState(out: string): Split };
const P = createRequire(import.meta.url)("../../../e2e/lib/engine-parity.cjs") as { compare(g: string, a: string): { ok: boolean; text: string } };

const CONTENT = ["✓ nový díl „Příruba“ – nová záložka", "✗ Zaoblení 1 (fillet): Zaoblení R2 nelze provést", "", "Dokument: „Příruba“ · díl"].join("\n");
const J = "J job=none verified=0 open=1 missing=0 cmd=fail solid=valid origin=undetermined export=none link=none rev=r·abc123";
const PL = "P po chybě: neobcházej – ulož poslední platnou revizi, označ BLOKOVÁNO, nahlas (mncad report) a pokračuj v MNCADu";
const ADV = "? feature.failed prvek se nepostavil: uprav jeho parametr → Stav prvku: ✓ / ⚠ / ✗";
const QUEUE = "ℹ ve frontě neodeslaných hlášení: 1 (automated browser)";

describe("parita korpusu: stavový blok za obsahem běhu (kolo 14)", () => {
  it("oddělí J, P, ? a patičku hlášení z konce; obsah = zlatý snímek beze změny", () => {
    const s = SP.splitState([CONTENT, J, PL, ADV, QUEUE].join("\n"));
    expect(s.problems).toEqual([]);
    expect(s.content).toBe(CONTENT);
    expect(s.state).toEqual([J, PL, ADV, QUEUE]);
    expect(P.compare(CONTENT, s.content).ok).toBe(true);
    // EN / DE patička a blok bez rady
    expect(SP.splitState([CONTENT, J, "P before export: …", "ℹ unsent reports in queue: 2 (offline)"].join("\n")).problems).toEqual([]);
    expect(SP.splitState([CONTENT, J, "P vor dem Export …", "ℹ nicht gesendete Meldungen in der Warteschlange: 1"].join("\n")).content).toBe(CONTENT);
  });

  it("patička přísného běhu: fronta + NEHLÁŠENO (58b-drawing-export-findings) i odesláno / oznámení se oddělí; fronta 2× je nález", () => {
    const NEH = "NEHLÁŠENO: 1 – chyby bez potvrzeného ID z fronty hlášení (odešle se příště, nebo mncad report)";
    const s = SP.splitState([CONTENT, J, PL, ADV, QUEUE, NEH].join("\n"));
    expect(s.problems).toEqual([]);
    expect(s.content).toBe(CONTENT);
    expect(s.state).toEqual([J, PL, ADV, QUEUE, NEH]);
    const en = SP.splitState([CONTENT, J, "P before export: …", "ℹ report sent: 1", "UNREPORTED: 0 – every error of the run has a confirmed report"].join("\n"));
    expect(en.problems).toEqual([]);
    expect(SP.splitState([CONTENT, J, PL, "NICHT GEMELDET: 2 – Fehler ohne bestätigte ID"].join("\n")).content).toBe(CONTENT);
    expect(SP.splitState([CONTENT, J, PL, QUEUE, QUEUE].join("\n")).problems.join(" ")).toMatch(/fronty hlášení víckrát/);
    // obecný řádek ℹ za P není patička → blok J/P se nenajde a obsah se neořízne
    expect(SP.splitState([CONTENT, J, PL, "ℹ něco jiného"].join("\n")).problems.join(" ")).toMatch(/chybí řádek/);
  });

  it("hlavička složená enginem (withHeader) projde a oddělí se celá", () => {
    const st = { header: [J, PL], advice: [{ code: "feature.failed", fix: "prvek se nepostavil", chapter: "Stav prvku" }] } as unknown as AgentState;
    const s = SP.splitState(withHeader(CONTENT, st));
    expect(s.problems).toEqual([]);
    expect(s.content).toBe(CONTENT);
    expect(s.state).toHaveLength(3);
  });

  it("chybějící / rozbitý blok je nález a obsah se pak neořízne (rozdíl se zlatým snímkem zůstane vidět)", () => {
    const noJ = SP.splitState([CONTENT, PL, ADV].join("\n"));
    expect(noJ.problems.join(" ")).toMatch(/chybí řádek J/);
    expect(P.compare(CONTENT, noJ.content).ok).toBe(false);
    const badJ = SP.splitState([CONTENT, "J job=none verified=2 open=0", PL].join("\n"));
    expect(badJ.problems.join(" ")).toMatch(/chybí řádek J/);
    const noP = SP.splitState([CONTENT, J].join("\n"));
    expect(noP.problems.join(" ")).toMatch(/chybí řádek P/);
    const twice = SP.splitState([CONTENT, J, PL, J, PL].join("\n"));
    expect(twice.problems.join(" ")).toMatch(/uvnitř obsahu/);
    const manyAdv = SP.splitState([CONTENT, J, PL, ...Array(7).fill(ADV)].join("\n"));
    expect(manyAdv.problems.join(" ")).toMatch(/rady/);
  });

  it("změna OBSAHU se dál pozná – oddělení bloku nic uvnitř obsahu nemaskuje", () => {
    const changed = CONTENT.replace("R2", "R3");
    const s = SP.splitState([changed, J, PL, QUEUE].join("\n"));
    expect(s.problems).toEqual([]);
    expect(P.compare(CONTENT, s.content).ok).toBe(false);
    // řádek P / ? uprostřed obsahu (ne na konci) zůstane obsahem
    const mid = [CONTENT, ADV, "✓ další řádek"].join("\n");
    expect(SP.splitState([mid, J, PL].join("\n")).content).toBe(mid);
  });
});
