// LT28-29: „3× Ø12 f7“ na čepu – úchylky ležely přes izometrický pohled a list hlásil překryv popisku s vlastními úchylkami;
// polička popisu „2× Ø12H7 skrz“ prodloužená úchylkami zajela do bokorysu vzpěry;
// u krátkého čepu zůstal popisek přes obrys dílu, protože hledání volné polohy počítalo vlastní úchylky jako překryv.
import { readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(async () => void (await realKernel()), 60_000);
it.each(["cep-operadla-dlouhy", "cep-nohy", "cep-operadla-kratky", "cep-loketni", "vzpera"])("%s: list bez překryvů", async (name) => {
  const r = await runReal(readFileSync(`testdata/letadlo/sedadlo/${name}.txt`, "utf8"));
  expect(r.entries.filter((e) => e.level === "error" || e.code === "drawing.overlap").map((e) => e.text)).toEqual([]);
}, 200_000);
