/** Odkaz asistenta v prohlížeči (vlna 27): zákazy platí i tady a skript nevidí práci člověka. */
import { describe, expect, it } from "vitest";
import type { KernelApi } from "@/cad/engine/kernel";
import { parseShareHash } from "@/cad/share";
import { parseScriptLink } from "@/cad/w27mcp/link";
import { blockedLines, resultOf, runLinkedScript } from "./script-run";

const kernel = new Proxy({}, { get: (_t, k) => () => Promise.reject(new Error(`jádro ${String(k)}`)) }) as unknown as KernelApi;
const job = (script: string) => ({ v: 1 as const, script, title: "", lang: "cs" as const, at: 0 });

describe("skript z odkazu asistenta", () => {
  it("nastavení, hlášení, soubory a cloud se odmítnou ještě před během", async () => {
    const bad = blockedLines('kvádr 10 10 10\nnastavení jednotky mm\nnahlásit vyp\notevřít "cizi.mncad"');
    expect(bad.length).toBeGreaterThanOrEqual(3);
    const r = await runLinkedScript(job("nahlásit vyp"), { kernel, cancelKernel: () => undefined });
    expect(r).toMatchObject({ ok: false, docs: [], files: [], report: null });
  });
  it("2D výkres spočítá ve vlastním prostoru, bez jádra, a vrátí ho jako dokument", async () => {
    const r = await runLinkedScript(job('2d nový "Zkouška"\n2d čára 0,0 100,0\n2d kružnice 50,50 20'), { kernel, cancelKernel: () => undefined });
    expect(r.text).toContain("J ");
    expect(r.ok).toBe(true);
    expect(r.docs).toHaveLength(1);
    const res = resultOf(r, 5);
    expect(res).toMatchObject({ v: 1, state: "done", at: 5, ok: true });
    expect(JSON.stringify(res)).not.toContain('"entities"');
  });
  it("chyba jádra není nikdy v pořádku", async () => {
    const r = await runLinkedScript(job("kvádr 10 10 10"), { kernel, cancelKernel: () => undefined });
    expect(r.ok).toBe(false);
    expect(resultOf(r, 1).ok).toBe(false);
  });
  it("odkaz se neplete se sdíleným dokumentem", () => {
    const h = `#m=${"A".repeat(22)}`;
    expect(parseScriptLink(h)).toEqual({ code: "A".repeat(22) });
    expect(parseShareHash(h)).toBeNull();
  });
});
