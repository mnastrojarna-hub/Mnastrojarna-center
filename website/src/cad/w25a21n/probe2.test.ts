import fs from "node:fs";
import { it } from "vitest";
import { parseSentence } from "./change-grammar";
it("probe2", () => {
  const out: string[] = [];
  for (const s of fs.readFileSync(process.env.PROBE_IN!, "utf8").split("\n").filter(Boolean)) {
    const p = parseSentence(s);
    out.push(`${s}\n   => ${p ? `${p.complete ? "COMPLETE" : "partial"} ${JSON.stringify(p.changes)} open=${JSON.stringify(p.open)}` : "null"}`);
  }
  fs.writeFileSync(process.env.PROBE_OUT!, out.join("\n") + "\n");
});
