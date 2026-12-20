/**
 * Vlna 25 kolo 19 (pravda, N19-17): `uložit` uvnitř běhu zapíše deník zakázky až po svůj řádek – model, deník a export téže
 * revize; výstup se ověří přímo z uloženého projektu (`zakázka ověřit "výstup" "projekt.mncad"`). Syntetická deska.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { runReport } from "../engine/run-protocol";
import type { CadDoc } from "../types";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

const MODEL = ['zakázka začít model "Deska19"', 'zadání "Syntetická deska 80 × 50 × 10 s dírou Ø10 skrz v 40; 25."', "kvádr 80 50 10", "díra 10 skrz v 40 25"];

describe("N19-17: uložit v běhu = stejná revize modelu, deníku a exportu", () => {
  it("export step, pak uložit: projekt nese deník všech řádků běhu až po uložit; ověření výstupu z uloženého projektu = NATIVNÍ", { timeout: 300_000 }, async () => {
    const files = memoryFileSink();
    const r1 = await runReport(new MemoryWorkspace(), [...MODEL, "export step Deska19", "uložit Projekt19"].join("\n"), { ...host(), files });
    expect(r1.entries.filter((e) => e.level === "error").map((e) => e.text)).toEqual([]);
    const proj = files.files.get("Projekt19.mncad")!;
    const step = files.files.get("Deska19.step")!;
    expect(proj && step).toBeTruthy();
    const doc = JSON.parse(new TextDecoder().decode(proj.data)) as CadDoc & { job?: { journal: { line: number | null; cmd: string }[] } };
    const cmds = (doc.job?.journal ?? []).filter((x) => x.line !== null).map((x) => x.cmd);
    expect(cmds).toEqual([...MODEL, "export step Deska19", "uložit Projekt19"]);
    // ověření výstupu přímo z uloženého projektu (nový proces = nový pracovní prostor)
    const inputs = memoryFileSource({ "Deska19.step": step.data, "Projekt19.mncad": proj.data });
    const r2 = await runReport(new MemoryWorkspace(), 'zakázka ověřit "Deska19.step" "Projekt19.mncad"', { ...host(), inputs });
    const verdict = r2.entries.map((e) => e.text).join("\n");
    expect(verdict).toMatch(/verdict=native/);
    expect(r2.entries.filter((e) => e.code === "origin.mismatch")).toEqual([]);
  });

  it("uložit uprostřed běhu: deník v souboru končí řádkem uložit (ne dřív, ne později), dokument běhu dostane deník jednou", { timeout: 300_000 }, async () => {
    const files = memoryFileSink();
    const ws = new MemoryWorkspace();
    await runReport(ws, [...MODEL, "uložit Mezi19", "díra 6 skrz v 10 10"].join("\n"), { ...host(), files });
    const doc = JSON.parse(new TextDecoder().decode(files.files.get("Mezi19.mncad")!.data)) as { job?: { journal: { line: number | null; cmd: string }[] } };
    expect((doc.job?.journal ?? []).filter((x) => x.line !== null).map((x) => x.cmd)).toEqual([...MODEL, "uložit Mezi19"]);
    const live = ws.present() as CadDoc & { job?: { journal: { line: number | null }[] } };
    const lines = (live.job?.journal ?? []).filter((x) => x.line !== null).map((x) => x.line);
    expect(lines).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
