/** KT28-21: opakovaná kontrola kolizí převezme i zařazení dvojic; po změně dílu se zařazují jen jeho dvojice. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { clearInterferenceCache } from "../asm-clash";
import { clashDetail, clearClashDetailCache } from "../clash-detail";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { hostOf, realKernel } from "../w26drobnosti/real-run";
import { adoptPairs, pairStoreIn } from "../w26pohyb/pair-store";
import { journalIn } from "../w27hlaseni31/journal";

let dir = "";
beforeAll(() => void (dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-tridy-"))));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

const asm = (sleeve: number) => `nový díl "Deska"
kvádr 100 60 20
díra závit M12 skrz v 20 30
díra závit M12 skrz v 80 30
nový díl "Šroub"
válec 12 40
nový díl "Pouzdro"
válec ${sleeve} 30
nová sestava "S"
vložit "Deska" ukotvit
vložit "Šroub" v 20 30 0
vložit "Šroub" v 80 30 0
vložit "Pouzdro" v 50 30 10
kolize`;

/** nový proces: prázdné mezipaměti jádra, výsledky jen ze složky */
const go = async (text: string, d: string) => {
  clearInterferenceCache();
  clearClashDetailCache();
  const k = (await realKernel()) as unknown as KernelApi;
  const asked: number[] = [];
  const kernel = { ...k, clashDetail: (...a: Parameters<KernelApi["clashDetail"]>) => (asked.push(a[1].length), k.clashDetail(...a)) };
  const j = journalIn(d, "v");
  const ws = new MemoryWorkspace();
  const r = await runScript(ws, text, { ...hostOf(kernel as never), pairs: pairStoreIn(d, j, "v") });
  j.flush();
  const at = r.entries.filter((e) => /^clash/.test(e.code ?? "")).map((e) => `${e.code} ${e.text}`);
  return { ws, asked: asked.reduce((a, b) => a + b, 0), at, kept: JSON.stringify([...ws.asm.clash.values()].map((c) => (c.res as { stats?: { keys?: unknown } }).stats?.keys ?? null)) };
};

it("druhý běh nic nezařazuje, změněný díl jen své dvojice, výsledek je stejný; jiná složka výsledky převezme", { timeout: 180_000 }, async () => {
  const a = await go(asm(20), dir);
  expect(a.asked).toBe(3);
  expect(a.at.length).toBeGreaterThan(0);
  expect(a.kept).toBe("[null]");
  const b = await go(asm(20), dir);
  expect(b.asked).toBe(0);
  expect(b.at).toEqual(a.at);
  const c = await go(asm(24), dir);
  expect(c.asked).toBe(1);
  expect(c.at).not.toEqual(a.at);
  const other = path.join(dir, "jinam");
  adoptPairs(dir, other);
  const e = await go(asm(20), other);
  expect([e.asked, e.at]).toEqual([0, a.at]);
  // průběh zařazování: kolikátá dvojice z kolika
  const [, c0] = [...a.ws.asm.clash.entries()][0];
  let t = 0;
  const now = vi.spyOn(Date, "now").mockImplementation(() => (t += 2000));
  const seen: [number, number][] = [];
  try {
    await clashDetail(a.ws.present(), c0.res as never, (k, n) => void seen.push([k, n]));
  } finally {
    now.mockRestore();
  }
  expect(seen).toEqual([[1, 3], [2, 3]]);
});
