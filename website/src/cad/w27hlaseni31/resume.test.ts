/** Vlna 27: dlouhý pohyb s kolizemi a kontrola velké sestavy pokračují po přerušení; odhad předem; okno pravidla při jiném počtu kroků. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearInterferenceCache } from "../asm-kernel";
import { clashRulesScript } from "../agent-clash";
import { clearClearanceCache } from "../clearance-kernel";
import type { ClrReq } from "../clearance-types";
import { clearClashDetailCache } from "../clash-detail";
import { ruleActive } from "../clash-rules";
import type { EngineHost } from "../engine/host";
import type { KernelApi } from "../engine/kernel";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import type { KernelClient } from "../kernel-client";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";
import { resumeHint } from "../w25obejit18/run-record";
import { hostOf, realKernel } from "../w26drobnosti/real-run";
import { pairStoreIn } from "../w26pohyb/pair-store";
import { withAsmWorkers } from "../w26vykon/asm-jobs";
import { JOURNAL_FILE, journalIn } from "./journal";
import { MotionEstimate } from "./motion-resume";
import { KernelRenewal, renewal } from "./kernel-renew";
import { MotionLog, motionStateText } from "./motion-state";
import { windowSteps } from "./rule-window";

let dir = "";
beforeEach(() => void (dir = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-prubeh-"))));
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
const file = () => path.join(dir, JOURNAL_FILE);

describe("průběžný zápis", () => {
  it("useknutý a upravený řádek se přeskočí, další zápis naváže, jiná verze začne znovu", () => {
    let t = 0;
    const a = journalIn(dir, "v1", () => t);
    a.add("p:", { x: { v: 1 }, y: { v: 2 } });
    expect(fs.existsSync(file())).toBe(false);
    t = 3000;
    a.add("p:", { z: { v: 3 } });
    fs.writeFileSync(file(), fs.readFileSync(file(), "utf8").replace('"v":2', '"v":9').slice(0, -6)); // y upravené, z useknuté
    const b = journalIn(dir, "v1");
    expect(b.load("p:")).toEqual({ x: { v: 1 } });
    b.add("s:", { k: 5 });
    b.flush();
    const c = journalIn(dir, "v1");
    expect([c.load("p:"), c.load("s:")]).toEqual([{ x: { v: 1 } }, { k: 5 }]);
    const d = journalIn(dir, "v2");
    expect(d.load("p:")).toEqual({});
    d.add("p:", { q: 1 });
    d.flush();
    expect(journalIn(dir, "v2").load("p:")).toEqual({ q: 1 });
    expect(journalIn(dir, "v1").load("p:")).toEqual({});
  });
  it("rada po zabití běhu jen u výpočtů, které pokračují", () => {
    expect(resumeHint("asm:motion")).toMatch(/stejným --out/);
    expect(resumeHint("out:step")).toMatch(/stejným --out/);
    expect(resumeHint("new")).toBe("");
  });
});

describe("obnova jádra a stav pohybu", () => {
  it("jádro se vymění až nad mezí a po dalším růstu, ne pořád dokola", () => {
    const r = new KernelRenewal(400);
    r.configure(0);
    expect([r.due(500), r.due(2300), r.due(2500)]).toEqual([false, false, true]);
    r.done();
    // díly samy zaberou víc než mez
    expect([r.due(2600), r.due(2900), r.due(3010)]).toEqual([false, false, true]);
    r.configure(2048);
    expect(r.limitMB).toBeLessThan(1000);
  });
  it("po pádu zůstanou polohy, úseky a neprokázané dvojice s časy; po doběhnutí nic", () => {
    const names: Record<string, string> = { a: "Vozík", b: "Deska" };
    const j = journalIn(dir, "v");
    const log = new MotionLog(j, (id) => names[id]);
    log.step(400, 400, 0);
    const open = [0.1, 0.2].map((t) => ({ a: "a", b: "b", k0: 1, k1: 2, t0: t, t1: t + 0.05, p0: 1, p1: 2, why: "depth" as const }));
    log.refine({ k: 31, n: 400, refined: 90, proven: 60, unproven: 2, contacts: 0, open, ms: 1, maxMs: 2 }, 100);
    log.end(true);
    const text = motionStateText(new MotionLog(journalIn(dir, "v"), String).before()!);
    expect(text).toBe("polohy 401 z 401; kontrola mezi polohami po polohu 31 z 400: prokázáno 60 úseků, neprokázáno 2, kolizí mezi polohami 0 – Vozík × Deska: 2 (t 0,1–0,25 s)");
    log.end();
    expect(new MotionLog(journalIn(dir, "v"), String).before()).toBeNull();
  });
});

describe("odhad pohybu", () => {
  const mem = (rssMB: number, freeMB = 8000) => ({ rssMB, freeMB, maxMB: 4096 });
  it("řekne čas a paměť jednou; krátký výpočet nic; málo paměti varuje", () => {
    const e = new MotionEstimate();
    expect(e.step(0, 100, 0, mem(500))).toBeNull();
    expect(e.step(2, 100, 20_000, mem(520))).toBeNull();
    const s = e.step(10, 100, 100_000, mem(600))!;
    expect(s).toMatch(/^ℹ .*hotovo 11 z 101 poloh, zbývá asi 15 min; paměť běhu 600 MB, na konci asi 1500 MB.*stejným --out/);
    expect(e.step(20, 100, 200_000, mem(700))).toBeNull();
    expect(e.step(30, 100, 300_000, mem(2000, 500))).toMatch(/^⚠ .*asi 2500 MB, běh nemusí doběhnout/);
    const f = new MotionEstimate();
    f.step(0, 10, 0, mem(500));
    expect(f.step(8, 10, 40_000, mem(500))).toBeNull();
  });
});

const LINES = [
  'nový díl "Deska"', "kvádr 120 200 20", "díra 14 skrz v 60 40 20",
  'nový díl "Jezdec"', "kvádr 60 40 20",
  'nová sestava "S"', 'vložit "Deska" ukotvit', 'vložit "Jezdec" v 30 0 19',
  'sestava vazba vzdálenost "Jezdec" -Y "Deska" -Y 0 název "Z"',
  'pohyb motor lineární vazba "Z" 0..240',
];
const go = async (lines: string[], o: Partial<EngineHost> = {}) => {
  clearInterferenceCache();
  clearClashDetailCache();
  const k = (await realKernel()) as unknown as KernelApi;
  clearClearanceCache();
  const calls = { detail: 0, clr: 0 };
  const kernel = { ...k, clashDetail: (...a: Parameters<KernelApi["clashDetail"]>) => ((calls.detail += a[1].length), k.clashDetail(...a)), clearance: (q: ClrReq) => ((calls.clr += (q.dist?.length ?? 0) + (q.sweep?.length ?? 0)), k.clearance(q)) } as KernelApi;
  const ws = new MemoryWorkspace();
  const r = await runScript(ws, lines.join("\n"), { ...hostOf(kernel), ...o });
  expect(r.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
  const kv = r.entries.filter((e) => /motion steps=/.test(e.text)).at(-1)!.text;
  return { r, ws, calls, kv, taken: Number(/(\d+) výsledků převzato/.exec(r.entries.find((e) => e.code === "clash.resumed")?.text ?? "")?.[1] ?? 0), txt: formatConsole(r) };
};
const store = () => pairStoreIn(dir, journalIn(dir, "v", () => Number.MAX_SAFE_INTEGER), "v");

describe("pohyb s kolizemi (jádro)", () => {
  it("přerušený běh převezme hotové polohy a dá stejný výsledek; víc kroků převezme společné polohy", async () => {
    const run = [...LINES, "pohyb kroky 24 kolize"];
    const plain = await go(run);
    expect(plain.kv).toMatch(/clash\.steps=\d+\/25/);
    const seen: number[] = [];
    let cut = "";
    const first = await go(run, {
      pairs: pairStoreIn(dir, tick(), "v"),
      motionStep: (k, n, clash) => {
        if (clash) seen.push(k);
        // co je na disku v okamžiku „zabití“ v desáté poloze
        if (clash && k === 10) cut = fs.readFileSync(file(), "utf8");
        expect(n).toBeGreaterThan(0);
      },
    });
    expect(first.kv).toBe(plain.kv);
    expect(first.taken).toBe(0);
    expect(seen).toEqual(Array.from({ length: 25 }, (_, i) => i));
    fs.writeFileSync(file(), cut);
    const again = await go(run, { pairs: store() });
    expect(again.kv).toBe(plain.kv);
    expect(again.taken).toBeGreaterThanOrEqual(4);
    expect(again.calls.detail).toBeLessThan(plain.calls.detail);
    expect(again.r.entries.filter((e) => e.code === "clash.real").map((e) => e.text)).toEqual(plain.r.entries.filter((e) => e.code === "clash.real").map((e) => e.text));
    const finer = await go([...LINES, "pohyb kroky 48 kolize"], { pairs: pairStoreIn(dir, tick(), "v") });
    expect(finer.taken).toBeGreaterThanOrEqual(4);
    const full = await go(run, { pairs: store() });
    expect(full.calls.detail).toBe(0);
    expect(full.kv).toBe(plain.kv);
  }, 180_000);

  it("kontrola mezi polohami: převezme se i s neprokázanými úseky, jádro znovu nepočítá nic", async () => {
    // jezdec nad deskou s vůlí 0,4 se natáčí a posouvá – úseky se půlí, část zůstane neprokázaná
    const run = [...LINES.slice(0, 5), "nová sestava \"S\"", 'vložit "Deska" ukotvit', 'vložit "Jezdec" v 30 0 20.4', 'sestava vazba vzdálenost "Jezdec" -Y "Deska" -Y 0 název "Z"', 'pohyb motor lineární vazba "Z" 0..240', 'pohyb vůle "Jezdec" "Deska" min 0,5', "pohyb vůle zjemnit hloubka 3 mezipolohy 40", "pohyb kroky 12 kolize"];
    const plain = await go(run);
    expect(plain.calls.clr).toBeGreaterThan(12);
    const seen: number[] = [];
    const first = await go(run, { pairs: pairStoreIn(dir, tick(), "v"), motionRefine: (p) => void seen.push(p.k) });
    expect(first.kv).toBe(plain.kv);
    expect(new Set(seen).size).toBeGreaterThanOrEqual(12);
    const again = await go(run, { pairs: store() });
    expect(again.kv).toBe(plain.kv);
    expect(again.calls.clr).toBe(0);
    expect(again.r.entries.filter((e) => e.level === "warn").map((e) => e.text)).toEqual(plain.r.entries.filter((e) => e.level === "warn").map((e) => e.text));
  }, 180_000);

  it("výměna jádra uprostřed studie výsledek nezmění a postavený díl zůstane k dispozici", async () => {
    const run = [...LINES, 'pohyb vůle "Jezdec" "Deska"', "pohyb kroky 24 kolize"];
    const plain = await go(run);
    const n = renewal.count;
    const heap = vi.spyOn(renewal, "due").mockImplementation(() => true);
    try {
      const often = await go(run);
      expect(renewal.count).toBeGreaterThan(n + 5);
      expect(often.kv).toBe(plain.kv);
      expect(often.r.entries.filter((e) => e.level === "warn").map((e) => e.text)).toEqual(plain.r.entries.filter((e) => e.level === "warn").map((e) => e.text));
      // těleso posledního dílu se po výměně jádra postaví znovu
      const k = await realKernel();
      const box = { ...emptyDoc("K"), features: [{ id: "f1", name: "Kvádr", type: "box", size: [10, 20, 30], position: [0, 0, 0], centered: false, mode: "new" }] } as unknown as CadDoc;
      await k.build(box);
      const area = await k.face(0);
      await k.interference(often.ws.present());
      expect(await k.face(0)).toEqual(area);
    } finally {
      heap.mockRestore();
    }
  }, 240_000);

  it("okno pracovního kontaktu v krocích se po změně počtu kroků přepočítá podle času a ukáže se i zdvih", async () => {
    const a = await go([...LINES, "pohyb kroky 24 kolize", 'kolize pravidlo pracovní "Jezdec" "Deska" kroky 0..4', "pohyb kroky 48", "kolize pravidla"]);
    expect(a.txt).toMatch(/totéž podle zdvihu.*pohyb "Z" 0\.\.40/);
    expect(a.txt).toMatch(/v krocích 0–8 \(čas 0–0,333 s; zadáno kroky 0–4 z 24\)/);
    expect(a.kv).toMatch(/real=0/);
    const d = a.ws.present();
    expect(clashRulesScript(d, 0, () => "#1", () => 1).lines[0]).toMatch(/kroky 0\.\.8$/);
    // pravidlo zadané dřív, než studie kolize spočítala, se nepřepočítává
    const b = await go([...LINES, 'kolize pravidlo pracovní "Jezdec" "Deska" kroky 0..4', "pohyb kroky 48 kolize", "kolize pravidla"]);
    expect(b.txt).toMatch(/v krocích 0–4 \(čas/);
    expect(b.kv).toMatch(/real=1/);
  }, 120_000);
});
/** zápis po každé dávce (čas poskočí o 3 s) */
function tick() {
  let t = 0;
  return journalIn(dir, "v", () => (t += 3000));
}

it("okno v krocích", () => {
  const w = { steps: [40, 100] as [number, number], of: 120 };
  expect([windowSteps(w, 120), windowSteps(w, 240), windowSteps(w, 60), windowSteps({ steps: [40, 100] }, 240)]).toEqual([[40, 100], [80, 200], [20, 50], [40, 100]]);
  expect([79, 80, 200, 201].map((step) => ruleActive({ when: w }, { step, steps: 240 }))).toEqual([false, true, true, false]);
});

describe("velká sestava", () => {
  it("přerušená kontrola platnosti pokračuje dalším dílem; změněný díl se počítá znovu", async () => {
    const part = (i: number, h = 5) => ({ ...emptyDoc(`Deska ${i}`), features: [{ id: `f${Math.random()}`, name: "Kvádr", type: "box", size: [10 + i, 20, h], position: [0, 0, 0], centered: false, mode: "new" }] }) as unknown as CadDoc;
    const asm = (h = 5) => ({ ...emptyDoc("Velká"), kind: "assembly", components: Array.from({ length: 101 }, (_, i) => ({ id: `c${i}`, name: `Deska ${i}`, source: { kind: "part", doc: part(i, i === 3 ? h : 5) }, placement: { position: [0, i * 30, 0], rotation: [0, 0, 0] } }) as AsmComponent) }) as unknown as CadDoc;
    const raw = await realKernel();
    const run = async (doc: CadDoc, dieAt = Infinity) => {
      const j = journalIn(dir, "v", () => Number.MAX_SAFE_INTEGER);
      const old = j.load<never>("s:");
      let n = 0;
      const k = withAsmWorkers(raw, {
        count: () => 1,
        make: () => ({ ...raw, shutdown: () => undefined, onRestart: () => () => undefined, asmPartJob: (...a: Parameters<KernelClient["asmPartJob"]>) => (++n > dieAt ? Promise.reject(new Error("konec")) : raw.asmPartJob(...a)) }),
        split: async () => null,
        stats: { get: (key) => old[key], put: (key, v) => j.add("s:", { [key]: v }) },
      });
      const v = await k.validity(doc, 400).catch(() => null);
      j.flush();
      return { n, v };
    };
    expect((await run(asm(), 40)).v).toBeNull();
    const b = await run(asm());
    expect(b.n).toBe(61);
    expect(b.v).toMatchObject({ method: "exact", valid: true, solids: 101 });
    expect((await run(asm(6))).n).toBe(1);
  }, 120_000);
});
