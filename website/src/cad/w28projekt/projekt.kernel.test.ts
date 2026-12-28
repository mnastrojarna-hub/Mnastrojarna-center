/** Export celého projektu (PR28-01, PR28-02) se skutečným jádrem: soupis, výběr, složky, kontrola archivu nezávislým `unzip`. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { runScript } from "../engine/run";
import { readZip } from "../formats/zip";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import type { AsmComponent, CadDoc } from "../types";
import { branchKeys, projectItems, projectRows } from "./inventory";
import { cleanName, packJobs, ProjectPack } from "./pack";
import { ZipPack } from "./zip-pack";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const comp = (id: string, name: string, doc: CadDoc, x = 0): AsmComponent => ({ id, name, source: doc.kind === "assembly" ? { kind: "asm", doc } : { kind: "part", doc }, placement: { position: [x, 0, 0], rotation: [0, 0, 0] } });
const asm = (name: string, components: AsmComponent[]): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", kind: "assembly", features: [], components });
const unzip = async (b: Blob) => new Map(readZip(await b.arrayBuffer()).map((e) => [e.name, e]));

describe("export celého projektu", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (f) => (f.endsWith(".wasm") ? WASM : f) }));
  await kernel.init();
  const host: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() };
  const make = async (script: string[]): Promise<CadDoc> => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, script.join("\n"), host);
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    return ws.listDocs().at(-1)!.doc;
  };
  const plate = await make(["nový díl Deska", "kvádr 80 60 10", "díra 10,5 skrz v 40 30", "výkres A3 na šířku pohledy přední,horní", "výkres nepředepsané ISO 2768-mK"]);
  const pin = await make(["nový díl Čep", "válec 10 40"]);
  const bad: CadDoc = { ...pin, name: "Vadný", features: [{ id: "x", name: "Import", type: "import", fileName: "x.step", format: "step", data: "AAAA" }] };
  const root = asm("Přípravek 1/2", [comp("a", "Rám", asm("Rám", [comp("p1", "Deska", plate), comp("c1", "Čep", pin, 100)])), comp("c2", "Čep", pin, 200), comp("c3", "Čep", pin, 300)]);
  const items = projectItems(root);

  it("soupis: strom, opakovaný díl má jeden klíč, hledání a řazení", () => {
    expect(items.map((x) => [x.depth, x.type, x.name, x.count])).toEqual([
      [0, "assembly", "Přípravek 1/2", 1],
      [1, "assembly", "Rám", 1],
      [2, "part", "Deska", 1],
      [3, "drawing", expect.any(String), 1],
      [2, "part", "Čep", 1],
      [1, "part", "Čep", 2],
    ]);
    expect(items[4].key).toBe(items[5].key);
    expect(new Set(items.map((x) => x.path)).size).toBe(items.length);
    expect(branchKeys(items, items[1].path)).toHaveLength(4);
    expect(projectRows(items, { find: "cep" }).map((x) => x.name)).toEqual(["Čep", "Čep"]);
    expect(projectRows(items, { sort: "name", types: ["part"] }).map((x) => x.name)).toEqual(["Čep", "Deska"]);
  });

  it("celý projekt: složky podle podsestav, čitelné názvy, soupis; archiv přečte i cizí program", async () => {
    const seen: string[] = [];
    const p = new ProjectPack(root, null);
    const r = await p.run(host, new MemoryWorkspace(), { progress: (x) => seen.push(`${x.done}/${x.total}`) });
    expect(r.lines.flatMap((l) => l.errors)).toEqual([]);
    expect(r.name).toBe("Přípravek 1_2.zip");
    const z = await unzip(r.zip);
    expect([...z.keys()].sort()).toEqual(["Přípravek 1_2 kusovník.csv", "Přípravek 1_2.step", "Rám/Deska výkres.pdf", "Rám/Deska.step", "Rám/Rám kusovník.csv", "Rám/Rám.step", "Rám/Čep.step", "soupis projektu.csv"].sort());
    expect(new TextDecoder().decode(await z.get("Rám/Deska.step")!.read())).toContain("ISO-10303-21");
    expect(new TextDecoder("latin1").decode((await z.get("Rám/Deska výkres.pdf")!.read()).subarray(0, 5))).toBe("%PDF-");
    const list = new TextDecoder().decode(await z.get("soupis projektu.csv")!.read());
    expect(list.split("\r\n").filter((l) => l.includes(";Čep;"))).toHaveLength(2);
    expect(seen.at(-1)).toBe(`${p.total}/${p.total}`);
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mn-zip-")), "p.zip");
    fs.writeFileSync(f, new Uint8Array(await r.zip.arrayBuffer()));
    const t = spawnSync("python3", ["-I", "-c", "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print('\\n'.join(z.namelist()))", f], { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf8" } });
    if (!t.error) expect(t.stdout.trim().split("\n").sort()).toEqual([...z.keys()].sort());
    fs.rmSync(path.dirname(f), { recursive: true });
  });

  it("výběr: jen zaškrtnuté položky a formáty; nevybraný díl v balíku není ani jménem", async () => {
    const pick = new Set([items[2].key]);
    const r = await new ProjectPack(root, pick, { model: ["step", "stl"], drawing: ["pdf"], draft: ["dxf"], bom: true }).run(host, new MemoryWorkspace());
    const z = await unzip(r.zip);
    expect([...z.keys()].sort()).toEqual(["Rám/Deska.step", "Rám/Deska.stl", "soupis projektu.csv"]);
    for (const e of z.values()) expect(new TextDecoder().decode(await e.read())).not.toContain("Čep");
  });

  it("zrušení uprostřed souboru: rozdělaná položka se nepočítá za hotovou a po pokračování v balíku je", async () => {
    const stop = new AbortController();
    const kernel2 = new Proxy(host.kernel, { get: (t, k) => {
      const f = Reflect.get(t, k) as unknown;
      return typeof f === "function" ? (...a: unknown[]) => (stop.abort(), (f as (...x: unknown[]) => unknown).apply(t, a)) : f;
    } });
    const p = new ProjectPack(asm("Celek", [comp("p", "Deska", plate)]), null, { model: ["step"], drawing: [], draft: [], bom: false });
    await expect(p.run({ ...host, kernel: kernel2 }, new MemoryWorkspace(), { signal: stop.signal })).rejects.toThrow();
    expect([p.ready, p.names.size]).toEqual([0, 0]);
    const r = await p.run(host, new MemoryWorkspace());
    expect([r.files, r.failed]).toEqual([2, 0]);
  });

  it("vadný díl balík nezastaví; po zrušení se pokračuje bez opakování hotového", async () => {
    const d = asm("S vadou", [comp("p", "Deska", plate), comp("v", "Vadný", bad)]);
    const parts = new Set(projectItems(d).filter((x) => x.type === "part").map((x) => x.key));
    const p = new ProjectPack(d, parts);
    const stop = new AbortController();
    await expect(p.run(host, new MemoryWorkspace(), { signal: stop.signal, progress: (x) => x.done === 1 && stop.abort() })).rejects.toThrow();
    const ready = p.ready;
    expect(ready).toBeGreaterThanOrEqual(1);
    const names: string[] = [];
    const r = await p.run(host, new MemoryWorkspace(), { progress: (x) => names.push(x.name) });
    expect(names).not.toContain("Deska");
    expect([r.files, r.failed]).toEqual([1, 1]);
    expect(r.lines.find((l) => l.errors.length)!.item.name).toBe("Vadný");
  });
});

describe("názvy a archiv", () => {
  it("název platí ve Windows i v ZIPu, stejné názvy se nepřepíšou", () => {
    expect([cleanName("A/B: 1?"), cleanName("con"), cleanName(" . "), cleanName("../x")]).toEqual(["A_B_ 1_", "_con", "_", ".._x"]);
    const a = (n: number): CadDoc => ({ ...asm("x", []), kind: "part", features: [{ id: "f", name: String(n), type: "box" } as never] });
    const d = asm("S", [comp("1", "Díl", a(1)), comp("2", "díl", a(2))]);
    const it2 = projectItems(d);
    expect(packJobs(it2, new Set(it2.map((x) => x.key)), { model: ["step"], drawing: [], draft: [], bom: false }).map((j) => j.base)).toEqual(["S", "Díl", "díl (2)"]);
  });
  it("400 souborů: archiv drží jen komprimovaná data", async () => {
    const z = new ZipPack();
    const data = new TextEncoder().encode("#1=CARTESIAN_POINT('',(0.,0.,0.));\n".repeat(3000));
    for (let i = 0; i < 400; i++) await z.add(`složka/díl ${i}.step`, data);
    expect(z.bytes).toBeLessThan(400 * data.length * 0.05);
    const e = readZip(await z.finish().arrayBuffer());
    expect(e).toHaveLength(400);
    expect((await e[399].read()).length).toBe(data.length);
  });
});
