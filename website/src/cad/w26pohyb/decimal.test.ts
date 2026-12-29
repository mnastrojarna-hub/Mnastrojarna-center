/**
 * AU26-15 (vlna 26, bod majitele): desetinná čárka i tečka dávají v každém čísle stejný výsledek; nejednoznačný zápis je hláška.
 * Stráž nad zdroji CELÉHO webu (ne jen CADu): žádné type="number" (prohlížeč čárku i vzorec zahodí) a žádné holé
 * Number / parseFloat z textu pole. Číselné pole CADu = NumField (nebo formulaCommitProps / numText), pole webu = plainNumber z lib/decimal.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseAgentText } from "../agent";
import "../draft/index";
import { runScript } from "../draft/commands";
import { newDraftModel } from "../draft/doc";
import { sessionFor } from "../draft/session";
import { parseCoords, parseIndexList } from "./decimal-text";

const SRC = path.resolve(__dirname, "../..");
const tsx: string[] = [];
const walk = (d: string) => {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (p.endsWith(".tsx") && !p.includes(".test.")) tsx.push(p);
  }
};
walk(SRC);
const rel = (f: string) => path.relative(SRC, f).split(path.sep).join("/");

/** nejbližší otevírací značka pole před pozicí (nebo null) */
function tagBefore(src: string, at: number): string | null {
  const m = [...src.slice(0, at).matchAll(/<(input|textarea|select|NumField|DecimalInput|Num|TextIn)\b/g)].pop();
  if (!m) return null;
  return m[1] + " " + src.slice(m.index!, at);
}

describe("AU26-15 stráž zdrojů: číselná pole celého webu", () => {
  it("prochází celý web, nejen CAD", () => {
    expect(tsx.length).toBeGreaterThan(200);
    expect(tsx.map(rel)).toContain("components/fit-checker.tsx");
  });
  it('žádné type="number"', () => {
    expect(tsx.filter((f) => /<input\b[^>]*type=(?:"number"|\{"number"\})/.test(fs.readFileSync(f, "utf8"))).map(rel)).toEqual([]);
  });
  it("Number / parseFloat přímo z hodnoty pole jen u posuvníku a výběru ze seznamu", () => {
    const bad: string[] = [];
    for (const f of tsx) {
      const src = fs.readFileSync(f, "utf8");
      for (const m of src.matchAll(/\b(?:Number|parseFloat|parseInt)\(\s*(?:\(?[\w$]+(?: as \w+\))?\.)?(?:target|currentTarget)?(?:\s+as\s+\w+\))?\.value\b/g)) {
        if (!/target/i.test(m[0])) continue;
        const tag = tagBefore(src, m.index!);
        if (tag && (tag.startsWith("select ") || /type="range"/.test(tag))) continue;
        bad.push(`${rel(f)}:${src.slice(0, m.index!).split("\n").length} ${m[0]}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("pole mimo CAD, které čte číslo, používá sdílené pole", () => {
    const bad = tsx.filter((f) => {
      if (rel(f).startsWith("components/cad")) return false; // CAD hlídá w26gui/num-fields-guard.test.ts
      const src = fs.readFileSync(f, "utf8");
      const text = [...src.matchAll(/<(?:input|textarea)\b[^>]*/g)].some((m) => !/type="(range|checkbox|radio|file|hidden|password|search|email|tel)"/.test(src.slice(m.index!, m.index! + 400)));
      return text && /\b(?:Number|parseFloat)\(/.test(src) && !/\bplainNumber\(/.test(src);
    });
    expect(bad.map(rel)).toEqual([]);
  });
});

describe("AU26-15 souřadnice a seznamy v polích", () => {
  it.each([
    ["10; 20; 0", [10, 20, 0]],
    ["10,5; 20,25; 0", [10.5, 20.25, 0]],
    ["10.5; 20.25; 0", [10.5, 20.25, 0]],
    ["10,5 20 0", [10.5, 20, 0]],
    ["10, 20, 30", [10, 20, 30]],
    ["10,20,30", [10, 20, 30]],
    ["10,5, 20,5", [10.5, 20.5]],
    ["-1,5 ,5", [-1.5, 5]],
  ])("„%s“", (t, v) => {
    const r = parseCoords(t as string);
    expect(r).toEqual({ ok: true, v });
  });
  it("„10,20“ samotné je nejednoznačné, „10 x“ chybné", () => {
    expect(parseCoords("10,20")).toMatchObject({ ok: false, error: expect.stringMatching(/nejednoznačné/) });
    expect(parseCoords("10 x")).toMatchObject({ ok: false });
  });
  it("seznam pořadí: neplatná položka se tiše nezahodí", () => {
    expect(parseIndexList("7, 2,5")).toEqual({ ok: true, v: [2, 5, 7] });
    expect(parseIndexList("2, x")).toMatchObject({ ok: false });
    expect(parseIndexList("2.5")).toMatchObject({ ok: false });
  });
});

/** entity po 2D příkazu v novém modelu (bez id) */
const applyDraftLine = (t: string) => {
  const m = newDraftModel();
  const r = runScript(m, sessionFor(m), t.replace(/^2d /, ""));
  for (const x of r.results) expect(x.error, x.input).toBeUndefined();
  return r.model.entities.map(({ id: _id, ...e }) => e);
};

describe("AU26-15 textové příkazy", () => {
  const geo = (t: string) => {
    const r = parseAgentText(t);
    expect(r.errors).toEqual([]);
    return JSON.stringify(r).replace(/"(id|said|text|raw|line|src)":"[^"]*",?/g, "");
  };
  it.each([
    ["kvádr 23,5 40 10", "kvádr 23.5 40 10"],
    ["skica XY: obdélník 23,5 20,5; kružnice 8,5 v 5,5 6,25", "skica XY: obdélník 23.5 20.5; kružnice 8.5 v 5.5 6.25"],
    ["skica XY: čára 0,00 0,00 40,00 0,00 40,00 20,50", "skica XY: čára 0 0 40 0 40 20.5"], // pevný počet míst není dvojice x,y
    ["skica XY: obdélník 40 20, kružnice 8,5 v 5 5", "skica XY: obdélník 40 20; kružnice 8.5 v 5 5"],
  ])("„%s“ = „%s“", (a, b) => expect(geo(a)).toBe(geo(b)));
  it.each(["skica XY: čára 0,0 10,0 10,10", "skica XY: kružnice 8 v 5,5", "skica XY: obdélník 40,20", "skica XY: bod 5,5"])("dvojice s čárkou „%s“ = hláška, ne jiný tvar", (t) => {
    expect(parseAgentText(t).errors.map((e) => e.message).join(" ")).toMatch(/nejednoznačné číslo/);
  });
  it("2D výkres: poloměr 23,5 = 23.5; bod se píše #x,y", () => {
    expect(applyDraftLine("2d kružnice 0,0 23,5")).toEqual(applyDraftLine("2d kružnice 0,0 23.5"));
    expect(applyDraftLine("2d kružnice 0,0 23,5")).toMatchObject([{ type: "circle", r: 23.5 }]);
    expect(applyDraftLine("2d kružnice 0,0 #30,40")).toMatchObject([{ type: "circle", r: 50 }]);
  });
});
