// M26-01 (doplněk majitele): STATICKÝ odkaz s QR oběma směry – odkaz běhu dostane QR obrázek, a odkaz / kód / obrázek QR
// (PNG i JPG) jde otevřít jako plnohodnotný dokument (`otevřít`, `--open`, `start --open`). Skutečné store.php na loopbacku.
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource } from "../engine/host";
import type { EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { readDocument } from "../engine/open-file";
import { runScript } from "../engine/run";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { encodeQr } from "../qr";
import { resetShareProbe } from "../share";
import type { CadDoc } from "../types";
import { imagePixels, qrPng } from "./image-file";
import { looksLikeLink } from "./open-share";
import { materializeShare } from "./open-share-file";
import { decodeQrImage } from "./qr-image";
import { qrText, shareQrs } from "./share-qr-out";

const SHARE = path.resolve(__dirname, "../../../public/cad/share");
const port = () => new Promise<number>((r) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = (s.address() as net.AddressInfo).port; s.close(() => r(p)); }); });
let php: ChildProcess;
let dir = "";
let ORIGIN = "";
const kernel = { build: async (d: CadDoc) => ({ status: d.features.map((f) => ({ id: f.id, ok: true })), mesh: null, metrics: null, ms: 1 }), asmParts: async () => [], stepSplit: async () => null } as unknown as KernelApi;
const host = (files: Record<string, Uint8Array> = {}): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(files), now: () => Date.now(), share: { base: `${ORIGIN}/cad`, store: `${ORIGIN}/cad/share/` } });

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mn-share-both-"));
  fs.mkdirSync(path.join(dir, "www/cad/share"), { recursive: true });
  for (const f of ["index.php", "store.php"]) fs.copyFileSync(path.join(SHARE, f), path.join(dir, "www/cad/share", f));
  const p = await port();
  ORIGIN = `http://127.0.0.1:${p}`;
  php = spawn("php", ["-S", `127.0.0.1:${p}`, "-t", path.join(dir, "www")], { stdio: "ignore", env: { ...process.env, MN_SHARE_DATA: path.join(dir, "store") } });
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${ORIGIN}/cad/share/?ping`).then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("php -S nenaběhlo");
}, 20_000);
afterAll(async () => {
  // složku smazat až po konci serveru – dřív do ní ještě zapisoval a test náhodně končil ENOENT
  if (php && php.exitCode === null && php.signalCode === null) {
    const end = new Promise((r) => php.once("exit", r));
    php.kill();
    await end;
  }
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});
beforeEach(() => {
  setLang("cs");
  setHostAssets({ share: { page: `${ORIGIN}/cad`, store: `${ORIGIN}/cad/share/`, linkPage: `${ORIGIN}/cad` } });
  resetShareProbe();
});
afterEach(() => setHostAssets({}));

const SCRIPT = "2d nový Pokus\n2d obdélník 0,0 @80,40\n2d kružnice 40,20 8\nsdílet úložiště";

describe("statický odkaz a QR oběma směry", () => {
  it("agent → člověk: ke krátkému odkazu běhu vznikne obrázek QR, který se přečte zpět na týž odkaz", async () => {
    const r = await runScript(new MemoryWorkspace(), SCRIPT, host());
    expect(r.shares?.length, JSON.stringify(r.entries)).toBe(1);
    const url = r.shares![0].url;
    expect(url).toMatch(/\/s#[1-9A-HJ-NP-Za-km-z]{10}$/);
    const out = await shareQrs(r, dir, dir);
    expect(out.lines[0]).toMatch(/qr-Pokus\.png/);
    expect(decodeQrImage(await imagePixels(new Uint8Array(fs.readFileSync(path.join(dir, "qr-Pokus.png")))))).toBe(url);
    // textový QR (terminál, chat) má tichou zónu a stejný počet sloupců na řádek
    const t = qrText(encodeQr(url)).split("\n");
    expect(new Set(t.map((x) => [...x].length)).size).toBe(1);
  });
  it("odkaz qr: SVG i PNG", async () => {
    const h = host();
    const r = await runScript(new MemoryWorkspace(), `${SCRIPT}\nodkaz qr`, h);
    expect(r.counts.errors, JSON.stringify(r.entries)).toBe(0);
    expect([...h.files.files.keys()].sort()).toEqual(expect.arrayContaining(["qr-Pokus.png", "qr-Pokus.svg"]));
  });
  it("člověk → agent: `otevřít` odkaz, s heslem, obrázek QR; výsledek = týž dokument k další práci", async () => {
    const src = new MemoryWorkspace();
    const r = await runScript(src, SCRIPT.replace("úložiště", "úložiště heslo Pokus-77") + "\nsdílet úložiště", host());
    const [locked, open] = r.shares!.map((s) => s.url);
    const want = JSON.stringify((src.present() as { draft?: unknown }).draft);
    const viaLink = await readDocument(host(), open);
    expect(JSON.stringify((viaLink.doc as { draft?: unknown }).draft)).toBe(want);
    expect(viaLink.note).toMatch(/ze sdíleného odkazu .*snímek/);
    const png = await qrPng(encodeQr(open), 8);
    expect(JSON.stringify(((await readDocument(host({ "foto.png": png }), "foto.png")).doc as { draft?: unknown }).draft)).toBe(want);
    await expect(readDocument(host(), locked)).rejects.toThrow(/chráněný heslem/);
    const ws = new MemoryWorkspace();
    const r2 = await runScript(ws, `otevřít "${locked}" heslo Pokus-77\n2d kružnice 10,10 3`, host());
    expect(r2.counts.errors, JSON.stringify(r2.entries)).toBe(0);
    expect(ws.present().name).toBe("Pokus");
    expect(JSON.stringify(ws.present()).length).toBeGreaterThan(want.length);
  });
  it("start --open: odkaz, kód i obrázek QR se uloží jako .mncad do výstupní složky; běžný soubor beze změny", async () => {
    const r = await runScript(new MemoryWorkspace(), SCRIPT, host());
    const url = r.shares![0].url;
    const io = { cwd: dir, env: { MNCAD_SHARE_STORE: `${ORIGIN}/cad/share/` } };
    fs.writeFileSync(path.join(dir, "qr.png"), await qrPng(encodeQr(url), 5));
    for (const x of [url, url.split("#")[1], "qr.png"]) {
      const f = await materializeShare(x, io, "out");
      expect(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).name).toBe("Pokus");
    }
    expect(await materializeShare("dil.mncad", io, "out")).toBe("dil.mncad");
  });
  it("kód jen z písmen (bez číslice): existující soubor má přednost, jinak se otevře jako odkaz", async () => {
    // dřív se takový kód bral za název souboru – asi každý šestý odkaz poslaný jen kódem nešel otevřít
    let code = "";
    for (let i = 0; i < 120 && !code; i++) {
      const r = await runScript(new MemoryWorkspace(), SCRIPT, host());
      const c = r.shares![0].url.split("#")[1];
      if (!/[0-9]/.test(c)) code = c;
    }
    expect(code, "120 kódů po sobě mělo číslici").not.toBe("");
    expect(looksLikeLink(code)).toBe(false);
    const io = { cwd: dir, env: { MNCAD_SHARE_STORE: `${ORIGIN}/cad/share/` } };
    const f = await materializeShare(code, io, "out");
    expect(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")).name).toBe("Pokus");
    expect((await readDocument(host(), code)).doc.name).toBe("Pokus");
    fs.writeFileSync(path.join(dir, code), "soubor");
    expect(await materializeShare(code, io, "out")).toBe(code);
    await expect(readDocument(host(), "Hridelkova")).rejects.toMatchObject({ name: "MissingInputError" });
    expect(await materializeShare("Hridelkova", io, "out")).toBe("Hridelkova");
  }, 60_000);
  it("pravdivé hlášky: živý odkaz, obrázek bez QR, neexistující kód; názvy souborů se za odkaz nepletou", async () => {
    await expect(readDocument(host(), "https://mnastrojarna.cz/l#Ab3kZ9xQ2m")).rejects.toThrow(/ŽIVÉ relace.*mncad live join/);
    const blank = await qrPng({ version: 1, size: 21, ecc: "M", mask: 0, modules: Array.from({ length: 21 }, () => new Array<boolean>(21).fill(false)) }, 4);
    await expect(readDocument(host({ "a.png": blank }), "a.png")).rejects.toThrow(/není čitelný QR/);
    await expect(readDocument(host(), `${ORIGIN}/s#Ab3kZ9xQ2m`)).rejects.toThrow(/./);
    for (const n of ["dil.mncad", "deska#2.step", "Hridel", "sestava 1.step"]) expect(looksLikeLink(n), n).toBe(false);
  });
  it("dokument nad limitem úložiště: pravdivá hláška s velikostí a limitem, žádný dlouhý odkaz místo krátkého", async () => {
    const { createShareLink } = await import("../share");
    const f = globalThis.fetch;
    globalThis.fetch = (async (u: string, i?: RequestInit) => (String(u).endsWith("?ping") ? new Response(JSON.stringify({ ok: true, v: 3, max_bytes: 1100000, chunk_bytes: 65536, max_days: 90, perm: true }), { headers: { "content-type": "application/json" } }) : f(u, i))) as typeof fetch;
    try {
      resetShareProbe();
      const ws = new MemoryWorkspace();
      await runScript(ws, SCRIPT.replace(/\nsdílet.*/, ""), host());
      // nestlačitelný název (náhodné znaky) → přes 1,1 MB i po kompresi
      const big = { ...ws.present(), name: Array.from({ length: 1_900_000 }, () => String.fromCharCode(33 + Math.floor(Math.random() * 90))).join("") };
      await expect(createShareLink(big, { days: 10, view: "model", store: `${ORIGIN}/cad/share/` } as never)).rejects.toThrow(/příliš velký.*limit úložiště/);
    } finally {
      globalThis.fetch = f;
      resetShareProbe();
    }
  });
});
