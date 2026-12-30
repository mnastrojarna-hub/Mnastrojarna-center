/** RZ28-06 až 08: velká deska – u díry jen písmeno a číslo, popis druhu a polohy v tabulce. */
import path from "node:path";
import opencascade from "replicad-opencascadejs";
import * as r from "replicad";
import { beforeAll, expect, it } from "vitest";
import { runText } from "../drawing-dims-harness";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({
    locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"),
    print: () => undefined,
    printErr: () => undefined,
  });
  r.setOC(oc as never);
}, 60_000);

it("deska s 24 rozházenými dírami: nic nechybí, na desce nejsou popisy s odkazem", async () => {
  // nepravidelné polohy bez společných souřadnic
  const at = (i: number) => `${20 + ((i * 97) % 359)} ${20 + ((i * 61) % 257)}`;
  const line = (i: number) => (i % 3 === 0 ? "díra 3,2 skrz zahloubení 6 hloubka 4" : i % 3 === 1 ? "díra závit M6 skrz" : "díra 10 skrz");
  const text = ['nový díl "Deska"', "materiál S235", "kvádr 400 300 25", ...Array.from({ length: 24 }, (_, i) => `${line(i)} v ${at(i)}`), "výkres A2 pohledy přední,horní", "kótovat", "kótovat díry tabulka", "výkres stav"].join("\n");
  const { doc, log } = await runText(text);
  const all = log.join("\n");
  const anns = doc.drawings![0].annotations;
  expect(anns.filter((a) => a.type === "callout").map((a) => (a as { lines?: string[] }).lines)).toEqual([]);
  for (const s of ["velikosti 8/8 · polohy 48/48", "Překryvy na listu: 0", "A1 Ø3,2 ⌴Ø6 [262; 273]", "C8 Ø10 [233; 29]"]) expect(all).toContain(s);
}, 240_000);
