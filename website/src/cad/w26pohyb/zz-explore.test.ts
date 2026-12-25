import { it } from "vitest";
import { runPdf } from "./pdf-run";
import { texts } from "../w26drobnosti/real-run";
import fs from "node:fs";
const S = process.env.SCR!;
// a.txt = díly oddělené řádkem ==== ; PDF z předchozích dílů jsou vstupy dalšího
it("x", async () => {
  let inputs: Record<string, Uint8Array> = {};
  for (const t of fs.readFileSync(S + "/a.txt", "utf8").split(/^====$/m)) {
    const a = await runPdf(t.trim(), inputs);
    fs.appendFileSync(S + "/out.txt", texts(a.r).join("\n") + "\n" + Object.keys(a.out) + "\n====\n");
    for (const [n, d] of Object.entries(a.out)) { fs.writeFileSync(S + "/o-" + n.replace(/[^\w.]/g, "_"), d); if (/pdf$/.test(n)) inputs = { ...inputs, "p.pdf": d }; }
  }
}, 600000);
