/** AU28-27: prstenec přeříznutý rovinou nebo s válcem přes něj je tvarem v pořádku – stavba ho nesmí hlásit jako neplatný. */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal, texts } from "../w26drobnosti/real-run";

beforeAll(() => realKernel());

const CASES: [string, string, number][] = [
  // půlka prstence o poloměrech R 34 a r 2,5 a k ní na obou koncích 2 mm za osu
  ["prstenec přeříznutý rovinou", "torus 73 5 v 12 0 0 osa X\nkvádr 200 200 200 v -88 2 -100 odebrat", Math.PI ** 2 * 34 * 2.5 ** 2 + 2 * Math.PI * 2.5 ** 2 * 2],
  ["válec přes prstenec", "torus 78 10 v 0 0 12\nkvádr 200 200 200 v 2 -100 -88 odebrat\nválec 20 24 v -44 0 0\ndíra 12 skrz v -44 0 24", 0],
];

describe("zpřesnění hran hotového tělesa", () => {
  for (const [name, text, volume] of CASES)
    it(name, async () => {
      const ws = new MemoryWorkspace();
      const r = await runReal(`nový díl "D"\nmateriál C45\n${text}\nkontrola přesně\nexport step`, {}, ws);
      const t = texts(r).join("\n");
      expect(t).not.toMatch(/neplatn|NEPLATN|nepotvrzen/);
      expect(t).toMatch(/věrná kopie/);
      const { shapeOfDoc } = await import("../asm-kernel");
      const { exactCheck, solidsVolume } = await import("../check");
      const body = (await shapeOfDoc(ws.present()))!;
      expect(exactCheck(body).valid).toBe(true);
      if (volume) expect(solidsVolume(body) / volume).toBeCloseTo(1, 3);
    }, 120_000);

  it("sedlo s dutinou: zpřesněné těleso má stejný objem, plochy i tolerance jako původní", async () => {
    const text = fs.readFileSync(path.join(__dirname, "../w28nalezy/vzorky/sedlo.txt"), "utf8").replace(/\nkontrola přesně\s*$/, "\nexport step");
    const ws = new MemoryWorkspace();
    const t = texts(await runReal(text, {}, ws)).join("\n");
    expect(t).not.toMatch(/neplatn|NEPLATN|nepotvrzen/);
    const { buildShape } = await import("../build");
    const { exactCheck, solidsVolume } = await import("../check");
    const { maxTolerance } = await import("../export-verify");
    const { forgetSound } = await import("./heal");
    const sound = (await buildShape(ws.present())).body!;
    forgetSound();
    const raw = (await buildShape(ws.present())).body!;
    expect([exactCheck(raw).valid, exactCheck(sound).valid]).toEqual([false, true]);
    expect(sound.faces.length).toBe(raw.faces.length);
    expect(Math.abs(solidsVolume(sound) / solidsVolume(raw) - 1)).toBeLessThan(1e-7);
    expect(maxTolerance(sound)).toBeLessThanOrEqual(Math.max(1e-4, maxTolerance(raw) * 1.01));
  }, 300_000);
});
