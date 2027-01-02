// LT28-29: šroub v každé matici z knihovny je závitový záběr – dřív měly samojistné, přírubové a křídlové matice závit „vnější“,
// T-matice žádný a kolize hlásila „nelze vyhodnotit: díra bez prvku závitu“.
import { beforeAll, expect, it } from "vitest";
import { makeFromText } from "../library";
import { realKernel, runReal } from "../w26drobnosti/real-run";

beforeAll(async () => void (await realKernel()), 60_000);
it.each(["ISO 4032 M6", "DIN 985 M6", "ISO 7040 M6", "ISO 10511 M6", "DIN 6923 M6", "křídlová matice M6", "T-matice 8 M6"])("%s", async (nut) => {
  const name = makeFromText(nut)!.doc.name;
  const s = await runReal(`normálie ${nut}\nnormálie ISO 4762 M6x40\nnová sestava "S"\nvložit "${name}" v 0 0 -30\nvložit "Šroub M6×40 ISO 4762" v 0 0 0\nkolize`);
  const codes = s.entries.filter((e) => e.code?.startsWith("clash")).map((e) => e.code);
  expect(codes).toContain("clash.thread");
  expect(codes.filter((c) => c === "clash.undetermined" || c === "clash.real")).toEqual([]);
}, 120_000);
