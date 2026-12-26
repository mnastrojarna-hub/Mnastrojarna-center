/**
 * Vlna 24, kolo 9 (xd) – RES8-XB-VYKON se skutečným jádrem (engine + runReport, jako CLI): pohybová studie šnekového soukolí
 * s kolizemi ve 12 krocích. Dřív ~300 s diskrétně a přes 1100 s spojitě (přesný průnik i vzdálenost šnek × kolo 25–30 s na
 * polohu); hrubá fáze sítěmi s mezí odchylky (pair-gap.ts) prokáže prázdný průnik zubů s vůlí setin mm bez přesného výpočtu.
 *  - diskrétně (`pohyb kolize diskrétně`): krok studie pod 60 s, žádný průnik v 13 polohách (clash.steps=0/13, real=0);
 *  - výchozí spojitá kontrola: krok studie pod 60 s, real=0, žádná kolize mezi polohami; co mez zjemnění nedokáže prokázat,
 *    zůstane poctivě ⚠ clash.uncertain (clash.mode=partial), ne ✓ ani ✗.
 *  - cena hrubé fáze: pružina (plochy volného tvaru) sevřená mezi dvěma deskami (jen roviny) se nesíťuje – přesný průnik
 *    s analytickým tělesem je rychlý, síť pružiny by stála ~11 s (dřív kontrola sestavy 4 s → 15 s).
 * Shodu verdiktů hrubé fáze s přesným výpočtem drží motion-clash.test.ts (přírůstkově × plně) a xd-pair-mesh.test.ts (meze).
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";
import { clearPairGapCache, pairGapStats } from "../pair-gap";
import "../ext/index";
import "../feat/index";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const WORM = "Šnek m2 q8 z4";
const PAIR = "soukolí šnek m 2 q 8 z1 4 z2 28 uložení";
/** kritérium řádku: pohybová studie se 12 kroky s kolizemi do 60 s */
const LIMIT_MS = 60_000;

/** doba řádku skriptu s pohybovou studií (záznam `timing` protokolu – jako `Σ … slow=L3:asm:8.9` v CLI) */
const lineMs = (rep: Awaited<ReturnType<typeof runReport>>, line: number) => (rep.timing ?? []).find((t) => t.line === line)?.ms;

describe("RES8-XB-VYKON – pohyb šnekového soukolí s kolizemi ve 12 krocích (jádro)", () => {
  it("diskrétně: 13 poloh bez průniku, studie pod 60 s", async () => {
    clearPairGapCache();
    const script = [PAIR, "pohyb kolize diskrétně", `pohyb motor rotační "${WORM}" 0..90 kroky 12 kolize`].join("\n");
    const rep = await runReport(new MemoryWorkspace(), script, host());
    expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    const mo = rep.entries.filter((e) => /motion steps=12 /.test(e.text)).pop();
    expect(mo?.text).toMatch(/clash\.steps=0\/13 .*real=0/);
    expect(mo?.text).toMatch(/clash\.mode=discrete/);
    expect(rep.entries.filter((e) => e.code === "clash.real")).toEqual([]);
    const ms = lineMs(rep, 3);
    expect(ms).toBeGreaterThan(0);
    expect(ms!).toBeLessThan(LIMIT_MS);
    // šnek × kolo (obě plochy volného tvaru) rozhodla hrubá fáze – hrubá síť nestačí (zuby s vůlí setin mm), jemná ano
    expect(pairGapStats.separated1).toBeGreaterThan(0);
  }, 900_000);

  it("výchozí spojitě: real=0, bez kolize mezi polohami, studie pod 60 s; neprokázané úseky poctivě ⚠", async () => {
    const script = [PAIR, `pohyb motor rotační "${WORM}" 0..90 kroky 12 kolize`].join("\n");
    const rep = await runReport(new MemoryWorkspace(), script, host());
    expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    const mo = rep.entries.filter((e) => /motion steps=12 /.test(e.text)).pop();
    expect(mo?.text).toMatch(/clash\.steps=0\/13 .*real=0/);
    expect(mo?.text).not.toMatch(/clash\.between=/);
    expect(mo?.text).toMatch(/clash\.mode=(continuous|partial)/);
    expect(rep.entries.filter((e) => e.code === "clash.real")).toEqual([]);
    if (/clash\.mode=partial/.test(mo!.text)) expect(rep.entries.some((e) => e.code === "clash.uncertain" && e.level === "warn")).toBe(true);
    const ms = lineMs(rep, 2);
    expect(ms).toBeGreaterThan(0);
    expect(ms!).toBeLessThan(LIMIT_MS);
  }, 1_800_000);

  it("pružina mezi deskami: kontrola sestavy bez sítí hrubé fáze (dvojice s analytickým tělesem počítá jádro přesně)", async () => {
    clearPairGapCache();
    const script = [
      "nový díl Deska",
      "kvádr 80 60 5",
      "nová sestava S",
      'vložit "Deska" ukotvit jako "Dno"',
      'vložit "Deska" v 0 0 40 jako "Viko"',
      'sestava pružina nová d 2 De 16 L0 38 n 6 mezi "Dno" horní "Viko" spodní název "P"',
      "kontrola sestava přesně",
    ].join("\n");
    const rep = await runReport(new MemoryWorkspace(), script, host());
    expect(rep.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    expect(rep.entries.find((e) => e.code === "check" && /asm comp=3/.test(e.text))?.text).toMatch(/clash=0\(thread=0,underhead=0,real=0,undetermined=0\)/);
    expect(pairGapStats.meshes0 + pairGapStats.meshes1).toBe(0);
    expect(pairGapStats.meshMs0 + pairGapStats.meshMs1).toBe(0);
  }, 300_000);
});
