/** Dva díly stejného jména v jedné podsestavě: vazba, skrytí a výpis ploch míří na ten kus, na který ukazuje odkaz z výběru. */
import { beforeAll, describe, expect, it } from "vitest";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { formatFull } from "../engine/protocol";
import { runScript } from "../engine/run";
import { flattenLeaves } from "../asm-flatten";
import { setLang } from "../i18n";
import { leafRef } from "../leaf-ref";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const SETUP = ['nový díl "Kostka"', "kvádr 10 10 10", 'nová sestava "Rám"', 'vložit "Kostka"', 'vložit "Kostka" v 50 0 0', 'nový díl "Deska"', "kvádr 200 200 5", 'nová sestava "Celek"', 'vložit "Deska" ukotvit', 'vložit "Rám" v 0 0 40'].join("\n");
async function session() {
  const ws = new MemoryWorkspace();
  const h = host();
  const run = async (t: string) => formatFull(await runScript(ws, t, h));
  const r = await run(SETUP);
  expect(r).not.toMatch(/✗/);
  return { run, doc: () => ws.present() };
}

describe("dva stejné díly v podsestavě", () => {
  it("výpis ploch, vazba podle odkazu z výběru a skrytí", async () => {
    const { run, doc } = await session();
    const leaves = () => flattenLeaves(doc());
    const refs = leaves().map((l) => leafRef(doc(), leaves(), l));
    expect(refs).toEqual(["Deska", "#2/Kostka#1", "#2/Kostka#2"]);
    expect(await run('sestava plochy "Rám"')).toMatch(/F\d+@Kostka#1[\s\S]*F\d+@Kostka#2/);
    // starší zápis bez pořadí: víceznačná plocha je chyba, která vyjmenuje oba kusy
    expect(await run('sestava vazba kontakt "Rám" F1@Kostka "Deska" +Z')).toMatch(/✗.*F1@Kostka#1.*F1@Kostka#2/);
    // obě cesty zápisu – odkaz z výběru i @Díl#2 – na tentýž kus
    for (const [t, i] of [['"#2/Kostka#2" -Z', 2], ['"#2" -Z@"Kostka#1"', 1]] as const) {
      const r = await run(`sestava vazba kontakt ${t} "Deska" +Z`);
      expect(r).not.toMatch(/✗/);
      expect(doc().mates!.at(-1)!.a.leaf).toBe(leaves()[i].id);
    }
    expect(await run('sestava skrýt "#2/Kostka#2"')).toMatch(/„#2\/Kostka#2“: skrytá/);
    expect(leaves().map((l) => l.hidden)).toEqual([false, false, true]);
    await run('sestava zobrazit "#2/Kostka#2"');
    expect(leaves().some((l) => l.hidden)).toBe(false);
  }, 120_000);
});
