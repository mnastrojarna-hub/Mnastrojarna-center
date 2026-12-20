/**
 * Vlna 25 kolo 4, stopa state – A13 body 1, 2, 4 (nález ver3 1a/1b a T01) se skutečným jádrem a MÍSTNÍM úložištěm odkazů
 * (`php -S 127.0.0.1` nad kopií store.php – nikdy produkce). Neutrální syntetická příruba (Ø60 × 12, díra Ø20, pole 6× Ø6).
 *
 *  (1) `předat pdf step odkaz` = HOTOVO a v téže odpovědi J `verified=1 link=verified` – odkaz předání je ověřený jako příjemce;
 *  (2) QR na listu i v PDF vede na TENTÝŽ odkaz, který předal protokol (platný dřívější odkaz se použije; po změně dokumentu
 *      nový odkaz, QR převeden a PDF přegenerováno);
 *  (4) jeden běh = jeden PDF (výkres export pdf + předat pdf → týž soubor nahrazen, ne „(2)“).
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { readPdfPages } from "../drawing-readback";
import { decodeQrMatrix, matrixFromFills } from "../w25a15b/qr-decode";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import type { RunReport } from "../engine/protocol-types";
import { localStore, PHP_OK, type LocalStore } from "./local-store";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

// integrace kola 4 (A21): zadání v deníku zakázky (řádek 2) – bez něj je předání K POTVRZENÍ; čísla řádků níže o 1 výš
const BASE = (name: string) => [`zakázka začít model "${name}"`, 'zadání "Příruba Ø60 × 12, otvor Ø20 skrz, 6 děr Ø6 skrz rovnoměrně na roztečné kružnici Ø44. Materiál ocel."', `nový díl "${name}"`, "válec 60 12", "díra 20 skrz v 0 0", "díra 6 skrz v 22 0", "pole kruhové 6 osa Z v 0 0 0", "výkres z modelu", "výkres dokótovat"];

let store: LocalStore | null = null;
afterAll(() => store?.stop());

describe.skipIf(!PHP_OK)("předat odkaz: jeden odkaz, ověřený, QR = odkaz (A13 1, 2, 4)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  store = await localStore();
  const mkHost = () => ({ kernel, files: memoryFileSink({ replace: true }), inputs: memoryFileSource({}), now: () => Date.now(), share: { base: store!.base.replace(/\/cad\/share\/$/, "/cad"), store: store!.base } }) as EngineHost & { files: ReturnType<typeof memoryFileSink> };
  const txt = (r: RunReport, line: number) => r.entries.filter((e) => e.line === line).map((e) => `${e.text}\n${e.detail ?? ""}`).join("\n");
  const qrOfPdf = async (host: ReturnType<typeof mkHost>, r: RunReport, qrLine: number) => {
    // integrace kola 4 (ux): souřadnice QR od levého DOLNÍHO rohu listu (x od…do, y od…do) – čtečka PDF měří od horního
    const m = /QR ([\d,]+) × \1 mm na listu v x ([\d,]+)…[\d,]+, y [\d,]+…([\d,]+)/.exec(txt(r, qrLine));
    expect(m, txt(r, qrLine)).toBeTruthy();
    const n = (v: string) => Number(v.replace(",", "."));
    const pdfs = [...host.files.files.values()].filter((f) => f.file.name.endsWith(".pdf"));
    const page = (await readPdfPages(pdfs[pdfs.length - 1].data))[0];
    // výška listu z obsahu stránky (rám listu = největší y výplní a čar není spolehlivý) – zkusí se formáty ISO A4…A0
    let text = "";
    for (const H of [210, 297, 420, 594, 841, 1189]) {
      try {
        text = decodeQrMatrix(matrixFromFills(page.fills, { x: n(m![2]) - 1, y: H - n(m![3]) - 1, w: n(m![1]) + 2, h: n(m![1]) + 2 })).text;
      } catch {
        text = "";
      }
      if (text) break;
    }
    return { pdfs: pdfs.map((p) => p.file.name), text };
  };

  it("platný odkaz z `sdílet výkres` se použije: HOTOVO + J verified=1 link=verified, QR v PDF = odkaz předání, jeden PDF", async () => {
    const host = mkHost();
    const lines = [...BASE("Příruba S"), "sdílet výkres", "výkres qr", "výkres export pdf", "předat pdf step odkaz"];
    const r = await runReport(new MemoryWorkspace(), lines.join("\n"), host);
    const share = /url=(\S+)/.exec(txt(r, 10))?.[1];
    expect(share).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/(?:s|cad)#/);
    const t = txt(r, 13);
    expect(t).toMatch(/state=hotovo .*origin=native/);
    expect(t).toContain(`Odkaz: ${share} – ověřen jako příjemce (sdílený dříve v tomto běhu`);
    // žádný druhý odkaz: běh má jediný sdílený odkaz a ověření jako příjemce (ok=1) téhož odkazu
    expect((r.shares ?? []).map((s) => s.url)).toEqual([share]);
    expect(r.entries.some((e) => e.line === 13 && e.level === "measure" && e.code === "link" && /\bok=1\b/.test(e.text) && e.text.includes(share!))).toBe(true);
    // hlavička J téže odpovědi souhlasí s protokolem předání
    expect(r.agent!.header[0]).toMatch(/verified=1 .*origin=native export=ok link=verified/);
    expect(r.agent!.header[1]).not.toMatch(/odkaz neověřen/);
    const q = await qrOfPdf(host, r, 11);
    expect(q.text).toBe(share);
    expect(q.pdfs).toEqual(["Priruba_S_vykres.pdf"]);
  });

  it("dokument se po sdílení změnil: nový odkaz, QR na listu převeden, PDF přegenerováno – QR v PDF = nový odkaz", async () => {
    const host = mkHost();
    const lines = [...BASE("Příruba T"), "sdílet výkres", "výkres qr", "výkres export pdf", 'zadání "Změna: otvor zvětšit z Ø20 na Ø22. Materiál ocel."', 'upravit "Díra 1" diameter=22', "výkres přepočítat", "předat odkaz"];
    const r = await runReport(new MemoryWorkspace(), lines.join("\n"), host);
    const old = /url=(\S+)/.exec(txt(r, 10))?.[1];
    const t = txt(r, 16); // kolo 6 (a21c): změna zadání slovy (řádek 13) – Ø20 → Ø22 je pak požadavek, ne NESHODA
    const urls = (r.shares ?? []).map((s) => s.url);
    expect(urls.length, t).toBe(2);
    const fresh = urls[1];
    expect(fresh).not.toBe(old);
    expect(t).toContain(`Odkaz: ${fresh} – ověřen jako příjemce`);
    expect(t).toContain(`QR na listu: převeden z ${old} na odkaz předání`);
    expect(t).toMatch(/PDF: Priruba_T_vykres\.pdf \(přegenerováno – QR vede na odkaz předání\)/);
    expect(r.agent!.header[0]).toMatch(/link=verified/);
    const q = await qrOfPdf(host, r, 11);
    expect(q.text).toBe(fresh);
    expect(q.pdfs).toEqual(["Priruba_T_vykres.pdf"]);
  });
  // kolo 7 (a21d, N3): totéž se změnou ve STEJNÉM zadání jako původní rozměr (tvar, který agent píše přirozeně) – dřív
  // falešné BLOKOVÁNO „díry Ø22: model 1×, zadání 2×“; čísla řádků jako v kole 5 (bez druhého řádku zadání)
  it("jedno zadání se změnou „z Ø20 na Ø22“: HOTOVO, nový odkaz, QR v PDF = nový odkaz", async () => {
    const host = mkHost();
    const one = BASE("Příruba U").map((l) => (l.startsWith("zadání") ? 'zadání "Příruba Ø60 × 12, otvor Ø20 skrz, 6 děr Ø6 skrz rovnoměrně na roztečné kružnici Ø44. Změna: otvor zvětšit z Ø20 na Ø22. Materiál ocel."' : l));
    const lines = [...one, "sdílet výkres", "výkres qr", "výkres export pdf", 'upravit "Díra 1" diameter=22', "výkres přepočítat", "předat odkaz"];
    const r = await runReport(new MemoryWorkspace(), lines.join("\n"), host);
    const old = /url=(\S+)/.exec(txt(r, 10))?.[1];
    const t = txt(r, 15);
    expect(t).toMatch(/state=hotovo .*origin=native/);
    expect(t).not.toMatch(/model 1×, zadání 2×|NESHODA [1-9]/);
    const urls = (r.shares ?? []).map((s) => s.url);
    expect(urls.length, t).toBe(2);
    expect(urls[1]).not.toBe(old);
    expect(t).toContain(`QR na listu: převeden z ${old} na odkaz předání`);
    const q = await qrOfPdf(host, r, 11);
    expect(q.text).toBe(urls[1]);
  });
}, 600_000);
