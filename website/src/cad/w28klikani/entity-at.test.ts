import { expect, it } from "vitest";
import { edgeAt, faceAt } from "./entity-at";

/** MO28-109: seznam ploch a hran se pro jedno těleso vypíše jednou, ne při každém dotazu */
it("dotazy na všechny plochy a hrany vypíšou těleso jednou", () => {
  let lists = 0;
  const body = () => ({
    get faces() {
      lists++;
      return ["f0", "f1", "f2"];
    },
    get edges() {
      lists++;
      return ["e0", "e1"];
    },
  });
  const a = body();
  expect([0, 1, 2, 3].map((i) => faceAt(a, i))).toEqual(["f0", "f1", "f2", undefined]);
  expect([0, 1].map((i) => edgeAt(a, i))).toEqual(["e0", "e1"]);
  expect(lists).toBe(2);
  // jiné těleso má svůj seznam; po čtyřech dalších se první vypíše znovu
  const others = [body(), body(), body(), body()];
  others.forEach((b) => expect(faceAt(b, 1)).toBe("f1"));
  expect(lists).toBe(6);
  faceAt(a, 0);
  expect(lists).toBe(7);
});
