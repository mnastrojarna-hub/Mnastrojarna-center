/** Vlna 24, stopa a – parametry a reference dílu (regresní testy). */
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as r from "replicad";
import opencascade from "replicad-opencascadejs";
import { buildDoc } from "./build";
import { datumCycleRef } from "./refs";
import { emptyDoc, type CadDoc, type Feature } from "./types";
import "./ext/index";
import "./feat/index";

beforeAll(async () => {
  const oc = await (opencascade as unknown as (o: object) => Promise<unknown>)({ locateFile: () => path.resolve(__dirname, "../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm"), print: () => undefined, printErr: () => undefined });
  r.setOC(oc as never);
}, 60_000);

const box: Feature = { id: "b", name: "Kvádr 1", type: "box", size: [20, 20, 20], position: [0, 0, 0], centered: false, mode: "new" } as Feature;
const doc = (features: Feature[], extra: Partial<CadDoc> = {}): CadDoc => ({ ...emptyDoc(), features, ...extra });

describe("QA3-B02 – cyklický odkaz pomocné roviny", () => {
  it("odkaz na sebe samu i na pozdější rovinu se odmítne a rovina se neposune", async () => {
    const self: Feature = { id: "p5", name: "Rovina 5", type: "datum", origin: [0, 0, 25], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50, planeDef: { kind: "datum", featureId: "p5", offset: 5 } } as Feature;
    const res = await buildDoc(doc([box, self]));
    const st = res.status.find((s) => s.id === "p5");
    expect(st?.ok).toBe(false);
    expect(st?.error).toMatch(/Cyklick/);
    expect(res.resolved?.datums?.p5).toBeUndefined();
    // nepřímý cyklus A → B → A
    const a: Feature = { id: "pa", name: "Rovina A", type: "datum", origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50, planeDef: { kind: "datum", featureId: "pb", offset: 1 } } as Feature;
    const b: Feature = { id: "pb", name: "Rovina B", type: "datum", origin: [0, 0, 0], normal: [0, 0, 1], xDir: [1, 0, 0], size: 50, planeDef: { kind: "datum", featureId: "pa", offset: 1 } } as Feature;
    expect(datumCycleRef([box, a, b], "pa", a.planeDef)).toBe("Rovina B");
    expect(datumCycleRef([box, a, b], "pb", b.planeDef)).toBeNull();
    // odkaz na rovinu výše ve stromu je v pořádku
    const ok = await buildDoc(doc([box, b, { ...a, planeDef: { kind: "datum", featureId: "pb", offset: 3 } } as Feature]));
    expect(ok.status.find((s) => s.id === "pa")?.ok).toBe(true);
  }, 60_000);
});
