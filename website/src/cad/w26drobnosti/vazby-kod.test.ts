/**
 * Q26-11: ⚠ řádky sestavy a pohybu bez kódu (v protokolu `msg.warn`, v přísném režimu STOP bez možnosti výjimky):
 * `sestava vazby` nad nepřepočtenou sestavou → `asm.unsolved` s velikostí posunu; souhrn studie „nesplněné vazby v N krocích“
 * → `motion.conflict-steps`, řádky ` ⚠ motion.conflict …` → `motion.conflict`.
 */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { coded, runReal, texts } from "./real-run";

const DILY = ['nový díl "Základna"', "kvádr 100 100 10", 'nový díl "Jezdec"', "kvádr 100 100 10", 'nový díl "Doraz"', "kvádr 60 60 8", 'nová sestava "Stroj"', 'vložit "Základna" ukotvit', 'vložit "Jezdec" v 0 0 67.5'];
const ZDVIH = 'sestava vazba vzdálenost "Jezdec" spodní "Základna" horní hodnota 57.5 název "ZDVIH"';

describe("Q26-11 ⚠ sestavy a pohybu s vlastním kódem", () => {
  it("sestava vazby nad ručně posunutou komponentou: asm.unsolved s velikostí posunu a příkazem přepočtu, žádné msg.warn", async () => {
    // dokument uložený s polohou, která vazbě neodpovídá (ruční posun mimo řešič – načtený starší soubor)
    const ws = new MemoryWorkspace();
    await runReal([...DILY, ZDVIH].join("\n"), {}, ws);
    const d = ws.present();
    ws.commit({ ...d, components: d.components!.map((c) => (c.name === "Jezdec" ? { ...c, placement: { ...c.placement, position: [0, 0, 80] } } : c)) });
    const r = await runReal("sestava vazby", {}, ws);
    const last = Math.max(...r.entries.map((e) => e.line ?? 0));
    const warn = r.entries.filter((e) => e.line === last && e.level === "warn");
    expect(warn.map((e) => e.code), texts(r).join("\n")).toEqual(["asm.unsolved"]);
    expect(warn[0].text).toMatch(/velikost posunu: „Jezdec“ o 12,5 mm/);
    expect(warn[0].text).toMatch(/sestava vazby přepočítat/);
    expect(coded(r).filter((c) => /msg\.warn/.test(c))).toEqual([]);
  }, 180_000);
  it("pohyb: motor za mezí – souhrn má kód motion.conflict-steps, výjimka `přísně kromě motion.` běh nezastaví", async () => {
    const MEZ = 'sestava vazba mez-vzdálenosti "Doraz" horní "Jezdec" spodní min 5 max 25 název "Mez"';
    const PEVNA = 'sestava vazba vzdálenost "Doraz" spodní "Základna" horní hodnota 24.5 název "PEVNÁ"';
    const r = await runReal([...DILY, 'vložit "Doraz" v 0 0 34.5', ZDVIH, PEVNA, MEZ, "přísně kromě motion.", 'pohyb motor lineární vazba "ZDVIH" 57.5..27.15 kroky 12 na mezi stop', "pohyb kroky 12 čas 2 kolize vyp", "stav"].join("\n"));
    expect(coded(r).filter((c) => /msg\.warn/.test(c)), texts(r).join("\n")).toEqual([]);
    const sum = r.entries.filter((e) => e.code === "motion.conflict-steps");
    expect(sum.length).toBeGreaterThan(0);
    expect(sum[0].text).toMatch(/nesplněné vazby v \d+ krocích/);
    expect(r.entries.some((e) => e.code === "motion.conflict" && /pohyb porušuje vazbu/.test(e.text))).toBe(true);
    expect(r.stopped).toBeUndefined();
  }, 180_000);
});
