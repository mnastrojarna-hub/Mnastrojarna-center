/** KT28-08: přesná kontrola velkého modelu platí i pro export hned po ní; po změně geometrie se zapomene. */
import { expect, it } from "vitest";
import { exactBeforeExport, noteValidity } from "../engine/validity-store";
import type { Workspace } from "../engine/workspace";
import { emptyDoc, type CadDoc } from "../types";
import type { ValidityResult } from "../validity";

const doc = (s: number) => ({ ...emptyDoc("Velký"), features: [{ id: "a", name: "a", type: "box", size: [s, 77, 13], position: [0, 0, 0], centered: false }] }) as CadDoc;

it("export převezme přesný výsledek téže geometrie, jiné ne", async () => {
  const kernel = {
    validity: async () => ({ method: "fast", valid: null, faces: 900, solids: 1, badFaces: 0, ms: 1, why: "faces" }) as unknown as ValidityResult,
    build: async () => ({ metrics: { valid: true } }) as never,
  };
  expect((await exactBeforeExport(kernel, null, undefined, doc(501))).level).toBe("note");
  noteValidity({ asm: {} } as unknown as Workspace, "k", doc(501), { method: "exact", valid: true, faces: 900, solids: 1, badFaces: 0, ms: 5 });
  expect((await exactBeforeExport(kernel, null, undefined, doc(501))).level).toBe("ok");
  expect((await exactBeforeExport(kernel, null, undefined, doc(502))).level).toBe("note");
});
