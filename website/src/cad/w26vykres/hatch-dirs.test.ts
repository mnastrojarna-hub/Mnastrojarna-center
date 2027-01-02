/** Řez sestavy: výtka „stejný směr šraf“ patří jen řezu, kde spolu sousedí dva šrafované díly (čep se v řezu nešrafuje) */
import { beforeAll, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(() => realKernel(), 180_000);
const score = async (b: string, place: string) => {
  const r = await runReal(['nový díl "Deska"', "materiál S355", "kvádr 100 60 10", "díra 10 skrz v 0 0", ...b.split("\n"), 'nová sestava "S"', 'vložit "Deska" v 0 0 0 ukotvit', place, "výkres auto"].join("\n"), {}, new MemoryWorkspace());
  return r.entries.find((e) => e.code === "drawing.score" && e.doc === "S")!.text;
};

it("jeden šrafovaný díl výtku nedostane, dva sousední mají oba směry", async () => {
  const pin = await score('nový díl "Čep"\nmateriál S355\nválec 10 30', 'vložit "Čep" v 0 0 0');
  expect(pin).toMatch(/strojařskost/);
  expect(pin).not.toMatch(/stejný směr/);
  const two = await score('nový díl "Víko"\nmateriál S355\nkvádr 80 50 12', 'vložit "Víko" v 0 0 10');
  expect(two).toMatch(/strojařskost/);
  expect(two).not.toMatch(/stejný směr/);
}, 300_000);
