import { expect, it } from "vitest";
import { sharedStamp } from "../engine/outputs-ops";
import type { CadDoc } from "../types";

const asm = (meta: Record<string, unknown>) => ({ drawings: [{ meta }] }) as unknown as CadDoc;

it("MO28-81: razítko sestavy předá dílům jen údaje celé sady", () => {
  expect(sharedStamp(asm({ author: " Jana ", customer: "Firma", number: "S-1", revision: "B" }))).toBe('\nvýkres razítko kreslil="Jana" zákazník="Firma"');
  expect(sharedStamp(asm({ author: 'a"b' }))).toBe("");
  expect(sharedStamp({} as CadDoc)).toBe("");
});
