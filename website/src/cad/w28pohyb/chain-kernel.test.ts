/** KT28-18 se skutečným jádrem: řetězový i řemenový převod z průvodce, články po dráze i ve studii, sousední články se neprotínají. */
import { beforeAll, describe, expect, it } from "vitest";
import "../ext/index";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatConsole } from "../engine/protocol";
import { runScript } from "../engine/run";
import { setLang } from "../i18n";
import { realHost } from "../w22/real-host";
import { chainReport } from "./chain-drive";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

describe("KT28-18: řetěz a řemen se skutečným jádrem", () => {
  it("řetěz 08B z průvodce: 60 článků, zuby v záběru, pohyb a smazání", async () => {
    const ws = new MemoryWorkspace();
    const h = host();
    // z 17/17, a = 21,5 rozteče = 273,05 mm → 2·21,5 + 17 = 60 článků
    const out = formatConsole(await runScript(ws, 'soukolí řetězové 08B z1 17 z2 17 a 273.05 uložení\nsestava řetěz vazba 1\nsestava smysl\npohyb motor rotační "Malé kolo 08B z17" 0..180 kroky 6 čas 1\nsestava komponenty', h));
    expect(out).not.toMatch(/^✗/m);
    expect(out).toMatch(/✓ řetěz 08B po dráze: 60 článků po 12,7 mm · délka 762 mm, dráha 762 mm · přebytek 0 mm/);
    const d = ws.present()!;
    const rep = chainReport(d, d.chains![0])!;
    expect(rep.links).toBe(60);
    expect(Math.abs(rep.phase[1])).toBeLessThan(0.01);
    // půl otáčky kola se 17 zuby = 8,5 rozteče = 107,95 mm
    expect(out).toMatch(/článků 60 jde s koly, na konci posunuto po dráze o 107,95 mm/);
    // výpis komponent: články jedním řádkem
    expect(out.split("\n").filter((l) => /Článek vnitřní/.test(l) && /^ #/.test(l))).toHaveLength(0);
    const out2 = formatConsole(await runScript(ws, "kolize\nsestava řetěz smazat", h));
    expect(out2).toMatch(/řetěz 08B odebrán, článků 60/);
    expect(out2).toMatch(/kolize: žádný průnik/);
  }, 280_000);
  it("řemen 5M: zub do každé mezery, počet zubů délka / 5", async () => {
    const ws = new MemoryWorkspace();
    const out = formatConsole(await runScript(ws, "soukolí řemenice 5M z1 20 z2 20 a 100\nsestava řetěz vazba 1", host()));
    expect(out).not.toMatch(/^✗/m);
    // 2·100/5 + 20 = 60 zubů
    expect(out).toMatch(/✓ řemen 5M po dráze: 60 zubů po 5 mm/);
  }, 200_000);
});
