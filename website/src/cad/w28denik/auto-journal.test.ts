/** Deník, který si vede CLI samo (KT28-20): běh bez zakázky jde doložit přehráním, nic se nedomýšlí a nic se nezpřísní. */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { jobOf, journalOf } from "../job";
import { createShareLink, openShareLink, parseShareInput } from "../share";
import type { CadDoc } from "../types";
import { engine } from "../w25replay/fresh-session";

const E = await engine(false);
const run = async (ws: MemoryWorkspace, lines: string[], auto = true) => {
  const h = E.host();
  const r = await E.runReport(ws, lines.join("\n"), h, { autoJournal: auto });
  return { r, h, text: E.formatRun(r, { protocol: "full" }), codes: r.entries.filter((e) => e.level === "error" || e.level === "warn").map((e) => `${e.line} ${e.code}`) };
};
const doc = (ws: MemoryWorkspace, name: string): CadDoc => ws.listDocs().find((x) => x.doc.name === name)!.doc;
const PART = ["kvádr 80 50 10", "díra 8 skrz v 20 20", "výkres z modelu"];

describe("deník CLI bez zakázky", () => {
  it("prázdná úvodní záložka: deník jen z provedených řádků, bez názvu a zadání; ověření = NATIVNÍ", async () => {
    const ws = new MemoryWorkspace();
    const a = await run(ws, PART);
    const d = ws.present();
    expect(jobOf(d)).toBeNull(); // není to zakázka – pravidla zakázky neplatí
    expect(d.autoJob!.title).toBeUndefined();
    expect(d.autoJob!.journal.map((e) => e.cmd)).toEqual([`nový díl "${d.name}" znovu`, ...PART]);
    expect(a.text).toMatch(new RegExp(`^J job=none .* journal=${d.autoJob!.id}$`, "m"));
    const b = await run(ws, ["zakázka stav", "zakázka ověřit"]);
    expect(b.codes).toEqual([]);
    expect(b.text).toContain("zůstávají k potvrzení");
    expect(b.text).toMatch(/verdict=native/);
  }, 120_000);

  it("stejný běh s deníkem a bez něj: tytéž hlášky, soubory i výstup bez štítku", async () => {
    const lines = ['nový díl "P"', ...PART, "export step", "předat"];
    const [x, y] = [await run(new MemoryWorkspace(), lines, false), await run(new MemoryWorkspace(), lines)];
    expect(y.r.entries.map((e) => `${e.line} ${e.level} ${e.code}`)).toEqual(x.r.entries.map((e) => `${e.line} ${e.level} ${e.code}`));
    const step = (h: typeof x.h) => h.files.files.get([...h.files.files.keys()].find((n) => n.endsWith(".step"))!)!;
    expect(E.stepOriginOf(step(y.h).data)).toBeNull();
    expect(step(y.h).data.length).toBe(step(x.h).data.length);
  }, 120_000);

  it("díly a sestava z jednoho běhu: každý má deník, vložená kopie ho nenese; opakovaný skript se neodmítne", async () => {
    const ws = new MemoryWorkspace();
    await run(ws, ['nový díl "Deska"', "kvádr 40 40 5", 'nový díl "Čep"', "válec 5 20", 'nová sestava "Celek"', 'vložit "Deska"', 'vložit "Čep" v 0 0 5']);
    for (const n of ["Deska", "Čep", "Celek"]) expect(doc(ws, n).autoJob?.journal.length, n).toBeGreaterThan(5);
    expect(JSON.stringify(doc(ws, "Celek").components)).not.toContain("autoJob");
    expect((await run(ws, ["zakázka ověřit"])).text).toMatch(/"Celek" verdict=native/);
    const before = doc(ws, "Čep").autoJob;
    const add = ['záložka "Deska"', "kvádr 5 5 5 v 0 0 5"];
    expect((await run(ws, add)).codes.join()).not.toContain("job.script-repeated");
    expect((await run(ws, add)).codes.join()).not.toContain("job.script-repeated");
    expect(doc(ws, "Čep").autoJob).toBe(before); // nezměněný dokument nový řádek nedostal
  }, 120_000);

  it("obsah, který vznikl dřív bez deníku, se nedomýšlí: žádný založený začátek, původ NEOVĚŘENO", async () => {
    const ws = new MemoryWorkspace();
    await run(ws, ['nový díl "Starý"', "kvádr 30 30 10"], false);
    expect(journalOf(ws.present())).toBeNull();
    await run(ws, ["díra 5 skrz v 10 10"]);
    expect(ws.present().autoJob!.journal.map((e) => e.cmd)).toEqual(["díra 5 skrz v 10 10"]);
    expect((await run(ws, ["zakázka ověřit"])).text).toMatch(/verdict=undetermined/);
  }, 120_000);

  it("heslo odkazu v deníku není a sdílený odkaz deník nenese; zakázka začatá uživatelem má přednost", async () => {
    const ws = new MemoryWorkspace();
    await run(ws, ["kvádr 10 10 10", 'sdílet odkazem heslo "tajné slovo"']);
    expect(JSON.stringify(ws.present().autoJob)).not.toContain("tajné");
    const l = await createShareLink(ws.present(), { days: 1, view: "model", mode: "link" });
    const o = await openShareLink(parseShareInput(l.url)!);
    expect(o.ok && o.payload.doc.autoJob).toBeFalsy();
    await run(ws, ['zakázka začít model "Z"', "díra 3 skrz v 5 5"]);
    expect(jobOf(ws.present())?.title).toBe("Z");
    expect(journalOf(ws.present())).toBe(jobOf(ws.present()));
  }, 120_000);
});
