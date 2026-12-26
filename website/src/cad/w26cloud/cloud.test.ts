/** Vlna 26, C1: šifrování, otevření, stropy, vypršení, cizí přístup a poškozená data proti falešnému serveru (syntetické díly). */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sourceKey } from "../assembly";
import type { AsmComponent, BuildResult, CadDoc } from "../types";
import { b64u, unb64u } from "../live/crypto";
import { cloudLink, deleteSet, openSet, parseCloudLink, saveSet } from "./cloud";
import { cloudConfig, setCloudConfig } from "./config";
import { asmFind, isViewDoc, openManifest, sealSet, viewDoc, type CloudPart } from "./format";
import { getFile, putFile, rpc, type CloudError } from "./net";
import { addRecord, cloudState, setCloudStore, updateCloudState } from "./state";
import { fakeCloud } from "../../../e2e/lib/fake-cloud.cjs";

type Fake = Awaited<ReturnType<typeof fakeCloud>>;
const REAL = process.env.MNCAD_CLOUD_TEST_URL; // skutečné Storage API z supabase-cad/tests/cloud/stack.sh
let srv: Fake;
beforeAll(async () => void (srv = await fakeCloud()));
afterAll(async () => {
  setCloudConfig(undefined);
  await srv.close();
});
beforeEach(() => {
  setCloudConfig({ url: srv.url, key: "test" });
  Object.assign(srv.st, { maxTotal: 500 * 1048576, maxSet: 40 * 1048576, savesPerDay: 100, monthDownload: 2 ** 31, reason: null, missing: false });
});

/** díl = zvlněná deska n × n; názvy jsou schválně „tajné“ */
function part(i: number, n = 12): BuildResult {
  const v: number[] = [], nn: number[] = [], t: number[] = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) (v.push(x, y, Math.sin(x * 0.7 + i) * 2), nn.push(0, 0, 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x; t.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  return {
    status: [{ id: "f1", ok: true, info: "TAJNY-NAZEV", data: { x: "TAJNY-NAZEV" } }],
    mesh: { vertices: Float32Array.from(v), normals: Float32Array.from(nn), triangles: Uint32Array.from(t), faceGroups: Int32Array.from([0, t.length, 0]), lines: Float32Array.from([0, 0, 0, 1, 0, 0]), edgeGroups: Int32Array.from([0, 2, 0]) },
    metrics: { volume: 100 + i, area: 5, bbox: [[0, 0, -2], [n, n, 2]], faces: 1, edges: 1, solids: 1 },
    bodies: [{ name: "TAJNY-NAZEV", active: true, faceStart: 0, faceCount: 1, edgeStart: 0, edgeCount: 1, volume: 1 }],
    ms: 3,
  };
}
const hex = (i: number) => i.toString(16).padStart(64, "0");
function asm(count: number, n?: number): { doc: CadDoc; parts: CloudPart[] } {
  const src = (i: number) => ({ kind: "file" as const, fileName: `TAJNY-NAZEV-${i}.step`, format: "step" as const, data: `mnblob:tajny${i}` });
  const comp = (i: number, x: number): AsmComponent => ({ id: `c${i}-${x}`, name: `TAJNY-NAZEV ${i}`, number: "VYKRES-4711", source: src(i), placement: { position: [x, 2, 3], rotation: [0, 0, 30] }, color: "#336699" });
  const doc: CadDoc = {
    app: "mnastrojarna-cad", version: 2, name: "TAJNY-NAZEV sestava", material: "ocel", kind: "assembly", features: [],
    components: [
      ...Array.from({ length: count }, (_, i) => comp(i, i * 10)),
      { id: "s", name: "TAJNY-NAZEV podsestava", placement: { position: [5, 0, 0], rotation: [0, 90, 0] }, source: { kind: "asm", doc: { app: "mnastrojarna-cad", version: 2, name: "TAJNY-NAZEV pod", material: "ocel", kind: "assembly", features: [], components: [comp(0, 1), comp(1, 2)] } } },
    ],
  };
  return { doc, parts: Array.from({ length: count }, (_, i) => ({ key: sourceKey(src(i)), sha: hex(i + 1), result: part(i, n) })) };
}
const read = async (id: string, key: string) => {
  const s = await openSet(id, key);
  const got: BuildResult[] = [];
  for await (const l of s.parts) for (const x of l) got[x.i] = x.result;
  return { ...s, got };
};
const why = (p: Promise<unknown>) => p.then(() => "ok", (e: CloudError) => e.reason ?? String(e));
const flip = (b: Uint8Array, i: number) => Uint8Array.from(b, (x, k) => (k === i ? x ^ 1 : x));

describe("cloudová mezipaměť sestavy", () => {
  it("uloží a otevře tutéž sestavu; server nevidí názvy, čísla výkresů, otisky dílů ani klíč", async () => {
    const { doc, parts } = asm(40);
    srv.seen.length = 0;
    const r = await saveSet(doc, parts, "1.0", { days: 10 });
    expect(Math.round((r.exp - Date.now()) / 864e5)).toBe(10);
    const o = await read(r.id, r.key);
    expect(o.got).toHaveLength(40);
    expect(o.got[7].metrics).toEqual(parts[7].result.metrics);
    expect(o.got[7].mesh!.triangles).toEqual(parts[7].result.mesh!.triangles);
    const v = viewDoc(o.manifest);
    expect(v.components).toHaveLength(41);
    expect(v.components![3].placement).toEqual(doc.components![3].placement);
    expect(v.components![40].source.kind === "asm" && v.components![40].source.doc.components).toHaveLength(2);
    expect(isViewDoc(v)).toBe(true);
    expect(isViewDoc(doc)).toBe(false);
    expect(JSON.stringify([v, o.manifest, o.got[0].status])).not.toMatch(/TAJNY|VYKRES|tajny/);
    const all = Buffer.concat(srv.seen).toString("latin1");
    for (const x of ["TAJNY", "VYKRES", "tajny", hex(8), r.key, Buffer.from(unb64u(r.key)).toString("latin1"), r.find]) expect(all.includes(x)).toBe(false);
  });

  it("velký díl přes hranici souborů: rozdělení a složení beze ztráty", async () => {
    const { doc, parts } = asm(9, 60);
    const key = crypto.getRandomValues(new Uint8Array(32));
    const files = await sealSet(doc, parts, key, "1.0", { fileMax: 900 });
    expect(files.length).toBeGreaterThan(8);
    expect(Math.max(...files.map((f) => f.length))).toBeLessThanOrEqual(Math.max(900, files[0].length));
    const { openParts } = await import("./format");
    const m = await openManifest(key, files[0], files.length);
    const got: BuildResult[] = [];
    for await (const l of openParts(key, m, async (i) => files[i])) for (const x of l) got.push(x.result);
    expect(got.map((g) => g.metrics!.volume)).toEqual(parts.map((p) => p.result.metrics!.volume));
    // zkrácená řada, prohozené soubory, změněný bajt i cizí klíč = poškozeno, nikdy tiše jiná geometrie
    await expect(openManifest(key, files[0], files.length - 1)).rejects.toThrow();
    await expect(openManifest(crypto.getRandomValues(new Uint8Array(32)), files[0], files.length)).rejects.toThrow();
    const run = async (f: (i: number) => Uint8Array) => { for await (const l of openParts(key, m, async (i) => f(i))) void l; };
    await expect(run((i) => files[i === 1 ? 2 : i === 2 ? 1 : i])).rejects.toThrow();
    await expect(run((i) => (i === 3 ? flip(files[i], 100) : files[i]))).rejects.toThrow();
  });

  it("poškozená data na serveru a špatný klíč", async () => {
    const { doc, parts } = asm(5);
    const r = await saveSet(doc, parts, "1.0", { days: 3 });
    const f = [...srv.files.values()].filter((x) => x.set === r.id)[1];
    f.data = Buffer.from(flip(f.data!, 50));
    expect(await why(read(r.id, r.key))).toBe("damaged");
    // jiný klíč = jiný čtecí token: server nic nevydá
    expect(await why(read(r.id, b64u(crypto.getRandomValues(new Uint8Array(32)))))).toBe("not-found");
  });

  it("cizí přístup: bez tokenu nejde stáhnout, přepsat, smazat ani vypsat", async () => {
    const { doc, parts } = asm(5);
    const r = await saveSet(doc, parts, "1.0", { days: 3 });
    const [name, f] = [...srv.files].find(([, x]) => x.set === r.id)!;
    expect(await why(getFile(name, f.size))).toBe("not-found");
    const old = f.data;
    await putFile(name, new Uint8Array(10)).catch(() => undefined);
    expect(srv.files.get(name)!.data).toBe(old);
    await rpc("cad_cloud_delete", { p_id: r.id, p_delete: "cizi" });
    expect((await read(r.id, r.key)).got).toHaveLength(5);
    // příjemce odkazu mazací token nemá
    expect(await deleteSet({ id: r.id })).toBe(false);
    expect(await deleteSet(r)).toBe(true);
    expect(await why(read(r.id, r.key))).toBe("not-found");
    expect([...srv.files.values()].some((x) => x.set === r.id)).toBe(false);
  });

  it("vypršelá sada se neotevře a po úklidu na serveru nezůstane", async () => {
    const { doc, parts } = asm(5);
    const r = await saveSet(doc, parts, "1.0", { days: 1 });
    srv.sets.get(r.id)!.exp = Date.now() - 1;
    expect(await why(read(r.id, r.key))).toBe("not-found");
    srv.sweep();
    expect(srv.sets.has(r.id)).toBe(false);
  });

  it("stropy: plno, moc velká, moc uložení, stahování; nedokončené nahrávání se hned uklidí", async () => {
    const { doc, parts } = asm(5);
    const save = () => saveSet(doc, parts, "1.0", { days: 3 });
    srv.sweep();
    const files = srv.files.size;
    srv.st.maxTotal = 10;
    expect(await why(save())).toBe("full");
    srv.st.maxTotal = 500 * 1048576;
    srv.st.maxSet = 100;
    expect(await why(save())).toBe("too-big");
    srv.st.maxSet = 40 * 1048576;
    srv.st.savesPerDay = 0;
    expect(await why(save())).toBe("too-many");
    srv.st.savesPerDay = 1000;
    const r = await save();
    srv.st.monthDownload = 0;
    expect(await why(read(r.id, r.key))).toBe("traffic");
    await deleteSet(r);
    const ctl = new AbortController();
    expect(await why(saveSet(doc, parts, "1.0", { days: 3, signal: ctl.signal, onProgress: (p) => p.phase === "send" && ctl.abort() }))).toMatch(/abort/i);
    expect(srv.files.size).toBe(files);
  });

  it("server funkci nemá nebo je vypnutý; bez nasazení se nenabízí", async () => {
    const { doc, parts } = asm(5);
    srv.st.missing = true;
    expect(await why(saveSet(doc, parts, "1.0", { days: 3 }))).toBe("off");
    srv.st.missing = false;
    srv.st.reason = "cleanup" as never;
    expect(await why(saveSet(doc, parts, "1.0", { days: 3 }))).toBe("cleanup");
    setCloudConfig({ url: "http://127.0.0.1:9", key: "x" });
    expect(await why(saveSet(doc, parts, "1.0", { days: 3 }))).toBe("network");
    setCloudConfig(undefined);
    expect(cloudConfig()?.url).toBe("https://qoquknfrhhahlmwznvff.supabase.co"); // cloud CADu, ne firemní systém
    vi.stubEnv("NEXT_PUBLIC_CAD_CLOUD", "off");
    try {
      expect(cloudConfig()).toBeNull();
      expect(await why(saveSet(doc, parts, "1.0", { days: 3 }))).toBe("off");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("odkaz s klíčem za #, otisk sestavy a paměť zařízení", async () => {
    const r = { id: "01234567-89ab-4cde-8f01-23456789abcd", key: b64u(new Uint8Array(32).fill(7)) };
    const url = cloudLink(r);
    expect(url.split("#")[0]).toBe("https://mnastrojarna.cz/cad");
    expect(parseCloudLink(`Podívej: ${url}.`)).toEqual(r);
    expect(parseCloudLink("https://mnastrojarna.cz/cad#q=abc")).toBeNull();
    expect(await asmFind(["b", "a", "a"])).toBe(await asmFind(["a", "b"]));
    let mem: string | null = null;
    setCloudStore({ read: () => mem, write: (s) => void (mem = s) });
    try {
      expect(cloudState()).toEqual({ ask: true, auto: false, days: 10, sets: [] });
      expect(mem).toBeNull();
      addRecord({ ...r, at: 1, exp: Date.now() + 1000, parts: 1, bytes: 1, find: "f", app: "1" });
      addRecord({ ...r, id: "x", at: 1, exp: Date.now() - 1, parts: 1, bytes: 1, find: "g", app: "1" });
      expect(cloudState().sets.map((x) => x.id)).toEqual([r.id]);
      updateCloudState((s) => ({ ...s, days: 99, sets: [] }));
      expect(cloudState().days).toBe(30);
      mem = "{nesmysl";
      expect(cloudState().ask).toBe(true);
    } finally {
      setCloudStore(null);
    }
  });

  it.runIf(REAL)("proti skutečnému úložišti (místní Supabase): uložit, otevřít, smazat", async () => {
    setCloudConfig({ url: REAL!, key: "test" });
    const { doc, parts } = asm(300, 90);
    const t0 = Date.now();
    const r = await saveSet(doc, parts, "1.0", { days: 1 });
    const t1 = Date.now();
    expect((await read(r.id, r.key)).got).toHaveLength(300);
    console.log(`skutečné úložiště: ${(r.bytes / 1048576).toFixed(2)} MB, uložení ${t1 - t0} ms, otevření ${Date.now() - t1} ms`);
    await deleteSet(r);
    expect(await why(read(r.id, r.key))).toBe("not-found");
  });
});
