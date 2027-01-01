/** Popis díry zadané hloubkou: slepá s hrotem po vrtáku zůstane s hloubkou i v tlustém dílu, díra hlubší než stěna je „skrz“. */
import { beforeAll, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(realKernel, 120_000);
const sheet = async (body: string) => (await runReal(`nový díl "Zkouška"\n${body}\nvýkres auto\nvýkres stav`, {}, new MemoryWorkspace())).entries.map((e) => `${e.text}\n${e.detail ?? ""}`).join("\n");

it.each([
  ["hrot, díl tlustší než trojnásobek hloubky", "válec 120 70\ndíra 6 hloubka 10 v 30 0 v -30 0", /2× Ø6 ↧10/, /Ø6 skrz/],
  ["hrot, tenčí díl", "kvádr 60 40 30\ndíra 6 hloubka 10 v 30 20 30", /Ø6 ↧10/, /Ø6 skrz/],
  ["ploché dno", "válec 120 70\ndíra 6 hloubka 10 dno ploché v 30 0", /Ø6 ↧10/, /Ø6 skrz/],
  ["hlubší než stěna", "kvádr 60 40 20\ndíra 13 hloubka 30 v 30 20 20", /Ø13 skrz/, /Ø13 ↧/],
  ["hloubka rovná stěně", "kvádr 60 40 20\ndíra 13 hloubka 20 dno ploché v 30 20 20", /Ø13 skrz/, /Ø13 ↧/],
])("%s", async (_n, body, yes, no) => {
  const t = await sheet(body);
  expect(t).toMatch(yes);
  expect(t).not.toMatch(no);
}, 120_000);
