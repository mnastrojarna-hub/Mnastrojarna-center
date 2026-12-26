/** Vlna 26: úchylky nad sebou (tři texty v PDF) patří k popisu – „0“ není další kóta. */
import { expect, it } from "vitest";
import type { TextItem } from "../reference/geom";
import { joinStackedDevs } from "./stacked-devs";

const t = (s: string, x: number, y: number, h = 3.5, rot = 0): TextItem => ({ top: s + x, s, p: [x, y], h, rot, layer: "0" });
it("úchylky vedle kóty vodorovně i svisle; uložení se nemění, samostatná čísla zůstanou", () => {
  const s = (l: TextItem[]) => joinStackedDevs(l).map((x) => x.s);
  expect(s([t("20", 0, 0), t("+0,1", 5, 1.6, 2.2), t("−0,05", 5, -0.7, 2.2)])).toEqual(["20 +0,1 -0,05"]);
  expect(s([t("20", 0, 0, 3.5, 90), t("0", -1.6, 5, 2.2, 90), t("-0,1", 0.7, 5, 2.2, 90)])).toEqual(["20 +0 -0,1"]);
  expect(s([t("Ø16H7 skrz", 0, 0), t("+0,018", 19, 1.6, 2.2), t("0", 19, -0.7, 2.2)])).toEqual(["Ø16H7 skrz"]);
  expect(s([t("20", 0, 0), t("30", 60, 0), t("40", 60, 8)])).toEqual(["20", "30", "40"]);
});
