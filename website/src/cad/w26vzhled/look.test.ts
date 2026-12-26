/** UI26-04 a UI26-05: světlá paleta čitelná podle WCAG AA, vygenerované soubory odpovídají zdroji, ikony do 300 kB a jen pro oči. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CadIcon } from "@/components/cad/cad-icons";
import { ICONS_B } from "@/components/cad/icons-b.data";
import { DEFAULT_SETTINGS } from "../settings";

const WEB = path.resolve(__dirname, "../../..");
type Theme = typeof import("../../../scripts/cad-light-theme.mjs");
let T: Theme;
beforeAll(async () => {
  T = await import("../../../scripts/cad-light-theme.mjs");
});

describe("světlá paleta", () => {
  it("cad-light.css odpovídá třídám v kódu (jinak spusťte node scripts/cad-light-theme.mjs)", () => {
    expect(readFileSync(T.OUT, "utf8")).toBe(T.lightCss());
  });
  it("každá barva textu má po úpravě kontrast aspoň 4,5 na nejtmavší světlé ploše", () => {
    const bg = T.rgb(T.WORST);
    const bad: string[] = [];
    let n = 0;
    for (const cls of T.usedClasses() as string[]) {
      const m = /^text-(.+)$/.exec(cls);
      const col = m && T.parse(m[1]);
      if (!col || T.lum(col.c) > 0.36) continue; // světlý text patří tmavým plochám (lišta, konzole)
      const d: string | null = T.lightDecl("text", col);
      const hex = d && /#([0-9a-f]{6})/.exec(d);
      const k = d && /rgb\(([\d.]+) ([\d.]+) ([\d.]+) \/ ([\d.]+)\)/.exec(d);
      const c = hex ? T.rgb(`#${hex[1]}`) : k ? T.over([+k[1], +k[2], +k[3]], bg, +k[4]) : T.over(col.c, bg, col.a);
      n++;
      if (T.contrast(c, bg) < T.AA) bad.push(`${cls}: ${T.contrast(c, bg).toFixed(2)}`);
    }
    expect(n).toBeGreaterThan(30);
    expect(bad).toEqual([]);
  });
  it("základní texty palety čitelné na všech jejích plochách", () => {
    for (const t of ["text", "text2", "muted"] as const) for (const b of ["tint", "well", "well2", "hover"] as const) expect(T.contrast(T.rgb(T.LIGHT[t]), T.rgb(T.LIGHT[b])), `${t} na ${b}`).toBeGreaterThanOrEqual(T.AA);
  });
});

describe("pozadí scény", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("výchozí je podle motivu; dřívější výchozí modrá se převede, vlastní volba zůstane", async () => {
    expect(DEFAULT_SETTINGS.bg).toBe("auto");
    const stored = async (s: object) => {
      vi.resetModules(); // karta si první načtení pamatuje

      vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(s), setItem: () => undefined, removeItem: () => undefined });
      return (await import("../settings")).loadSettings().bg;
    };
    expect(await stored({ rev: 5, bg: "blue" })).toBe("auto");
    expect(await stored({ rev: 5, bg: "white" })).toBe("white");
    expect(await stored({ rev: DEFAULT_SETTINGS.rev, bg: "blue" })).toBe("blue");
  });
});

describe("ikony", () => {
  it("celá sada má komprimovaně do 300 kB", () => {
    expect(gzipSync(readFileSync(path.join(WEB, "src/components/cad/icons-b.data.ts"))).length).toBeLessThan(300 * 1024);
  });
  it("každá ikona se vykreslí a čtečka ji přeskočí (název nese tlačítko)", () => {
    for (const name of Object.keys(ICONS_B)) {
      const s = renderToStaticMarkup(createElement(CadIcon, { name }));
      expect(s.startsWith("<svg") && s.includes('aria-hidden="true"') && /<(path|circle|ellipse|rect)/.test(s), name).toBe(true);
    }
  });
});
