/** MO28-112: stejné označení stejně pojmenovaných komponent ve stromu i ve výběru vazby */
import { describe, expect, it } from "vitest";
import type { AsmComponent } from "../types";
import { compLabel, compLabels } from "./comp-labels";

const c = (id: string, name: string) => ({ id, name }) as AsmComponent;

describe("MO28-112: číslo stejně pojmenovaných komponent", () => {
  const list = [c("a", "Čep"), c("b", "Disk"), c("d", "Čep"), c("e", "Čep")];
  it("opakovaná jména dostanou pořadí v sestavě, jedinečná zůstanou", () => {
    expect([...compLabels(list).values()]).toEqual(["Čep (1)", "Disk", "Čep (2)", "Čep (3)"]);
  });
  it("číslo nezávisí na tom, která komponenta je vybraná", () => {
    // výběr druhé komponenty vazby nabízí ostatní, ale označení bere z celé sestavy
    expect(list.filter((x) => x.id !== "a").map((x) => compLabel(list, x))).toEqual(["Disk", "Čep (2)", "Čep (3)"]);
  });
  it("po přejmenování se čísla přepočítají a bez seznamu zůstane jméno", () => {
    expect(compLabels(list.map((x) => (x.id === "d" ? c("d", "Čep pravý") : x))).get("e")).toBe("Čep (2)");
    expect(compLabel(undefined, list[0])).toBe("Čep");
  });
});
