/**
 * ZV28-05: deset typických chyb sestavy. Každá musí dostat správnou příčinu, místo a radu – a rada se v téže zkoušce opravdu
 * provede (příkazy z protokolu beze změny) a nová kontrola už skutečnou kolizi nenajde.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatShort } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { setHostAssets } from "../host-assets";
import { setLang } from "../i18n";
import { makeKernelClient } from "../kernel-client";
import type { ClashAdvice } from "./kolize-typ";

const WASM = path.resolve(__dirname, "../../../node_modules/replicad-opencascadejs/dist/replicad_single.wasm");
const FONTS = path.resolve(__dirname, "../../../public/fonts");

const DESKA = 'nový díl Deska\nkvádr 100 60 20\n';
const CEP = 'nový díl Čep\nválec 20 40\n';
/** [název, příčina, skript sestavy, co musí být v textu rady] */
const CHYBY: [string, ClashAdvice["cause"], string, RegExp][] = [
  ["zasunutý díl", "pushed", `${DESKA}nový díl Kostka\nkvádr 20 20 20\nnová sestava S\nvložit "Deska" v 0 0 0\nvložit "Kostka" v 30 20 17`, /posuň „Kostka“ o \[0; 0; 3\] mm/],
  ["hřídel větší než díra", "oversize", `${DESKA}díra 19,8 skrz v 50 30\n${CEP}nová sestava S\nvložit "Deska" v 0 0 0\nvložit "Čep" v 50 30 -5`, /hřídel Ø20 je větší než díra Ø19,8/],
  ["osy vedle sebe", "offaxis", `${DESKA}díra 20,2 skrz v 50 30\n${CEP}nová sestava S\nvložit "Deska" v 0 0 0\nvložit "Čep" v 51,5 30 -5`, /rozdíl 1,5 mm/],
  ["dlouhý dřík ve slepé díře", "bottom", `${DESKA}díra 20 hloubka 12 dno ploché v 50 30 20 směr 0 0 -1\n${CEP}nová sestava S\nvložit "Deska" v 0 0 0\nvložit "Čep" v 50 30 4`, /o 4 mm delší než díra/],
  ["díl vložený dvakrát", "duplicate", `${DESKA}nová sestava S\nvložit "Deska" v 0 0 0\nvložit "Deska" v 0 0 0`, /dvakrát na stejné místo/],
  ["pootočený díl", "turned", `${DESKA}nový díl Lišta\nkvádr 100 10 10\nnová sestava S\nvložit "Deska" v 0 0 0\nvložit "Lišta" v 0 60 0 otočení 0 0 -2`, /pootočený o 2°/],
  ["hlava bez zahloubení", "head", `${DESKA}díra 10,5 skrz v 50 30\nnový díl Šroub\nválec 10 30\nválec 16 8 v 0 0 30\nnová sestava S\nvložit "Deska" v 0 0 0\nvložit "Šroub" v 50 30 -16`, /hlava Ø16 nemá zahloubení, sedí 6 mm/],
  ["chybějící díra", "nohole", `${DESKA}${CEP}nová sestava S\nvložit "Deska" v 0 0 0\nvložit "Čep" v 50 30 -5`, /chybí díra pro Ø20 v délce 20 mm/],
  ["ozubená kola moc blízko", "gear", `nový díl "Kolo A"\nkolo čelní m 2 z 20 b 15\nnový díl "Kolo B"\nkolo čelní m 2 z 30 b 15\nnová sestava S\nvložit "Kolo A" v 0 0 0\nvložit "Kolo B" v 48 0 0`, /má být 50 mm/],
  ["malý přesah", "small", `${DESKA}nový díl Kostka\nkvádr 20 20 20\nnová sestava S\nvložit "Deska" v 0 0 0\nvložit "Kostka" v 30 20 19,95`, /malý přesah 0,05 mm/],
];

describe("ZV28-05: rada ke kolizi odstraní kolizi", async () => {
  setLang("cs");
  setHostAssets({ font: async (name) => new Uint8Array(fs.readFileSync(path.join(FONTS, name))).buffer });
  const { inProcessTransport } = await import("../kernel-inprocess");
  const kernel = makeKernelClient(inProcessTransport({ locateFile: (file) => (file.endsWith(".wasm") ? WASM : file) }));
  await kernel.init();
  const host = (): EngineHost => ({ kernel, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() });

  it.each(CHYBY)("%s", async (_n, cause, script, says) => {
    const ws = new MemoryWorkspace();
    const r = await runReport(ws, `${script}\nkolize`, host());
    const short = formatShort(r, { budget: Infinity, notes: true });
    const e = r.entries.find((x) => x.code === "clash.real");
    expect(e, short).toBeTruthy();
    const a = (e!.data as { advice?: ClashAdvice & { commands: string[][] } }).advice!;
    const line = r.entries.find((x) => x.code === "clashfix")!;
    expect(a, short).toBeTruthy();
    expect(line, short).toBeTruthy();
    expect(a.cause, `${line.detail}\n${short}`).toBe(cause);
    expect(line.detail).toMatch(says);
    expect(line.text).toMatch(new RegExp(`cause=${cause}.* verified=1.* cmd="`));
    expect(a.facesA.length + a.facesB.length).toBeGreaterThan(0);
    // každá nabídnutá rada sama o sobě kolizi odstraní
    for (const cmds of a.commands) {
      const again = new MemoryWorkspace();
      const fixed = await runReport(again, `${script}\n${cmds.join("\n")}\nkolize`, host());
      const t = formatShort(fixed, { budget: Infinity, notes: true });
      expect(t, `${cmds.join("\n")}\n${t}`).toMatch(/clash "S" total=\d+ .*real=0/);
      expect(fixed.entries.filter((x) => x.level === "error"), t).toEqual([]);
    }
  }, 240_000);
});
