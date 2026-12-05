/**
 * Vlna 24, kolo 10 – stopa s: VER6-RAM-VODITKA – rám formy bez kolizí.
 *
 * Dřív: `rám formy 140 110 …` + kontrola sestava → ⚠ clash.real „Vodicí pouzdro Ø24×20“ × „Vodicí pouzdro Ø24×20“ – tři vodicí
 * sloupky se kvůli ochraně proti obrácené montáži posouvaly o 6 mm ke středu v ose Y a rozteč pouzder (34 mm) byla menší než
 * límec Ø40. Nově: rozteč os ≥ zahloubení Ø d+16,5 + 2 mm; kde se přesazení v Y nevejde, jde do osy X (ℹ); kde se pouzdra
 * nevejdou vůbec, ✗ s ověřenou radou (průvodce i text, jedno pravidlo). Katalog průvodce beze změny poloh.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import { defaultMoldBase, MOLD_SIZES, moldBase, moldBaseIssues, moldBaseNotes, moldGuideAxes, moldGuidePitchMin, moldPinLayout, moldScrewLayout, type MoldBaseParams } from "../assembly";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const err = (t: string) => parseAgentText(t).errors[0]?.message ?? "";

/** geometrické podmínky rámu bez kolizí vedení (pouzdra mezi sebou, k okraji, k vyhazovačům, šrouby) + ochrana proti obrácení */
function guideProblems(p: MoldBaseParams): string[] {
  const out: string[] = [];
  const g = moldGuideAxes(p);
  const d = p.pillar;
  const s = moldGuidePitchMin(d);
  for (let i = 0; i < g.length; i++)
    for (let j = i + 1; j < g.length; j++) {
      const dist = Math.hypot(g[i][0] - g[j][0], g[i][1] - g[j][1]);
      if (dist < s - 1e-6) out.push(`pouzdra ${i + 1}×${j + 1} ${dist.toFixed(2)} < ${s}`);
    }
  // zahloubení Ø d+16,5 v desce A ≥ 11 mm od okraje desky
  for (const [x, y] of g) if (Math.min(p.width / 2 - Math.abs(x), p.length / 2 - Math.abs(y)) - (d + 16.5) / 2 < 11 - 1e-6) out.push(`okraj ${x};${y}`);
  // vyhazovače (díra Ø6,5) ≥ 2 mm od díry sloupku v desce B (zahloubení Ø d+8,5), hlava (zahloubení Ø11) v kotevní desce
  const ew = p.width - 2 * p.spacerWidth - 4;
  const pins = moldPinLayout(p).pins;
  for (const [px, py] of pins) {
    for (const [x, y] of g) if (Math.hypot(px - x, py - y) - (d + 8.5) / 2 - 6.5 / 2 < 2 - 1e-6) out.push(`vyhazovač ${px};${py} × sloupek ${x};${y}`);
    if (Math.abs(px) + 5.5 > ew / 2 + 1e-6 || Math.abs(py) + 5.5 > (p.length - 40) / 2 + 1e-6) out.push(`vyhazovač ${px};${py} mimo kotevní desku`);
  }
  // hlavy vyhazovačů Ø10 v zahloubení Ø11 – zahloubení se nesmí slít
  for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) if (Math.hypot(pins[i][0] - pins[j][0], pins[i][1] - pins[j][1]) < 11 - 1e-6) out.push(`vyhazovače ${i + 1}×${j + 1}`);
  // ochrana proti obrácené montáži: rozvržení se nesmí krýt samo se sebou po otočení o 180° ani po zrcadlení
  const key = (pts: [number, number][]) => pts.map(([x, y]) => `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`).sort().join("|");
  const k0 = key(g);
  for (const [sx, sy] of [[-1, -1], [-1, 1], [1, -1]]) if (key(g.map(([x, y]) => [sx * x, sy * y])) === k0) out.push(`souměrné ${sx},${sy}`);
  return out;
}

describe("VER6-RAM-VODITKA – rám formy bez kolizí vedení", () => {
  it("geometrie: každé přípustné zadání (moldBaseIssues prázdné) má pouzdra od sebe ≥ límec + stěna, ochranu proti obrácení a volné vyhazovače", () => {
    const bad: string[] = [];
    let valid = 0;
    let refused = 0;
    for (const pillar of [10, 16, 20, 24, 30, 40])
      for (const spacerWidth of [20, 56])
        for (let w = 100; w <= 1000; w += 9)
          for (let l = 100; l <= 1000; l += 9) {
            const p: MoldBaseParams = { ...defaultMoldBase, width: w, length: l, pillar, spacerWidth, cavity: null };
            const issues = moldBaseIssues(p);
            if (issues.length) {
              if (issues.some((x) => /Vodicí pouzdra/.test(x))) refused++;
              continue;
            }
            valid++;
            const pr = guideProblems(p);
            if (pr.length && bad.length < 20) bad.push(`${w}×${l} Ø${pillar} r${spacerWidth}: ${pr.join(", ")}`);
          }
    expect(bad).toEqual([]);
    expect(valid).toBeGreaterThan(10_000);
    expect(refused).toBeGreaterThan(0); // malé rámy s velkými sloupky: ✗ s radou, ne kolize
  });

  it("katalog průvodce: polohy sloupků beze změny (přesazení v Y), bez kolizí; krátký rám 140×110 přesazení v X s ℹ", () => {
    for (const [w, l] of MOLD_SIZES) {
      const p = { ...defaultMoldBase, width: w, length: l };
      expect(moldBaseIssues(p), `${w}×${l}`).toEqual([]);
      expect(guideProblems(p), `${w}×${l}`).toEqual([]);
      // dosavadní rozvržení: tři sloupky ±(L/2 − inset − 6), čtvrtý +6 (výkresy a STEP katalogových rámů beze změny)
      const inset = Math.max(p.pillar * 1.3, p.pillar / 2 + 20);
      const ex = w / 2 - inset;
      const ey = l / 2 - inset - 6;
      expect(moldGuideAxes(p)).toEqual([[-ex, -ey], [ex, -ey], [-ex, ey], [ex, ey + 6]]);
      expect(moldBaseNotes(p).join(" ")).not.toMatch(/ose X|Vyhazovače posunuty/);
      // vyhazovače katalogových rámů na dosavadním místě (±šířka paketu/4, ±L/5)
      const ew = w - 2 * p.spacerWidth - 4;
      expect(moldPinLayout(p)).toEqual({ pins: [[-ew / 4, -l / 5], [ew / 4, -l / 5], [-ew / 4, l / 5], [ew / 4, l / 5]], moved: false });
    }
    const short: MoldBaseParams = { ...defaultMoldBase, width: 140, length: 110, aPlate: 20, bPlate: 25, cavity: null };
    expect(moldBaseIssues(short)).toEqual([]);
    expect(guideProblems(short)).toEqual([]);
    expect(moldGuideAxes(short)).toEqual([[-32, -23], [32, -23], [-32, 23], [38, 23]]);
    expect(moldBaseNotes(short).join(" ")).toMatch(/Vodicí sloupky přesazeny proti obrácené montáži v ose X – na délku 110 mm by se při přesazení v ose Y límce pouzder Ø40 nevešly\./);
    // šrouby M12 počítají s novými polohami sloupků (stěna ≥ 2 mm)
    for (const [sx, sy] of moldScrewLayout(short).screws) for (const [x, y] of moldGuideAxes(short)) expect(Math.hypot(sx - x, sy - y)).toBeGreaterThanOrEqual((24 + 8.2) / 2 + 5.1 + 2 - 1e-6);
  });

  it("pouzdra se nevejdou: průvodce i text CZ / EN / DE ✗ s ověřenou radou (menší sloupky / větší rám)", () => {
    const p: MoldBaseParams = { ...defaultMoldBase, width: 140, length: 100, cavity: null };
    expect(moldBaseIssues(p)).toEqual([
      "Vodicí pouzdra Ø24 (límec Ø40) se do rámu 140×100 nevejdou – osy by byly blíž než 42,5 mm a límce by do sebe narážely; vejdou se sloupky Ø20 nebo větší rám.",
    ]);
    // rada je ověřená: se sloupky Ø20 se rám postaví bez problému
    expect(moldBaseIssues({ ...p, pillar: 20 })).toEqual([]);
    expect(guideProblems({ ...p, pillar: 20 })).toEqual([]);
    expect(() => moldBase(p)).toThrow(/Vodicí pouzdra Ø24/);
    expect(err("rám formy 140 100 bez dutiny")).toBe(
      "rám formy: vodicí pouzdra Ø24 (límec Ø40) se do rámu 140×100 nevejdou – osy by byly blíž než 42,5 mm a límce by do sebe narážely; vejdou se sloupky Ø20 nebo větší rám",
    );
    expect(err("moldbase 140 100 without cavity")).toMatch(/^rám formy: vodicí pouzdra Ø24 .* Ø20 nebo větší rám$/);
    expect(err("formaufbau 140 100 ohne nest")).toMatch(/^rám formy: vodicí pouzdra Ø24/);
    expect(err("rám formy 140 100 bez dutiny sloupky 20")).toBe("");
    expect(err("rám formy 140 110 deska-a 20 deska-b 25 bez dutiny")).toBe("");
    // žádný sloupek se nevejde → jen „zvětšete rám“
    expect(moldBaseIssues({ ...defaultMoldBase, width: 100, length: 100, spacerWidth: 20, cavity: null }).join(" ")).toMatch(/Ø24 \(límec Ø40\) se do rámu 100×100 nevejdou – .*; vejdou se sloupky Ø\d+ nebo větší rám\./);
  });

  it("jádro: kontrola sestavy bez skutečných kolizí pro celý katalog průvodce i krátké rámy (repro 140×110, 300×250)", async () => {
    const frames = [
      ...MOLD_SIZES.map(([w, l]) => `rám formy ${w} ${l}`),
      "rám formy 140 110 deska-a 20 deska-b 25 bez dutiny",
      "rám formy 300 250 deska-a 30 deska-b 30 bez dutiny",
      "moldbase 150 110 a-plate 20 b-plate 25 without cavity",
    ];
    const lines: string[] = [];
    for (const f of frames) lines.push(f, "kontrola sestava");
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), host());
    const bad = r.entries.filter((e) => e.level === "error" || e.code === "clash.real" || e.code === "clash.undetermined" || e.code === "feature.warning").map((e) => `${e.line} ${e.code} ${e.text}`);
    expect(bad).toEqual([]);
    const checks = r.entries.filter((e) => e.code === "check" && /clash=/.test(e.text));
    expect(checks).toHaveLength(frames.length);
    for (const c of checks) expect(c.text).toMatch(/real=0,undetermined=0/);
    // krátké rámy: přesazení v ose X s ℹ
    expect(r.entries.filter((e) => /přesazeny proti obrácené montáži v ose X/.test(e.text)).map((e) => e.line)).toEqual([2 * MOLD_SIZES.length + 1, 2 * MOLD_SIZES.length + 5]);
  }, 600_000);
});
