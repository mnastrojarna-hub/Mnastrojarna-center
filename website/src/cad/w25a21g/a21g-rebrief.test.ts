/**
 * Vlna 25 kolo 10 (A21, stopa a21g – V9-7): druhé a další `zadání` v téže zakázce (v témže běhu i v novém procesu) se
 * nestane tiše novým zadáním – ⚠ kit.brief-changed s přepsanými hodnotami, oddíl „Změny zadání“ v předávací zprávě,
 * `brief=changed:N` v hlavičce J, hlášení ve frontě (⚠ = kandidát automatického hlášení). T05 v jednom i ve dvou
 * zadáních zůstává HOTOVO se změnou ve zprávě. Syntetické díly, žádná síť (hlášení se v testu nikam neposílají).
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";
import { T05 } from "./a21g-cases";

async function run(lines: string[], ws?: Uint8Array) {
  const E = await engine(true);
  const w = ws ? E.loadWorkspace(ws) : E.newWorkspace();
  const r = await E.runReport(w, lines.join("\n"), E.host());
  const out = E.formatRun(r, { protocol: "full" });
  const d = handoverDataOf(r);
  const j = r.agent?.header?.[0] ?? "";
  const msg = d ? handoverMessage(d, r.files, { j }) : "";
  const { candidatesFromRun } = await import("../auto-report");
  const cand = candidatesFromRun(r, { script: lines.join("\n"), version: "test", source: "cli" } as never).map((c) => c.report.code);
  return { out, r, msg, j, cand, bytes: w.save() };
}
const START = ['zakázka začít model "Deska"'];
const A = 'zadání "Deska 50 × 30 × 8, díra Ø6 skrz v 10; 15. Materiál ocel."';
const B = 'zadání "Deska 50 × 30 × 12, díra Ø6 skrz v 10; 15. Materiál ocel."';
const MODEL = (t: number) => [`kvádr 50 30 ${t}`, "díra 6 skrz v 10 15"];
const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const state = (msg: string) => /^Stav: (.+)$/m.exec(msg)?.[1];

describe("A21 kolo 10 (a21g, V9-7): změna zadání v zakázce", () => {
  // kolo 11 (a21h, záměrná změna): přepis zadání pozdějším zadáním = K POTVRZENÍ s otevřeným bodem „změnu zadání potvrdí zákazník“
  it("témže běh: zadání 8 → zadání 12, model 12 – ⚠ kit.brief-changed „tloušťka 8 → 12“, K POTVRZENÍ (změnu zadání potvrdí zákazník), zpráva Změny zadání, J brief=changed:1, hlášení", async () => {
    const a = await run([...START, A, ...MODEL(12), B, ...TAIL]);
    expect(a.out).toMatch(/⚠ L\d+ kit\.brief-changed[^\n]*tloušťka 8 → 12/);
    expect(state(a.msg), a.msg).toBe("K POTVRZENÍ");
    expect(a.msg).toMatch(/zadání č\. 2 přepsalo dřívější zadání \(tloušťka 8 → 12\) – změnu zadání potvrdí zákazník/);
    expect(a.j).toMatch(/verified=0 open=1 /);
    expect(a.msg).toMatch(/^Změny zadání \(1\):\n {2}1\) zadání č\. 2 přepsalo: tloušťka 8 → 12$/m);
    expect(a.j).toMatch(/ brief=changed:1$/);
    expect(a.cand).toContain("kit.brief-changed");
    // změna zadání je v oddílu Změny zadání, ne otevřený bod (J open = body zprávy)
    expect(a.msg).not.toMatch(/^ {2}\d+\) ⚠[^\n]*kit\.brief-changed/m);
  }, 600_000);

  it("témže běh: model zůstal 8 a zadání přepsáno na 12 → NESHODA (BLOKOVÁNO), ne tichá shoda se starým zadáním", async () => {
    const a = await run([...START, A, ...MODEL(8), B, ...TAIL]);
    expect(state(a.msg), a.out).toMatch(/^BLOKOVÁNO/);
    expect(a.out).toMatch(/kit\.brief-changed/);
  }, 600_000);

  it("nový proces: zadání 12 v druhém běhu téže zakázky – ⚠ kit.brief-changed, zpráva i J změnu uvádí", async () => {
    const a = await run([...START, A, ...MODEL(12)]);
    expect(a.out).not.toMatch(/kit\.brief-changed/);
    const b = await run([B, ...TAIL], a.bytes);
    expect(b.out).toMatch(/⚠ L1 kit\.brief-changed[^\n]*tloušťka 8 → 12/);
    expect(b.msg).toMatch(/zadání č\. 2 přepsalo: tloušťka 8 → 12/);
    expect(b.j).toMatch(/ brief=changed:1$/);
    expect(b.cand).toContain("kit.brief-changed");
  }, 600_000);

  it("totéž zadání znovu (opakovaný běh) změnou není", async () => {
    const a = await run([...START, A, ...MODEL(8), A, ...TAIL]);
    expect(a.out).not.toMatch(/kit\.brief-changed/);
    expect(a.msg).not.toMatch(/Změny zadání/);
    expect(a.j).not.toMatch(/brief=/);
  }, 600_000);

  it("T05 v jednom zadání: HOTOVO, změna Ø40 → Ø42 ve zprávě (pokyn v zadání), bez ⚠", async () => {
    const a = await run([...START, ...T05]);
    expect(state(a.msg), a.out).toBe("HOTOVO");
    expect(a.msg).toMatch(/^Změny zadání \(1\):\n {2}1\) pokyn v zadání: díra Ø40 → Ø42$/m);
    expect(a.out).not.toMatch(/kit\.brief-changed/);
    expect(a.j).toMatch(/verified=1/);
  }, 600_000);

  // kolo 11 (a21h, záměrná změna): pokyn ve DRUHÉM zadání = přepis zadání → K POTVRZENÍ; v jednom zadání HOTOVO (test výše)
  it("T05 ve dvou zadáních (T01 + pokyn Ø42 H7): K POTVRZENÍ (změnu zadání potvrdí zákazník), změna ve zprávě, ⚠ kit.brief-changed, J verified=0", async () => {
    const first = 'zadání "Výchozí stav: příruba podle T01 – talíř Ø120 × 12, náboj Ø60, celková výška 32, středový otvor Ø40 skrz, 4× Ø10 skrz na roztečné kružnici Ø90, ocel 11 523, ISO 2768-mK, výkres A3."';
    const second = 'zadání "Pokyn zákazníka: Středový otvor zvětšit z Ø40 na Ø42 H7, ostatní beze změny. Materiál ocel."';
    const body = T05.slice(1);
    const a = await run([...START, first, ...body.slice(0, body.indexOf('upravit "Díra 1" diameter=42')), second, ...body.slice(body.indexOf('upravit "Díra 1" diameter=42'))]);
    expect(state(a.msg), a.out).toBe("K POTVRZENÍ");
    expect(a.out).toMatch(/⚠ L\d+ kit\.brief-changed[^\n]*Ø40 → Ø42/);
    expect(a.msg).toMatch(/zadání č\. 2 přepsalo: [^\n]*Ø40 → Ø42/);
    expect(a.msg).toMatch(/změnu zadání potvrdí zákazník/);
    expect(a.j).toMatch(/verified=0/);
    expect(a.j).toMatch(/ brief=changed:1$/);
  }, 600_000);
});
