/** AU28-12: převod dokumentu do textu přenese ruční kóty a jmenovitě vypíše, co nepřenesl; původ dílu projde předáním .mcad */
import { beforeAll, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { dimDetailRef, dimLabel } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { dimValue } from "../drawing-marks";
import { testKit } from "../w26vykres/testkit";

let kit: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (kit = await testKit()), 180_000);
const go = async (ws: MemoryWorkspace, text: string) => {
  const files = memoryFileSink();
  const r = await runReport(ws, text, { kernel: kit.kernel, files, inputs: memoryFileSource({}), now: () => Date.now() } as unknown as EngineHost);
  return { r, files: files.files };
};
const BASE = `zakázka začít model "Z"
nový díl "A"
kvádr 60 40 10
díra 8 skrz v 20 20
díra 6 skrz v 45 30
výkres A4 pohledy přední,horní,levý
výkres dokótovat
výkres kóta vodorovně pohled horní 0 0 45 30 odsazení 12
výkres kóta svisle pohled horní 20 20 45 30 odsazení 30
výkres kóta šikmo pohled horní 20 20 45 30
výkres kóta poloměr pohled horní střed 20 20 úhel 60
výkres kóta svisle pohled levý 0 0 0 10 odsazení 20
výkres kóta úhel pohled horní 0 0 60 0 0 0 0 40`;
const manual = (ws: MemoryWorkspace) =>
  (ws.present().drawings?.[0].annotations ?? []).filter((a: DrawingAnnotation) => !a.auto && a.type === "dim").map((a) => (a.type === "dim" ? `${a.view} ${a.kind} ${dimLabel(a, dimValue([], a))} ${JSON.stringify("a" in a ? [a.a, a.b] : [a.c, a.r])}` : "")).sort();

it.each(["cs", "en", "de"])("ruční kóty se po přečtení skriptu (%s) vrátí na stejná místa", async (lang) => {
  const ws = new MemoryWorkspace();
  const a = await go(ws, `${BASE}\nexport skript ${lang} "a"`);
  expect(manual(ws)).toHaveLength(6);
  const text = new TextDecoder().decode([...a.files.values()][0].data as Uint8Array);
  const other = new MemoryWorkspace();
  const b = await go(other, text);
  expect(b.r.entries.filter((e) => e.level === "error" && e.code !== "drawing.dims-incomplete").map((e) => e.text)).toEqual([]);
  expect(manual(other)).toEqual(manual(ws));
  const label = (w: MemoryWorkspace) => (w.present().drawings?.[0].annotations ?? []).map((x) => x.auto?.replace(/^hole:.*/, "hole")).filter(Boolean).sort();
  expect(label(other)).toEqual(label(ws)); // vygenerovaná kóta se neztratí ani nezdvojí
  expect(text).toMatch(/\.mcad/);
}, 300_000);

it("co se nepřenese, vypíše export po jedné – co, kde, proč; i strojově", async () => {
  const ws = new MemoryWorkspace();
  const a = await go(ws, `${BASE}\nvýkres tolerance 45 H7 pohled horní\nvýkres značka drsnost Ra 1,6 na Ø8\nexport skript "a"`);
  const e = a.r.entries.find((x) => x.code === "msg.warn" && !!(x.data as { lost?: unknown } | undefined)?.lost)!;
  const lost = (e.data as { lost: { kind: string; what: string; view: string; why: string }[] }).lost;
  const manualAnn = (ws.present().drawings?.[0].annotations ?? []).filter((x) => !x.auto);
  expect(lost.map((x) => x.kind)).toContain("drsnost");
  expect(lost.find((x) => x.what.startsWith("45"))).toMatchObject({ kind: "kóta", view: "horní", why: expect.stringContaining("tolerance") });
  expect(lost.length).toBeLessThanOrEqual(manualAnn.length);
  expect(e.text).toContain("NENÍ úplná kopie");
  const text = new TextDecoder().decode([...a.files.values()][0].data as Uint8Array);
  for (const x of lost) expect(text).toContain(`${x.kind} ${x.what}`);
}, 300_000);

it("předání .mcad: druhá relace zná zakázku a původ dílu prokáže bez textového převodu", async () => {
  const ws = new MemoryWorkspace();
  await go(ws, BASE);
  const other = new MemoryWorkspace();
  other.commit(JSON.parse(JSON.stringify(ws.present())));
  const b = await go(other, "zakázka ověřit");
  expect(b.r.entries.some((e) => e.code === "origin.unverified")).toBe(false);
  expect(b.r.entries.map((e) => e.text).join(" ")).toMatch(/verdict=native/);

}, 300_000);

it("kóta v detailu se do skriptu zapíše v souřadnicích rodičovského pohledu", async () => {
  const ws = new MemoryWorkspace();
  const a = await go(ws, `nový díl "B"\nkvádr 60 40 10\ndíra 20 hloubka 7 v 20 20\nvýkres A4 pohledy přední,horní\nvýkres detail přední v 20 7 poloměr 6\nvýkres kóta svisle pohled detail A 20 3 20 10\nexport skript "b"`);
  const text = new TextDecoder().decode([...a.files.values()][0].data as Uint8Array);
  expect(text).toMatch(/výkres kóta svisle pohled detail A 20 3 20 10/);
  expect(text).not.toMatch(/NENÍ úplná/);
  const other = new MemoryWorkspace();
  await go(other, text);
  const det = (w: MemoryWorkspace) => (w.present().drawings?.[0].annotations ?? []).flatMap((x) => (x.type === "dim" && dimDetailRef(x) ? [[dimDetailRef(x), x.offset]] : []));
  expect(det(ws)).toHaveLength(1);
  expect(det(other)).toEqual(det(ws));
}, 300_000);
