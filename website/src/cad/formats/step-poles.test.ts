/**
 * Koule s hranou jiné plochy přes pól (kroužky, řezy rovinou osy): STEP se musí načíst jako stejné těleso (W27 – zapsaný soubor
 * měl po načtení jiný objem nebo dvě tělesa).
 */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { parseAgentText } from "../agent";
import { buildShape } from "../build";
import { checkShape, exactCheck, isValidShape } from "../check";
import { emptyDoc } from "../types";
import { writeStepFile } from "./export";
import "../ext/index";
import "../feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => {}, printErr: () => {} });
  r.setOC(oc as never);
}, 60_000);

const CASES: [string, string][] = [
  ["dva kroužky, jeden přes pól", "koule 15\ntrubka 20 14 4 v 0 0 1 osa X\ntrubka 20 14 4 v -5 0 0 osa X"],
  ["kroužky první, koule poslední", "trubka 20 14 4 v 0 0 1 osa X\ntrubka 20 14 4 v -5 0 0 osa X\nkoule 15"],
  ["jeden kroužek přes pól, osa Y", "koule 15\ntrubka 20 14 4 v 0 0 1 osa Y"],
  ["posunutá koule", "koule 15 v 3 4 5\ntrubka 20 14 4 v 3 4 6 osa X"],
  ["dva kroužky mimo póly", "koule 15\ntrubka 20 14 4 v 1 0 0 osa X\ntrubka 20 14 4 v -5 0 0 osa X"],
  ["dva kroužky kolem osy Z", "koule 15\ntrubka 20 14 4 v 0 0 1\ntrubka 20 14 4 v 0 0 -5"],
  ["půlka", "koule 15\nkvádr 20 20 20 v -20 -10 -10 odebrat"],
  ["osmina pryč", "koule 15\nkvádr 20 20 20 v 0 0 0 odebrat"],
  ["drážka od pólu", "koule 15\nkvádr 4 20 20 v 0 -10 5 odebrat"],
  ["kapsa s rohem v pólu", "koule 15\nkvádr 4 4 20 v 0 0 5 odebrat"],
  ["kroužek s menším přesahem", "koule 15\ntrubka 20 14 4 v 0 0 2 osa X"],
  ["kroužek dolů", "koule 15\ntrubka 20 13 3 v -3 0 -1,5 osa X"],
  ["dva kroužky oba přes pól", "koule 15\ntrubka 20 14 4 v 0 0 1 osa X\ntrubka 20 14 4 v 0 1 0 osa Y"],
  ["koule s kroužkem a dírou", "koule 15\ntrubka 20 14 4 v 0 0 1 osa X\nválec 4 30 v 0 -15 0 osa Y odebrat"],
  ["nálitek s hranou přes pól", "koule 15\nválec 4 5 v 2 0 5"],
  ["kapsa s rohem v pólu, opačný kvadrant", "koule 15\nkvádr 6 6 10 v -3 -6 2 odebrat"],
  ["hranol s rohem v dolním pólu", "koule 15\nkvádr 5 5 10 v -5 -5 -12"],
  ["čep s hranou přes dolní pól", "koule 15\nválec 6 20 v -3 0 -20"],
  ["díra s hranou přes pól", "koule 15\nválec 6 20 v 0 3 0 odebrat"],
  ["průchozí díra přes oba póly", "koule 15\nválec 6 40 v 0 3 -20 odebrat"],
];

describe("STEP: okraj plochy přes pól koule", () => {
  it.each(CASES)("%s", async (_n, text) => {
    const features = parseAgentText(text).ops.map((o) => {
      if (o.k !== "feature") throw new Error(JSON.stringify(o));
      return o.feature;
    });
    const res = await buildShape({ ...emptyDoc("T"), features }, Infinity, { noCache: true });
    const body = res.body as r.Shape3D;
    const bytes = writeStepFile(body);
    const back = (await r.importSTEP(new Blob([bytes as BlobPart]))) as r.Shape3D;
    const [a, b] = [checkShape(body), checkShape(back)];
    expect([b.solids, b.faces]).toEqual([a.solids, a.faces]);
    expect(isValidShape(back)).toBe(true);
    expect(exactCheck(back)).toMatchObject({ valid: true }); // stejná přesná kontrola jako po exportu z CLI
    // přesnost, s jakou jádro integruje objem koule s okrajem těsně u pólu (hrany hlídá přesná kontrola výš)
    expect(Math.abs(r.measureVolume(back) / r.measureVolume(body) - 1)).toBeLessThan(5e-5);
    // žádný odkaz na smazaný záznam
    const txt = new TextDecoder().decode(bytes);
    const has = new Set([...txt.matchAll(/^#(\d+) ?= ?/gm)].map((m) => m[1]));
    expect([...txt.matchAll(/#(\d+)/g)].filter((m) => !has.has(m[1]))).toEqual([]);
  }, 60_000);
});
