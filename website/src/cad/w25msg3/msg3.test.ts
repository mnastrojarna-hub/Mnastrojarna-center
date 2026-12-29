/**
 * Vlna 25 kolo 11 (stopa msg3) – jednotkové testy pravdivosti předávací zprávy a relace:
 *  - M3: úložiště zvolené hostitelem na jiném webu než stránka dlouhého odkazu → žádný náhradní dlouhý odkaz;
 *  - Z4: výslovné `předat blokováno` přísný režim nezastaví; zpráva běhu se STOP říká, že relace není uložená;
 *  - Z5: otisk skriptu z deníku zakázky – tentýž skript podruhé na otevřeném dokumentu se pozná;
 *  - Z8: celá kóta od zákazníka je ve zprávě i v tabulce PDF neznámá („↧?“);
 *  - bod 5: nezdůvodněné kóty jsou v seznamu otevřených bodů (jeden zdroj pro běh, zprávu i J);
 *  - bod 7: úvod zakázky v en/de bez české citace kapitol.
 * Bez sítě, bez jádra.
 */
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { foreignFallbackSite } from "./foreign-fallback";
import { agentBlockEntry, AGENT_BLOCK_DATA } from "./agent-block";
import { StrictState } from "../engine/strict";
import { codeEntry } from "../engine/codes";
import { scriptRepeat } from "./repeat-script";
import { parseAgentText } from "../agent";
import { appendJournal } from "../job";
import { newJob, jobStartText } from "../job-start";
import { askedText, dimLegendLines } from "../dim-source";
import { askLabel } from "./unknown-label";
import { unjustifiedPoints } from "./open-unjustified";
import { stopSessionLine } from "./stop-truth";
import { handoverMessage } from "../w25h/handover-message";
import { runAliasSink } from "../cli/out-dedupe";

afterEach(() => {
  setHostAssets({});
  setLang("cs");
});

describe("M3: bez uložení do zvoleného úložiště žádný odkaz ani QR na jiný web", () => {
  const cli = { page: "https://www.example.test/cad", store: "http://127.0.0.1:3984/cad/share/", linkPage: "https://www.example.test/cad" };
  it("úložiště hostitele na jiném webu než stránka → foreignFallbackSite = web stránky", () => {
    setHostAssets({ share: cli });
    expect(foreignFallbackSite({})).toBe("https://www.example.test");
    // výslovná stránka / úložiště od volajícího (API, testy) = beze změny
    expect(foreignFallbackSite({ base: "https://x.test/cad" })).toBeNull();
    expect(foreignFallbackSite({ store: null })).toBeNull();
  });
  it("prohlížeč (stránka i úložiště na témž webu) a hostitel bez úložiště = náhrada zůstává", () => {
    setHostAssets({ share: { page: "https://a.test/cad", store: "https://a.test/cad/share/" } });
    expect(foreignFallbackSite({})).toBeNull();
    setHostAssets({ share: { page: "https://a.test/cad", store: null } });
    expect(foreignFallbackSite({})).toBeNull();
    setHostAssets({});
    expect(foreignFallbackSite({})).toBeNull();
  });
});

describe("Z4: výslovné BLOKOVÁNO agentem", () => {
  it("handover.blocked s daty agenta přísný režim nezastaví; jiný ⚠ ano", () => {
    const blocked = { ...codeEntry("handover.blocked", { line: 8, args: [1, "MCAD neumí pevnostní výpočet"] }), data: AGENT_BLOCK_DATA };
    expect(agentBlockEntry(blocked)).toBe(true);
    const st = new StrictState(true);
    expect(st.hit([blocked], 8)).toBeFalsy();
    const plain = codeEntry("handover.blocked", { line: 8, args: [1, "x"] });
    expect(agentBlockEntry(plain)).toBe(false);
    expect(st.hit([plain], 8)).not.toBeNull();
  });
  it("zpráva z běhu se STOP říká, že relace není uložená; bez STOP nic navíc", () => {
    expect(stopSessionLine("J job=Z1 verified=0 open=1 missing=0 cmd=stop solid=valid origin=native export=none link=none rev=r")).toMatch(/^Relace: neuložena – běh skončil STOP/);
    expect(stopSessionLine("J job=Z1 verified=0 open=1 missing=0 cmd=ok solid=valid origin=native export=none link=none rev=r")).toBeNull();
    expect(stopSessionLine(null)).toBeNull();
  });
});

describe("Z5: tentýž skript podruhé na otevřeném dokumentu", () => {
  const script = ["kvádr 80 50 10", "díra 8 skrz v 20 25"];
  const doc = (rows: { line: number; cmd: string; at: string }[]) => {
    const job = newJob("model", "Deska", Date.UTC(2026, 11, 13));
    appendJournal(job, rows.map((r) => ({ ...r, result: "ok" as const })));
    return { job };
  };
  const ran = [
    { line: 1, cmd: script[0], at: "2026-12-13T10:00:00.000Z" },
    { line: 2, cmd: script[1], at: "2026-12-13T10:00:00.000Z" },
  ];
  it("deník má běh se stejnými řádky → opakování", () => {
    expect(scriptRepeat(doc(ran), script, parseAgentText(script.join("\n")).ops)).toEqual({ at: ran[0].at, lines: 2 });
  });
  it("jen nové řádky (--resume), jiný skript, skript bez tvořicích řádků, nový dokument = není opakování", () => {
    const next = ["", "", "výkres z modelu", "díra 5 skrz v 60 25"];
    expect(scriptRepeat(doc(ran), next, parseAgentText(next.join("\n")).ops)).toBeNull();
    const other = ["kvádr 90 50 10", "díra 8 skrz v 20 25"];
    expect(scriptRepeat(doc(ran), other, parseAgentText(other.join("\n")).ops)).toBeNull();
    const ro = ["zakázka stav", "měřit těleso"];
    expect(scriptRepeat(doc([{ line: 1, cmd: ro[0], at: "a" }, { line: 2, cmd: ro[1], at: "a" }]), ro, parseAgentText(ro.join("\n")).ops)).toBeNull();
    const fresh = ['nový díl "Deska 2"', ...script];
    expect(scriptRepeat(doc(ran), fresh, parseAgentText(fresh.join("\n")).ops)).toBeNull();
    expect(scriptRepeat({}, script, parseAgentText(script.join("\n")).ops)).toBeNull();
  });
});

describe("Z8: celá kóta od zákazníka je neznámá", () => {
  it("askedText / askLabel", () => {
    expect(askedText({ src: "customer", label: "↧5?" })).toBe("↧?");
    expect(askedText({ src: "customer", label: "6× Ø10 skrz" })).toBe("6× Ø? skrz");
    expect(askedText({ src: "estimate", label: "20?" })).toBe("20?");
    expect(askedText({ src: "customer", label: "Ø8 H7", part: "pos" })).toBe("Ø8 H7");
    expect(askLabel("↧5?", "customer", undefined)).toBe("↧?");
    expect(askLabel("↧5?", "estimate", undefined)).toBe("↧5?");
    expect(askLabel("Ø6 H7", "customer", "tol")).toBe("Ø6 H7");
  });
  it("tabulka „Kóty k potvrzení“ v PDF: zákazník bez zástupné hodnoty, odhad s hodnotou", () => {
    const doc = { dimSources: { v: 1 as const, entries: { "s1|a8": { src: "customer" as const, label: "↧5?" }, "s1|a2": { src: "estimate" as const, label: "20?", note: "souhlas: ano" } } }, drawings: [{ id: "s1", name: "List 1", options: {}, annotations: [] }] };
    const t = dimLegendLines(doc as never, "s1").join(" ");
    expect(t).toMatch(/↧\? dodá zákazník/);
    expect(t).toMatch(/20\? odhad/);
    expect(t).not.toMatch(/↧5/);
  });
  it("otázka ve zprávě: „kóta a8 „↧?“ – jaká je správná hodnota?“", () => {
    const d = { doc: "Deska", state: "k-potvrzeni", counts: { match: 1, mismatch: 0, missing: 1, illegible: 0, estimate: 0, change: 0, unjustified: 0 }, origin: "native", open: [], questions: [{ ann: "a8", label: askLabel("↧5?", "customer", undefined) }] };
    const m = handoverMessage(d as never, [], { j: null });
    expect(m).toMatch(/kóta a8 „↧\?“ – jaká je správná hodnota\?/);
    expect(m).not.toMatch(/↧5/);
  });
});

describe("bod 5: nezdůvodněné kóty v seznamu otevřených bodů", () => {
  it("unjustifiedPoints = texty ⚠ dim.unjustified (stejné, jaké hlásí běh)", () => {
    const rows = [{ ann: "a3", label: "60", status: "unjustified", note: "předloha tento rozměr nemá" }];
    const pts = unjustifiedPoints(rows as never);
    expect(pts.length).toBe(1);
    expect(pts[0]).toMatch(/a3/);
  });
});

describe("bod 6: jedno jméno výstupu v CLI složce", () => {
  it("závěr běhu bez vlastního PDF převezme jediný platný název dřívějšího běhu", async () => {
    const names: string[] = [];
    const target = { write: async (f: { name: string }) => (names.push(f.name), f as never) };
    const sink = runAliasSink(target as never, () => [], () => [{ name: "Lista_vykres.pdf", doc: "Lista", format: "pdf" }]);
    await sink.write({ name: "Lista výkres.pdf", mime: "application/pdf", data: new Uint8Array(), doc: "Lista", format: "pdf" });
    expect(names).toEqual(["Lista_vykres.pdf"]);
  });
});

describe("bod 7: úvod zakázky v jazyce agenta", () => {
  const job = newJob("model", "Plate", Date.UTC(2026, 11, 13));
  it("en / de: žádná česká citace kapitol, odkaz na pravidla v jazyce a cesta v jazyce", () => {
    for (const lang of ["en", "de"] as const) {
      setLang(lang);
      const t = jobStartText(job, lang).join("\n");
      expect(t).not.toMatch(/Výsledek: řádek předání|přečti je celé – text následuje/);
      expect(t).toMatch(lang === "en" ? /rezim-pro-agenty\.en\.md/ : /rezim-pro-agenty\.de\.md/);
      expect(t).toMatch(lang === "en" ? /Recommended path/ : /Empfohlener Weg|Weg/);
    }
  });
  it("cs: kapitoly dál citované celé", () => {
    setLang("cs");
    expect(jobStartText(job, "cs").join("\n")).toMatch(/přečti je celé – text následuje/);
  });
});
