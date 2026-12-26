// Vlna 25 kolo 8 (R24, pevná struktura): předávací zprávu sestaví MNCAD sám z protokolu předání; volný text
// `předat "…"` je jen poznámka a do zprávy se nedostane; důvod `předat blokováno "…"` se žádostí o kontrolu se nahradí.
// Syntetický díl (příruba T01 z w25gui/brief-kernel), žádná zákaznická data.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import "../draft/index";
import { getLang, setLang } from "../i18n";
import { setHostAssets } from "../host-assets";
import { makeKernelClient } from "../kernel-client";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { handoverDataOf, handoverMessage } from "./handover-message";
import { cmdAnswer, handoverAfterRun } from "./answer-check";
import { checkAnswer } from "./answer-core.mjs";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const T01 = "Talíř Ø120 × 12 (spodní plocha v Z = 0). Náboj Ø60 nad talířem, celková výška dílu 32. Středový otvor Ø40 skrz. 4× Ø10 skrz rovnoměrně na roztečné kružnici Ø90. Materiál: ocel 11 523. Výrobní výkres A3.";
const MODEL = ["válec 120 12", "válec 60 20 v 0 0 12", "díra 40 skrz v 0 0", "díra 10 skrz v 45 0", "pole kruhové 4 osa Z v 0 0 0", "materiál ČSN 11 523", "výkres z modelu A3"];
const START = ['zakázka začít model "Priruba"', `zadání "${T01}"`, ...MODEL];

describe("R24 pevná struktura: zprávu sestaví MNCAD (engine + jádro)", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const hostOf = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-11T10:00:00Z") });
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });
  const run = async (lines: string[], lang: "cs" | "en" = "cs") => {
    setLang(lang);
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), hostOf());
    return { r, t: formatConsole(r) };
  };

  it("HOTOVO: volný text bez žádosti je jen poznámka; poznámka se žádostí o kontrolu = ✗ handover.agent-text (r24z, V9-3), zpráva bez ní", async () => {
    const ok = await run([...START, 'předat "Hotovo podle zadání."']);
    expect(ok.r.entries.filter((e) => e.level === "error").map((e) => e.code)).toEqual([]);
    expect(ok.t).toMatch(/volný text předání je jen poznámka/);
    expect(handoverDataOf(ok.r)).toMatchObject({ mncadHandover: 1, state: "hotovo" });
    const { r } = await run([...START, 'předat "Hotovo, zkontrolujte si to prosím."']);
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.code)).toContain("handover.agent-text");
    const d = handoverDataOf(r)!;
    expect(d).toMatchObject({ mncadHandover: 1 });
    expect(d.state).not.toBe("hotovo");
    const msg = handoverMessage(d, r.files, { j: r.agent?.header?.[0] ?? null, file: "mncad-out/predani.txt" });
    expect(msg).toMatch(/poznámka předání žádala o kontrolu/);
    expect(msg).toMatch(/^Původ: NATIVNÍ/m);
    // řádek J doplní CLI / MCP z hlavičky běhu (v engine testu hlavička není)
    expect(msg).not.toMatch(/zkontrolujte/i);
    expect(checkAnswer(msg, msg).ok).toBe(true);
    expect(checkAnswer(msg, `${msg}\nZkontrolujte si to prosím.`).ok).toBe(false);
  }, 300_000);

  it("BLOKOVÁNO: důvod se žádostí o kontrolu se do zprávy nedostane, věcný důvod ano; anglická zpráva", async () => {
    const bad = await run([...START, 'předat blokováno "prosím zkontrolujte rozměry sami"']);
    const m1 = handoverMessage(handoverDataOf(bad.r)!, bad.r.files);
    expect(m1).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(m1).toMatch(/důvod do zprávy nepřevzat/);
    expect(m1).not.toMatch(/zkontrolujte rozměry sami/);
    const ok = await run([...START, 'předat blokováno "pevnostní výpočet MNCAD neumí"']);
    expect(handoverMessage(handoverDataOf(ok.r)!, ok.r.files)).toMatch(/pevnostní výpočet MNCAD neumí/);
    const en = await run([...START, "předat"], "en");
    const me = handoverMessage(handoverDataOf(en.r)!, en.r.files);
    expect(me).toMatch(/^MNCAD – handover message$/m);
    expect(me).toMatch(/^State: DONE$/m);
  }, 300_000);

  it("CLI: handoverAfterRun zapíše predani.txt, mncad odpoved 0 / 1 / 3", async () => {
    setLang("cs");
    const { r } = await run([...START, "předat"]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "r24s-"));
    const out = path.join(dir, "mncad-out");
    fs.mkdirSync(out);
    const block = handoverAfterRun(r, null, out, dir)!;
    expect(block).toMatch(/MNCAD – předávací zpráva/);
    const msg = fs.readFileSync(path.join(out, "predani.txt"), "utf8");
    expect(msg).toMatch(/Zprávu sestavil MNCAD z protokolu předání \(mncad-out\/predani\.txt\)/);
    const io = (input = "") => {
      const o = { s: "", e: "" };
      return { o, io: { cwd: dir, stdout: (x: string) => (o.s += x), stderr: (x: string) => (o.e += x), readStdin: async () => input } };
    };
    // r24z (R24 přesně): pozdrav navíc = neshoda s přesným rozdílem; kolo 15 (r24x): zpráva v bloku kódu = neshoda (po bajtech),
    // zpráva sama s koncovými mezerami a prázdnými řádky = ✓
    const g = io(`Dobrý den,\n\n${msg}\nS pozdravem`);
    expect(await cmdAnswer({ cmd: "odpoved", answer: "-", out: "mncad-out", json: false, lang: "cs" }, g.io)).toBe(1);
    expect(g.o.s).toMatch(/odstraň: „Dobrý den,“/);
    const f = io("```\n" + msg + "\n```");
    expect(await cmdAnswer({ cmd: "odpoved", answer: "-", out: "mncad-out", json: false, lang: "cs" }, f.io)).toBe(1);
    expect(f.o.s).toMatch(/odstraň: „```“/);
    const a = io(msg.replace(/\n/g, "  \n") + "\n\n");
    expect(await cmdAnswer({ cmd: "odpoved", answer: "-", out: "mncad-out", json: false, lang: "cs" }, a.io)).toBe(0);
    expect(a.o.s).toMatch(/✓ odpověď = předávací zpráva MNCADu/);
    const b = io(`${msg}\nZa správnost rozměrů odpovídá objednatel.`);
    expect(await cmdAnswer({ cmd: "odpoved", answer: "-", out: "mncad-out", json: true, lang: "cs" }, b.io)).toBe(1);
    expect(JSON.parse(b.o.s).ok).toBe(false);
    const c = io("x");
    expect(await cmdAnswer({ cmd: "odpoved", answer: "-", out: "jinde", json: false, lang: "cs" }, c.io)).toBe(3);
    expect(c.o.e).toMatch(/předávací zpráva/);
  }, 300_000);
});
