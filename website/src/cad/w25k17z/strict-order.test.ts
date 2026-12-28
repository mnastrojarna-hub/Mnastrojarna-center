/**
 * Vlna 25 kolo 17a (stopa zbytky, bod 1): přísný režim nezávisí na pořadí řádků – otevřený bod k potvrzení ho nikdy
 * nezastaví, skutečná chyba vždy (w25k17z/strict-defer.ts).
 *
 * Sada A = trénovací sada ověření kola 15 (`strict/run.py`): 24 pořadí TMZS bez volby, 24 pořadí TMZX s `--strict`,
 * 6 pořadí `přísně` na 1. řádku + TMX, 5 materiálů jen označením; chyby (`zaoblit hranu 99`, neznámý příkaz) ve 4 variantách.
 * Sada B = NOVÁ sada jiných otevřených bodů (11 situací, 6 kódů ⚠ k potvrzení) × 4 pořadí × cs/en/de; kontrolní sada C =
 * skutečné chyby × 4 pořadí × cs/en/de → STOP bez výstupů. Syntetická geometrie s neutrálními názvy.
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";
import { deferredSheetIssue, laterSheetEdit } from "./strict-defer";

type Lang = "cs" | "en" | "de";
type Res = { head: string; j: string; out: string; files: string[]; warns: string[] };

async function run(lines: readonly string[], strict: boolean, lang: Lang = "cs"): Promise<Res> {
  const E = await engine(true);
  (await import("../i18n")).setLang(lang); // výstup v jazyce běhu (en/de) – STOP/OK nesmí záviset na jazyce
  const h = E.host();
  const r = await E.runReport(E.newWorkspace(), lines.join("\n"), h, { strict, lang });
  const out = E.formatRun(r, { protocol: "full" });
  return { head: out.split("\n")[0] ?? "", j: (out.match(/^J .*/m) ?? [""])[0], out, files: [...h.files.files.keys()], warns: [...out.matchAll(/^[✗⚠] L\d+ ([a-z][a-z.-]+)/gm)].map((m) => m[1]!) };
}

function perms<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]];
  return xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

/** otevřený bod: běh doběhne (OK, cmd=ok), zapíše výstupy předání, ⚠ k potvrzení je v protokolu, žádný STOP */
function expectOpen(r: Res, code: string, tag: string): void {
  const ctx = `${tag}\n${r.head}\n${r.j}\n${r.warns.join(" ")}`;
  expect(r.head, ctx).toMatch(/^MNCAD\/1 OK\b/);
  expect(r.j, ctx).toMatch(/\bcmd=ok\b/);
  expect(r.out, ctx).not.toMatch(/^■/m);
  expect(r.warns, ctx).toContain(code);
  expect(r.warns.filter((c) => c === "drawing.dim-untoleranced-functional"), ctx).toEqual([]);
}

/** skutečná chyba v přísném běhu: STOP, cmd=stop, žádný soubor */
function expectStop(r: Res, tag: string): void {
  const ctx = `${tag}\n${r.head}\n${r.j}\n${r.warns.join(" ")}`;
  expect(r.head, ctx).toMatch(/^MNCAD\/1 STOP\b/);
  expect(r.j, ctx).toMatch(/\bcmd=stop\b/);
  expect(r.files, ctx).toEqual([]);
}

// ── sada A: trénovací sada ověření kola 15 (run.py) ──────────────────────────────────────────────────────────────────
const A_BASE = ['zakázka začít model "Deska"', 'zadání "Deska 100 × 60 × 10, 2× díra Ø6 H7 skrz v 20; 30 a 80; 30, polohu děr doplní zákazník"', 'nový díl "Deska"', "kvádr 100 60 10", "díra 6 skrz v 20 30", "díra 6 skrz v 80 30", "výkres z modelu", "výkres dokótovat"];
const A_E: Record<string, string> = { T: "výkres tolerance a4 H7", M: "kóta a4 doplní zákazník poloha", Z: 'zadání "Deska 100 × 60 × 10, 2× díra Ø6 H7 skrz v 20; 30 a 80; 30, polohu děr doplní zákazník, povrch černit"', S: "přísně", X: "materiál TZM" };
const A_END = "předat pdf step";
const seq = (keys: readonly string[]) => keys.map((k) => A_E[k]!);

describe("sada A (trénovací, ověření kola 15): otevřený bod nezastaví v žádném pořadí", () => {
  it("24 pořadí TMZS (přísně jako řádek) → K POTVRZENÍ, bez STOP", async () => {
    for (const p of perms(["T", "M", "Z", "S"])) expectOpen(await run([...A_BASE, ...seq(p), A_END], false), "handover.pending", p.join(""));
  }, 900_000);
  it("24 pořadí TMZX s --strict → K POTVRZENÍ, bez STOP (dřív TZXM, TXMZ, TXZM, ZTXM = STOP)", async () => {
    for (const p of perms(["T", "M", "Z", "X"])) {
      const r = await run([...A_BASE, ...seq(p), A_END], true);
      expectOpen(r, "handover.pending", `${p.join("")}-flag`);
      expect(r.warns).toContain("material.density-assumed");
    }
  }, 900_000);
  it("6 pořadí `přísně` na 1. řádku + TMX → bez STOP (dřív STXM = STOP)", async () => {
    for (const p of perms(["T", "M", "X"])) expectOpen(await run(["přísně", ...A_BASE, ...seq(p), A_END], false), "handover.pending", `S${p.join("")}`);
  }, 900_000);
  it("5 materiálů jen označením s --strict → bez STOP", async () => {
    for (const m of ["materiál Hastelloy X", "materiál PEEK", "materiál Hardox 500", "materiál Monel 400", "materiál wolfram"]) {
      const r = await run([...A_BASE, A_E.T!, A_E.M!, m, A_END], true);
      expectOpen(r, "material.density-assumed", m);
    }
  }, 900_000);
  it("chyby (zaoblit hranu 99, neznámý příkaz) STOP ve všech variantách; bez přísného BLOKOVÁNO", async () => {
    expectStop(await run([...A_BASE, A_E.M!, "zaoblit hranu 99", A_E.T!, A_END], true), "ERR-flag");
    expectStop(await run(["přísně", ...A_BASE, A_E.M!, "zaoblit hranu 99", A_E.X!, A_END], false), "ERR-prisne0");
    expectStop(await run([...A_BASE, A_E.T!, "přísně", A_E.X!, A_E.M!, "zaoblit hranu 99", A_END], false), "ERR-after-S");
    expectStop(await run([...A_BASE, A_E.X!, "frézovat kapsu 10", A_END], true), "ERR-unknown-cmd-flag");
    const none = await run([...A_BASE, A_E.M!, "zaoblit hranu 99", A_E.T!, A_END], false);
    expect(none.head).toMatch(/^MNCAD\/1 FAIL\b/);
    expect(none.j).toMatch(/\bcmd=fail\b/);
  }, 900_000);
});

// ── sada B: nová sada jiných otevřených bodů ─────────────────────────────────────────────────────────────────────────
const BRIEF = 'zadání "Kostka 80 × 50 × 8, díra Ø10 skrz v 40; 25"';
const K_PRE = ['zakázka začít model "Kostka"', BRIEF, 'nový díl "Kostka"', "kvádr 80 50 8", "díra 10 skrz v 40 25"];
const K_DRW = ["výkres z modelu", "výkres dokótovat"];
// a1/a2 osy · a3 Ø10 skrz · a4 80 · a5 50 · a6 8
const P_PRE = ['zakázka začít model "Kolik"', 'zadání "Kolik 80 × 50 × 8, 2× díra Ø8 H7 skrz v 15; 25 a 65; 25, polohu děr doplní zákazník"', 'nový díl "Kolik"', "kvádr 80 50 8", "díra 8 skrz v 15 25", "díra 8 skrz v 65 25", ...K_DRW];
// a3 50 (rozteč) · a4 2× Ø8 skrz · a5 80 · a6 50 · a7 8

type Scenario = { id: string; code: string; build: (parts: string[]) => string[]; parts: string[] };
const post = (parts: string[], end = "předat pdf step") => [...K_PRE, ...K_DRW, ...parts, end];
const SCEN: Scenario[] = [
  { id: "B01 kóta velikosti „?“", code: "handover.pending", parts: ["kóta a4 doplní zákazník", "materiál S235", "výkres tolerance a5 ±0,1"], build: (p) => post(p) },
  { id: "B02 tloušťka „?“", code: "handover.pending", parts: ["kóta a6 doplní zákazník", "materiál S355", "výkres tolerance a4 ±0,2"], build: (p) => post(p) },
  { id: "B03 R9c → „?“ s PEEK", code: "handover.pending", parts: ["výkres tolerance a4 H7", "materiál PEEK", "kóta a3 doplní zákazník poloha"], build: (p) => [...P_PRE, ...p, "předat pdf step"] },
  { id: "B04 R9c → „?“ se zadáním a CuSn8", code: "handover.pending", parts: ["výkres tolerance a4 H7", "materiál CuSn8", 'zadání "Kolik 80 × 50 × 8, 2× díra Ø8 H7 skrz v 15; 25 a 65; 25, polohu děr doplní zákazník, hrany srazit"', "kóta a3 doplní zákazník poloha"], build: (p) => [...P_PRE, ...p, "předat pdf step"] },
  { id: "B05 díra bez zdroje", code: "handover.unsourced", parts: ["díra 5 skrz v 10 10", "materiál S235", "díra 10 skrz v 40 25"], build: (p) => [...K_PRE.slice(0, 4), ...p, ...K_DRW, "předat pdf step"] },
  { id: "B06 druhá díra bez zdroje", code: "handover.unsourced", parts: ["díra 6 skrz v 70 40", "materiál S355", "díra 10 skrz v 40 25"], build: (p) => [...K_PRE.slice(0, 4), ...p, ...K_DRW, "předat pdf step"] },
  { id: "B07 změna zadání", code: "kit.brief-changed", parts: ['zadání "Kostka 90 × 50 × 8, díra Ø10 skrz v 40; 25"', "materiál S235", "kvádr 90 50 8"], build: (p) => [...K_PRE.slice(0, 3), ...p, "díra 10 skrz v 40 25", ...K_DRW, "předat pdf step"] },
  { id: "B08 BLOKOVÁNO agentem", code: "handover.blocked", parts: ["materiál S235", "výkres tolerance a5 ±0,1", "výkres tolerance a6 ±0,1"], build: (p) => post(p, 'předat blokováno "čeká na odpověď zákazníka"') },
  { id: "B09 TZM jen označením", code: "material.density-assumed", parts: ["materiál TZM", "výkres tolerance a5 ±0,1", "kóta a4 doplní zákazník"], build: (p) => post(p) },
  { id: "B10 Hardox jen označením", code: "material.density-assumed", parts: ["materiál Hardox 500", "výkres tolerance a5 ±0,1", "výkres tolerance a6 ±0,1"], build: (p) => post(p) },
  { id: "B11 změna zadání + Hastelloy + „?“", code: "kit.brief-changed", parts: ['zadání "Kostka 90 × 50 × 8, díra Ø10 skrz v 40; 25"', "materiál Hastelloy X", "kvádr 90 50 8"], build: (p) => [...K_PRE.slice(0, 3), ...p, "díra 10 skrz v 40 25", ...K_DRW, "kóta a4 doplní zákazník", "předat pdf step"] },
];

/** 4 pořadí: první, poslední a dvě prostřední permutace; sudá s --strict, lichá s `přísně` na 1. řádku */
function orders(parts: string[]): { lines: (b: Scenario["build"]) => string[]; strict: boolean; tag: string }[] {
  const ps = perms(parts.map((_, i) => i));
  const pick = [ps[0]!, ps[ps.length - 1]!, ps[Math.floor(ps.length / 3)]!, ps[Math.floor((2 * ps.length) / 3)]!];
  return pick.map((ix, n) => ({ strict: n % 2 === 0, tag: ix.join(""), lines: (b) => (n % 2 === 0 ? b(ix.map((i) => parts[i]!)) : ["přísně", ...b(ix.map((i) => parts[i]!))]) }));
}

describe("sada B (nová): jiné otevřené body × 4 pořadí × cs/en/de → přísný běh nikdy nezastaví", () => {
  expect(SCEN.length).toBeGreaterThanOrEqual(10);
  for (const lang of ["cs", "en", "de"] as const)
    for (const s of SCEN)
      it(`${lang} ${s.id}`, async () => {
        for (const o of orders(s.parts)) expectOpen(await run(o.lines(s.build), o.strict, lang), s.code, `${lang} ${s.id} ${o.tag} ${o.strict ? "--strict" : "přísně"}`);
      }, 600_000);
});

// ── sada C: skutečné chyby zastaví dál v každém pořadí ───────────────────────────────────────────────────────────────
const ERR: { id: string; parts: string[]; build: Scenario["build"] }[] = [
  { id: "C1 R9c bez „?“ a bez tolerance polohy", parts: ["výkres tolerance a4 H7", "materiál PEEK", "výkres tolerance a5 ±0,1"], build: (p) => [...P_PRE, ...p, "předat pdf step"] },
  { id: "C2 R9c + „?“ na jiné kótě", parts: ["výkres tolerance a4 H7", "materiál PEEK", "kóta a7 doplní zákazník"], build: (p) => [...P_PRE, ...p, "předat pdf step"] },
  { id: "C3 zaoblit hranu 99", parts: ["zaoblit hranu 99", "materiál TZM", "kóta a4 doplní zákazník"], build: (p) => post(p) },
  { id: "C4 neznámý příkaz", parts: ["frézovat kapsu 10", "materiál TZM", "kóta a4 doplní zákazník"], build: (p) => post(p) },
];

describe("sada C: skutečná chyba zastaví přísný běh v každém pořadí (cs/en/de)", () => {
  for (const lang of ["cs", "en", "de"] as const)
    for (const s of ERR)
      it(`${lang} ${s.id}`, async () => {
        for (const o of orders(s.parts)) expectStop(await run(o.lines(s.build), o.strict, lang), `${lang} ${s.id} ${o.tag}`);
      }, 600_000);
});

describe("pravidlo odložení (jednotky)", () => {
  it("odkládá jen ⚠ R9c a jen když pozdější řádek list upravuje", () => {
    expect(deferredSheetIssue({ code: "drawing.dim-untoleranced-functional", level: "warn" })).toBe(true);
    expect(deferredSheetIssue({ code: "drawing.dim-untoleranced-functional", level: "error" })).toBe(false);
    expect(deferredSheetIssue({ code: "drawing.overlap", level: "warn" })).toBe(false);
  });
  it("laterSheetEdit: `kóta aN …` / `výkres …` po řádku ano, `materiál` ne", async () => {
    const E = await engine(true);
    const ops = (t: string) => E.parseAgentText(t).ops;
    expect(laterSheetEdit(ops("výkres tolerance a4 H7\nmateriál TZM\nkóta a4 doplní zákazník poloha"), 1)).toBe(true);
    expect(laterSheetEdit(ops("výkres tolerance a4 H7\nmateriál TZM\npředat"), 1)).toBe(false);
    expect(laterSheetEdit(ops("výkres tolerance a4 H7\nmateriál TZM\nvýkres tolerance a5 ±0,1"), 1)).toBe(true);
  });
});
