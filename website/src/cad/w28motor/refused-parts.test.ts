/** Export výkresů sestavy: odmítnutý výkres dílu se jmenuje dílem a ostatní odmítnuté jsou vypsané hned. */
import { expect, it } from "vitest";
import { CodedError } from "../engine/codes";
import { refusedError } from "../engine/files";

it("hláška jmenuje díl i ostatní odmítnuté", () => {
  const e = (t: string) => new CodedError("drawing.dims-incomplete", ["List 1", t], undefined, "error");
  const r = refusedError([{ label: "W09 – List 1", error: e("chybí Ø252") }, { label: "W11 – List 1", error: e("chybí úhel") }]);
  expect(r.message).toContain("W09");
  expect(r.message).toContain("(1): W11 – List 1");
  expect(r.level).toBe("error");
  expect(refusedError([{ label: "W09", error: e("x") }]).message).not.toContain("odmítnuté");
});
