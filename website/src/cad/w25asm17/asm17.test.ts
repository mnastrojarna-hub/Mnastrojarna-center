/**
 * Vlna 25 kolo 17 (stopa asm, průzkum „sestava“ S17-01, -02, -04 … -08): regresní testy na skutečném jádře (OCCT WASM).
 * Jen veřejná cesta enginu (`runReport` – stejná jako CLI, window.mncad a HTTP), syntetická neutrální geometrie, žádná síť.
 */
import { describe, expect, it } from "vitest";
import { engine, type Engine } from "../w25replay/fresh-session";

const T = 240_000;
let E: Engine | null = null;
const eng = async () => (E ??= await engine(true));

async function run(lines: string[], o: { ws?: ReturnType<Engine["newWorkspace"]>; inputs?: Record<string, Uint8Array> } = {}) {
  const e = await eng();
  const ws = o.ws ?? e.newWorkspace();
  const host = e.host(o.inputs ? { inputs: o.inputs } : {});
  const r = await e.runReport(ws, lines.join("\n"), host);
  const out = e.formatRun(r, { protocol: "full" });
  const j = /^J .*$/m.exec(out)?.[0] ?? "";
  return { out, j, ws, files: host.files.files };
}
const lineOf = (out: string, n: number) => out.split("\n").filter((l) => new RegExp(`^[✓⚠✗ℹ=] L${n}\\b`).test(l));

const DESKA = ['nový díl "Deska"', "kvádr 100 60 12", "díra 21 skrz v 25 30"];
const CEP = ['nový díl "Čep"', "válec 20 30"];

describe("kolo 17 – sestava (stopa asm)", () => {
  it("S17-01: díl změněný po vložení – ⚠ asm.stale-copy na řádku úpravy, u vazeb, kolizí i exportu STEP; J open ≥ 1", async () => {
    const r = await run([...DESKA, ...CEP, 'nová sestava "Nástroj"', 'vložit "Deska" v 0 0 0 ukotvit jako "D1"', 'vložit "Čep" v 25 30 40 jako "K48"', 'sestava vazba souosost "K48" Ø20 "D1" Ø21', 'záložka "Deska"', 'upravit "Díra 1" diameter=15', 'záložka "Nástroj"', "sestava vazby", "kolize", "export step"]);
    // L11 upravit, L13 vazby, L14 kolize, L15 export
    expect(lineOf(r.out, 11).join("\n"), r.out).toMatch(/⚠ L11 asm\.stale-copy "Deska": .*změna \(geometrie\)/);
    expect(lineOf(r.out, 13).join("\n"), r.out).toMatch(/⚠ L13 asm\.stale-copy "Nástroj": vazby se řeší na kopii dílu: komponenta „Deska“ je starší než díl/);
    expect(lineOf(r.out, 14).join("\n"), r.out).toMatch(/⚠ L14 asm\.stale-copy "Nástroj": kolize se počítá z kopie dílu: .*sestava obnovit "D1"/);
    expect(lineOf(r.out, 15).join("\n"), r.out).toMatch(/⚠ L15 asm\.stale-copy "Nástroj": STEP sestavy se zapisuje z kopie dílu/);
    expect(r.j).toMatch(/verified=0 open=[1-9]/);
    // po obnově kopie už nic zastaralého: kolize počítá s dírou Ø15 a čep Ø20 v ní koliduje
    const r2 = await run(["sestava obnovit \"D1\"", "kolize"], { ws: r.ws });
    expect(r2.out, r2.out).toMatch(/obnovena z dílu \(geometrie\)/);
    expect(r2.out).not.toMatch(/asm\.stale-copy/);
  }, T);

  it("S17-02: výkres sestavy se skutečnou kolizí je PRACOVNÍ (otevřený bod), ne HOTOVO", async () => {
    const part = (n: string) => ["materiál 1.0503", "výkres A4 měřítko 1:1 pohledy přední,horní", "výkres dokótovat", `výkres razítko číslo="${n}"`];
    const r = await run([...DESKA, "díra 9 skrz v 75 30", ...part("DS-01"), ...CEP, ...part("CP-01"), 'nová sestava "Nástroj"', 'vložit "Deska" v 0 0 0 ukotvit jako "D1"', 'vložit "Čep" v 25 30 -5 jako "K48"', 'vložit "Čep" v 75 30 -5 jako "K49"', 'sestava vazba souosost "K48" Ø20 "D1" Ø21', "kolize", "výkres A3 měřítko 1:2 pohledy přední,horní,iso", "výkres kusovník ano", "výkres balónky ano", "výkres export pdf"]);
    expect(r.out, r.out).toMatch(/clash\.real/);
    expect(r.out).not.toMatch(/drawing\.output-ready/);
    expect(r.out, r.out).toMatch(/⚠ L\d+ drawing\.output-working "Nástroj": stav výstupu PRACOVNÍ – otevřené body .*skutečnou kolizi/);
  }, T);

  it("S17-04: malá sestava STEP (vlastní export, < 1 MB) se otevře jako sestava – kusovník i kolize fungují", async () => {
    const a = await run([...DESKA, ...CEP, 'nová sestava "Nástroj"', 'vložit "Deska" v 0 0 0 ukotvit', 'vložit "Čep" v 25 30 -5', 'vložit "Čep" v 75 30 -5', "export step"]);
    const f = [...a.files.values()].find((x) => x.file.name.endsWith(".step"));
    expect(f, a.out).toBeTruthy();
    expect(f!.data.length).toBeLessThan(1024 * 1024);
    const b = await run(['otevřít "Nastroj.step"', "kusovník", "kolize"], { inputs: { "Nastroj.step": f!.data } });
    expect(b.out, b.out).toMatch(/otevřena jako sestava/);
    expect(b.out).toMatch(/\| Čep \|\s*\| 2 \|/);
    expect(b.out).not.toMatch(/není sestava/);
    expect(b.out).toMatch(/= L3 clash "Nástroj"/);
  }, T);

  it("S17-05: číslo komponenty jednoho výskytu = číslo dílu, kusovník má jeden řádek se 2 ks", async () => {
    const r = await run([...DESKA, "materiál 1.0503", ...CEP, "materiál 1.0503", 'nová sestava "Nástroj"', 'vložit "Deska" v 0 0 0 ukotvit jako "D1"', 'vložit "Čep" v 25 30 40 jako "K48"', 'vložit "Čep" v 75 30 40 jako "K49"', 'sestava komponenta "K48" číslo "MN-2"', "kusovník"]);
    expect(r.out, r.out).toMatch(/číslo patří dílu – i další výskyty „Čep“: K49/);
    expect(r.out).toMatch(/\| Čep \| MN-2 \| 2 \|/);
    expect(r.out).not.toMatch(/Čep \(bez čísla\)|\| Čep \|\s+\| 1 \|/);
  }, T);

  it("S17-06: vložit otevřenou sestavu = podsestava (dřív „není mezi otevřenými záložkami“)", async () => {
    const r = await run([...DESKA, ...CEP, 'nová sestava "Podsestava"', 'vložit "Deska" v 0 0 0 ukotvit', 'vložit "Čep" v 25 30 12', 'nová sestava "Hlavní"', 'vložit "Podsestava" v 0 0 0 ukotvit', 'vložit "Podsestava" v 0 100 0', "kusovník strukturovaně", 'vložit "Hlavní"']);
    expect(r.out, r.out).toMatch(/✓ L10 sestava „Podsestava“ vložena jako podsestava \(2 komponent\)/);
    expect(r.out).toMatch(/✓ L11 sestava „Podsestava“ vložena jako podsestava/);
    expect(r.out).not.toMatch(/není mezi otevřenými záložkami/);
    expect(r.out).toMatch(/\| Podsestava \|\s*\| 2 \|/);
    expect(r.out).toMatch(/✗ L13 .*nelze vložit do sestavy „Hlavní“ – obsahuje ji/);
  }, T);

  it("S17-07: prázdný díl – vložení i kusovník ⚠ asm.empty-part, ne ✓", async () => {
    const r = await run([...DESKA, 'nový díl "Prázdný"', 'nová sestava "Hlavní"', 'vložit "Deska" v 0 0 0 ukotvit', 'vložit "Prázdný" v 300 0 0', "kusovník", "kolize"]);
    expect(r.out, r.out).toMatch(/⚠ L7 asm\.empty-part "Hlavní": komponenta „Prázdný“ vložena do sestavy, ale díl „Prázdný“ nemá těleso/);
    expect(r.out).not.toMatch(/✓ L7 komponenta „Prázdný“ vložena/);
    expect(r.out).toMatch(/⚠ L8 asm\.empty-part "Hlavní": díl „Prázdný“ nemá těleso/);
    expect(r.out).toMatch(/⚠ L9 asm\.empty-part/);
    expect(r.j).toMatch(/verified=0/);
  }, T);

  it("S17-08: konflikt vazeb – jedna odchylka (50 mm, polohy dokumentu) a vazby rozlišené číslem a plochou", async () => {
    const r = await run(['nový díl "Deska"', "kvádr 100 60 12", "díra 21 skrz v 25 30", "díra 21 skrz v 75 30", ...CEP, 'nová sestava "S"', 'vložit "Deska" v 0 0 0 ukotvit jako "D1"', 'vložit "Čep" v 25 30 40 jako "K"', 'sestava vazba souosost "K" Ø20 "D1" F7', 'sestava vazba souosost "K" Ø20 "D1" F8', "sestava vazby"]);
    const conflict = r.out.split("\n").filter((l) => /mate\.conflict|v konfliktu/.test(l)).join("\n");
    expect(conflict, r.out).toMatch(/„Souosost Čep → Deska \(vazba 2, F1 → F8\)“ odchylka 50 mm/);
    expect(conflict).toMatch(/omezují ji splněné vazby: „Souosost Čep → Deska \(vazba 1, F1 → F7\)“/);
    expect(conflict).not.toMatch(/odchylka 25 mm/);
  }, T);
});
