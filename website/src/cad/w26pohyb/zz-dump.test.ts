import { it } from "vitest";
import fs from "node:fs";
import { referenceStore } from "../reference/store";
import { runPdf } from "./pdf-run";
const S = process.env.SCR!;
it("d", async () => {
  await runPdf('nový díl "K"\npředloha "p.pdf"', { "p.pdf": new Uint8Array(fs.readFileSync(S + "/o-Kostka_vykres.pdf")) });
  const L = referenceStore.last?.() as never as { extract?: unknown };
  const st = [...((referenceStore as never as { all?: () => unknown[] }).all?.() ?? [L])][0] as { extract: { dims: unknown[]; views: unknown[] } };
  fs.writeFileSync(S + "/dump.json", JSON.stringify({ d: st?.extract?.dims, v: st?.extract?.views, k: Object.keys(referenceStore) }, null, 1));
}, 100000);
