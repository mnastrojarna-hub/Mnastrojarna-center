/**
 * Vlna 25 kolo 16 (stopa gui2, GUI16-05): tmavý motiv CADu – pravidla tříd a kontrast WCAG AA.
 * Projde VŠECHNY barevné třídy, které CAD ve zdrojích používá (komponenty i moduly), a ověří: světlé plochy ztmavnou,
 * každý přebarvený text má kontrast ≥ 4,5 : 1 na všech tmavých plochách, plná tlačítka s bílým textem ≥ 4,5 : 1,
 * pravidla neplatí na papíře výkresu.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AA, CAD_THEMES, contrast, darkCss, darkDecl, darkRuleFor, hexRgb, luminance, parseColor, resolveTheme, SURF, type RGB } from "./dark-theme";

const ROOTS = ["../../components/cad", "..", "../../components/cad-issue-form.tsx"].map((p) => path.resolve(__dirname, p));
function files(p: string): string[] {
  const st = fs.statSync(p);
  if (st.isFile()) return /\.(tsx|ts)$/.test(p) && !/\.test\.tsx?$/.test(p) ? [p] : [];
  return fs.readdirSync(p).flatMap((n) => (n === "node_modules" ? [] : files(path.join(p, n))));
}
const CLASS = /(?:^|[\s"'`{(])((?:[a-z-]+:)*(?:bg|text|border(?:-[trblxy])?|ring|divide(?:-[xy])?|from|via|to|placeholder|outline)-(?:white|black|ink|steel|brand|slate|gray|neutral|zinc|stone|red|amber|emerald|green|sky|blue|rose|yellow|orange|teal|indigo|violet|purple|cyan|lime|\[#[0-9a-fA-F]{3,8}\])(?:-\d+)?(?:\/(?:\[[\d.]+\]|\d+))?)(?=$|[\s"'`})])/g;
const used = new Set<string>();
for (const r of ROOTS) for (const f of files(r)) for (const m of fs.readFileSync(f, "utf8").matchAll(CLASS)) used.add(m[1]);

const rgb = (h: string) => hexRgb(h)!.slice(0, 3) as RGB;
const surfaces = [SURF.s1, SURF.s2, SURF.s3].map(rgb);
/** barva z deklarace „color:#abcdef“ / „background-color:rgb(1 2 3 / .5)“ */
function declColor(d: string): RGB | null {
  const h = /:(#[0-9a-f]{6})/i.exec(d);
  if (h) return rgb(h[1]);
  const r = /rgb\(([\d.]+) ([\d.]+) ([\d.]+)/.exec(d);
  return r ? [+r[1], +r[2], +r[3]] : null;
}

describe("tmavý motiv: výběr motivu", () => {
  it("podle systému / světlý / tmavý", () => {
    expect(CAD_THEMES).toEqual(["system", "light", "dark"]);
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme(undefined, true)).toBe("dark");
    expect(resolveTheme(undefined, false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

describe("tmavý motiv: pravidla tříd CADu", () => {
  it(`zdroje CADu používají stovky barevných tříd (${used.size}) – všechny se dají rozebrat`, () => {
    expect(used.size).toBeGreaterThan(300);
    const bad = [...used].filter((c) => !parseColor(c.replace(/^(?:[a-z-]+:)*(?:bg|text|border(?:-[trblxy])?|ring|divide(?:-[xy])?|from|via|to|placeholder|outline)-/, "")));
    expect(bad).toEqual([]);
  });

  it("každý přebarvený text má na tmavých plochách S1–S3 kontrast ≥ 4,5 : 1 (WCAG AA)", () => {
    const fails: string[] = [];
    let n = 0;
    for (const c of used) {
      const m = /^(?:[a-z-]+:)*(text|placeholder)-(.+)$/.exec(c);
      if (!m) continue;
      const col = parseColor(m[2])!;
      const d = darkDecl(m[1] as "text", col);
      const fg = d ? declColor(d)! : (col.slice(0, 3) as RGB);
      if (!d && col[3] < 1) continue; // průsvitná bílá na tmavých prvcích (text-white/70) – patří k tmavým tlačítkům
      if (!d && luminance(fg) > 0.6) continue; // bílý text na barevném tlačítku – hlídá test tlačítek
      n++;
      for (const s of surfaces) if (contrast(fg, s) < AA) fails.push(`${c} → ${d} (${contrast(fg, s).toFixed(2)})`);
    }
    expect(n).toBeGreaterThan(80);
    expect(fails).toEqual([]);
  });

  it("světlá pozadí → tmavé plochy (bg-white, #f3f6f9, steel-100, pastelové štítky), bílý závoj na tmavém prvku beze změny", () => {
    for (const c of ["bg-white", "bg-[#f3f6f9]", "bg-[#eef2f6]", "bg-steel-100", "bg-[#f7f9fb]", "hover:bg-[#e3e9f0]", "bg-amber-50", "bg-[#fff4e5]", "bg-red-50", "bg-emerald-50", "bg-white/95"]) {
      const r = darkRuleFor(c);
      expect(r, c).toMatch(/background-color:/);
      expect(luminance(declColor(r!.split("{")[1])!), c).toBeLessThan(0.06);
    }
    expect(darkRuleFor("bg-white/10")).toBeNull();
    expect(darkRuleFor("bg-ink-700/5")).toMatch(/rgb\(255 255 255/);
  });

  it("plná tlačítka s bílým textem (korporátní červená, zelené OK) mají kontrast bílé ≥ 4,5 : 1", () => {
    for (const c of ["bg-brand", "bg-[#16a34a]", "hover:bg-brand-600", "bg-[#2563eb]"]) {
      const r = darkRuleFor(c);
      const bg = r ? declColor(r.split("{")[1])! : (parseColor(c.replace(/^.*?bg-/, ""))!.slice(0, 3) as RGB);
      expect(contrast(bg, [255, 255, 255]), c).toBeGreaterThanOrEqual(AA);
    }
    // korporátní červená zůstává rozpoznatelná: jen ztmavená v témže odstínu
    expect(declColor(darkRuleFor("bg-brand")!.split("{")[1])![0]).toBeGreaterThan(150);
  });

  it("okraje: světlé → tmavé, průsvitné tmavé (ink/12) → průsvitná bílá", () => {
    expect(darkRuleFor("border-[#cfd6de]")).toMatch(/border-color:#4/);
    expect(darkRuleFor("border-ink-700/12")).toMatch(/border-color:rgb\(255 255 255 \/ 0\.13/);
  });

  it("selektory: jen v tmavém motivu, ne na papíře výkresu; varianty najetí, skupiny a médií", () => {
    const r = darkRuleFor("bg-white")!;
    expect(r.startsWith('html[data-mncad-theme="dark"] .bg-white:not([data-sheet] *)')).toBe(true);
    expect(darkRuleFor("hover:bg-steel-100")).toContain(".hover\\:bg-steel-100:hover:not([data-sheet] *)");
    expect(darkRuleFor("group-hover:text-[#26303b]")).toContain(".group:hover .group-hover\\:text-\\[\\#26303b\\]");
    expect(darkRuleFor("max-sm:bg-white")).toMatch(/^@media not all and \(min-width: 640px\)\{/);
    expect(darkRuleFor("placeholder:text-ink-700/40")).toMatch(/::placeholder\{color:/);
    expect(darkRuleFor("from-[#f7f9fb]")).toContain("--tw-gradient-from:");
    expect(darkRuleFor("text-center")).toBeNull();
    expect(darkRuleFor("text-[13px]")).toBeNull();
    expect(darkRuleFor("border-2")).toBeNull();
    expect(darkRuleFor("data-[on=1]:bg-white")).toBeNull();
    expect(darkCss(["bg-white", "bg-white", "text-center"]).split("\n")).toHaveLength(1);
  });

  it("korporátní červená textu se v tmavém motivu zesvětlí na AA, odstín zůstane červený", () => {
    const d = declColor(darkRuleFor("text-brand")!.split("{")[1])!;
    expect(contrast(d, rgb(SURF.s3))).toBeGreaterThanOrEqual(AA);
    expect(d[0]).toBeGreaterThan(d[1] + 60);
  });
  it("průsvitný bílý text (text-white/40 na záložce, stav výpočtu) splní AA i na nejsvětlejší tmavé ploše", () => {
    const chrome: RGB = [68, 67, 68];
    const fails: string[] = [];
    let n = 0;
    for (const c of used) {
      const m = /^(?:[a-z-]+:)*text-white\/(\d+)$/.exec(c);
      if (!m) continue;
      n++;
      const d = darkDecl("text", parseColor("white/" + m[1])!);
      const a = d ? Number(/\/ ([\d.]+)\)/.exec(d)?.[1] ?? 1) : Number(m[1]) / 100;
      for (const s of [chrome, ...surfaces]) {
        const eff: RGB = [255 * a + s[0] * (1 - a), 255 * a + s[1] * (1 - a), 255 * a + s[2] * (1 - a)];
        if (contrast(eff, s) < AA) fails.push(`${c} → ${d} (${contrast(eff, s).toFixed(2)})`);
      }
    }
    expect(n).toBeGreaterThan(2);
    expect(fails).toEqual([]);
  });
});
