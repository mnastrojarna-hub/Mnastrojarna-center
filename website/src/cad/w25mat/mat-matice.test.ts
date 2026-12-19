/**
 * Vlna 25, stopa mat (A18): matice příkaz × jazyk × varianta lidského zadání přes skutečný parser (matrix-variants.ts).
 * S MAT_WRITE=1 zapíše testdata/matice/varianty.json (podklad scripts/cad-matrix.mjs → matice.md). Test spadne na každé
 * buňce „selhalo“, která není v OTEVŘENÉ (známé otevřené body s přesným popisem v mat-otevrene.md / claims).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluate, registryRows, TEMPLATES, type Cell } from "./matrix-variants";

const OUT = path.resolve(__dirname, "../../../testdata/matice/varianty.json");
/** tpl|varianta známých otevřených bodů (prázdné = žádné) */
const OTEVRENE = new Set<string>([]);

describe("A18 matice lidských variant (parser)", () => {
  const cells: Cell[] = TEMPLATES.flatMap(evaluate);
  it("každá šablona má základ, který projde, a aspoň 8 variant", () => {
    for (const t of TEMPLATES) {
      const mine = cells.filter((c) => c.tpl === t.id);
      expect(mine.find((c) => c.variant === "základ")?.status, `${t.id}: ${mine[0]?.detail}`).toBe("prošlo");
      expect(mine.length, t.id).toBeGreaterThanOrEqual(8);
    }
  });
  it("žádná varianta neselže (kromě známých otevřených bodů) – překlep nikdy tiše jiný výsledek", () => {
    const bad = cells.filter((c) => c.status === "selhalo" && !OTEVRENE.has(`${c.tpl}|${c.variant}`));
    expect(bad.map((c) => `${c.tpl} [${c.variant}] ${c.line} → ${c.detail}`)).toEqual([]);
  });
  it("zápis matice (MAT_WRITE=1)", () => {
    if (!process.env.MAT_WRITE) return;
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({ generated: "vitest src/cad/w25mat/mat-matice.test.ts", cells, registry: registryRows(cells) }, null, 1) + "\n");
  });
});
