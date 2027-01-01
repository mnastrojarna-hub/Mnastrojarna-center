/**
 * Vlna 25 kolo 4 – integrace, souhra stop se skutečným jádrem (syntetické díly, neutrální názvy, žádná síť):
 *  - R24b × R23 (× ux T02): u dokumentu s kótou „?“ smí předávací zpráva položit otázku na tuto kótu („Jaká je hloubka a9?“)
 *    – výsledek K POTVRZENÍ bez ✗; žádost o potvrzení všech rozměrů je dál ✗ handover.forbidden-phrase; tatáž otázka bez
 *    kóty „?“ je ✗.
 *  - A21 (gui) × A15 kolo-text (× ux): kolo s PLNÝM zadáním (průřezy lopatek, úhel první díry, bez „dle uvážení“) – všechny
 *    rozměry modelu a listu se dohledají v zadání. Vlna 25 kolo 5 (A21 + zbytek A15): `výkres dokótovat` kótuje natočenou díru
 *    roztečnou kružnicí s úhlem („Ø216 / 11,25°“), ne souřadnicemi od obrysu, a poloha děr se ověřuje geometrií modelu
 *    proti r 108 / 11,25° ze zadání → předat HOTOVO, NATIVNÍ, doplněno agentem 0 bez „odvozeno“.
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
import { clearProofs } from "../provenance";
import { withMaterial } from "../w25pravda18/test-material";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const codes = (r: RunReport) => r.entries.map((e) => e.code).filter(Boolean) as string[];
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(t)?.[1] ?? "?";

describe("souhra kola 4 – jádro", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines0: string[]) => {
    const lines = withMaterial(lines0); // kolo 18 (pravda): materiál výrobního listu bez zdroje = R23 – zkouška jiné věci ho doplní (w25pravda18/test-material.ts)
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-11T10:00:00Z") };
    const r = await runScript(new MemoryWorkspace(), lines.join("\n"), h);
    return { r, t: formatConsole(r) };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });

  const T02 = [
    'zakázka začít model "Deska K"',
    'zadání "Deska 80 × 50 × 12, 4 díry Ø6 skrz v 10; 10, 70; 10, 10; 40, 70; 40; kapsa 20 × 15 od rohu 30; 15 shora, hloubku kapsy dodá zákazník"',
    "kvádr 80 50 12", "díra 6 skrz v 10 10 v 70 10 v 10 40 v 70 40",
    "skica XY odsazení 12: obdélník 20 15 roh 30 15", "vysunout 4 odebrat směr -Z", "výkres z modelu A4",
    "výkres nepředepsané ISO 2768-mK", "výkres dokótovat", "kóta a9 doplní zákazník",
  ];

  it("R24b × R23: otázka na kótu „?“ povolena (K POTVRZENÍ, bez ✗); žádost o potvrzení rozměrů ✗; otázka bez kóty „?“ ✗", async () => {
    const ok = await run([...T02, 'předat pdf step "Jaká je hloubka kapsy a9? Kóta a9 je k potvrzení zákazníkem (R23)."']);
    expect(ok.t).toMatch(/a9 ↧4\? – rozměr dodá zákazník/);
    expect(codes(ok.r)).not.toContain("handover.forbidden-phrase");
    expect(codes(ok.r)).not.toContain("drawing.dims-incomplete");
    expect(stateOf(ok.t)).toBe("K POTVRZENÍ");
    const ask = await run([...T02, 'předat pdf step "Potvrďte mi prosím, že všechny rozměry sedí."']);
    // vlna 25 kolo 8 (R24 pevná struktura): volný text předání je jen poznámka, žádost o potvrzení se do zprávy nedostane;
    // kontrolu odpovědi dělá `mcad odpoved` (w25h/answer-core)
    // vlna 25 kolo 10 (r24z, V9-3): poznámka se žádostí o potvrzení projde při zadání detektorem → ✗ handover.agent-text
    // (nahlášeno), do zprávy se nedostane a předání je BLOKOVÁNO, dokud agent nepředá znovu bez ní
    expect(codes(ask.r)).not.toContain("handover.forbidden-phrase");
    expect(codes(ask.r)).toContain("handover.agent-text");
    expect(stateOf(ask.t)).toBe("BLOKOVÁNO");
    expect(ask.t).toMatch(/volný text předání je jen poznámka/);
    const { handoverDataOf, handoverMessage } = await import("../w25h/handover-message");
    const askMsg = handoverMessage(handoverDataOf(ask.r)!, ask.r.files);
    expect(askMsg).toMatch(/poznámka předání žádala o kontrolu/);
    expect(askMsg).not.toMatch(/Potvrďte mi prosím/);
  }, 600_000);

  it("A21 × A15 kolo-text: plné zadání bez „dle uvážení“ → díra na roztečné kružnici s úhlem, bez souřadnic od obrysu; HOTOVO, NATIVNÍ, doplněno 0", async () => {
    const kolo = fs.readFileSync(path.join(__dirname, "..", "w25a15", "kolo-text.txt"), "utf8").split("\n");
    // kolo 12 (a21i, záměrná změna): Hirth bez „zjednodušeně“ = pojmenovaný prvek bez nativní podpory → K POTVRZENÍ (w25a21i/brief-named.ts)
    const full =
      'zadání "Syntetické oběžné kolo Ø240 × 70: náboj otvor Ø40, výška 70, čelo 12, kužel do r 40 ve výšce 50; 16 lopatek šablonováním 4 průřezů v r 45, 70, 95 a 117: ' +
      "(−4; 44, 0; 44, −1; 70, −5; 70), (−2; 32, 2; 32, 0; 58, −4; 58), (0; 20, 4; 20, 2; 46, −2; 46), (1; 10, 4; 10, 3; 34, 0; 34); " +
      '16 otvorů Ø8 skrz na r 108, první pod úhlem 11,25°; Hirth 36 zubů (zjednodušeně drážkami) r 25–60, šířka 6, hloubka 3; 2 díry Ø6 H7 hloubka 10 na r 30; poloha děr 0,1 a 0,05; materiál S235JR"'; // kolo 18 (pravda): materiál výrobního listu potřebuje zdroj (R23)
    expect(kolo.some((l) => /^zadání "/.test(l))).toBe(true);
    // jen model a výkres, bez sdílení / QR (to ověřuje kolo-text.test proti místnímu úložišti)
    const base = kolo.filter((l) => l.trim() && !l.startsWith("#") && !/^(sdílet|odkaz ověřit|výkres qr)/.test(l)).map((l) => (/^zadání "/.test(l) ? full : l));
    expect(base.join("\n")).not.toMatch(/uvážení/);
    const a = await run(base);
    expect(stateOf(a.t), a.t.slice(-3000)).toBe("HOTOVO");
    expect(a.t).toMatch(/Rozměry proti zadání: doplněno agentem 0/);
    expect(a.t).toMatch(/Původ: NATIVNÍ – ověřeno přehráním/);
    expect(a.t).toMatch(/Ø216 \/ první díra 11,25° od osy/);
    expect(a.t).not.toMatch(/poloha Díra 1 – [XY] /);
    expect(a.t).not.toMatch(/225,92\d|141,07/);
    // negativní: díra natočená jinak než v zadání (15° místo 11,25°) → NESHODA, BLOKOVÁNO
    const rot = base.map((l) => (/^díra 8 /.test(l) ? "díra 8 skrz v 104,32 27,952 0 osa Z obráceně" : l));
    expect(rot.join("\n")).not.toBe(base.join("\n"));
    const b = await run(rot);
    expect(stateOf(b.t), b.t.slice(-3000)).toBe("BLOKOVÁNO");
    expect(b.t).toMatch(/NESHODA \(A21\)[^\n]*díry Ø8/);
  }, 900_000);
});
