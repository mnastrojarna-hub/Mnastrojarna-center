/**
 * Vlna 25, kolo 2, stopa fix – A09: přímý odkaz na PDF a nativní QR, ověřené anonymně proti MÍSTNÍMU store.php
 * (`php -S 127.0.0.1:<port>` nad kopií public/cad/share – nikdy produkce). Neutrální díl „Deska Q“.
 * Text: `výkres export pdf odkaz` → řádky `URL:` a `PDF: …&open`; `odkaz qr` → soubor qr-*.svg (vlastní kodér);
 * `odkaz ověřit <PDF>` → stažení bez přihlášení, dešifrování, SHA-256, úplné PDF. QR v SVG kóduje přesně přímý odkaz.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import type { EngineHost, MemoryFiles } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";
import { encodeQr, qrSvg } from "../qr";
import { directFileUrl, forgetQrTarget, verifyFileLink } from "../share-file-verify";

const PHP_OK = spawnSync("php", ["-v"], { stdio: "ignore" }).status === 0;
const SHARE = path.resolve(__dirname, "../../../public/cad/share");
let proc: ChildProcess | null = null;
let root = "";
let base = "";
let host: () => EngineHost;

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(port));
    });
  });

beforeAll(async () => {
  setLang("cs");
  host = await realHost();
  if (!PHP_OK) return;
  root = fs.mkdtempSync(path.join(os.tmpdir(), "mn-w25-a09-"));
  const doc = path.join(root, "www");
  fs.mkdirSync(path.join(doc, "cad", "share"), { recursive: true });
  fs.copyFileSync(path.join(SHARE, "index.php"), path.join(doc, "cad", "share", "index.php"));
  fs.copyFileSync(path.join(SHARE, "store.php"), path.join(doc, "cad", "share", "store.php"));
  const port = await freePort();
  proc = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", doc], { stdio: "ignore", env: { ...process.env } });
  base = `http://127.0.0.1:${port}/cad/share/`;
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`${base}?ping`)).ok) break;
    } catch {
      /* ještě neběží */
    }
    await new Promise((r) => setTimeout(r, 50));
  }
}, 120_000);

afterAll(() => {
  proc?.kill();
  if (root) fs.rmSync(root, { recursive: true, force: true });
});

describe.skipIf(!PHP_OK)("A09: přímý odkaz na PDF a QR proti místnímu store.php", () => {
  it("výkres export pdf odkaz → PDF: …&open; odkaz qr → SVG s přímým odkazem; odkaz ověřit = úplné PDF anonymně", { timeout: 300_000 }, async () => {
    forgetQrTarget();
    const ws = new MemoryWorkspace();
    const h0 = host();
    const h = { ...h0, share: { ...(h0.share ?? {}), store: base } } as EngineHost;
    const r1 = finalizeReport(await runReport(ws, 'nový díl "Deska Q"\nkvádr 60 40 10\nvýkres A4 na šířku pohledy přední,horní\nvýkres export pdf odkaz\nodkaz qr', h), { full: true });
    const full = r1.full ?? "";
    expect(r1.protocol.split("\n")[0], full.slice(0, 3000)).toMatch(/^MNCAD\/1 OK /);
    const pdfUrl = /pdf=(\S+)/.exec(full)?.[1];
    expect(pdfUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/cad\/soubor\/index\.html#f=[0-9A-Za-z]{8,12}\.[A-Za-z0-9_-]{22}&open$/);
    expect(full).toMatch(/link .*act=qr kind=file version=\d+ modules=\d+/);
    // QR v souboru = přesně přímý odkaz (stejný kodér, nezávislý dekodér ověřuje u-qr.test.ts)
    const svgFile = [...(h.files as MemoryFiles).files.values()].find((f) => /^qr-.*\.svg$/.test(f.file.name));
    expect(svgFile).toBeTruthy();
    const q = encodeQr(pdfUrl!, "M");
    expect(new TextDecoder().decode(svgFile!.data)).toBe(qrSvg(q, { px: (q.size + 8) * 10 }));
    // anonymní příjemce: přímo funkcí (bez cookies) i textem
    const v = await verifyFileLink(pdfUrl!);
    expect(v).toMatchObject({ ok: true, pdf: true, direct: true, mime: "application/pdf" });
    const r2 = finalizeReport(await runReport(new MemoryWorkspace(), `odkaz ověřit ${pdfUrl}`, host()), { full: true });
    expect(r2.full ?? "").toMatch(/odkaz na soubor se otevře anonymně: .*\.pdf .*SHA-256 souhlasí.*přímý odkaz ho otevře rovnou/);
    expect(r2.full ?? "").toMatch(/link .*ok=1 kind=file .*pdf=1 direct=1/);
    // poškozený klíč = ✗ share.link-broken; přímý odkaz se nezdvojí
    const bad = pdfUrl!.replace(/\.([A-Za-z0-9_-])/, (_m, c) => `.${c === "A" ? "B" : "A"}`);
    const r3 = finalizeReport(await runReport(new MemoryWorkspace(), `odkaz ověřit ${bad}`, host()), { full: true });
    expect(r3.full ?? "").toMatch(/✗ .*share\.link-broken/);
    expect(directFileUrl(pdfUrl!)).toBe(pdfUrl);
  });

  it("2D: 2d tisk odkaz (dřív odmítnuto) → přímý odkaz na PDF, odkaz qr, odkaz ověřit anonymně", { timeout: 300_000 }, async () => {
    forgetQrTarget();
    const h0 = host();
    const h = { ...h0, share: { ...(h0.share ?? {}), store: base } } as EngineHost;
    const r = finalizeReport(await runReport(new MemoryWorkspace(), '2d nový "List S"\n2d obdélník 0,0 @100,50\n2d kružnice 50,25 10\n2d tisk odkaz\nodkaz qr', h), { full: true });
    const full = r.full ?? "";
    expect(r.protocol.split("\n")[0], full.slice(0, 2000)).toMatch(/^MNCAD\/1 OK /);
    const pdfUrl = /pdf=(\S+)/.exec(full)?.[1];
    expect(pdfUrl).toMatch(/#f=[0-9A-Za-z]{8,12}\.[A-Za-z0-9_-]{22}&open$/);
    expect(full).toMatch(/act=qr kind=file/);
    expect(await verifyFileLink(pdfUrl!)).toMatchObject({ ok: true, pdf: true, direct: true });
  });

  it("odkaz qr bez odkazu = ✗ s návodem; sdílet → odkaz qr kóduje sdílený odkaz", { timeout: 300_000 }, async () => {
    forgetQrTarget();
    const r = finalizeReport(await runReport(new MemoryWorkspace(), 'nový díl "Deska R"\nkvádr 20 20 5\nodkaz qr', host()), { full: true });
    expect(r.full ?? "").toMatch(/odkaz qr: zatím žádný odkaz/);
    const h0 = host();
    const h = { ...h0, share: { ...(h0.share ?? {}), store: base } } as EngineHost;
    const r2 = finalizeReport(await runReport(new MemoryWorkspace(), 'nový díl "Deska R"\nkvádr 20 20 5\nsdílet úložiště\nodkaz qr', h), { full: true });
    expect(r2.full ?? "").toMatch(/act=qr kind=doc version=\d+/);
  });
});
