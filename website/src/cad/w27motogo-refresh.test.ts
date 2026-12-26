/** MG27-05: podsestava vložená z otevřeného souboru – upozornění na novější verzi, obnova (i vnořená), volba převzít samo. */
import { describe, expect, it } from "vitest";
import { asmOfWs, staleIn } from "./w25asm17/stale-guard";
import { MemoryWorkspace } from "./engine/memory-workspace";
import { modelRev } from "./engine/result-key";
import { runReal, texts } from "./w26drobnosti/real-run";
import type { CadDoc } from "./types";

const enc = (d: unknown) => new TextEncoder().encode(JSON.stringify(d));
const all = (r: Awaited<ReturnType<typeof runReal>>) => texts(r).join("\n");
const SUB = 'nový díl "Nosník"\nkvádr 100 10 10\nnová sestava "Rám"\nvložit "Nosník" ukotvit\nvložit "Nosník" v 0 50 0';
const subDoc = async (extra = "") => {
  const ws = new MemoryWorkspace();
  await runReal(SUB + extra, {}, ws);
  return JSON.parse(JSON.stringify(ws.present())) as CadDoc;
};
/** hlavní sestava otevřená v čisté relaci – karty podsestav už otevřené nejsou */
async function mainOf(sub: CadDoc, extra = ""): Promise<MemoryWorkspace> {
  const w0 = new MemoryWorkspace();
  await w0.openInTab(sub, { origin: "open" });
  await runReal(`nová sestava "Patro"\nvložit "Rám" ukotvit\nnová sestava "Celek"\nvložit "Rám" ukotvit\nvložit "Patro" v 0 0 100${extra}`, {}, w0);
  const ws = new MemoryWorkspace();
  await ws.openInTab(JSON.parse(JSON.stringify(w0.present())) as CadDoc, { origin: "open" });
  return ws;
}
const leafRevs = (d: CadDoc): string[] => (d.components ?? []).flatMap((c) => (c.source.kind === "asm" ? leafRevs(c.source.doc) : c.source.kind === "part" ? [modelRev({ ...c.source.doc, kind: "part" })] : []));

describe("MG27-05 podsestavy ze souborů", () => {
  it("nová verze souboru: upozornění, obnova včetně vnořené, poloha zůstává", async () => {
    const v1 = await subDoc();
    const ws = await mainOf(v1);
    expect(staleIn(ws.present(), ws)).toEqual([]);
    const v2 = await subDoc('\nvložit "Nosník" v 0 90 0');
    await ws.openInTab(v2, { origin: "open" });
    const r = await runReal('záložka "Celek"\nkolize', {}, ws);
    expect(all(r)).toMatch(/asm\.stale-copy.*podsestava „Rám“.*sestava obnovit/);
    expect(staleIn(ws.present(), ws).map((x) => x.comp.name)).toEqual(["Rám", "Patro"]); // vnořená přes patro také
    expect(leafRevs(ws.present())).toHaveLength(4); // samo se nic nepřepsalo
    const done = await runReal("sestava obnovit vše", {}, ws);
    expect(all(done)).not.toMatch(/ error /);
    expect(leafRevs(ws.present())).toHaveLength(6);
    expect(staleIn(ws.present(), ws)).toEqual([]);
    expect(ws.present().components![1].placement.position).toEqual([0, 0, 100]);
    expect(asmOfWs(ws)("Rám")?.components).toHaveLength(3);
  }, 120_000);

  it("volba samo: výchozí jen upozorní, zapnutá převezme při přechodu na sestavu, úpravu v sestavě nepřepíše", async () => {
    const ws = await mainOf(await subDoc());
    await runReal("sestava obnovit samo ano", {}, ws);
    expect(ws.present().autoRefresh).toBe(true);
    await ws.openInTab(await subDoc('\nvložit "Nosník" v 0 90 0'), { origin: "open" });
    const r = await runReal('záložka "Celek"\nkolize', {}, ws);
    expect(all(r)).not.toMatch(/asm\.stale-copy/);
    expect(leafRevs(ws.present())).toHaveLength(6);
    await runReal("sestava obnovit samo ne", {}, ws);
    expect(ws.present().autoRefresh).toBeUndefined();
    await expect(runReal("sestava obnovit samo možná", {}, ws).then(all)).resolves.toMatch(/čekám ano nebo ne/);
    // kopie upravená v sestavě + novější soubor → jen upozornění
    const w2 = await mainOf(await subDoc(), "\nsestava obnovit samo ano");
    const d = JSON.parse(JSON.stringify(w2.present())) as CadDoc;
    (d.components![0].source as { doc: CadDoc }).doc.components!.pop();
    w2.commit(d);
    await w2.openInTab(await subDoc('\nvložit "Nosník" v 0 90 0'), { origin: "open" });
    const r2 = await runReal('záložka "Celek"\nkolize', {}, w2);
    expect(all(r2)).toMatch(/asm\.stale-copy/);
    expect((w2.present().components![0].source as { doc: CadDoc }).doc.components).toHaveLength(1);
  }, 120_000);

  it("dřívější soubor bez záznamu původu: shoda názvu není důkaz – nehlásí se, převezme ji jen výslovný příkaz", async () => {
    const ws = await mainOf(await subDoc());
    const d = JSON.parse(JSON.stringify(ws.present())) as CadDoc;
    for (const c of d.components!) delete c.origin;
    ws.commit(d);
    await ws.openInTab(await subDoc('\nvložit "Nosník" v 0 90 0'), { origin: "open" });
    expect(staleIn(d, ws).map((x) => x.comp.name)).not.toContain("Rám");
    const r = await runReal('záložka "Celek"\nsestava obnovit vše', {}, ws);
    expect(all(r)).toMatch(/podsestava „Rám“ nemá záznam.*sestava obnovit #1/);
    expect((ws.present().components![0].source as { doc: CadDoc }).doc.components).toHaveLength(2);
    await runReal("sestava obnovit #1", {}, ws);
    expect((ws.present().components![0].source as { doc: CadDoc }).doc.components).toHaveLength(3);
    expect(ws.present().components![0].origin?.part).toBe("Rám");
  }, 120_000);
});
