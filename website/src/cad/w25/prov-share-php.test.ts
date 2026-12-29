/**
 * Vlna 25, A10: podpis štítku původu ve vlastním úložišti sdílení (public/cad/share/store.php, skutečný `php -S` na
 * 127.0.0.1 – nic nejde ven). Nahrání se štítkem → server podepíše štítek + SHA-256 uložených bajtů klíčem, který si
 * vytvoří sám mimo web (.origin-key); `?origin=<id>` ověří podpis. Změněný obsah po podpisu / změněný štítek = neplatný
 * podpis. Klient: createShareLink → štítek v obsahu i v podpisu → openShareLink (storeId) → shareSignature.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createShareLink, openShareLink, parseShareHash, resetShareProbe } from "../share";
import { payloadOrigin, shareSignature } from "../share-origin";
import { newJob } from "../job-start";
import { emptyDoc, type CadDoc } from "../types";

const PHP = process.env.MN_SHARE_PHP || "php";
const PHP_OK = spawnSync(PHP, ["-v"], { stdio: "ignore" }).status === 0;
const SHARE = path.resolve(__dirname, "../../../public/cad/share");
const T = 30_000;

type Srv = { base: string; origin: string; root: string; data: string; proc: ChildProcess };
const servers: Srv[] = [];
const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(port));
    });
  });
async function startPhp(env: Record<string, string> = {}): Promise<Srv> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mn-prov-php-"));
  const docroot = path.join(root, "www");
  fs.mkdirSync(path.join(docroot, "cad", "share"), { recursive: true });
  for (const f of ["index.php", "store.php"]) fs.copyFileSync(path.join(SHARE, f), path.join(docroot, "cad", "share", f));
  const port = await freePort();
  const proc = spawn(PHP, ["-S", `127.0.0.1:${port}`, "-t", docroot], { env: { ...process.env, ...env }, stdio: "ignore" });
  const origin = `http://127.0.0.1:${port}`;
  const base = `${origin}/cad/share/`;
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(base + "?ping")).ok) break;
    } catch {
      /* ještě neběží */
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  const data = env.MN_SHARE_DATA === "local" ? path.join(docroot, "cad", "share", "data") : path.join(root, "cad-share-data");
  const s = { base, origin, root, data, proc };
  servers.push(s);
  return s;
}
afterAll(() => {
  for (const s of servers) {
    s.proc.kill();
    fs.rmSync(s.root, { recursive: true, force: true });
  }
});

const ORIGIN_NATIVE = "origin=native job=Z20260101-ab12 journal=0a1b2c3d n=3 geo=11223344 dims=- rev=r.abcdef imports=-";
const create = async (s: Srv, body: Uint8Array, headers: Record<string, string> = {}, total = body.length) => {
  const res = await fetch(`${s.base}?days=5&total=${total}`, { method: "POST", headers: { "Content-Type": "application/octet-stream", ...headers }, body: body as BodyInit });
  return { res, j: (await res.json()) as { id: string; del: string; size: number; done: boolean } };
};
const sig = async (s: Srv, id: string, headers: Record<string, string> = {}) => {
  const res = await fetch(`${s.base}?origin=${id}`, { headers });
  return { status: res.status, j: (await res.json()) as { ok: boolean; signed: boolean; valid?: boolean; origin?: string; sha?: string; why?: string; error?: string } };
};
const bytes = (n: number, seed = 7) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed) & 0xff);

describe.skipIf(!PHP_OK)("podpis štítku původu ve store.php (php -S)", () => {
  let A: Srv;
  beforeAll(async () => {
    A = await startPhp({ MN_SHARE_CHUNK: "100000" });
  }, T);

  it("nahrání se štítkem → podpis platí; klíč vznikl na serveru mimo web (64 hex), v odpovědi nikdy není", async () => {
    const body = bytes(5000);
    const { res, j } = await create(A, body, { "X-MNCAD-Origin": ORIGIN_NATIVE });
    expect(res.status).toBe(201);
    const v = await sig(A, j.id);
    expect(v.status).toBe(200);
    expect(v.j).toMatchObject({ ok: true, signed: true, valid: true, origin: ORIGIN_NATIVE });
    expect(v.j.sha).toMatch(/^[0-9a-f]{64}$/);
    const key = fs.readFileSync(path.join(A.data, ".origin-key"), "utf8");
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(v.j)).not.toContain(key);
    expect(fs.readFileSync(path.join(A.data, `${j.id}.json`), "utf8")).not.toContain(key);
    // data mimo webový kořen: klíč přes HTTP nejde stáhnout
    expect((await fetch(`${A.origin}/cad-share-data/.origin-key`)).status).toBe(404);
  }, T);

  it("upravený výstup po podpisu → neplatný (content_changed); změněný štítek → neplatný (signature_invalid)", async () => {
    const { j } = await create(A, bytes(3000, 3), { "X-MNCAD-Origin": ORIGIN_NATIVE.replace("native", "imported").replace("imports=-", "imports=tvar.step") });
    expect((await sig(A, j.id)).j).toMatchObject({ signed: true, valid: true });
    const bin = path.join(A.data, `${j.id}.bin`);
    const orig = fs.readFileSync(bin);
    const bad = Buffer.from(orig);
    bad[100] ^= 0xff;
    fs.writeFileSync(bin, bad);
    expect((await sig(A, j.id)).j).toMatchObject({ signed: true, valid: false, why: "content_changed" });
    fs.writeFileSync(bin, orig);
    expect((await sig(A, j.id)).j).toMatchObject({ valid: true });
    // podvržený štítek NATIVNÍ v záznamu (bez klíče nejde podepsat)
    const meta = path.join(A.data, `${j.id}.json`);
    const m = JSON.parse(fs.readFileSync(meta, "utf8")) as Record<string, unknown>;
    fs.writeFileSync(meta, JSON.stringify({ ...m, origin: ORIGIN_NATIVE }));
    expect((await sig(A, j.id)).j).toMatchObject({ signed: true, valid: false, why: "signature_invalid", origin: ORIGIN_NATIVE });
  }, T);

  it("bez štítku / s neplatnou hlavičkou nic nepodepíše; nahrání po částech se podepíše až po poslední části", async () => {
    const plain = await create(A, bytes(1000));
    expect((await sig(A, plain.j.id)).j).toEqual({ ok: true, signed: false });
    const junk = await create(A, bytes(1000), { "X-MNCAD-Origin": "origin=native; rm -rf /" });
    expect((await sig(A, junk.j.id)).j).toEqual({ ok: true, signed: false });
    const big = bytes(250_000, 9);
    const first = await create(A, big.slice(0, 100_000), { "X-MNCAD-Origin": ORIGIN_NATIVE }, big.length);
    expect(first.j.done).toBe(false);
    expect((await sig(A, first.j.id)).status).toBe(404);
    let size = first.j.size;
    while (size < big.length) {
      const r = await fetch(`${A.base}?id=${first.j.id}&offset=${size}`, { method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Delete-Token": first.j.del }, body: big.slice(size, size + 100_000) as BodyInit });
      size = ((await r.json()) as { size: number }).size;
    }
    expect((await sig(A, first.j.id)).j).toMatchObject({ signed: true, valid: true, origin: ORIGIN_NATIVE });
  }, T);

  it("dotaz z cizí stránky = 403; neplatné id = 400", async () => {
    const { j } = await create(A, bytes(800), { "X-MNCAD-Origin": ORIGIN_NATIVE });
    expect((await sig(A, j.id, { Origin: "https://cizi.example" })).status).toBe(403);
    expect((await fetch(`${A.base}?origin=../x`)).status).toBe(400);
  }, T);
});

describe.skipIf(!PHP_OK)("klient: odkaz se štítkem → otevření → podpis serveru", () => {
  let S: Srv;
  beforeAll(async () => {
    S = await startPhp();
  }, T);
  afterEach(() => {
    vi.unstubAllGlobals();
    resetShareProbe();
  });
  it("dokument se zakázkou: štítek v obsahu odkazu i v podpisu; podpis platí, upravený obsah ne", async () => {
    vi.stubGlobal("location", { origin: S.origin, pathname: "/cad" });
    const d: CadDoc = { ...emptyDoc("Deska"), job: newJob("model", "Zkouška", Date.now()) };
    const r = await createShareLink(d, { days: 3 });
    expect(r.mode).toBe("self");
    const o = await openShareLink(parseShareHash(r.url.slice(r.url.indexOf("#")))!);
    if (!o.ok) throw new Error(o.reason);
    expect(payloadOrigin(o.payload.origin)).toMatchObject({ kind: "undetermined", job: d.job!.id });
    expect(o.storeId).toBe(r.id);
    const s1 = await shareSignature(o.storeId!, S.base);
    expect(s1).toMatchObject({ signed: true, valid: true, origin: o.payload.origin });
    const bin = path.join(S.data, `${r.id}.bin`);
    const b = fs.readFileSync(bin);
    b[b.length - 1] ^= 1;
    fs.writeFileSync(bin, b);
    expect(await shareSignature(o.storeId!, S.base)).toMatchObject({ signed: true, valid: false, why: "content_changed" });
    // dokument bez zakázky a bez importu: štítek se neposílá
    const r2 = await createShareLink(emptyDoc("Prázdný díl"), { days: 3 }).catch(() => null);
    if (r2?.id) expect(await shareSignature(r2.id, S.base)).toEqual({ signed: false, reason: "none" });
  }, T);
});
