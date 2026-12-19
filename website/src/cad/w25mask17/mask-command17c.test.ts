/**
 * Vlna 25 kolo 17c (mask) – ROZHODNUTÍ MAJITELE 19. 12. 2026: řádek příkazu v automatickém hlášení (✗ / ⚠ / STOP)
 * jde CELÝ – technický text, poznámky v uvozovkách i názvy souborů zakázky zůstanou; `maskCommand` maskuje jen tajemství
 * a přímé kontakty (jádro `redactSecrets`). Otisky deduplikace se proto jednorázově posunuly, deduplikace sama
 * (stejný zádrhel → jen `count`) funguje dál. Data jsou syntetická.
 */
import { describe, expect, it } from "vitest";
import { AutoReporter, candidatesFromRun, maskCommand, memoryStore, type AutoTransport } from "../auto-report";
import type { Entry, RunReport } from "../engine/protocol-types";
import { parseCadIssue, type CadIssueRequest } from "../issue-report";

/** ≥ 40 řádků příkazů s technickými údaji – musí projít beze změny */
const TECH_LINES = [
  'poznámka "kalit na 54 HRC"',
  'poznámka "kalit na 54+2 HRC, popouštět 2× 520 °C"',
  'poznámka "nitridovat 0,3 mm, 900 HV1"',
  'poznámka "cementovat a kalit 58-62 HRC, hloubka 0,8–1,2 mm"',
  'materiál "X153CrMoV12"',
  'materiál "42CrMo4+QT"',
  'materiál "S235JR"',
  'materiál "1.2379"',
  'materiál "EN AW-6082 T6"',
  'materiál "CuZn39Pb3 (CW614N)"',
  'materiál "16MnCr5"',
  'materiál "X5CrNi18-10"',
  'materiál "ČSN 11 373"',
  'výkres popsat "Fe/Zn8/A"',
  'výkres popsat "ISO 2768-mK"',
  'výkres popsat "Netolerované rozměry ISO 2768-mK, hrany srazit 0,5×45°"',
  'výkres značení "marking: laser, hloubka 0,1 mm"',
  'výkres popsat "M10×1,25-6H"',
  'výkres popsat "M10×1,25-6H hl. 15"',
  'výkres popsat "Tr 20×4-7H"',
  'výkres popsat "úhel 30° ±0°30′"',
  'výkres popsat "⌖ ⌀0,05 Ⓜ A B C"',
  'výkres popsat "⏤ 0,02"',
  'výkres popsat "⊥ 0,01 A"',
  'výkres popsat "Ra 0,8"',
  'výkres popsat "Ø40 H7/k6"',
  'výkres popsat "Ø20 h6 +0/-0,013"',
  'výkres popsat "+0,05/-0,02"',
  'výkres popsat "kužel 1:10"',
  'výkres popsat "svar ISO 5817-B"',
  'výkres popsat "Hardox 450, Toolox 44"',
  'výkres popsat "Vanadis 23, Böhler K340"',
  "díra M8 hloubka 12 F3",
  "závit M18×1,5 F5",
  "kvádr 100 50 20",
  "rotovat 360 osa Y odebrat",
  "zaoblit 2 E2 E3",
  "2d text 10,10 \"povrch Ra 1,6, kalit 54 HRC\"",
  "2d čára 0,0 10,0",
  'otevřít "deska.step"',
  'otevřít "zakazka/sestava-02.stp"',
  "výkres export pdf \"vykres-02.pdf\"",
  'nahlásit "pole kolem osy nejde vybrat, tolerance ±0°30′ zmizela"',
  "barva #e03930",
  'výkres popsat "Toleranz ±0,1, härten auf 54 HRC"',
  'výkres popsat "nitride, 0.3 mm case, ISO 2768-mK"',
];

/** tajemství a přímé kontakty v příkazu – musí zmizet; zbytek řádku zůstane */
const SECRET_LINES: { line: string; gone: string[]; keep: string[] }[] = [
  { line: 'poznámka "volat Jan +420 603 123 456, kalit 54 HRC"', gone: ["603 123 456"], keep: ["kalit 54 HRC", "<phone>"] },
  { line: 'poznámka "jan.novak@example.cz – nitridovat"', gone: ["jan.novak@example.cz"], keep: ["nitridovat", "<email>"] },
  { line: 'otevřít "/home/jan/zakazky/deska.step"', gone: ["/home/jan"], keep: ["/home/<user>/zakazky/deska.step"] },
  { line: 'otevřít "C:\\Users\\Petr\\Desktop\\deska.step"', gone: ["Petr"], keep: ["deska.step"] },
  { line: 'nastavení token=abcDEF1234567890ghijKLMN', gone: ["abcDEF1234567890ghijKLMN"], keep: ["nastavení"] },
  { line: 'poznámka "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJlMTIzNDU2"', gone: ["eyJhbGciOiJIUzI1NiJ9"], keep: ["Bearer <token>"] },
  { line: 'sdílet "https://example.org/s/abc#k=SeCrEtFrAgMeNt123"', gone: ["SeCrEtFrAgMeNt123"], keep: ["https://example.org/s/abc#<secret>"] },
  { line: 'poznámka "heslo: Tajne#2024!"', gone: ["Tajne#2024!"], keep: ["<secret>"] },
  { line: "nahlásit \"klíč sb_secret_0123456789abcdefABCDEF\"", gone: ["sb_secret_0123456789abcdefABCDEF"], keep: ["<token>"] },
];

const okReport = (operation: string) =>
  expect(() => parseCadIssue({ p_request_id: "00000000-0000-4000-8000-000000000001", p_report: { kind: "bug", source: "cli", version: "1", operation: operation || "-", expected: "a", actual: "b" } })).not.toThrow();

function run(entries: Partial<Entry>[]): RunReport {
  return {
    v: 1,
    ok: false,
    ms: 10,
    counts: { ops: entries.length, errors: entries.filter((e) => e.level === "error").length, warnings: 0, notes: 0 },
    entries: entries.map((e) => ({ line: null, level: "error", text: "x", ...e }) as Entry),
    docs: [{ name: "Deska", kind: "part", main: true, solids: 1 }],
    stopped: null,
    strict: false,
  } as unknown as RunReport;
}

describe("kolo 17c: maskCommand – řádek příkazu celý, jen tajemství a kontakty", () => {
  it(`${TECH_LINES.length} řádků s technickými údaji (≥ 40) projde beze změny`, () => {
    expect(TECH_LINES.length).toBeGreaterThanOrEqual(40);
    const bad = TECH_LINES.filter((l) => maskCommand(l) !== l).map((l) => `${l} → ${maskCommand(l)}`);
    expect(bad).toEqual([]);
    for (const l of TECH_LINES) okReport(maskCommand(l));
  });

  it("tokeny, e-maily, telefony a domovská složka v příkazu zmizí, zbytek řádku zůstane", () => {
    for (const c of SECRET_LINES) {
      const m = maskCommand(c.line);
      for (const g of c.gone) expect(m, c.line).not.toContain(g);
      for (const k of c.keep) expect(m, c.line).toContain(k);
      okReport(m);
    }
  });

  it("řídicí znaky → mezera, jeden řádek; idempotence", () => {
    expect(maskCommand('poznámka\t"kalit\u0007na 54 HRC"  ')).toBe('poznámka "kalit na 54 HRC"');
    for (const l of [...TECH_LINES, ...SECRET_LINES.map((c) => c.line)]) expect(maskCommand(maskCommand(l))).toBe(maskCommand(l));
  });

  it("hlášení ✗ nese celý řádek příkazu i v šabloně; dedup: stejný zádrhel odejde jednou, dál jen count", async () => {
    const script = 'kvádr 100 50 20\npoznámka "kalit na 54 HRC"';
    const c = candidatesFromRun(run([{ line: 2, level: "error", code: "feature.failed" }]), { script, path: "cli", source: "cli", version: "1" });
    expect(c[0].report.operation).toBe('poznámka "kalit na 54 HRC" · path=cli');

    const sent: CadIssueRequest[] = [];
    let n = 0;
    const transport: AutoTransport = async (req) => (sent.push(req), { id: `id-${++n}` });
    const store = memoryStore();
    const r = new AutoReporter({ source: "cli", version: "1", store, transport, uuid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` });
    const a = await r.observe(run([{ line: 2, level: "error", code: "feature.failed" }]), { script, path: "cli" });
    const b = await r.observe(run([{ line: 2, level: "error", code: "feature.failed" }]), { script, path: "cli" });
    expect(a.sent).toBe(1);
    expect(b.sent).toBe(0);
    expect(b.repeated).toBe(1);
    expect(sent).toHaveLength(1);
    expect(Object.values(store.load()!.seen).map((s) => s.count)).toEqual([2]);
    // jiný technický text = jiný zádrhel → nové hlášení
    const d = await r.observe(run([{ line: 2, level: "error", code: "feature.failed" }]), { script: 'kvádr 100 50 20\npoznámka "nitridovat 0,3 mm"', path: "cli" });
    expect(d.sent).toBe(1);
    expect(sent[1].p_report.operation).toBe('poznámka "nitridovat 0,3 mm" · path=cli');
  });
});
