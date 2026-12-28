import { expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal } from "../w26drobnosti/real-run";

it("KT28-10: uzel tří trubek různých průměrů – STEP projde přesnou kontrolou příjemce", async () => {
  const ws = new MemoryWorkspace();
  await runReal(`nový díl "uzel"
válec 32 841 v 525 0 510 směr 700 0 470
válec 30 285 v 525 0 510 směr 92 0 270 přidat
válec 28 465 v 525 0 510 směr 315 0 341 přidat`, {}, ws);
  const d = ws.listDocs().find((x) => x.doc.name === "uzel")!.doc;
  const k = await realKernel();
  const step = new Uint8Array(await k.exportFile(d, "step"));
  const st = (await k.exportStats(d, step, "step")) as unknown as Record<string, unknown>;
  expect(st).toMatchObject({ file: { validExact: true, solids: 1 }, model: { validExact: true } });
}, 100_000);
