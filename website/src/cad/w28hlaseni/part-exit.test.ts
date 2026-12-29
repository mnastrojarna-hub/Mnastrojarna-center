import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it } from "vitest";
import { cliWorkers } from "../cli/part-worker";
import type { CadDoc } from "../types";
import { kernelFailMark, kernelFailsSince } from "./kernel-fails";

it("pomocné vlákno CLI, které skončí beze slova: výpočet nečeká navždy a chyba se zaznamená", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mn-part-"));
  const entry = path.join(dir, "w.mjs");
  fs.writeFileSync(entry, 'import { parentPort } from "node:worker_threads"; parentPort.on("message", () => process.exit(0));');
  const mark = kernelFailMark();
  const k = cliWorkers(pathToFileURL(entry).href, { lang: "cs", version: "t", fontsDir: null }, 0).make();
  await expect(k.build({ app: "mnastrojarna-cad", version: 2, name: "x", material: "ocel", features: [] } as unknown as CadDoc)).rejects.toThrow();
  expect(kernelFailsSince(mark).length).toBeGreaterThan(0);
  fs.rmSync(dir, { recursive: true, force: true });
}, 20_000);
