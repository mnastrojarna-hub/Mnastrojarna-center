/** Vlna 26 (UI26-09): obrázky úvodní obrazovky – každá akce i ukázka má světlý i tmavý obrázek a sada zůstává malá. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EXAMPLES } from "../defaults";
import { START_SAMPLES } from "../w28motor/start-samples";
import { START_ART, startArt } from "./art";

const WEB = path.resolve(__dirname, "../../..");
const DIR = path.join(WEB, "public/cad/start");
const names = [...START_ART, ...EXAMPLES.map((e) => `ex-${e.id}` as const), ...START_SAMPLES.map((e) => `ex-${e.id}` as const)];

describe("UI26-09 obrázky úvodní obrazovky", () => {
  it("každá akce i každý ukázkový model má obrázek pro světlý i tmavý režim a nic nepřebývá", () => {
    const want = names.flatMap((n) => [startArt(n), startArt(n, true)]).map((p) => path.basename(p));
    expect(readdirSync(DIR).sort()).toEqual(want.sort());
    for (const f of want) expect(readFileSync(path.join(DIR, f)).subarray(8, 12).toString(), f).toBe("WEBP");
  });
  it("jedna sada (víc prohlížeč nenačte) má do 300 kB, jeden obrázek do 40 kB", () => {
    for (const dark of [false, true]) {
      const kb = names.map((n) => statSync(path.join(WEB, "public", startArt(n, dark))).size / 1024);
      expect(Math.max(...kb)).toBeLessThan(40);
      expect(kb.reduce((a, b) => a + b, 0)).toBeLessThan(300);
    }
  });
  it("všechny akce úvodní obrazovky v aplikaci mají krátký název obrázku ze sady", () => {
    const app = readFileSync(path.join(WEB, "src/components/cad/cad-app.tsx"), "utf8");
    const block = app.slice(app.indexOf("<StartScreen"), app.indexOf("examples={["));
    const arts = [...block.matchAll(/art: "(\w+)"/g)].map((m) => m[1]);
    expect(arts).toEqual(["part", "asm", "drawing", "draft", "open", "gears", "library", "palette", "agent", "assist", "live", "settings", "docs", "pdf"]);
    // popis pod názvem je krátký, dlouhé vysvětlení patří do vysvětlivky
    for (const m of block.matchAll(/short: tr\("([^"]*)"\)/g)) expect(m[1].length).toBeLessThanOrEqual(32);
  });
});
