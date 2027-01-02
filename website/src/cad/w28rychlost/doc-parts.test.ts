// VE28-02: součásti velké sestavy jdou do jádra po kouscích a jen jednou.
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeKernelClient, type KernelTransportEvents } from "../kernel-client";
import type { KernelEnvelope } from "../kernel-protocol";
import type { DrawingMeta } from "../drawing";
import { emptyDoc, type AsmComponent, type CadDoc, type ComponentSource } from "../types";
import { PARTS_FROM } from "./big-sheet";
import { partsOf, takePart, type DocPart } from "./doc-parts";

const part = (name: string): ComponentSource => ({ kind: "part", doc: emptyDoc(name) });
const asm = (n: number): CadDoc => {
  const src = [part("A"), part("B"), part("C")];
  const components = Array.from({ length: n }, (_, i) => ({ id: `k${i}`, name: `k${i}`, source: src[i < n - 1 ? i % 2 : 2], placement: { position: [i, 0, 0], rotation: [0, 0, 0] } })) as AsmComponent[];
  return { ...emptyDoc("Sestava"), kind: "assembly", components };
};
const META = { name: "x", material: "" } as DrawingMeta;

function client() {
  const posts: KernelEnvelope[] = [];
  let on: KernelTransportEvents | null = null;
  let spawns = 0;
  const c = makeKernelClient({ spawn: (e) => (spawns++, (on = e), { post: (m) => void posts.push(structuredClone(m)), terminate: () => {} }) });
  return { c, posts, spawns: () => spawns, answer: () => on!.message({ id: posts.findLast((p) => p.op === "drawing")!.id, ok: true, result: { polys: [], texts: [] } } as never) };
}
const ops = (l: readonly KernelEnvelope[]) => l.map((p) => p.op).filter((o) => o !== "lang");
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 5));
  expect(ok()).toBe(true);
};
/** co z poslaných zpráv složí jádro */
const received = (l: readonly KernelEnvelope[]) => {
  for (const p of l) if (p.op === "docPart") takePart(p as unknown as DocPart);
  return partsOf((l.findLast((p) => p.op === "drawing") as { pack?: number }).pack!);
};

describe("velká sestava na výkres", () => {
  afterEach(() => void vi.unstubAllGlobals());

  it("součásti jdou po tisících, jádro složí tentýž seznam a stejné díly mají společný zdroj", async () => {
    vi.stubGlobal("document", {});
    const k = client();
    const doc = asm(PARTS_FROM + 500);
    const res = k.c.drawing(doc, META, {});
    await until(() => ops(k.posts).includes("drawing"));
    expect(ops(k.posts)).toEqual(["docPart", "docPart", "docPart", "drawing"]);
    const sent = k.posts.at(-1) as unknown as { doc: CadDoc };
    expect(sent.doc.components).toEqual([]);
    expect(sent.doc.name).toBe("Sestava");
    const got = received(k.posts);
    expect(got).toEqual(doc.components);
    expect(new Set(got.map((c) => c.source)).size).toBe(3);
    k.answer();
    await res;
    // další list téže sestavy pošle jen číslo balíku, změněná sestava celý nový seznam
    const n = k.posts.length;
    const two = k.c.drawing(doc, META, { dimensions: "none" });
    await until(() => k.posts.length > n);
    expect(ops(k.posts.slice(n))).toEqual(["drawing"]);
    expect(received(k.posts)).toEqual(doc.components);
    k.answer();
    await two;
    const moved = { ...doc, components: doc.components!.slice(1) };
    void k.c.drawing(moved, META, {});
    await until(() => ops(k.posts.slice(n + 1)).includes("drawing"));
    expect(received(k.posts)).toEqual(moved.components);
  });

  it("součást posunutá na místě (i uvnitř podsestavy) se pošle znovu – list nesmí vzniknout ze starého stavu", async () => {
    vi.stubGlobal("document", {});
    const k = client();
    const doc = asm(PARTS_FROM);
    const sub = { ...asm(3), name: "Pod" };
    doc.components![7] = { ...doc.components![7], source: { kind: "asm", doc: sub } } as AsmComponent;
    const draw = async () => {
      const n = k.posts.length;
      const res = k.c.drawing(doc, META, {});
      await until(() => ops(k.posts.slice(n)).includes("drawing"));
      const got = received(k.posts);
      expect(got).toEqual(doc.components);
      k.answer();
      await res;
      return ops(k.posts.slice(n)).length;
    };
    expect(await draw()).toBe(3);
    doc.components![1500].placement.position[1] = 9;
    expect(await draw()).toBe(3);
    sub.components![1].placement.position[2] = 4;
    expect(await draw()).toBe(3);
    expect(await draw()).toBe(1);
  });

  it("zrušený výkres další kousky neposílá a nové jádro dostane součásti znovu", async () => {
    vi.stubGlobal("document", {});
    const k = client();
    const doc = asm(PARTS_FROM);
    const first = k.c.drawing(doc, META, {});
    await until(() => k.posts.length > 0);
    k.c.cancel();
    await expect(first).rejects.toThrow();
    const n = k.posts.length;
    void k.c.drawing(doc, META, {});
    await until(() => ops(k.posts.slice(n)).includes("drawing"));
    expect(ops(k.posts.slice(n))).toEqual(["docPart", "docPart", "drawing"]);
    expect(k.spawns()).toBe(2);
  });

  it("malá sestava a běh mimo okno posílají dokument celý", async () => {
    const k = client();
    void k.c.drawing(asm(PARTS_FROM), META, {});
    expect((k.posts.at(-1) as unknown as { doc: CadDoc }).doc.components).toHaveLength(PARTS_FROM);
    vi.stubGlobal("document", {});
    void k.c.drawing(asm(50), META, {});
    expect((k.posts.at(-1) as unknown as { doc: CadDoc }).doc.components).toHaveLength(50);
  });
});
