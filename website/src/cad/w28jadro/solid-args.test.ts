import { expect, it } from "vitest";
import { runReal, texts } from "../w26drobnosti/real-run";

/** rám z trubek, které ve spojích sahají do sebe (tělesa nesloučená); sedlem prochází horní trubka */
const FRAME = `nový díl Ram
válec 32 720 v 0 0 0 směr 600 0 400
válec 32 316 v 0 0 0 směr 100 0 300 nové těleso T2
válec 32 510 v 100 0 300 směr 500 0 100 nové těleso T3
válec 32 224 v 100 0 300 směr 200 0 -100 nové těleso T4
válec 32 200 v 300 0 200 směr 0 0 200 nové těleso T5
nový díl Sedlo
kvádr 160 120 60
nová sestava Zk
vložit "Ram"
vložit "Sedlo" v 380 -60 330
kolize`;

it("kolize dílu, jehož tělesa sahají do sebe, se najde (dřív tiše 0)", async () => {
  const log = texts(await runReal(FRAME)).join("\n");
  expect(log).toMatch(/clash total=1 /);
  const v = /kolize „Ram“ × „Sedlo“ \(([\d\s]+),/.exec(log);
  expect(Number(v?.[1].replace(/\s/g, ""))).toBeCloseTo(163643, -2);
}, 120_000);
