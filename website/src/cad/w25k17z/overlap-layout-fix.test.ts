/**
 * Vlna 25 kolo 17a (stopa zbytky, bod 2): rada k ⚠ drawing.overlap jmenuje formát / měřítko listu jen jako příkaz, který
 * MCAD zkusmo spočítal a který překryvy sníží (w25k17z/overlap-layout-fix.ts). Neutrální syntetická lišta s řadami děr na
 * A4 v měřítku 5:1 (razítko přes pohled) – obecná rada „(výkres měřítko 1:2)“ ji provedená doslova zhorší.
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";
import { CODE_ADVICE } from "../engine/code-advice";
import type { DrawingCompute } from "../drawing-agent";
import { emptyDoc, type CadDoc } from "../types";
import { layoutCandidates, layoutFix, layoutFixNote } from "./overlap-layout-fix";

type Lang = "cs" | "en" | "de";
const S = ['nový díl "Lišta"', "kvádr 36 24 4", "díra 2 skrz v 3 3 v 7 3 v 11 3 v 15 3 v 19 3 v 23 3 v 27 3 v 31 3", "díra 2 skrz v 3 21 v 7 21 v 11 21 v 15 21 v 19 21 v 23 21 v 27 21 v 31 21", "výkres A4 měřítko 5:1 pohledy přední,horní", "výkres dokótovat"];
const STAV = "výkres stav vše";
const VERIFIED = /(?:oprava ověřená MCADem|fix verified by MCAD|von MCAD geprüfte Korrektur): (.+?) \((?:překryvů na listu|overlaps on the sheet|Überdeckungen auf dem Blatt) (\d+) → (\d+)\)/g;

async function run(lines: readonly string[], lang: Lang): Promise<{ out: string; overlaps: number; warn: string[] }> {
  const E = await engine(true);
  (await import("../i18n")).setLang(lang);
  const r = await E.runReport(E.newWorkspace(), lines.join("\n"), E.host(), { lang });
  const out = E.formatRun(r, { protocol: "full" });
  const d = [...out.matchAll(/^D .* overlaps=(\d+)/gm)].pop();
  return { out, overlaps: Number(d?.[1] ?? NaN), warn: out.split("\n").filter((l) => /^⚠ L\d+ drawing\.overlap/.test(l)) };
}

/** text rady bez ověřených úseků: žádný konkrétní příkaz formátu / měřítka listu tam nesmí zůstat */
const unverifiedLayout = (line: string) => line.replace(VERIFIED, "").match(/(?:výkres|drawing|zeichnung) (?:A[0-4]\b|(?:měřítko|scale|maßstab) \d+:\d+)/g) ?? [];

describe("drawing.overlap: formát / měřítko jen ověřené zkouškou", () => {
  for (const lang of ["cs", "en", "de"] as const)
    it(`${lang}: rada jmenuje ověřený příkaz; proveden doslova překryvy sníží na ohlášený počet`, async () => {
      const a = await run([...S, STAV], lang);
      expect(a.overlaps, a.warn.join("\n")).toBeGreaterThan(0);
      expect(a.warn.length).toBeGreaterThan(0);
      for (const l of a.warn) {
        expect(unverifiedLayout(l), l).toEqual([]);
        expect(l).not.toMatch(/1:2|\(výkres A2\)|\(drawing A2\)|\(zeichnung A2\)|menší měřítko nebo větší formát/);
      }
      const fixes = a.warn.flatMap((l) => [...l.matchAll(VERIFIED)]).filter((m) => /\b(?:A[0-4]|\d+:\d+)$/.test(m[1]!));
      expect(fixes.length, a.warn.join("\n")).toBeGreaterThan(0);
      for (const m of fixes) {
        const [cmd, before, after] = [m[1]!, Number(m[2]), Number(m[3])];
        expect(after).toBeLessThan(before);
        const b = await run([...S, STAV, cmd, STAV], lang);
        expect(b.out, cmd).not.toMatch(/^✗ L8 /m);
        expect(b.overlaps, `${lang}: ${cmd}`).toBe(after);
      }
    }, 300_000);

  // vlna 26 (V26-07, záměrná změna očekávání): řada děr má jednu kótu „7× 4 (=28)“ místo řetězu osmi kót, takže menší měřítko
  // tento list už nezhorší (dřív 1 → 9 překryvů). Pravidlo zůstává: rada nejmenuje formát ani měřítko, které neověřila.
  it("řada děr s jednou kótou: ani výkres měřítko 1:2 list nezhorší a rady zůstávají jen ověřené", async () => {
    const a = await run([...S, STAV], "cs");
    const b = await run([...S, "výkres měřítko 1:2", STAV], "cs");
    expect(b.out).toMatch(/7× 4 \(=28\)/);
    expect(b.overlaps).toBeLessThanOrEqual(a.overlaps);
    for (const l of [...a.warn, ...b.warn]) expect(unverifiedLayout(l), l).toEqual([]);
  }, 300_000);

  it("statické rady (CODE_ADVICE, tipy podle druhu) neobsahují neověřený formát / měřítko", async () => {
    const adv = CODE_ADVICE["drawing.overlap"] as unknown as { fix: string };
    expect(adv.fix).not.toMatch(/1:2|výkres A2|menší měřítko|větší formát/);
    const { overlapAdvice } = await import("../drawing-overlaps");
    const ov = (kind: "table-geometry" | "table-frame" | "text-text" | "balloon-text", what: string) => ({ total: 1, byKind: { [kind]: 1 }, hits: [{ kind, at: [0, 0, 1, 1] as [number, number, number, number], what }], crossings: 0, balloons: 0 });
    for (const t of [ov("table-geometry", "holes"), ov("table-geometry", "revisions"), ov("table-geometry", "bom"), ov("table-frame", "title"), ov("table-frame", "bom"), ov("text-text", "„1“ × „2“"), ov("balloon-text", "1")]) {
      expect(overlapAdvice(t as never)).not.toMatch(/měřítk|formát/);
    }
  });

  it("kandidáti: nejbližší větší formáty a menší normalizovaná měřítka; „nepomůže“ bez příkazu", () => {
    expect(layoutCandidates("A4", 5).map((c) => c.cmd)).toEqual(["výkres A3", "výkres měřítko 2:1", "výkres A2", "výkres měřítko 1:1"]);
    expect(layoutCandidates("A0", 1).map((c) => c.cmd)).toEqual(["výkres měřítko 1:2", "výkres měřítko 1:5"]);
    const n = layoutFixNote({ tried: ["výkres A3", "výkres měřítko 2:1"], before: 4 });
    expect(n).toMatch(/nesníží/);
    expect(n).not.toMatch(/oprava ověřená/);
  });
});

it("list s více než 200 000 čarami: nezkouší se, ale řekne se to i s tím, co udělat", async () => {
  const doc = { ...emptyDoc("Velká"), drawings: [{ id: "s1", options: {}, meta: {}, annotations: [] }] } as unknown as CadDoc;
  let n = 0;
  const compute = (async () => (n++, { sheet: { name: "A3", w: 420, h: 297 }, scaleValue: 0.05, polys: new Array(200_001) })) as unknown as DrawingCompute;
  const f = await layoutFix(doc, 0, compute, undefined, 3);
  expect(f).toEqual({ lines: 200_001, next: "výkres A2" });
  expect(n).toBe(1);
  expect(layoutFixNote(f)).toMatch(/MCAD nezkoušel.*200001.*zkuste sami výkres A2.*podsestavy na vlastní listy/);
});
