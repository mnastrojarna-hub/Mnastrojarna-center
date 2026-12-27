/** Vlna 27: CSV pohybu ověřený zpětným čtením – souhrn běhu nesmí zůstat na export=unchecked. */
import { describe, expect, it } from "vitest";
import { agentState } from "../engine/agent-state";
import type { OutFile } from "../engine/protocol-types";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runScript } from "../engine/run";
import { hostOf, realKernel, texts } from "../w26drobnosti/real-run";
import { checkTableCsv, readCsv } from "./table-readback";

const enc = (s: string) => new TextEncoder().encode(s);

describe("tabulky CSV pohybu a kolizí", () => {
  it("čte uvozovky i konec řádku v buňce, pozná chybějící krok a rozbitý řádek", () => {
    expect(readCsv('a;b\r\n1;"x;""y""\nz"\r\n')).toEqual([["a", "b"], ["1", 'x;"y"\nz']]);
    expect(checkTableCsv(enc("k;v\n0;1\n1;2\n"), ["0", "1"]).ok).toBe(true);
    expect(checkTableCsv(enc("k;v\n0;1\n"), ["0", "1"]).ok).toBe(false);
    expect(checkTableCsv(enc("k;v\n0;1;5\n1;2\n"), 2).ok).toBe(false);
  });
  it("pohyb export csv a kolize export → export=ok", async () => {
    const host = hostOf(await realKernel());
    const files: OutFile[] = [];
    const write = host.files.write.bind(host.files);
    host.files.write = async (f) => {
      const e = await write(f);
      files.push(e);
      return e;
    };
    const r = await runScript(new MemoryWorkspace(), ['nový díl "Rám"', "kvádr 60 60 10", "díra 10 skrz v 30 30", 'nový díl "Kolo"', "válec 30 8", "díra 10 skrz v 0 0", 'nová sestava "Pohon"', 'vložit "Rám" ukotvit', 'vložit "Kolo" v 30 30 12', 'sestava vazba souosost "Kolo" F4 "Rám" F7', 'pohyb motor rotační "Kolo" 0..90 kroky 6', "pohyb export csv", "kolize", "kolize export"].join("\n"), host);
    const csv = files.filter((f) => f.format === "csv");
    expect(csv, texts(r).join("\n")).toHaveLength(2);
    expect(csv.every((f) => f.check?.ok)).toBe(true);
    expect(agentState({ ...r, files }, null).verdicts.export).toBe("ok");
  }, 120_000);
});
