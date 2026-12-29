/** VE28-11: prohlížeč stáhne slovník až podle potřeby; názvy skupin sestavy natvrdo odpovídají slovníkům. */
import { describe, expect, it } from "vitest";
import { ASM_GROUPS, GROUP_NAMES, groupKey } from "../asm-groups";
import { dictOf } from "../i18n";
import * as web from "../i18n/dicts.web";

describe("slovníky podle potřeby", () => {
  it("prázdný slovník naplní až fetchDict, druhý jazyk zůstane prázdný", async () => {
    expect(Object.keys(web.EN)).toHaveLength(0);
    await Promise.all([web.fetchDict("en"), web.fetchDict("en")]);
    expect(web.EN).toEqual(dictOf("en"));
    expect([...web.ready]).toEqual(["en"]);
    expect(Object.keys(web.DE)).toHaveLength(0);
  });
  it("skupiny sestavy", () => {
    ASM_GROUPS.forEach((g, i) => {
      for (const l of ["en", "de"] as const) {
        expect(GROUP_NAMES[l][i]).toBe(dictOf(l)[g]);
        expect(groupKey(GROUP_NAMES[l][i])).toBe(g);
      }
    });
  });
});
