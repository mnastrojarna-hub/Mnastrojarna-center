import * as r from "replicad";
import { expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";
import { plainMesh } from "./plain-mesh";

/** VE28-10: úsporná síť má tatáž čísla jako síť z knihovny – jinak by se změnil výkres */
it("typovaná síť = shape.mesh()", async () => {
  await testKit();
  const body = r.makeBox([0, 0, 0], [80, 50, 20]).cut(r.makeCylinder(9.3, 30, [31, 22, -5], [0.1, 0, 1])) as r.Shape3D;
  const want = body.clone().mesh({ tolerance: 0.01, angularTolerance: 0.2 });
  const got = plainMesh(body, 0.01, 0.2);
  expect(got.triangles.length).toBeGreaterThan(100);
  expect(Array.from(got.vertices)).toEqual(want.vertices);
  expect(Array.from(got.triangles)).toEqual(want.triangles);
});
