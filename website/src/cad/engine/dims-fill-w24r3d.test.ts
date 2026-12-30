/**
 * Vlna 24, kolo 3, stopa d – dokótování a kontroly listu v enginu se skutečným jádrem in-process (cesta CLI / HTTP / konzole):
 *  * K1-6a: `výkres dokótovat` doplní chybějící kóty svázané s entitami → `výkres kontrola úplnosti` n/n a export agenta
 *    projde na korpusu stopy f (deska, blok, čep, hřídel s drážkou, kapsa, skříň z testdata/qa1);
 *  * Q-X6: navržená kóta, která položku nesplní, se nepřidá a položka dostane důvod; R10 vedle R9,5 bere R10;
 *  * C1: detail bez kót = ⚠ drawing.detail-without-dims (kóta v detailu příkazem ho vyřeší, hodnota v měřítku detailu); C4: Ø na soustředných kružnicích = ⚠ drawing.dia-concentric,
 *    dokótování dává Ø válce do podélného pohledu;
 *  * B08 / K1-7: list sestavy – kusovník, pozice, výkresy vyráběných dílů (agent ✗ drawing.asm-incomplete);
 *  * Q-U11: `výkresy dílů` založí výkres i dílu, který není v záložce (z kopie v sestavě), a předem vypíše plán.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { parseDrawing } from "../agent-drawing";
import { memoryFileSink, memoryFileSource, type EngineHost } from "./host";
import { MemoryWorkspace } from "./memory-workspace";
import { formatConsole } from "./protocol";
import type { RunReport } from "./protocol-types";
import { runScript } from "./run";
import { clearDrawingMemo } from "./sheet-eval";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const QA1 = path.resolve(__dirname, "../../../testdata/qa1/modely/MN-QA-01_SKRIN_GUI_S_VYKRESEM.mcad");

const codes = (r: RunReport, code: string) => r.entries.filter((e) => e.code === code);
const HEAD = ["výkres nepředepsané ISO 2768-mK"];
const pdfs = (files: ReturnType<typeof memoryFileSink>) => [...files.files.keys()].filter((n) => n.endsWith(".pdf"));
const full = (t: string) => /Úplnost kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! – chybí)/.test(t);

/** korpus stopy f (dims-r8-w24r3.test.ts) – bez `kótovat`: list začíná s Chytrými kótami, dokótuje se jen příkazem */
const PLATE = ['nový díl "Deska"', "kvádr 100 60 20", "díra 8 skrz v 15 15 20", "díra 8 skrz v 85 45 20", "díra 10 skrz v 50 30 20", "výkres A3 na šířku pohledy přední,horní", ...HEAD];
const BLOCK = ['nový díl "Blok"', "kvádr 80 50 20", "zaoblit 5 hrany svislé", "srazit 1 hrany horní", "výkres A3 na šířku pohledy přední,horní", ...HEAD];
const PIN = ['nový díl "Cep"', "skica XY: čára 0 0 0 20 30 20 30 17 34 17 34 20 60 20 60 0", "rotovat osa X", "výkres A3 na šířku pohledy přední,pravý", ...HEAD];
const SHAFT = ['nový díl "Hridel"', "skica XY: čára 0 0 0 15 40 15 40 10 100 10 100 0", "rotovat osa X", "kvádr 20 6 4,5 v 60 -3 6,5 odebrat", "výkres A3 na šířku pohledy přední,horní,pravý", ...HEAD];
const POCKET = ['nový díl "Kapsa"', "kvádr 100 60 20", "kvádr 40 20 8 v 30 20 12 odebrat", "výkres A3 na šířku pohledy přední,horní", ...HEAD];
/** díra se zahloubením: průměr a hloubka zahloubení jsou položky „hodnotou“ – dokótování je navrhne na ose díry (e2e stopy d) */
const CBORE = ['nový díl "Zahloubeni"', "kvádr 100 60 20", "díra 12 skrz v 30 30 zahloubení 18 4", "výkres A3 na šířku pohledy přední,horní", "kótovat nic", ...HEAD];

describe("parser – výkres dokótovat / kontrola úplnosti (K1-6a)", () => {
  it("cs / en / de", () => {
    expect(parseDrawing(["dokótovat"])).toEqual({ k: "dimfill", what: "all", full: true });
    expect(parseDrawing(["autodimension"])).toEqual({ k: "dimfill", what: "all", full: true });
    expect(parseDrawing(["dimension", "fully"])).toEqual({ k: "dimfill", what: "all", full: true });
    expect(parseDrawing(["vollständig", "bemaßen"])).toEqual({ k: "dimfill", what: "all", full: true });
    expect(parseDrawing(["kontrola", "úplnosti"])).toEqual({ k: "dimcheck", brief: true });
    expect(parseDrawing(["check", "completeness"])).toEqual({ k: "dimcheck", brief: true });
    expect(parseDrawing(["prüfen", "vollständigkeit"])).toEqual({ k: "dimcheck", brief: true });
  });
});

describe("stopa d – dokótování, kontroly listu (engine + jádro)", async () => {
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (inputs: Record<string, Uint8Array> = {}): EngineHost & { files: ReturnType<typeof memoryFileSink> } => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource(inputs), now: () => Date.now() });
  afterEach(() => clearDrawingMemo());

  it.each([
    ["deska s dírami", PLATE],
    ["blok se sražením a zaoblením", BLOCK],
    ["čep se zápichem", PIN],
    ["hřídel s osazením a drážkou", SHAFT],
    ["kapsa", POCKET],
    ["díra se zahloubením", CBORE],
  ])("K1-6a %s: výkres dokótovat → kontrola úplnosti n/n, export PDF agenta projde", async (_n, lines) => {
    const host = hostOf();
    const r = await runScript(new MemoryWorkspace(), [...lines, "výkres dokótovat", "výkres kontrola úplnosti", "výkres export pdf"].join("\n"), host);
    const txt = formatConsole(r);
    expect(txt).toMatch(/Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(full(txt)).toBe(true);
    expect(codes(r, "drawing.dims-incomplete")).toEqual([]);
    expect(pdfs(host.files)).toHaveLength(1);
    // C4: díra se zahloubením (Ø díry + Ø zahloubení na společné ose) není „Ø na soustředných kružnicích“
    expect(codes(r, "drawing.dia-concentric")).toEqual([]);
  }, 240_000);

  it("K1-6a skříň z qa1: kontrola úplnosti vypíše chybějící s entitou, dokótovat → n/n (R10 jako R10, ne R9,5 – Q-X6) a export projde", async () => {
    const host = hostOf({ "skrin.mcad": new Uint8Array(fs.readFileSync(QA1)) });
    // souhra se stopou t (R9): list nese značku drsnosti Ra 1,6, ale hlavička obecnou drsnost nemá – po změně agentem
    // (dokótování) platí brána R9 i pro tento list → agent doplní hlavičku (`výkres drsnost Ra 3,2`), pak export projde
    const r = await runScript(new MemoryWorkspace(), ['otevřít "skrin.mcad"', "výkres kontrola úplnosti", "výkres dokótovat", "výkres kontrola úplnosti", "výkres drsnost Ra 3,2", "výkres export pdf"].join("\n"), host);
    const txt = formatConsole(r);
    expect(txt).toMatch(/Úplnost kót: velikosti \d+\/\d+ · polohy \d+\/\d+ – chybí \d+/);
    expect(txt).toMatch(/· \d+\. 4× R10 \(F\d+/);
    expect(txt).toMatch(/doplněno kót: \d+ – .*4× R10 \(4× R10\)/);
    expect(txt).not.toMatch(/R9,5/);
    expect(full(txt.split("Úplnost kót po dokótování")[1] ?? "")).toBe(true);
    // vlna 24 kolo 4 (OPP1-15): list otevřený textovou cestou (původ „loaded“) je pro pravidla listu list agenta – první kontrola
    // (řádek 2, před dokótováním) je proto ✗; po dokótování už žádná chyba úplnosti
    expect(codes(r, "drawing.dims-incomplete").filter((e) => e.level === "error").map((e) => e.line)).toEqual([2]);
    expect(pdfs(host.files).length).toBeGreaterThanOrEqual(1);
  }, 240_000);

  it("Q-X6: co doplnit nejde, má u položky důvod – Ø díry bez pohledu podél osy", async () => {
    const lines = ['nový díl "Deska"', "kvádr 100 60 20", "díra 8 skrz v 15 15 20", "výkres A3 na šířku pohledy přední", ...HEAD, "výkres smazat vše"];
    // vlna 27: `výkres dokótovat` si chybějící pohled přidá samo a díru okótuje v něm
    const all = formatConsole(await runScript(new MemoryWorkspace(), [...lines, "výkres dokótovat", "výkres kontrola úplnosti"].join("\n"), hostOf()));
    expect(all).toMatch(/přidán pohled horní – v dosavadních pohledech nejde okótovat: .*Ø8/);
    expect(full(all.split("Úplnost kót po dokótování")[1] ?? "")).toBe(true);
    // doplnění vybraných položek pohledy listu nemění – důvod zůstává
    const r = await runScript(new MemoryWorkspace(), [...lines, "výkres doplnit kóty velikosti"].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/nejde doplnit automaticky: .*Ø8.* – na listu není pohled podél osy díry/);
  }, 240_000);

  it("C4: dokótování dává Ø hřídele z boku (podélný pohled), Ø na soustředných kružnicích = ⚠ drawing.dia-concentric", async () => {
    const base = ['nový díl "Hridel"', "skica XY: čára 0 0 0 15 40 15 40 10 100 10 100 0", "rotovat osa X", "výkres A3 na šířku pohledy přední,pravý", ...HEAD, "výkres smazat vše"];
    const r = await runScript(new MemoryWorkspace(), [...base, "výkres dokótovat", "výkres stav"].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/doplněno kót: .*Ø30/);
    expect(txt).toMatch(/Ø30 \(Ø30\)|Ø30 \(/);
    expect(codes(r, "drawing.dia-concentric")).toEqual([]);
    const c = await runScript(new MemoryWorkspace(), [...base, "výkres kóta průměr pohled pravý střed 0 0 r 15", "výkres kóta průměr pohled pravý střed 0 0 r 10", "výkres stav"].join("\n"), hostOf());
    expect(codes(c, "drawing.dia-concentric").length).toBeGreaterThanOrEqual(1);
    expect(codes(c, "drawing.dia-concentric")[0].text).toMatch(/Ø30, Ø20/);
  }, 240_000);

  it("C6: dokótování řadí kóty v řadě – v pohledu a směru je kratší kóta blíž obrysu než delší", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, ['nový díl "Rada"', "kvádr 100 60 20", "díra 8 skrz v 15 15 20", "díra 8 skrz v 40 15 20", "díra 8 skrz v 70 15 20", "výkres A3 na šířku pohledy přední,horní", "kótovat nic", ...HEAD, "výkres dokótovat"].join("\n"), hostOf());
    expect(formatConsole(r)).toMatch(/Úplnost kót po dokótování: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    const anns = (ws.present().drawings?.[0]?.annotations ?? []).filter((a) => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical") && "a" in a);
    const rows = new Map<string, { len: number; off: number }[]>();
    for (const a of anns) {
      if (a.type !== "dim" || !("a" in a) || !("b" in a) || (a.kind !== "horizontal" && a.kind !== "vertical")) continue;
      const k = a.kind === "horizontal" ? 0 : 1;
      const key = `${a.view}:${a.kind}:${Math.sign(a.offset)}`;
      // vlna 27: poloha řady na listu (měřený bod + odsazení, list 2:1) – samotné odsazení se počítá od měřeného bodu, a ten
      // u díry leží uvnitř obrysu
      rows.set(key, [...(rows.get(key) ?? []), { len: Math.abs(a.b[k] - a.a[k]), off: Math.sign(a.offset) * (a.a[1 - k] * 2 + a.offset) }]);
    }
    const multi = [...rows.values()].filter((x) => x.length >= 2);
    expect(multi.length).toBeGreaterThanOrEqual(1);
    for (const row of multi) {
      const byOff = [...row].sort((x, y) => x.off - y.off);
      for (let i = 1; i < byOff.length; i++) expect(byOff[i].len, JSON.stringify(row)).toBeGreaterThanOrEqual(byOff[i - 1].len - 1e-6);
    }
  }, 240_000);

  it("K1-7: svařenec na jednom listu se kontroluje jako díl – všechna tělesa listu, výpis nekótovaného prvku, dokótovat → n/n", async () => {
    const host = hostOf();
    const weld = ['nový díl "Spoj T"', "kvádr 200 100 12 v -100 0 0", "kvádr 10 100 80 v -5 0 12 nové těleso Stojina", "svar koutový a5 hrana u 5 50 12 oboustranně metoda 135", "výkres A3 na šířku pohledy přední,horní,pravý", ...HEAD];
    // vlna 24 kolo 8 (k9, RES-INT4-OSAZENI): stojina uprostřed pásnice má na výchozím listu osu souměrnosti → úplný list
    const d0 = formatConsole(await runScript(new MemoryWorkspace(), [...weld, "výkres kontrola úplnosti"].join("\n"), hostOf()));
    expect(full(d0)).toBe(true);
    // list bez kót (kótovat nic): výpis nekótované polohy stojiny (druhé těleso svařence) s pohledem, dokótovat → n/n
    const r = await runScript(new MemoryWorkspace(), [...weld, "kótovat nic", "výkres kontrola úplnosti", "výkres dokótovat", "výkres kontrola úplnosti", "výkres export pdf"].join("\n"), host);
    const txt = formatConsole(r);
    // před dokótováním: nekótovaná poloha stojiny (druhé těleso svařence) s pohledem
    expect(txt).toMatch(/Úplnost kót: velikosti \d+\/\d+ · polohy \d+\/\d+ – chybí \d+/);
    expect(txt).toMatch(/· \d+\. poloha Kvádr 2 – X -5 \[pohled /);
    expect(full(txt.split("Úplnost kót po dokótování")[1] ?? "")).toBe(true);
    expect(pdfs(host.files)).toHaveLength(1);
  }, 240_000);

  it("C1: detail bez jediné kóty = ⚠ drawing.detail-without-dims; kóta v detailu příkazem ho vyřeší (hodnota v měřítku detailu)", async () => {
    const r = await runScript(new MemoryWorkspace(), [...PIN, "výkres detail přední v 32 18 poloměr 6", "výkres stav"].join("\n"), hostOf());
    const e = codes(r, "drawing.detail-without-dims");
    expect(e.length).toBeGreaterThanOrEqual(1);
    expect(e[0].level).toBe("warn");
    expect(e[0].text).toMatch(/detail A nemá jedinou kótu/);
    // šířka zápichu 4 kótovaná v detailu 4 : 1 (body v mm pohledu, ze kterého je detail) – hodnota 4, ne 16 (E1)
    const k = await runScript(new MemoryWorkspace(), [...PIN, "výkres detail přední v 32 18 poloměr 6 měřítko 4:1", "výkres kóta vodorovně pohled detail A 30 20 34 20", "výkres stav"].join("\n"), hostOf());
    const kt = formatConsole(k);
    expect(kt).toMatch(/kóta 4 \(detail A \(4:1\), vodorovně, přichyceno ke geometrii\)/);
    expect(codes(k, "drawing.detail-without-dims")).toEqual([]);
    // průměr v detailu příkazem nejde – chyba s radou (kótovat v pohledu, ze kterého je detail)
    const bad = await runScript(new MemoryWorkspace(), [...PIN, "výkres detail přední v 32 18 poloměr 6", "výkres kóta průměr pohled detail A střed 32 0"].join("\n"), hostOf());
    expect(formatConsole(bad)).toMatch(/v detailu jde délková kóta .* a úhel/);
  }, 240_000);

  it("B08 / K1-7: list sestavy agenta bez výkresů dílů = ✗ drawing.asm-incomplete; Q-U11: výkresy dílů i pro díl mimo záložku, s plánem předem", async () => {
    const ws = new MemoryWorkspace();
    const host = hostOf();
    const r = await runScript(
      ws,
      ['nový díl "Deska A"', "kvádr 100 60 20", 'nový díl "Kolik"', "válec 5 20", 'nová sestava "Nastroj"', 'vložit "Deska A" ukotvit', 'vložit "Kolik" v 10 10 20', 'zavřít záložku "Kolik"', 'záložka "Nastroj"', "výkres A3 na šířku pohledy přední,horní", "výkres kontrola kót", "výkresy dílů"].join("\n"),
      host,
    );
    const txt = formatConsole(r);
    expect(txt).toMatch(/Kontrola listu sestavy: celkové rozměry 3\/3 · kusovník ano · pozice \d+ · výkresy vyráběných dílů 0\/2/);
    const e = codes(r, "drawing.asm-incomplete");
    expect(e.some((x) => x.level === "error" && /Deska A, Kolik/.test(x.text))).toBe(true);
    expect(txt).toMatch(/Plán: založit výkres 2 dílům: Deska A, Kolik \(z kopie v sestavě\)/);
    expect(txt).toMatch(/Otevřeno z kopie v sestavě \(1\) – díl nebyl v záložce: Kolik/);
    expect(txt).toMatch(/Založeno \(2, výkres auto/);
    expect(ws.tabs().map((t) => t.title)).toContain("Kolik");
  }, 240_000);

  it("Q-U11: výkresy dílů plán – předem seznam zpracovaných a vynechaných, nic se nezaloží", async () => {
    const ws = new MemoryWorkspace();
    const r = await runScript(ws, ['nový díl "Deska A"', "kvádr 100 60 20", 'nový díl "Kolik"', "válec 5 20", 'nová sestava "Nastroj"', 'vložit "Deska A" ukotvit', 'vložit "Kolik" v 10 10 20', "normálie M8x20", 'zavřít záložku "Kolik"', 'záložka "Nastroj"', "výkresy dílů plán"].join("\n"), hostOf());
    const txt = formatConsole(r);
    expect(txt).toMatch(/plán \(nic se nezakládá\)/);
    expect(txt).toMatch(/Plán: založit výkres 2 dílům: Deska A, Kolik \(z kopie v sestavě\)/);
    expect(txt).toMatch(/Vynechá se: výkres už mají 0 · normálie 1 · nakupované 0/);
    expect(ws.tabs().map((t) => t.title)).not.toContain("Kolik");
  }, 240_000);
});
