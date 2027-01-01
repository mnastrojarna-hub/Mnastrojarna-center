/** NM28-07, 08: `materiál použít` zapíše označení i hustotu do dílu; dotazy dají agentovi hodnotu, zdroj a omezení ve stručném protokolu. */
import { beforeAll, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(async () => void (await realKernel()), 60_000);
const go = async (t: string) => (await runReal(t, {}, new MemoryWorkspace())).entries.map((e) => `${e.level === "error" ? "✗ " : ""}${e.code ?? ""} ${e.text}`).join("\n");

it("vložení do dílu: označení a hmotnost podle materiálu", { timeout: 120_000 }, async () => {
  const mass = async (m: string) => { const t = await go(`nový díl "T"\nkvádr 100 100 100\nmateriál použít ${m}\nstav`); expect(t, t).not.toMatch(/✗/); return Number(/ m=([\d.]+)kg/.exec(t)?.[1]); };
  expect(await mass("SUS304 na EN")).toBeCloseTo(7.95, 1);
  expect(await mass("SCM440")).toBeCloseTo(7.85, 1);
  expect(await mass("PEEK")).toBeCloseTo(1.32, 1);
  expect(await mass("EN AW-6082-T6")).toBeCloseTo(2.7, 1);
});
it("odpověď, zdroj a omezení jsou ve stručném protokolu; chybějící údaj je poznámka, nezapsaný materiál ⚠", { timeout: 120_000 }, async () => {
  const t = await go("materiál převod 11 523 na JIS\npřevod tvrdost 45 HRC\npřevod drsnost Ra 1,6\nmateriál porovnat POM-C; POM-H\nmateriál údaje 42CrMo4 tloušťka 50\nmateriál převod 1.2312 na ČSN\npřevod tvrdost 80 Shore D");
  expect(t).toMatch(/to="SM490A[^\n]*note="nejbližší odpovídající, ne totožné" src="/);
  expect(t).toMatch(/HV=440 HB=418 HRC=45[^\n]*note="jen nelegované a nízkolegované oceli" src="EN ISO 18265/);
  expect(t).toMatch(/Ra=1\.6 N=7 Rz=6\.2\.\.20 note="Rz jen jako rozsah"/);
  expect(t).toMatch(/a="POM-C: [^\n]*b="POM-H: /);
  expect(t).toMatch(/re=650 rm=900[^\n]*zaručené minimum/);
  expect(t.match(/material\.no-data/g)).toHaveLength(2);
  expect(await go("nový díl \"T\"\nmateriál použít Xyz123")).toMatch(/material\.not-used .*v knihovně není/);
});
