import { it } from "vitest";
import { runPdf } from "./pdf-run";
import { texts } from "../w26drobnosti/real-run";
import fs from "node:fs";
const S = process.env.SCR!;
it("x", async () => {
  const a = await runPdf(fs.readFileSync(S + "/a.txt", "utf8"));
  fs.appendFileSync(S + "/out.txt", [texts(a.r).join("\n").slice(0, 9000), Object.keys(a.out)].join("\n") + "\n====\n");
  fs.writeFileSync(S+"/s.json", JSON.stringify(Object.keys(a.out)));const pdf = Object.entries(a.out).find(([n]) => /pdf$/.test(n))![1];
  fs.writeFileSync(S + "/own.pdf", pdf);
  const b = await runPdf('nový díl "K"\npředloha "p.pdf"\npředloha výtah kóty vše\npředloha výtah značky\npředloha výtah poznámky\npředloha výtah pohledy\npředloha výtah razítko', { "p.pdf": pdf });
  fs.appendFileSync(S + "/out.txt", [texts(b.r).join("\n")].join("\n") + "\n====\n");
}, 600000);
