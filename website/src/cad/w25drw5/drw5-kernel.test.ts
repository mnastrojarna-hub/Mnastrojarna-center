/**
 * Vlna 25 kolo 14 (stopa drw5) – engine + skutečné jádro, syntetické díly s neutrálními názvy, žádná síť:
 *
 *  - bod 2: po `smazat` díry a pole a novém přidání `výkres přepočítat` kótu smazaného prvku NEPŘEPOJÍ na nový prvek;
 *    zastaralý popis s úpravou (H7, „?“) je ⚠ drawing.dim-detached (ne jen ℹ) a předání ho nevydá jako platný;
 *  - bod 3: `díra … polárně Ø60 5 v 0 0 70` se odmítne s radou (dřív přidalo druhou polohu díry);
 *  - bod 1: popis díry s H7 a „?“ polohy jde posunout (`výkres upravit aN posun="dx dy"`) – rada k překryvu je proveditelná;
 *  - bod 7: přísný režim – matice 4 příkazů (T = `výkres tolerance a4 H7`, Z = druhé `zadání`, M = `kóta a4 doplní
 *    zákazník poloha`, P = `přísně`) ve VŠECH 24 pořadích + `--strict` u všech 6 pořadí T/Z/M: otevřený bod k potvrzení
 *    běh nikdy nezastaví, výsledek K POTVRZENÍ; skutečná chyba (H7 bez „?“ a bez tolerance polohy) dál zastaví.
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
import { runScript } from "../engine/run";
import { clearDrawingMemo } from "../engine/sheet-eval";
import { clearProofs } from "../provenance";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");
const last = (t: string) => t.slice(t.lastIndexOf("PROTOKOL PŘEDÁNÍ"));
const stateOf = (t: string) => /PROTOKOL PŘEDÁNÍ \(R24\) · Z\d{8}-\w{4} – stav ([^\n]+)/.exec(last(t))?.[1] ?? "?";

/** všechna pořadí prvků pole */
function perms<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]];
  return xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

describe("drw5 (kolo 14): kóta smazaného prvku, polárně + v, posun popisu díry, přísný režim – matice", async () => {
  const lang0 = getLang();
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const run = async (lines: string[], strict = false) => {
    setLang("cs");
    clearProofs();
    const h: EngineHost = { kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.parse("2026-12-14T10:00:00Z") };
    const r = await runScript(new MemoryWorkspace(), ['zakázka začít model "Deska"', ...lines].join("\n"), h, strict ? { strict: true } : {});
    const t = formatConsole(r);
    return { t, r, state: stateOf(t) };
  };
  afterEach(() => {
    clearDrawingMemo();
    setLang(lang0);
  });

  /* ───────────── bod 2 ───────────── */

  const HUB = ["skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít", "rotovat 360 osa Z", "díra 6 hloubka 10 polárně Ø60 5", "pole kruhové 4 osa Z v 0 0 0", "výkres A1 na šířku pohledy přední,horní,iso", "výkres dokótovat"];

  it("bod 2: smazat díru + pole, nová díra + pole, výkres přepočítat → kóta Ø40 se nepřepojí, zastaralý popis H7 = ⚠, výstup PRACOVNÍ", async () => {
    const x = await run([...HUB, "výkres tolerance Ø6 H7", "výkres stav", 'smazat "Pole 1"', 'smazat "Díra 1"', "díra 6 hloubka 10 polárně Ø60 5", "pole kruhové 2 osa Z v 0 0 0", "výkres přepočítat", "výkres stav"]);
    // před smazáním: a5 je popis 4× Ø6 H7 (kontrola předpokladu testu)
    expect(x.t).toMatch(/a\d+ 4× Ø6\s?H7/);
    // přepočet nic nepřepojil: Ø40 dál Ø40, žádné „převázána“
    expect(x.t).not.toMatch(/převázána|Ø40 → 2× Ø6|Ø40 skrz → /);
    expect(x.t.slice(x.t.lastIndexOf("Id (výkres upravit"))).toMatch(/a\d+ Ø40 skrz \(horní\)/);
    // zastaralý popis smazaného pole s úpravou H7 = ⚠ drawing.dim-detached, ne jen ℹ
    expect(x.t).toMatch(/⚠ řádek \d+: list List 1: [^\n]*zastaralé popisy smazaných prvků \(1\): a\d+ 4× Ø6\s?H7/);
    expect(x.r.entries.some((e) => e.code === "drawing.dim-detached" && e.level === "warn")).toBe(true);
  }, 600_000);

  it("bod 2: předání zastaralý popis nevydá jako platný (export odmítnut / ne HOTOVO)", async () => {
    const x = await run(['zadání "Náboj rotací profilu XZ, 4× Ø6 H7 hloubka 10 na Ø60"', ...HUB, "výkres tolerance Ø6 H7", 'smazat "Pole 1"', 'smazat "Díra 1"', "díra 6 hloubka 10 polárně Ø60 5", "pole kruhové 2 osa Z v 0 0 0", "výkres přepočítat", "předat pdf"]);
    expect(x.state, last(x.t)).not.toBe("HOTOVO");
    expect(x.t).toMatch(/zastaralé popisy smazaných prvků/);
  }, 600_000);

  /* ───────────── bod 3 ───────────── */

  it("bod 3: `díra … polárně Ø60 5 v 0 0 70` se odmítne s radou; bez `v` jedna poloha", async () => {
    const bad = await run(["skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít", "rotovat 360 osa Z", "díra 6 hloubka 10 polárně Ø60 5 v 0 0 70", "stav"]);
    expect(bad.t).toMatch(/díra polárně: „v 0 0 70“ by přidalo další polohu díry/);
    expect(bad.t).not.toMatch(/polohy \(2\)/);
    const ok = await run(["skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít", "rotovat 360 osa Z", "díra 6 hloubka 10 polárně Ø60 5", "stav"]);
    expect(ok.t).not.toMatch(/polohy \(2\)/);
    expect(ok.t).toMatch(/Díra 1 \(hole\)/);
  }, 600_000);

  /* ───────────── bod 1 ───────────── */

  it("bod 1: popis díry s H7 a „?“ polohy jde posunout – výkres upravit aN posun (dřív „lze: přípona“)", async () => {
    const lines = ['zadání "Deska 100 × 60 × 10, 2× díra Ø6 H7 skrz v 20; 30 a 80; 30, polohu děr doplní zákazník"', "kvádr 100 60 10", "díra 6 skrz v 20 30", "díra 6 skrz v 80 30", "výkres z modelu", "výkres dokótovat", "výkres tolerance a4 H7", "kóta a4 doplní zákazník poloha"];
    const x = await run([...lines, 'výkres upravit a4 posun="0 -8"', "výkres stav"]);
    expect(x.t).not.toMatch(/lze: přípona|nelze u popisu/);
    expect(x.t).toMatch(/upraveno a4: [^\n]*\(posun 0 -8\)/);
    // posun nesmí shodit toleranci H7 (dřív patchAnn přepsal tol na undefined)
    expect(x.t).toMatch(/a4 2× Ø6H7 skrz \(poloha\?\) \(horní\)/);
    expect(x.r.entries.filter((e) => e.level === "error")).toEqual([]);
  }, 600_000);

  /* ───────────── bod 7 ───────────── */

  const BRIEF = 'zadání "Deska 100 × 60 × 10, 2× díra Ø6 H7 skrz v 20; 30 a 80; 30, polohu děr doplní zákazník"';
  const BASE = ["kvádr 100 60 10", "díra 6 skrz v 20 30", "díra 6 skrz v 80 30", "výkres z modelu", "výkres dokótovat"];
  const CMD: Record<string, string> = {
    T: "výkres tolerance a4 H7",
    Z: 'zadání "Deska 100 × 60 × 10, 2× díra Ø6 H7 skrz v 20; 30 a 80; 30, polohu děr doplní zákazník, povrch černit"',
    M: "kóta a4 doplní zákazník poloha",
    P: "přísně",
  };

  it("bod 7: 4 příkazy × 24 pořadí (T Z M + `přísně`) – nikdy STOP, vždy K POTVRZENÍ", async () => {
    const bad: string[] = [];
    for (const p of perms(["T", "Z", "M", "P"])) {
      const x = await run([BRIEF, ...BASE, ...p.map((k) => CMD[k]), "předat"]);
      if (x.r.stopped || x.state !== "K POTVRZENÍ") bad.push(`${p.join("")}: stopped=${!!x.r.stopped} stav=${x.state}`);
    }
    expect(bad).toEqual([]);
  }, 1_800_000);

  it("bod 7: --strict × 6 pořadí T Z M (vč. TZM z ověření kola 13) – nikdy STOP, vždy K POTVRZENÍ", async () => {
    const bad: string[] = [];
    for (const p of perms(["T", "Z", "M"])) {
      const x = await run([BRIEF, ...BASE, ...p.map((k) => CMD[k]), "předat"], true);
      if (x.r.stopped || x.state !== "K POTVRZENÍ") bad.push(`${p.join("")}: stopped=${!!x.r.stopped} stav=${x.state}`);
    }
    expect(bad).toEqual([]);
  }, 1_200_000);

  it("bod 7: skutečná chyba dál zastaví – H7 bez „?“ a bez tolerance polohy, --strict → STOP", async () => {
    const x = await run([BRIEF, ...BASE, CMD.T, CMD.Z, "předat"], true);
    expect(x.r.stopped).toBeTruthy();
  }, 600_000);
});
