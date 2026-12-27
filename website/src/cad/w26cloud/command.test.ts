/** Vlna 26, C1: příkaz `mezipaměť`, přepínač CLI --cloud, odkaz v adrese stránky a jádro, které bere díly z cloudu. */
import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { parseCloudLine } from "../agent-cloud";
import { parseArgs } from "../cli/args";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { MNCAD_VERSION } from "../w25gui18/app-version";
import { sealKeyFile } from "../w25jobfix/job-seal";
import type { BuildResult, CadDoc, ComponentSource } from "../types";
import { cloudInit, installCloud, withCloud } from "./cli";
import { cloudConfig, setCloudConfig } from "./config";
import { cloudHost, setCloudHost } from "./host";
import { cloudState, setCloudStore } from "./state";
import { fakeCloud } from "../../../e2e/lib/fake-cloud.cjs";

let srv: Awaited<ReturnType<typeof fakeCloud>>;
const file = path.join(path.dirname(sealKeyFile()), "cloud.json");
beforeAll(async () => void (srv = await fakeCloud()));
beforeEach(() => fs.rmSync(file, { force: true }));
afterEach(() => {
  setCloudConfig(undefined);
  setCloudHost(null);
  setCloudStore(null);
});
afterAll(() => srv.close());

const mesh = (n: number): BuildResult => ({
  status: [],
  mesh: { vertices: Float32Array.of(0, 0, 0, n, 0, 0, 0, n, 0), normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1), triangles: Uint32Array.of(0, 1, 2), faceGroups: Int32Array.of(0, 3, 0), lines: new Float32Array(), edgeGroups: new Int32Array() },
  metrics: { volume: n, area: n, bbox: [[0, 0, 0], [n, n, 0]], faces: 1, edges: 0, solids: 1 },
  ms: 1,
});
let built = 0;
const base = {
  generation: () => 1,
  build: async () => mesh(1),
  check: async () => ({ status: [], paramErrors: [], solid: true }),
  asmParts: async (parts: { key: string; source: ComponentSource }[]) => ((built += parts.length), parts.map((p, i) => ({ key: p.key, result: mesh(i + 1) }))),
  asmKnow: async () => undefined,
  interference: async () => Object.assign([], { stats: { pairs: 0, culled: 0, exact: 0, reused: 0, undetermined: 0 } }),
  clashDetail: async () => [],
  stepSplit: async () => null,
};
const part = (i: number) => ({ id: `c${i}`, name: `Díl ${i}`, source: { kind: "file" as const, fileName: `d${i}.step`, format: "step" as const, data: btoa(`ISO-10303-21; ${i}`) }, placement: { position: [i, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] } });
const doc = (): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name: "Zkouška", material: "ocel", kind: "assembly", features: [], components: [1, 2, 3].map(part) });
const run = async (text: string) => {
  const ws = new MemoryWorkspace();
  await ws.openInTab(doc());
  const kernel = withCloud(base as never, MNCAD_VERSION) as unknown as EngineHost["kernel"];
  const r = await runScript(ws, text, { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() } as EngineHost);
  return { out: formatConsole(r), codes: r.entries.map((e) => e.code) };
};

describe("příkaz mezipaměť", () => {
  it("rozbor cs / en / de a chyba zápisu", () => {
    expect(parseCloudLine("mezipaměť")).toEqual({ op: "status" });
    expect(parseCloudLine("mezipaměť smazat počítač")).toEqual({ op: "delete", all: true, local: true });
    expect(parseCloudLine("cache delete local")).toEqual({ op: "delete", all: true, local: true });
    expect(parseCloudLine("mezipaměť uložit cloud dní 5")).toEqual({ op: "save", to: "cloud", days: 5 });
    expect(parseCloudLine("cache save local")).toEqual({ op: "save", to: "local" });
    expect(parseCloudLine("cache delete all")).toEqual({ op: "delete", all: true });
    expect(parseCloudLine("zwischenspeicher löschen")).toEqual({ op: "delete", all: false });
    expect(parseCloudLine("zwischenspeicher speichern cloud tage 30")).toEqual({ op: "save", to: "cloud", days: 30 });
    expect(parseCloudLine("nová sestava")).toBeNull();
    expect(() => parseCloudLine("mezipaměť uložit cloud dní 31")).toThrow(/1–30/);
  });

  it("CLI: bez --cloud nic neodejde; s ním uloží, příště díly nestaví, dá odkaz a smaže", async () => {
    expect(cloudInit(undefined, {}, false)).toBeNull();
    expect(cloudInit(undefined, { MNCAD_CLOUD: "0" }, false)).toBeNull();
    expect(cloudInit(undefined, { MNCAD_CLOUD: "1" }, false)).toEqual({ days: 10 });
    expect(cloudInit("3", { MNCAD_CLOUD: "7" }, true)).toEqual({ days: 3, block: true });
    expect(cloudInit(true, { MNCAD_CLOUD_URL: "http://example.com" }, false)).toEqual({ days: 10 });
    expect(parseArgs(["run", "a.txt", "--cloud", "5"])).toMatchObject({ cloud: "5" });
    expect(parseArgs(["run", "a.txt", "--cloud"])).toMatchObject({ cloud: true });

    installCloud(undefined);
    expect(cloudConfig()).toBeNull();
    const off = await run("mezipaměť uložit cloud");
    expect(off.codes).toContain("cloud.failed");
    // kopie z repozitáře na skutečný server nikdy
    installCloud({ days: 5, block: true });
    expect(cloudConfig()).toBeNull();
    expect(srv.log).toHaveLength(0);

    installCloud(cloudInit("5", { MNCAD_CLOUD_URL: srv.url }, true)!);
    built = 0;
    const saved = await run("mezipaměť uložit cloud");
    expect(saved.codes).toContain("cloud.saved");
    expect(built).toBeGreaterThan(0);
    expect(cloudState().sets).toHaveLength(1);
    expect(Math.round((cloudState().sets[0].exp - Date.now()) / 864e5)).toBe(5);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(fs.readFileSync(file, "utf8")).not.toMatch(/Zkouška|Díl|step/);
    built = 0;
    const link = await run("mezipaměť odkaz\nstav");
    expect(link.out).toMatch(/https:\/\/mnastrojarna\.cz\/cad#c=[\w-]{22}\.[\w-]{43}/);
    expect(built).toBe(0);
    expect((await run("mezipaměť smazat")).codes).toContain("cloud.deleted");
    expect(srv.stored()).toBe(0);
    expect(cloudState().sets).toHaveLength(0);
  });

  it("okno programu bez souhlasu jen zobrazí dotaz", async () => {
    setCloudConfig({ url: srv.url, key: "x" });
    const n = srv.log.length;
    let asked = 0;
    setCloudHost({ allowed: () => false, days: () => 10, ask: () => void asked++ });
    expect(cloudHost()).not.toBeNull();
    expect((await run("mezipaměť uložit cloud")).codes).toContain("cloud.asked");
    expect(asked).toBe(1);
    expect(srv.log.length).toBe(n);
  });
});
