// LT28-29: výkres auto musí okótovat poloměr i tam, kde ho projekce vrací jako lomenou náhradu nebo kde je v listu šířka 2 × R;
// dřív byl list ✗ „kóty neúplné“ a výkres sedáku, třmenu i nohy nešel vydat.
import { beforeAll, expect, it } from "vitest";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(async () => void (await realKernel()), 60_000);
const issues = async (text: string) => (await runReal(`${text}\nvýkres auto\nvýkres stav`)).entries.filter((e) => /^drawing\.(dims|dim-|warn)/.test(e.code ?? "") && (e.level === "error" || e.level === "warn")).map((e) => `${e.code} ${e.text}`);

it("poduška zaoblená po celém horním okraji má kótu R12", async () => {
  expect(await issues('nový díl "Polstr"\nkvádr 430 350 75 v -215 -240 375\nzaoblit 12 hrany horní')).toEqual([]);
}, 120_000);
it("táhlo zužující se k oku má R17 bez druhé kóty 34", async () => {
  expect(await issues('nový díl "Táhlo"\nskica YZ: čára -17 0 -25 150; čára -25 150 25 150; čára 25 150 17 0; čára 17 0 -17 0\nvysunout 12 symetricky\nválec 34 12 v -6 0 0 osa X přidat\nválec 12 30 v -15 0 0 osa X odebrat')).toEqual([]);
}, 120_000);
it("třmen s okem R14 a šikmými boky", async () => {
  expect(await issues('nový díl "Třmen"\nskica YZ: čára -14 0 -28 25; čára -28 25 -28 42; čára -28 42 28 42; čára 28 42 28 25; čára 28 25 14 0; čára 14 0 -14 0\nvysunout 3 symetricky\nválec 28 3 v -1.5 0 0 osa X přidat\nválec 8.4 5 v -2.5 0 0 osa X odebrat')).toEqual([]);
}, 120_000);
