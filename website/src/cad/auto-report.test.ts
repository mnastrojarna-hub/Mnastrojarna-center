/** Automatické hlášení (vlna 25 hl, HL-1 až HL-5): maskování, otisk, fronta, obejití – bez sítě (podvržený transport). */
import { describe, expect, it } from "vitest";
import { AutoReporter, browserReportTarget, candidatesFromRun, featureOf, importOnLine, maskCommand, maskProse, memoryStore, nodeReportTarget, type AutoTransport } from "./auto-report";
import { parseIssueLine } from "./agent-issue";
import type { Entry, RunReport } from "./engine/protocol-types";
import { CAD_ISSUE_ENDPOINT, parseCadIssue, type CadIssueRequest } from "./issue-report";

/** syntetické tajné údaje – žádný z nich se nesmí objevit v hlášení */
const SECRET_WORDS = ["Hřídel", "Novák", "Novak", "Firma", "Zakazky", "vykres", "kolo", "Kryt", "Gehäuse", "Müller", "jan", "abcdefghijklmnop", "Tajné", "PROJ", "secretpart", "example"];

/**
 * Kolo 17c – ROZHODNUTÍ MAJITELE 19. 12. 2026: řádek příkazu jde do hlášení CELÝ; maskují se jen tajemství a přímé
 * kontakty (redactSecrets). [vstup, očekávaný výstup]
 */
const TRICKY: [string, string][] = [
  ['nový díl "Hřídel 2024-A"', 'nový díl "Hřídel 2024-A"'],
  ['otevřít "C:\\Zakazky\\Firma s.r.o\\vykres.step"', 'otevřít "C:\\Zakazky\\Firma s.r.o\\vykres.step"'],
  ["otevřít /home/jan/zak/kolo.stp", "otevřít /home/<user>/zak/kolo.stp"],
  ['otevřít "C:\\Users\\Petr\\x.step"', 'otevřít "C:\\Users\\<user>\\x.step"'],
  ["kvádr 100 50 20 těleso „Víko Novák“", "kvádr 100 50 20 těleso „Víko Novák“"],
  ["sdílet https://example.test/cad/s#abc123", "sdílet https://example.test/cad/s#<secret>"],
  ["poznámka jan.novak@firma.example", "poznámka <email>"],
  ["poznámka volat +420 777 123 456", "poznámka volat <phone>"],
  ["poznámka zakázka 2024-001537", "poznámka zakázka 2024-001537"],
  ["díra 6,8 skrz v 10 20 závit M8", "díra 6,8 skrz v 10 20 závit M8"],
  ["kvádr 10 10 10 # díl pro Firma XY", "kvádr 10 10 10 # díl pro Firma XY"],
  ["vazba shodně e3.a e4.b", "vazba shodně e3.a e4.b"],
  ["barva #e03930", "barva #e03930"],
  ["poznámka Bearer abcdefghijklmnop123", "poznámka Bearer <token>"],
  ['{"type":"box","name":"Kryt Novák","w":10}', '{"type":"box","name":"Kryt Novák","w":10}'],
  ['new part "Gehäuse Müller"', 'new part "Gehäuse Müller"'],
  ["otevřít PROJ-secretpart.dxf", "otevřít PROJ-secretpart.dxf"],
  ["tolerance H7/g6 Ø20 R10 M18×1,5", "tolerance H7/g6 Ø20 R10 M18×1,5"],
  ["skica XY: obdélník 40 20 v 0 0", "skica XY: obdélník 40 20 v 0 0"],
];

function run(entries: Partial<Entry>[], o: Partial<RunReport> = {}): RunReport {
  const full = entries.map((e) => ({ line: null, level: "error", text: "x", ...e })) as Entry[];
  return {
    v: 1,
    ok: !full.some((e) => e.level === "error"),
    strict: false,
    ms: 1234,
    lang: "cs",
    counts: { lines: 3, ops: 3, ok: 1, notes: 0, warnings: full.filter((e) => e.level === "warn").length, errors: full.filter((e) => e.level === "error").length },
    entries: full,
    docs: [{ ref: "D1", name: "Hřídel Novák", kind: "part", main: true, solids: 1, free: 0, valid: false, features: { ok: 2, warn: 0, error: 1 } }],
    files: [],
    timing: [],
    peakMB: 1,
    protocol: "",
    ...o,
  };
}

const ids = () => {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
};

function fakeTransport(fail = false): AutoTransport & { calls: CadIssueRequest[] } {
  const calls: CadIssueRequest[] = [];
  const t = (async (req: CadIssueRequest) => {
    calls.push(req);
    if (fail) throw new Error("offline");
    return { id: req.p_request_id };
  }) as AutoTransport & { calls: CadIssueRequest[] };
  t.calls = calls;
  return t;
}

const noSecrets = (s: string) => {
  for (const w of SECRET_WORDS) expect(s.toLowerCase(), `„${w}“ v „${s}“`).not.toContain(w.toLowerCase());
};

describe("maskCommand – řádek celý, jen tajemství a kontakty (kolo 17c)", () => {
  it.each(TRICKY)("%s", (input, want) => {
    const m = maskCommand(input);
    expect(m).toBe(want);
    // každý výsledek projde přísnou kontrolou příjmu (bez řídicích znaků, tajemství, odkazů s #)
    expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: { kind: "bug", source: "cli", version: "1", operation: m || "-", expected: "a", actual: "b" } })).not.toThrow();
  });

  it("čísla, klíčová slova i název souboru zůstanou", () => {
    expect(maskCommand("rotovat 360 osa Y odebrat")).toBe("rotovat 360 osa Y odebrat");
    expect(maskCommand('otevřít "a.step"')).toBe('otevřít "a.step"');
  });

  it("volný text zádrhele: text zůstane (rozhodnutí majitele, kolo 17b), jen e-mail a domovská složka pryč", () => {
    const m = maskProse('pole kolem osy nejde vybrat u dílu "Hřídel Novák" ze souboru /home/jan/x/kolo.step, jan@firma.example, díl ABC-12345');
    expect(m).toBe('pole kolem osy nejde vybrat u dílu "Hřídel Novák" ze souboru /home/<user>/x/kolo.step, <email>, díl ABC-12345');
  });

  it("typ prvku a import", () => {
    expect(featureOf("rotovat 360")).toBe("rotovat");
    expect(featureOf("2d čára 0,0 10,0")).toBe("2d:cara");
    expect(importOnLine('otevřít "a.step"')).toEqual({ kind: "body", ext: "step" });
    expect(importOnLine('2d otevřít "list.dxf"')).toEqual({ kind: "sheet", ext: "dxf" });
    expect(importOnLine('předloha "list.dxf"')).toBeNull();
    expect(importOnLine('otevřít "a.mncad"')).toBeNull();
  });
});

describe("candidatesFromRun", () => {
  it("✗ dá hlášení ve tvaru cad_agent_submit_report bez názvů", () => {
    const script = 'nový díl "Hřídel Novák"\nrotovat 360 osa Y\nstav';
    const c = candidatesFromRun(run([{ line: 2, level: "error", code: "feature.failed", text: "prvek „Hřídel Novák“ selhal", doc: "Hřídel Novák" }]), { script, path: "cli", source: "cli", version: "1.2.3" });
    expect(c).toHaveLength(1);
    const r = c[0].report;
    expect(r).toMatchObject({ kind: "bug", source: "cli", version: "1.2.3", code: "feature.failed", step: 2, duration_ms: 1234 });
    expect(r.operation).toBe("rotovat 360 osa Y · path=cli");
    expect(r.actual).toContain("feature=rotovat");
    expect(r.actual).toContain("solids=1");
    expect(r.actual).toContain("valid=0");
    // vlna 26 (Q26-05): text hlášky jde do hlášení celý (rozhodnutí majitele z kola 17c – maskují se jen tajemství a kontakty);
    // dřív tu byl „prvek „*“ se nepostavil: *“, protože vlastní text šabloně kódu neodpovídal – hlášení bez obsahu
    expect(r.actual).toContain("prvek „Hřídel Novák“ selhal");
    noSecrets(JSON.stringify({ ...r, actual: r.actual.replace("prvek „Hřídel Novák“ selhal", "") }));
    expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: r })).not.toThrow();
  });

  it("STOP a pád jsou blocker, zrušení friction", () => {
    const script = "kvádr 10 10 10\nrotovat 360";
    const c = candidatesFromRun(run([{ line: 2, level: "warn", code: "feature.warning" }, { line: null, level: "error", code: "run.crash" }, { line: null, level: "error", code: "run.cancelled" }], { stopped: { line: 2, code: "feature.warning" }, strict: true }), { script, path: "api", source: "http", version: "1" });
    expect(c.map((x) => [x.report.code, x.report.kind])).toEqual([
      ["feature.warning", "blocker"],
      ["run.crash", "blocker"],
      ["run.cancelled", "friction"],
    ]);
    expect(c[1].report.operation).toBe("(api) · path=api");
  });
});

describe("AutoReporter", () => {
  const script = 'nový díl "Hřídel"\nrotovat 360 osa Y';
  const bad = () => run([{ line: 2, level: "error", code: "feature.failed" }]);

  it("odešle jednou, opakování se jen počítá, oznámení jen poprvé", async () => {
    const t = fakeTransport();
    const store = memoryStore();
    const r = new AutoReporter({ source: "cli", version: "1", store, transport: t, uuid: ids() });
    const a = await r.observe(bad(), { script, path: "cli" });
    expect(a.sent).toBe(1);
    expect(a.lines.join("\n")).toContain("MNCAD odeslal hlášení chyby");
    const b = await r.observe(bad(), { script: script.replace("360", "180"), path: "cli" });
    expect(b.sent).toBe(0);
    expect(b.repeated).toBe(1);
    expect(b.lines.join("\n")).not.toContain("MNCAD odeslal hlášení chyby");
    expect(t.calls).toHaveLength(1);
    expect(store.data!.seen[Object.keys(store.data!.seen)[0]].count).toBe(2);
  });

  it("selhání sítě nezastaví práci: hlášení čeká ve frontě a odejde příště", async () => {
    const store = memoryStore();
    const down = new AutoReporter({ source: "browser", version: "1", store, transport: fakeTransport(true), uuid: ids() });
    const a = await down.observe({ ...bad(), strict: true }, { script, path: "console" });
    expect(a.sent).toBe(0);
    expect(a.queued).toBe(1);
    expect(a.unreported).toBe(1);
    expect(a.lines.join("\n")).toContain("NEHLÁŠENO: 1");
    expect(store.data!.queue).toHaveLength(1);
    const up = fakeTransport();
    const again = new AutoReporter({ source: "browser", version: "1", store, transport: up, uuid: ids() });
    const b = await again.observe(run([]), { script: "stav", path: "console" });
    expect(b.sent).toBe(1);
    expect(up.calls[0].p_report.code).toBe("feature.failed");
    expect(store.data!.queue).toHaveLength(0);
  });

  it("bez transportu (test, vývojová verze) se jen ukládá do fronty", async () => {
    const store = memoryStore();
    const r = new AutoReporter({ source: "cli", version: "0.0.0-dev", store, transport: null, offlineReason: "development build", uuid: ids() });
    const a = await r.observe(bad(), { script, path: "cli" });
    expect(a.sent).toBe(0);
    expect(a.lines.join("\n")).toContain("development build");
    expect(store.data!.queue).toHaveLength(1);
  });

  it("vypnutí: volba hostitele nic nesestaví, nahlásit vyp zastaví odesílání", async () => {
    const t = fakeTransport();
    const store = memoryStore();
    const off = new AutoReporter({ source: "cli", version: "1", store, transport: t, optOut: true, uuid: ids() });
    expect((await off.observe(bad(), { script, path: "cli" })).sent).toBe(0);
    expect(store.data).toBeNull();
    const r = new AutoReporter({ source: "cli", version: "1", store, transport: t, uuid: ids() });
    const a = await r.observe(run([{ line: 1, level: "note", code: "report.off" }, { line: 2, level: "error", code: "feature.failed" }], { strict: true }), { script: "nahlásit vyp\nrotovat 360", path: "cli" });
    expect(a.sent).toBe(0);
    expect(a.lines.join("\n")).toContain("NEHLÁŠENO: 1");
    expect(t.calls).toHaveLength(0);
    expect(r.enabled).toBe(false);
    await r.observe(run([{ line: 1, level: "note", code: "report.on" }]), { script: "nahlásit zap", path: "cli" });
    expect(r.enabled).toBe(true);
  });

  it("✗ bez řádku na konci dalšího běhu (stav otevřeného dílu) známé selhání znovu nehlásí; neznámé ano", async () => {
    const t = fakeTransport();
    const r = new AutoReporter({ source: "browser", version: "1", store: memoryStore(), transport: t, uuid: ids() });
    // jeden běh: ✗ u řádku + táž chyba bez řádku na konci → jedno hlášení
    await r.observe(run([{ line: 2, level: "error", code: "feature.failed" }, { line: null, level: "error", code: "feature.failed" }]), { script, path: "console" });
    expect(t.calls).toHaveLength(1);
    // další běh nad týmž dílem: jen ozvěna bez řádku → nic
    const echo = await r.observe(run([{ line: null, level: "error", code: "feature.failed" }]), { script: "nahlásit stav", path: "api" });
    expect(t.calls).toHaveLength(1);
    expect(echo.unreported).toBe(0);
    // jiný kód bez řádku (např. načtený vadný dokument) se nahlásí
    await r.observe(run([{ line: null, level: "error", code: "mate.lost" }]), { script: "stav", path: "api" });
    expect(t.calls.map((c) => c.p_report.code)).toEqual(["feature.failed", "mate.lost"]);
  });

  it("podezření na obejití: selhání a potom import hotového tělesa (dva běhy i jeden běh)", async () => {
    const t = fakeTransport();
    const r = new AutoReporter({ source: "cli", version: "1", store: memoryStore(), transport: t, uuid: ids() });
    await r.observe(bad(), { script, path: "cli" });
    await r.observe(run([]), { script: 'otevřít "hotove-kolo.step"', path: "cli" });
    const bypass = t.calls.find((c) => c.p_report.code === "bypass.suspected");
    expect(bypass?.p_report.kind).toBe("blocker");
    expect(bypass?.p_report.actual).toContain("failed=feature.failed");
    // kolo 17c (rozhodnutí majitele): název souboru zakázky v řádku příkazu zůstane
    expect(bypass?.p_report.operation).toContain('otevřít "hotove-kolo.step"');
    // jeden běh: selhání na ř. 1, převzatý list na ř. 2
    const t2 = fakeTransport();
    const r2 = new AutoReporter({ source: "http", version: "1", store: memoryStore(), transport: t2, uuid: ids() });
    await r2.observe(run([{ line: 1, level: "error", code: "feature.revolve-invalid" }]), { script: 'rotovat 360\n2d otevřít "list.dxf"', path: "serve" });
    expect(t2.calls.map((c) => c.p_report.code)).toEqual(["feature.revolve-invalid", "bypass.suspected"]);
    // import bez předchozího selhání ani --open bez selhání podezření nevyvolá
    const t3 = fakeTransport();
    const r3 = new AutoReporter({ source: "cli", version: "1", store: memoryStore(), transport: t3, uuid: ids() });
    await r3.observe(run([]), { script: 'otevřít "a.step"\nrotovat 360', path: "cli", preOpened: ["b.stl"] });
    expect(t3.calls).toHaveLength(0);
  });

  it("zádrhel od agenta: friction se stavem relace, text beze změny (kolo 17b)", async () => {
    const t = fakeTransport();
    const r = new AutoReporter({ source: "browser", version: "1", store: memoryStore(), transport: t, uuid: ids() });
    const cmd = parseIssueLine('nahlásit "výběr profilů u dílu \\"Hřídel\\" je zdlouhavý"');
    expect(cmd?.op).toBe("friction");
    await r.observe(run([{ line: 1, level: "note", code: "report.friction", data: { text: 'výběr profilů u dílu "Hřídel" je zdlouhavý' } }]), { script: "nahlásit …", path: "console" });
    expect(t.calls[0].p_report).toMatchObject({ kind: "friction", code: "report.friction" });
    expect(t.calls[0].p_report.expected).toContain("výběr profilů");
    expect(t.calls[0].p_report.actual).toContain("solids=1");
    // kolo 17b – rozhodnutí majitele: text zádrhele zůstane, jak ho agent napsal (název dílu se nemaskuje)
    expect(t.calls[0].p_report.expected).toBe('výběr profilů u dílu "Hřídel" je zdlouhavý');
  });
});

describe("rozbor nahlásit", () => {
  it.each([
    ['nahlásit "pole nejde"', { op: "friction", text: "pole nejde" }],
    ["nahlásit vyp", { op: "off" }],
    ["issue on", { op: "on" }],
    ["melden status", { op: "status" }],
    ["nastavení hlášení vyp", { op: "off" }],
    ["settings report on", { op: "on" }],
    ['report "slow"', { op: "friction", text: "slow" }],
    ["report", null],
    ["nastavení jednotky mm", null],
  ])("%s", (line, want) => {
    expect(parseIssueLine(line)).toEqual(want);
  });
  it("prázdný text = chyba zápisu", () => {
    expect(() => parseIssueLine('nahlásit ""')).toThrow(/nahlásit/);
  });
});

describe("cíl odeslání – nikdy skutečná adresa v testu", () => {
  const def = CAD_ISSUE_ENDPOINT;
  it("Node", () => {
    expect(nodeReportTarget({ NODE_ENV: "test" }, { version: "1.0.0", defaultUrl: def })).toEqual({ off: true });
    expect(nodeReportTarget({ VITEST: "true" }, { version: "1.0.0", defaultUrl: def })).toEqual({ off: true });
    expect(nodeReportTarget({ CI: "1" }, { version: "1.0.0", defaultUrl: def })).toEqual({ off: true });
    expect(nodeReportTarget({}, { version: "0.0.0-dev", defaultUrl: def })).toMatchObject({ url: null, reason: "development build" });
    expect(nodeReportTarget({ MNCAD_REPORT: "0" }, { version: "1.0.0", defaultUrl: def })).toEqual({ off: true });
    expect(nodeReportTarget({}, { noReport: true, version: "1.0.0", defaultUrl: def })).toEqual({ off: true });
    expect(nodeReportTarget({ MNCAD_REPORT_URL: "https://evil.example/rpc" }, { version: "1.0.0", defaultUrl: def })).toMatchObject({ url: null });
    expect(nodeReportTarget({ NODE_ENV: "test", MNCAD_REPORT_URL: "http://127.0.0.1:9/r" }, { version: "1.0.0", defaultUrl: def })).toEqual({ url: "http://127.0.0.1:9/r" });
    expect(nodeReportTarget({}, { version: "1.0.0", defaultUrl: def })).toEqual({ url: def });
    // `npm run mncad` ze zdrojového stromu: jen fronta, odeslat vědomě MNCAD_REPORT=1; místní náhrada platí dál
    expect(nodeReportTarget({ MNCAD_REPORT_CHECKOUT: "1" }, { version: "1.0.0", defaultUrl: def })).toMatchObject({ url: null, reason: expect.stringContaining("source checkout") });
    expect(nodeReportTarget({ MNCAD_REPORT_CHECKOUT: "1", MNCAD_REPORT: "1" }, { version: "1.0.0", defaultUrl: def })).toEqual({ url: def });
    expect(nodeReportTarget({ MNCAD_REPORT_CHECKOUT: "1", MNCAD_REPORT_URL: "http://127.0.0.1:9/r" }, { version: "1.0.0", defaultUrl: def })).toEqual({ url: "http://127.0.0.1:9/r" });
  });
  it("prohlížeč", () => {
    expect(browserReportTarget({ hostname: "localhost" }, null, def)).toMatchObject({ url: null });
    expect(browserReportTarget({ hostname: "www.mnastrojarna.cz" }, null, def)).toEqual({ url: def });
    expect(browserReportTarget({ hostname: "x" }, "http://127.0.0.1:3901/r", def)).toEqual({ url: "http://127.0.0.1:3901/r" });
    expect(browserReportTarget({ hostname: "x" }, "https://evil.example/r", def)).toMatchObject({ url: null });
    // zkouška na živém webu má vždy náhradu – ven nejde ani tam
    expect(browserReportTarget({ hostname: "www.mnastrojarna.cz" }, "https://www.mnastrojarna.cz/__mncad_report", def)).toMatchObject({ url: null });
  });
});
