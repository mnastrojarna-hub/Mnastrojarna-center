/**
 * Vlna 25 kolo 4, stopa ux – nálezy cizího agenta (T02, T03, T04, T05) se skutečným jádrem: kóta „?“ dál kryje polohu
 * i velikost (R8) a výstup je K POTVRZENÍ, ne ✗ / BLOKOVÁNO; díra polárně dá přesnou roztečnou kružnici; přepočet listu
 * vypíše nové hodnoty kót; zápis změny „Ø40→Ø42 H7“; R9c s tolerancí polohy „?“; QR v rohu listu. Syntetické díly.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getLang, setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import type { RunReport } from "../engine/protocol-types";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const URL1 = "https://example.com/cad/s/#k=w25dUX0123456789";
const codes = (r: RunReport) => r.entries.map((e) => e.code).filter(Boolean) as string[];

describe("stopa ux kolo 4 – jádro", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines: string[]) => {
    setLang("cs");
    const h: EngineHost & { files: ReturnType<typeof memoryFileSink> } = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-11T10:00:00Z") };
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), h);
    return { r, t: formatConsole(r), files: [...h.files.files.keys()] };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });

  it("T02 (R23 × R8): hloubka kapsy „↧4?“ kryje polohu i velikost → K POTVRZENÍ, přísný běh nezastaví, PDF i STEP se „?“", async () => {
    const { r, t, files } = await run([
      'zakázka začít model "Deska K"', "přísně", "kvádr 80 50 12", "díra 6 skrz v 10 10 v 70 10 v 10 40 v 70 40",
      "skica XY odsazení 12: obdélník 20 15 roh 30 15", "vysunout 4 odebrat směr -Z", "výkres z modelu A4",
      "výkres nepředepsané ISO 2768-mK", "výkres dokótovat", "kóta a9 doplní zákazník", "výkres stav", "výkres export pdf",
      "výkres ověřit výstup pdf", "předat pdf step",
    ]);
    expect(t).toMatch(/a9 ↧4\? – rozměr dodá zákazník/);
    expect(codes(r)).not.toContain("drawing.dims-incomplete");
    expect(t).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
    expect(codes(r)).toContain("drawing.output-confirm");
    expect(codes(r)).not.toContain("drawing.output-working");
    expect(t).toMatch(/K POTVRZENÍ – jediné otevřené body jsou kóty „\?“ \(R23\)/);
    // (návod vypsaný při začátku zakázky popisuje „■ přísný režim: zastaveno na řádku N“ obecně – hledá se skutečné číslo)
    expect(t).not.toMatch(/■ přísný režim: (zastaveno na řádku \d|STOP – \S+ na řádku \d)/);
    expect((r as { stopped?: unknown }).stopped).toBeFalsy();
    expect(t).toMatch(/PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav K POTVRZENÍ/);
    expect(files.some((f) => f.endsWith(".pdf"))).toBe(true);
    expect(files.some((f) => f.endsWith(".step"))).toBe(true);
  }, 300_000);

  it("T04: díra polárně Ø216 + kruhové pole → roztečná kružnice Ø216 (ne Ø216,002)", async () => {
    const { t } = await run(["válec 240 20", "díra 8 skrz polárně Ø216 11,25", "kruhové pole 16 osa Z", "výkres z modelu A3", "výkres stav"]);
    // integrace kola 5 (A21 pcd-angle): natočené rovnoměrné pole nese u roztečné kružnice úhel první díry – Ø216 přesně
    expect(t).toMatch(/Ø216 \/ první díra 11,25° od osy \(horní\)/);
    expect(t).not.toMatch(/216,00\d/);
    expect(t).toMatch(/16× Ø8 skrz rovnoměrně/);
    const bad = await run(["válec 240 20", "díra 8 skrz polárně Ø216"]);
    expect(bad.t).toMatch(/díra polárně: „polárně Ø216“ – zadejte roztečnou kružnici a úhel/);
  }, 300_000);

  it("T05: výkres přepočítat vypíše novou hodnotu kóty; kóta … změna „Ø30→Ø32 H7, …“ projde", async () => {
    const { t } = await run([
      'zakázka začít model "Kotouc"', "válec 100 15", "díra 30 skrz v 0 0", "výkres z modelu A4", 'upravit "Díra 1" diameter=32',
      "výkres přepočítat", 'kóta a3 změna "Ø30→Ø32 H7, zákazník zvětšil díru, uživatel"',
    ]);
    expect(t).toMatch(/kóty s novou hodnotou 1: a3 Ø30 skrz → Ø32 skrz/);
    expect(t).not.toMatch(/žádná nová hodnota/);
    expect(t).toMatch(/a3 Ø32 skrz – ZÁMĚRNÁ ZMĚNA 30 → 32 \(Ø30→Ø32 H7, zákazník zvětšil díru, uživatel\)/); // kolo 7 (qr): poznámka doslova
  }, 300_000);

  it("T04 (R9c × R23): H7 bez ⌖ = rada, jak toleranci zadat nebo označit „?“; poloha „?“ = jen ℹ K POTVRZENÍ", async () => {
    const base = ["kvádr 80 50 10", "díra 6 skrz v 20 20 v 60 30", "výkres z modelu A4", "výkres dokótovat", "výkres tolerance a5 H7"];
    const a = await run([...base, "výkres stav"]);
    expect(a.t).toMatch(/rozteč \/ poloha děr[^\n]*výkres značka tolerance poloha 0,1 na aN[^\n]*R23\): neodhaduj – zeptej se uživatele, nebo kótu polohy té skupiny označ „\?“/);
    const b = await run([...base, "kóta a3 doplní zákazník", "kóta a4 doplní zákazník", "výkres stav"]);
    expect(b.t).toMatch(/tolerance polohy označena „\?“ – dodá zákazník, výkres K POTVRZENÍ \(R23\)/);
    expect(b.t).not.toMatch(/⚠[^\n]*rozteč \/ poloha děr/);
  }, 300_000);

  it("T03: výkres qr vpravo dole = nad razítkem u pravého okraje, souřadnice od levého dolního rohu, bez překryvu", async () => {
    const { t } = await run(["kvádr 50 50 5", "díra 10 skrz v 25 25", "výkres z modelu A4", `výkres qr odkaz "${URL1}" vpravo dole`, "výkres stav"]);
    expect(t).toMatch(/roh listu vpravo dole/);
    const m = /QR ([\d,]+) × \1 mm na listu v x ([\d,]+)…([\d,]+), y ([\d,]+)…([\d,]+) \(mm od levého dolního rohu listu/.exec(t);
    expect(m).toBeTruthy();
    const n = (i: number) => Number(m![i].replace(",", "."));
    const [x1, x2, y1, y2] = [n(2), n(3), n(4), n(5)];
    expect(x2 - x1).toBeCloseTo(n(1), 0);
    expect(y2 - y1).toBeCloseTo(n(1), 0);
    expect(x2).toBeLessThanOrEqual(287);
    expect(x1).toBeGreaterThan(200); // pravá polovina listu A4 na šířku
    expect(y1).toBeGreaterThan(10); // nad razítkem, ne v něm
    expect(y1).toBeLessThan(110); // dolní polovina listu
    expect(t).not.toMatch(/překryv na listu/);
  }, 300_000);
});
