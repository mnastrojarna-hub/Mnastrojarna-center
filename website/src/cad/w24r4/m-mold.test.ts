/**
 * Vlna 24, kolo 4, stopa m – DA-019 (protokol 4. 12., duplicita QA3-B119 / QA3-B26): výchozí rám vstřikovací formy
 * (26 komponent / 13 položek) je sestavitelný a jeho STEP po zpětném načtení projde přesnou kontrolou – dřív 16 kolizí
 * a 2 mezní plochy v opěrné desce. Ověřeno přes engine (textové příkazy, jádro v procesu).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

describe("DA-019: výchozí rám formy – kolize a STEP", () => {
  it("rám formy: 26 komponent, kolize jen šrouby v závitu (0 skutečných, 0 nevyhodnotitelných), STEP check=ok", { timeout: 600_000 }, async () => {
    const ws = new MemoryWorkspace();
    const h = host();
    const r = finalizeReport(await runReport(ws, "rám formy\nkolize\nstav\nexport step", h), { full: true });
    const full = r.full ?? "";
    expect(full).not.toMatch(/✗ L/);
    expect(full).toMatch(/clash "[^"]+" total=4 thread=4 underhead=0 real=0 undetermined=0/);
    expect(full).toMatch(/asm comp=26 parts=13/);
    expect(full).not.toMatch(/out\.reload-invalid/);
    expect(r.protocol).toMatch(/check=ok/);
  });
});
