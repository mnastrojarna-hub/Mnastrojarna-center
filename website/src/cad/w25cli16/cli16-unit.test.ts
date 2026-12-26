/**
 * Vlna 25 kolo 16 (stopa cli, CLI16-01 … CLI16-13): regresní testy pomocných modulů bez jádra. Syntetické názvy a čísla,
 * žádná síť (zpravodaj se netvoří; značka zakázky jen v dočasné složce).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { parseAgentText } from "../agent";
import { AGENT_CHEATSHEET } from "../agent-cheatsheet";
import { adviceFor } from "../engine/code-advice";
import { scriptNum } from "../doc-script";
import { normText } from "../reference/protocol";
import type { RunReport } from "../engine/protocol-types";
import type { AgentState } from "../engine/agent-state";
import { supersedeOlderDocOutputs } from "./doc-stale";
import { draftOutName } from "./draft-out";
import { hugeNumber } from "./huge-number";
import { denoise, denoiseDeep } from "./num-noise";
import { frameCanon } from "./frame-text";
import { concentricRadii, pickRadius } from "./callout-circle";
import { shortWithHeader } from "./header-budget";
import { interruptedState } from "./run-snapshot";
import { jobBeforeRun, markRunStartedJob } from "./run-job-marker";
import { titleDefaultsNote } from "./title-defaults-note";

const dirs: string[] = [];
const tmp = (p: string) => {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `cli16-${p}-`)));
  dirs.push(d);
  return d;
};
afterAll(() => {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
});
afterEach(() => setLang("cs"));

describe("CLI16-01 starší výstupy dokumentu po nové revizi", () => {
  it("STEP / PDF staré revize se přejmenují, zapsané tímto během a neznámá revize zůstanou", () => {
    const root = tmp("stale");
    for (const n of ["Deska.mncad", "Deska.step", "Deska_vykres.pdf", "Jiny.step", "Deska.stl"]) fs.writeFileSync(path.join(root, n), n);
    const man = {
      "Deska.mncad": { rev: "r·bbbbbb", sha256: "1", doc: "Deska", format: "mncad" },
      "Deska.step": { rev: "r·aaaaaa", sha256: "2", doc: "Deska", format: "step" },
      "Deska_vykres.pdf": { rev: "r·aaaaaa", sha256: "3", doc: "Deska", format: "pdf" },
      "Jiny.step": { rev: "r·cccccc", sha256: "4", doc: "Jiny", format: "step" },
      "Deska.stl": { rev: null, sha256: "5", doc: "Deska", format: "stl" },
    };
    const out = supersedeOlderDocOutputs(root, man, [{ name: "Deska.mncad", doc: "Deska", format: "mncad" }]);
    expect(out.map((x) => x.name).sort()).toEqual(["Deska.step", "Deska_vykres.pdf"]);
    expect(fs.existsSync(path.join(root, "Deska.step"))).toBe(false);
    expect(fs.existsSync(path.join(root, "Deska_vykres.pdf"))).toBe(false);
    for (const x of out) {
      expect(x.to).toMatch(/stará revize/);
      expect(fs.existsSync(path.join(root, x.to))).toBe(true);
      expect(man[x.to as keyof typeof man]).toMatchObject({ superseded: true });
    }
    expect(fs.existsSync(path.join(root, "Jiny.step"))).toBe(true); // jiný dokument
    expect(fs.existsSync(path.join(root, "Deska.stl"))).toBe(true); // neznámá revize se nepřejmenuje
  });
  it("výstup zapsaný tímto během (nová revize) se nepřejmenuje", () => {
    const root = tmp("stale2");
    for (const n of ["Deska.mncad", "Deska.step"]) fs.writeFileSync(path.join(root, n), n);
    const man = { "Deska.mncad": { rev: "r·bbbbbb", sha256: "1", doc: "Deska", format: "mncad" }, "Deska.step": { rev: "r·bbbbbb", sha256: "2", doc: "Deska", format: "step" } };
    expect(supersedeOlderDocOutputs(root, man, [{ name: "Deska.mncad", doc: "Deska", format: "mncad" }, { name: "Deska.step", doc: "Deska", format: "step" }])).toEqual([]);
  });
});

describe("CLI16-02 název 2D výstupu podle dokumentu", () => {
  it("týž název z jiného dokumentu v jednom běhu = „ (2)“ a ℹ; týž dokument znovu = týž název", () => {
    const sink = {};
    expect(draftOutName(sink, "Profil.dxf", "Profil A")).toEqual({ name: "Profil.dxf", note: null });
    expect(draftOutName(sink, "Profil.dxf", "Profil A").name).toBe("Profil.dxf");
    const b = draftOutName(sink, "Profil.dxf", "Profil B");
    expect(b.name).toBe("Profil (2).dxf");
    expect(b.note).toContain("Profil A");
    expect(draftOutName({}, "Profil.dxf", "Profil B").name).toBe("Profil.dxf"); // jiný běh = nová evidence
  });
});

describe("CLI16-03 přerušený běh: hlavička P s pokračováním", () => {
  const rep = (): RunReport => ({ v: 1, ok: false, strict: false, ms: 1, lang: "cs", counts: { lines: 5, ops: 3, ok: 2, notes: 0, warnings: 0, errors: 1 }, entries: [{ line: 3, level: "error", code: "run.timeout", text: "časový limit" }], docs: [], files: [], timing: [], peakMB: 1, protocol: "" }) as unknown as RunReport;
  const script = "a\nb\nc\nd\ne";
  it("snímek po řádku 2 → pokračuj řádky 3–5 s --resume; J a ? zůstanou", () => {
    const r = interruptedState(rep(), { line: 2, session: new Uint8Array(1), doc: { name: "Deska", features: [] } as never }, script, false, "o/session.mncad-ws");
    const h = r.agent!.header;
    expect(h[0]).toMatch(/^J /);
    expect(h[1]).toMatch(/^P běh nedokončen – relace uložena po řádku 2: pokračuj řádky 3–5 skriptu s --resume o\/session\.mncad-ws/);
    expect(r.agent!.advice.some((a) => a.code === "run.timeout")).toBe(true);
  });
  it("bez snímku: relace se neuložila / --resume beze změny", () => {
    expect(interruptedState(rep(), undefined, script, false, "s").agent!.header[1]).toMatch(/relace se neuložila/);
    expect(interruptedState(rep(), undefined, script, true, "s").agent!.header[1]).toMatch(/relace z --resume zůstala beze změny/);
  });
});

describe("CLI16-04 tahák a výchozí hodnoty razítka", () => {
  it("tahák netvrdí „jinak export ✗“ u drsnosti a hran, uvádí výchozí z Nastavení; ≤ 5 kB", () => {
    expect(AGENT_CHEATSHEET.cs).toContain("Ra 3,2, hrany ISO 13715 = výchozí z Nastavení, potvrď");
    expect(AGENT_CHEATSHEET.en).toContain("Settings defaults");
    for (const l of ["cs", "en", "de"] as const) expect(new TextEncoder().encode(AGENT_CHEATSHEET[l]).length).toBeLessThanOrEqual(5120);
  });
  it("ℹ výchozí údaje razítka k listu (titleDefaultsNote) – vyplněné z Nastavení, ne ze zadání", () => {
    const meta = { prefDefaults: ["tolerance", "roughness", "edges"], tolerance: "ISO 2768-mK", roughness: "Ra 3,2", edges: "ISO 13715 -0,3" };
    const n = titleDefaultsNote({ drawings: [{ id: "s1", name: "List 1", meta }] });
    expect(n).toMatch(/výchozí údaje z Nastavení firmy/);
    expect(n).toContain("ISO 2768-mK");
    expect(n).toContain("Ra 3,2");
    // potvrzené (výslovně zadané) buňky ℹ nedostanou
    expect(titleDefaultsNote({ drawings: [{ id: "s1", name: "List 1", meta: { tolerance: "ISO 2768-mK" } }] })).toBeNull();
    // dva listy: text s názvem listu; filtr podle id
    const two = titleDefaultsNote({ drawings: [{ id: "a", name: "A", meta }, { id: "b", name: "B", meta }] }, ["b"]);
    expect(two).not.toMatch(/List „A“/);
  });
});

describe("CLI16-05 zpět v CLI", () => {
  it("tahák zpět/undo/rückgängig nenabízí; history.empty má vlastní radu s opravou prvku", () => {
    expect(AGENT_CHEATSHEET.cs).not.toMatch(/`zpět`/);
    expect(AGENT_CHEATSHEET.en).not.toMatch(/`undo`/);
    expect(AGENT_CHEATSHEET.de).not.toMatch(/`rückgängig`/);
    const a = adviceFor("history.empty")!;
    expect(a.fix).toMatch(/smazat poslední/);
    expect(a.fix).toMatch(/--resume/);
  });
});

describe("CLI16-06 kapitola rady v jazyce běhu", () => {
  it("en/de: přeložený název kapitoly + původní nadpis návodu; cs beze změny", () => {
    expect(adviceFor("msg.error")!.chapter).toBe("Zpětná vazba a doporučený postup pro agenta");
    setLang("en");
    const en = adviceFor("history.empty")!.chapter;
    expect(en).toMatch(/^Editing an existing model – in the guide “Úpravy existujícího modelu”$/);
    expect(adviceFor("msg.error")!.chapter).toMatch(/^Feedback and the recommended procedure for an agent/);
    setLang("de");
    expect(adviceFor("out.stale-doc")!.chapter).toMatch(/^Ausgaben von der Konsole ohne Dialoge – in der Anleitung „Výstupy z konzole bez dialogů“$/);
  });
});

describe("CLI16-07 stručný protokol: ✗ před obecnými radami", () => {
  it("vybere nejvíc řádků rady, při kterém jsou vidět všechna ✗ i ⚠", () => {
    const entries = [1, 2, 3, 4].map((l) => ({ line: l, level: "error", code: "op.failed", text: "x" })).concat([{ line: 5, level: "warn", code: "feature.warning", text: "w" }]);
    const r = { entries } as unknown as RunReport;
    const agent = { header: ["J job=none", "P po chybě"], advice: [1, 2, 3, 4, 5, 6].map((i) => ({ code: `c${i}`, fix: "r".repeat(300), chapter: "k" })) } as unknown as AgentState;
    // simulace: každý řádek ✗/⚠ ~200 B, místo je jen pro tolik řádků, kolik dovolí rozpočet
    const short = (budget: number) => {
      const lines: string[] = [];
      let used = 0;
      for (const e of entries) {
        const l = `${e.level === "error" ? "✗" : "⚠"} L${e.line} ${"t".repeat(190)}`;
        if (used + l.length + 1 > budget) break;
        lines.push(l);
        used += l.length + 1;
      }
      return { text: lines.join("\n") };
    };
    const { s, shown } = shortWithHeader(r, agent, 2048, short);
    expect(s.text.split("\n").filter((l) => l.startsWith("✗ ")).length).toBe(4);
    expect(s.text.split("\n").filter((l) => l.startsWith("⚠ ")).length).toBe(1);
    expect(shown).toBeLessThan(6);
  });
});

describe("CLI16-09 nereálně velké číslo", () => {
  it("✗ parse.error místo tichého zaokrouhlení; razítko a texty v uvozovkách smí mít dlouhé číslo", () => {
    expect(hugeNumber("kvádr 99999999999999999999 60 12")).toBe("99999999999999999999");
    expect(hugeNumber("díra 5 skrz v 1234567890 10")).toBe("1234567890");
    expect(hugeNumber("prvek hole position=25;30;12345678901")).toBe("12345678901");
    expect(hugeNumber("kvádr 100 60 12")).toBeNull();
    expect(hugeNumber("kvádr 999999999 60 12")).toBeNull(); // 999 km – ještě číslo, které jde zapsat přesně
    expect(hugeNumber('výkres razítko číslo=1234567890123')).toBeNull();
    expect(hugeNumber('nový díl "Díl 12345678901234"')).toBeNull();
    // integrace kola 16: desetinná čárka s dlouhým desetinným rozvojem není velké číslo (π/2 rad v lidském zadání)
    expect(hugeNumber("rotovat 1,5707963267948966 rad")).toBeNull();
    expect(hugeNumber("pole kruhové 6 úhel 6,283185307179586 rad osa Z")).toBeNull();
    expect(hugeNumber("otočit o -0,654498469498 rad kolem X")).toBeNull();
    expect(hugeNumber("kvádr 12345678901,5 60 12")).toBe("12345678901");
    const p = parseAgentText('nový díl "A"\nkvádr 99999999999999999999 60 12');
    expect(p.errors).toHaveLength(1);
    expect(p.errors[0].line).toBe(2);
    expect(p.errors[0].message).toMatch(/nereálně velké/);
  });
});

describe("CLI16-10 zakázka začatá během si zapíše značku", () => {
  const docWithJob = (dir: string, job: string, ended?: string) => fs.writeFileSync(path.join(dir, "Deska.mncad"), JSON.stringify({ v: 1, name: "Deska", features: [], job: { id: job, kind: "redraw", journal: [], ...(ended ? { ended } : {}) } }));
  it("zakázka nová v tomto běhu → značka v pracovní složce (via marker), ℹ řádek", () => {
    const cwd = tmp("job");
    const out = path.join(cwd, "o");
    fs.mkdirSync(out);
    const pre = jobBeforeRun(cwd, out);
    expect(pre).toBeNull();
    docWithJob(out, "Z20990101-abcd");
    const line = markRunStartedJob({ cwd, env: { MNCAD_REPORT_URL: "http://127.0.0.1:9/" }, entry: path.join(cwd, "mncad.mjs") }, out, pre, { version: "0.0.0-test", defaultUrl: "http://127.0.0.1:9/" });
    expect(line).toMatch(/Z20990101-abcd začatá v tomto běhu/);
    const m = JSON.parse(fs.readFileSync(path.join(cwd, ".mncad-zakazka.json"), "utf8")) as { job: string; kind: string; out: string };
    expect(m).toMatchObject({ job: "Z20990101-abcd", kind: "redraw", out });
  });
  it("zakázka běžela už před během (smazaná značka) → značka se nezapíše (kit.marker-missing platí dál)", () => {
    const cwd = tmp("job2");
    const out = path.join(cwd, "o");
    fs.mkdirSync(out);
    docWithJob(out, "Z20990101-beef");
    const pre = jobBeforeRun(cwd, out);
    expect(pre).toBe("Z20990101-beef");
    expect(markRunStartedJob({ cwd, env: {}, entry: path.join(cwd, "mncad.mjs") }, out, pre, { version: "t", defaultUrl: "http://127.0.0.1:9/" })).toBeNull();
    expect(fs.existsSync(path.join(cwd, ".mncad-zakazka.json"))).toBe(false);
  });
  it("ukončená zakázka nebo cizí značka v pracovní složce → nic", () => {
    const cwd = tmp("job3");
    const out = path.join(cwd, "o");
    fs.mkdirSync(out);
    docWithJob(out, "Z20990101-0001", "2099-01-01T00:00:00Z");
    expect(markRunStartedJob({ cwd, env: {}, entry: "x" }, out, null, { version: "t", defaultUrl: "u" })).toBeNull();
  });
});

describe("CLI16-11 protokol 1 : 1 nezávislý na jazyku výstupu", () => {
  it("pevné texty rámu ve všech jazycích = týž klíč", () => {
    const c = (s: string) => frameCanon(normText(s), normText);
    expect(c("Dimensions in mm")).toBe(c("Rozměry v mm"));
    expect(c("Bemaßung in mm") === c("Rozměry v mm") || c("Maße in mm") === c("Rozměry v mm")).toBe(true);
    expect(c("Váš partner ve strojírenství")).toBe(normText("Váš partner ve strojírenství"));
    expect(c("Your partner in engineering")).toBe(c("Váš partner ve strojírenství"));
    expect(c("libovolný text 8 (ploché dno)")).toBe(normText("libovolný text 8 (ploché dno)"));
  });
});

describe("CLI16-12 popis zahloubené díry míří na vnější kružnici", () => {
  it("ze soustředných kružnic se vybere průměr podle čísla popisu", () => {
    const circles = [{ c: [10, 10] as const, r: 5.5 }, { c: [10, 10] as const, r: 3.4 }, { c: [40, 10] as const, r: 3.4 }];
    const rs = concentricRadii(circles[0], circles);
    expect(rs).toEqual([3.4, 5.5]);
    expect(pickRadius(rs, 1, 6.8, 5.5)).toBe(3.4); // „2× Ø6,8 skrz“ → Ø6,8, ne Ø11
    expect(pickRadius(rs, 1, 11, 5.5)).toBe(5.5);
    expect(pickRadius(rs, 2, 6.8, 5.5)).toBe(5.5); // měřítko 2:1: kružnice r 5,5 v listu = Ø5,5 skutečně – nejblíž 6,8
    expect(pickRadius([5.5], 1, 6.8, 5.5)).toBe(5.5);
  });
});

describe("CLI16-13 export skript bez šumu plovoucí čárky", () => {
  it("12.000000000000002 → 12; skutečná desetinná místa zůstanou", () => {
    expect(scriptNum(10 + 2.0000000000000018)).toBe("12");
    expect(scriptNum(12.000000000000002)).toBe("12");
    expect(scriptNum(0.1 + 0.2)).toBe("0.3");
    expect(scriptNum(6.8)).toBe("6.8");
    expect(scriptNum(1 / 3)).toBe(String(1 / 3)); // dlouhé číslo není šum – zápis zůstane přesný (doc-script.test)
    expect(scriptNum(12.0001)).toBe("12.0001");
    expect(denoise(1e-20)).toBe(1e-20);
    expect(denoise(1 / 3)).toBe(1 / 3);
    expect(denoise(0.1 + 0.2)).toBe(0.3);
    expect(denoiseDeep({ p: [25, 30, 12.000000000000002], d: 6.8 })).toEqual({ p: [25, 30, 12], d: 6.8 });
  });
});
