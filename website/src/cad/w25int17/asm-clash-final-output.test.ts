/**
 * Integrace kola 17 (souhra asm × výstupy konce běhu): S17-02 opravila stav výstupu jen u příkazu `výkres export`.
 * Soubory konce běhu (`--full` / `--formats`: PDF všech listů dokumentu sestavy) přepsaly týž soubor razítkem bez
 * PRACOVNÍ a ℹ „HOTOVO pro výrobu – audit bez ✗ a bez otevřených bodů“, i když sestava měla skutečnou kolizi.
 * Teď otevřené body sestavy (kolize, zastaralá kopie) platí i pro tyto výstupy. Syntetická geometrie, žádná síť.
 */
import { describe, expect, it } from "vitest";
import { writeDocFormat, type OutNote } from "../engine/files";
import { engine, type Engine } from "../w25replay/fresh-session";

const T = 240_000;
let E: Engine | null = null;
const eng = async () => (E ??= await engine(true));

const part = (n: string) => ["materiál 1.0503", "výkres A4 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", `výkres razítko číslo="${n}"`];
const ASM = (clash: boolean) => [
  'nový díl "Deska"', "kvádr 100 60 12", "díra 21 skrz v 25 30", ...(clash ? [] : ["díra 21 skrz v 75 30"]), ...part("DS-01"),
  'nový díl "Čep"', "válec 20 30", ...part("CP-01"),
  'nová sestava "Nástroj"', 'vložit "Deska" v 0 0 0 ukotvit jako "D1"', 'vložit "Čep" v 25 30 -5 jako "K48"', 'vložit "Čep" v 75 30 -5 jako "K49"',
  'sestava vazba souosost "K48" Ø20 "D1" Ø21', "kolize", "výkres A3 měřítko 1:2 pohledy přední,horní,iso", "výkres kusovník ano", "výkres balónky ano", "výkres export pdf",
];

async function finalPdf(clash: boolean) {
  const e = await eng();
  const ws = e.newWorkspace();
  const host = e.host();
  const r = await e.runReport(ws, ASM(clash).join("\n"), host);
  const out = e.formatRun(r, { protocol: "full" });
  const notes: OutNote[] = [];
  const files = await writeDocFormat(host, ws, ws.present(), "pdf", (n) => notes.push(n));
  const txt = notes.map((n) => `${n.code} ${JSON.stringify(n.args ?? n.text ?? "")}`).join("\n");
  return { out, txt, files };
}

describe("integrace kola 17 – výkres sestavy s kolizí i v souborech konce běhu", () => {
  it("skutečná kolize: PDF konce běhu je PRACOVNÍ s bodem kolize, ne HOTOVO", async () => {
    const { out, txt, files } = await finalPdf(true);
    expect(out, out).toMatch(/clash\.real/);
    expect(out).toMatch(/drawing\.output-working "Nástroj": .*skutečnou kolizi/);
    expect(files.length, txt).toBeGreaterThan(0);
    expect(txt, txt).toMatch(/drawing\.output-working .*skutečnou kolizi/);
    expect(txt).not.toMatch(/drawing\.output-ready/);
    // bod kolize jen jednou (z dokumentu i z příkazu se nezdvojí)
    expect((txt.match(/skutečnou kolizi/g) ?? []).length).toBe(1);
  }, T);

  it("kontrola: bez kolize (obě díry Ø21) PDF konce běhu nemá bod kolize", async () => {
    const { out, txt } = await finalPdf(false);
    expect(out, out).not.toMatch(/clash\.real/);
    expect(txt, txt).not.toMatch(/skutečnou kolizi/);
  }, T);
});
