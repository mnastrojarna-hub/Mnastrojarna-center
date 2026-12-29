/**
 * Vlna 25 a15 – A15 čistá přejímka syntetické náhrady oběžného kola TEXTEM (stejná cesta jako `mcad run`, skutečné jádro
 * in-process). Neutrální rozměry vymyšlené pro tento test (Ø240 × 70, otvor Ø40) – žádná zákaznická data.
 *
 * Každý krok se ověřuje z geometrie: platnost tělesa po prvku, přírůstek / úběr objemu proti NEZÁVISLÉMU výpočtu
 * (Pappus, objem válce, průřez × délka), kóty výkresu ze stavu listu (vlna 25 a15b: R8 pole, R16 volný tvar, PDF, QR).
 */
import { writeLinkPages } from "../w25replay/link-page-fixture";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { readPdfPages } from "../drawing-readback";
import { decodeQrMatrix, matrixFromFills } from "../w25a15b/qr-decode";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import type { Entry } from "../engine/protocol-types";

/** krátký odkaz jen proti MÍSTNÍMU store.php (`php -S 127.0.0.1:<port>` nad kopií public/cad/share) – nikdy produkce */
const PHP_OK = spawnSync("php", ["-v"], { stdio: "ignore" }).status === 0;
const SHARE = path.resolve(__dirname, "../../../public/cad/share");
let php: ChildProcess | null = null;
let phpRoot = "";
afterAll(() => {
  php?.kill();
  if (phpRoot) fs.rmSync(phpRoot, { recursive: true, force: true });
});
async function localStore(): Promise<string | null> {
  if (!PHP_OK) return null;
  phpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "mn-w25-a15-"));
  const www = path.join(phpRoot, "www", "cad", "share");
  fs.mkdirSync(www, { recursive: true });
  for (const f of ["index.php", "store.php"]) fs.copyFileSync(path.join(SHARE, f), path.join(www, f));
  writeLinkPages(path.join(phpRoot, "www")); // vlna 25 kolo 6: stránka /s jako na webu (odkaz ověřit ji kontroluje)
  const port = await new Promise<number>((res, rej) => {
    const sv = net.createServer();
    sv.once("error", rej);
    sv.listen(0, "127.0.0.1", () => {
      const pt = (sv.address() as net.AddressInfo).port;
      sv.close(() => res(pt));
    });
  });
  php = spawn("php", ["-S", `127.0.0.1:${port}`, "-t", path.join(phpRoot, "www")], { stdio: "ignore" });
  const base = `http://127.0.0.1:${port}/cad/share/`;
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`${base}?ping`)).ok) return base;
    } catch {
      /* ještě neběží */
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
export const KOLO_TEXT = fs.readFileSync(path.join(__dirname, "kolo-text.txt"), "utf8");

/** objem rotačního tělesa z uzavřeného profilu (r, z) – Pappova věta V = 2π · A · r̄ */
export function pappus(pts: [number, number][]): number {
  let a2 = 0;
  let cx6 = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const c = x0 * y1 - x1 * y0;
    a2 += c;
    cx6 += (x0 + x1) * c;
  }
  const A = a2 / 2;
  return 2 * Math.PI * Math.abs(A) * (cx6 / (6 * A));
}
const HUB: [number, number][] = [[20, 0], [120, 0], [120, 12], [40, 50], [40, 70], [20, 70]];
/** výška náboje v poloměru r (šikmá plocha 120/12 → 40/50) */
const hubZ = (r: number) => 12 + ((120 - r) * 38) / 80;
/** přírůstek / úběr objemu z textu řádku ✓ („přidáno 6168,8 mm³“, „úběr 315 mm³“) */
const delta = (e: Entry | undefined): number => {
  const m = /(přidáno|úběr) ([\d  ]+(?:,\d+)?) mm³/.exec(e?.text ?? "");
  if (!m) return NaN;
  const v = Number(m[2].replace(/[  ]/g, "").replace(",", "."));
  return m[1] === "úběr" ? -v : v;
};

describe("A15 – syntetické oběžné kolo čistě textem", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const store = await localStore();
  const host: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now(), ...(store ? { share: { base: store.replace(/\/cad\/share\/$/, "/cad"), store } } : {}) };
  const r = await runScript(new MemoryWorkspace(), KOLO_TEXT, host);
  const lines = KOLO_TEXT.split("\n");
  const lineOf = (re: RegExp) => lines.findIndex((l) => re.test(l)) + 1;
  const okAt = (re: RegExp) => r.entries.find((e) => e.line === lineOf(re) && e.level === "ok" && /mm³/.test(e.text));
  const at = (re: RegExp) => r.entries.filter((e) => e.line === lineOf(re));
  const txt = (re: RegExp) => at(re).map((e) => `${e.text}\n${e.detail ?? ""}`).join("\n");
  /** V=… cm³ z měřicího řádku `kontrola přesně` (runScript nevyplňuje docs – to dělá až CLI) */
  const finalV = () => Number(/V=([\d.]+)cm3/.exec(txt(/^kontrola přesně/))?.[1]) * 1000;

  it("každý modelovací krok (náboj, lopatka, pole, otvory, Hirth, díry H7) ✓ a těleso platné po každém prvku", () => {
    const model = r.entries.filter((e) => e.line !== null && e.line < lineOf(/^kontrola přesně/));
    expect(model.filter((e) => e.level === "error" || e.level === "warn"), JSON.stringify(model.filter((e) => e.level !== "ok" && e.level !== "note"))).toEqual([]);
    for (const re of [/^rotovat/, /^šablonovat/, /^díra 8/, /^vysunout 35/, /^díra 6/]) expect(okAt(re)?.text, String(re)).toMatch(/těleso platné/);
    expect(r.entries.filter((e) => e.level === "ok" && /\(pattern\)/.test(e.text)).every((e) => /těleso platné/.test(e.text))).toBe(true);
  });

  it("objemy po krocích = nezávislý výpočet", () => {
    // 1) náboj: Pappus
    expect(delta(okAt(/^rotovat/))).toBeCloseTo(pappus(HUB), 0);
    // 2) lopatka: kladný přírůstek; 3) pole 16 = 15 dalších kusů stejného přírůstku (lopatky se nepřekrývají)
    const blade = delta(okAt(/^šablonovat/));
    expect(blade).toBeGreaterThan(3000);
    const pat = r.entries.filter((e) => e.level === "ok" && /\(pattern\)/.test(e.text)).map(delta);
    expect(pat[0] / blade).toBeCloseTo(15, 3);
    // 4) otvor Ø8 skrz v r = 108: π r² · výška náboje (šikmá plocha, 0,5 %); pole 16 = 15 dalších
    const hole = -delta(okAt(/^díra 8/));
    expect(Math.abs(hole / (Math.PI * 16 * hubZ(108)) - 1)).toBeLessThan(0.005);
    expect(-pat[1] / hole).toBeCloseTo(15, 2);
    // 5) Hirth: drážka = trojúhelník 6 × 3 × 35 = 315 mm³; 36 drážek se u vnitřního průměru překrývají → méně než 35 × 315
    expect(-delta(okAt(/^vysunout 35/))).toBeCloseTo(315, 1);
    expect(-pat[2]).toBeGreaterThan(30 * 315);
    expect(-pat[2]).toBeLessThan(35 * 315);
    // 6) dvě díry Ø6 ↧10 s hrotem 118°: 2 × (π·9·10 + kužel)
    const tip = (Math.PI * 9 * (3 / Math.tan((59 * Math.PI) / 180))) / 3;
    expect(-delta(okAt(/^díra 6/))).toBeCloseTo(2 * (Math.PI * 9 * 10 + tip), 0);
    // celek: součet kroků = konečný objem
    const sum = [okAt(/^rotovat/), okAt(/^šablonovat/), okAt(/^díra 8/), okAt(/^vysunout 35/), okAt(/^díra 6/)].map(delta).reduce((s, v) => s + v, 0) + pat.reduce((s, v) => s + v, 0);
    expect(Math.abs(finalV() - sum)).toBeLessThan(1);
  });

  it("přesná kontrola: 1 těleso, platné, obálka 240 × 240 × 70, 19 děr (16× Ø8, 2× Ø6, Ø40)", () => {
    const chk = txt(/^kontrola přesně/);
    expect(chk).toMatch(/bbox=-120,-120,0\.\.120,120,70 solids=1 valid=1/);
    expect(txt(/^stav$/)).toMatch(/feat=14\/0\/0 .*solids=1 valid=1 vcheck=exact/);
    expect(chk).toMatch(/valid=1 vcheck=exact holes=19/);
    expect(chk).toMatch(/16× Ø8 skrz/);
    expect(chk).toMatch(/2× Ø6 ↧10/);
    expect(r.agent?.verdicts.solid ?? "valid").not.toBe("unchecked");
  });

  it("výkres A0: Ø240, Ø40, 70, 16× Ø8, 2× Ø6 H7 ⌖, pole lopatek a drážek Hirth z modelu – R8 a R16 projdou, PDF ověřené", () => {
    const st = txt(/^výkres stav/);
    expect(st).toMatch(/format=A0/);
    for (const t of [/a2 Ø240/, /a4 Ø40 skrz/, /a3 70/, /16× Ø8 skrz rovnoměrně/, /2× Ø6H7 ↧10/, /poznámka Tvar lopatek dle 3D modelu/]) expect(st, String(t)).toMatch(t);
    // vlna 25 a15b: pole se kótují jedním výskytem + „n× … rovnoměrně“ (ISO 129-1); hodnoty nezávisle ze skriptu:
    // lopatky `pole kruhové 16`, drážka Hirth trojúhelník ±3 / výška 3 → hloubka 3, boky atan(3/3) = 45° → V 90°, `pole kruhové 36`
    const vee = 180 - 2 * ((Math.atan2(3, 3) * 180) / Math.PI);
    expect(st).toMatch(/16× rovnoměrně/);
    expect(st).toContain(`36× V ${vee}° ↧3 rovnoměrně`);
    // průniky drážek s čelem ani natočené čelní plochy lopatek nejsou sražení
    expect(st).not.toMatch(/×45°/);
    expect(st).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    // R16: obrys lopatky (průmět plochy volného tvaru) není oblouk dílu – rychlý průmět (MO28-11) z něj oblouk nedělá, ✗ nesmí být
    expect(st).not.toMatch(/Středy oblouků \(R16\): .*(chybí|bez určeného středu)/);
    expect(at(/^výkres tolerance a8 H7/).some((e) => e.level === "error")).toBe(false);
    expect(r.entries.some((e) => e.code === "drawing.dims-incomplete" || e.code === "drawing.arc-center")).toBe(false);
    expect(r.entries.filter((e) => e.line !== null && e.line >= lineOf(/^výkres A0/) && e.line <= lineOf(/^výkres export pdf/) && (e.level === "error" || e.level === "warn"))).toEqual([]);
    expect(at(/^výkres export pdf/).some((e) => e.code === "drawing.output-ready")).toBe(true);
    expect(at(/^výkres export pdf/).some((e) => e.code === "drawing.output-verified" && /PDF ověřeno zpětným čtením/.test(e.text))).toBe(true);
    expect([...host.files.files.keys()].some((k) => /vykres\.pdf$/.test(k))).toBe(true);
  });

  it("odkaz: vytvořen a ověřen jako příjemce; s místním úložištěm krátký (QR se vejde)", () => {
    expect(at(/^sdílet výkres/).some((e) => e.level === "error")).toBe(false);
    expect(at(/^odkaz ověřit/).some((e) => e.level === "measure" && /\bok=1\b/.test(e.text))).toBe(true);
    if (store) expect(at(/^sdílet výkres/).some((e) => e.level === "measure" && /mode=self .*chars=\d{2}\b/.test(e.text))).toBe(true);
    // R20: QR, export ani protokol předání po sdílení odkaz nezastarají – v celém běhu žádné ⚠ share.stale
    expect(r.entries.filter((e) => e.code === "share.stale")).toEqual([]);
  });

  it("výkres qr (A15-QR): nativní QR odkazu na listu, přečtený zpět z PDF předání = odkaz", async () => {
    const q = at(/^výkres qr/);
    if (!store) {
      // bez úložiště je odkaz s dokumentem v adrese (tisíce znaků) – do QR se nevejde: ✗ s důvodem, ne tichý úspěch
      expect(q.some((e) => e.level === "error" && /nevejde/.test(e.text))).toBe(true);
      return;
    }
    expect(q.filter((e) => e.level === "error" || e.level === "warn"), JSON.stringify(q)).toEqual([]);
    const url = /URL: (\S+)/.exec(txt(/^sdílet výkres/))?.[1] ?? /url=(\S+)/.exec(txt(/^sdílet výkres/))?.[1];
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/(?:s|cad)#/);
    // vlna 25 kolo 4: souřadnice od levého DOLNÍHO rohu listu (jako výkres stav); list A0 na šířku = výška 841 mm
    const m = /QR ([\d,]+) × \1 mm na listu v x ([\d,]+)…[\d,]+, y [\d,]+…([\d,]+)/.exec(txt(/^výkres qr/));
    expect(m).toBeTruthy();
    const n = (v: string) => Number(v.replace(",", "."));
    const box = { x: n(m![2]) - 1, y: 841 - n(m![3]) - 1, w: n(m![1]) + 2, h: n(m![1]) + 2 };
    const pdfs = [...host.files.files.values()].filter((f) => f.file.name.endsWith(".pdf"));
    expect(pdfs.length).toBeGreaterThan(0);
    const page = (await readPdfPages(pdfs[pdfs.length - 1].data))[0];
    expect(decodeQrMatrix(matrixFromFills(page.fills, box)).text).toBe(url);
  });

  it("předat pdf step: HOTOVO, původ NATIVNÍ, výstupy PDF + STEP + odkaz v protokolu", () => {
    const p = at(/^předat/);
    expect(p.filter((e) => e.level === "error" || e.level === "warn"), JSON.stringify(p.filter((e) => e.level !== "ok"))).toEqual([]);
    expect(p.some((e) => e.code === "handover.ready")).toBe(true);
    const t = txt(/^předat/);
    expect(t).toMatch(/state=hotovo .*origin=native/);
    expect(t).toMatch(/Původ: NATIVNÍ/);
    expect(t).toMatch(/Výstupy předání \(3\):/);
    expect(t).toMatch(/PDF: Kolo_synteticke_vykres.*\.pdf/);
    expect(t).toMatch(/STEP: Kolo_synteticke\.step/);
    expect(t).toMatch(/Odkaz: \S+ \(sdílený dříve, odpovídá dokumentu\)/);
    expect(t).toMatch(/věrná kopie modelu/);
    // vlna 25 kolo 4 (A21): zadání v deníku; polohy děr z výpočtu (r 108 · cos) zadání dovoluje „dle uvážení“ – jen vypsané
    expect(t).toMatch(/Rozměry proti zadání: doplněno agentem \d+ \(zadání: rozměry dle uvážení\)/);
  });
}, 600_000);
