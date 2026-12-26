/**
 * Vlna 25, kolo 2, stopa fix – 1: návrat přísných e2e W7 a W12 (R8 kontrola kót).
 * - Velké sražení prvkem Sražení (10×45° na desce 100 × 60 × 20) je sražení, ne „úhel / poloha šikmé plochy“: popis
 *   „4× 10×45°“ z kótovat určuje odvěsnu i úhel – list W7 (přední, horní) je hotový bez ✗.
 * - Degenerovaná rovina nulové plochy (vrchol kužele Ø→0 u kuželové kapsy na skloněné ose) se nekótuje.
 * Neutrální geometrie, žádná data zákazníka.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import type { EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { cornerOfDraft } from "../dim-complete";
import { realHost } from "../w22/real-host";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);

type V = [number, number, number];
const run = async (text: string) => finalizeReport(await runReport(new MemoryWorkspace(), text, host()), { full: true });

describe("R8: sražení prvkem a degenerovaná rovina", () => {
  it("W7: deska se sraženými svislými hranami 10×45° – list přední/horní bez ✗, kóty úplné", { timeout: 300_000 }, async () => {
    const r = await run("nový díl Deska S\nkvádr 100 60 20\ndíra 12 skrz v 30 30\ndíra 8 skrz v 70 15\ndíra 8 skrz v 70 45\nsrazit 10 hrany svislé\nvýkres A3 na šířku pohledy přední,horní\nvýkres stav");
    const full = r.full ?? "";
    expect(r.protocol.split("\n")[0]).toMatch(/^MNCAD\/1 OK .*err=0/);
    expect(full).toMatch(/4× 10×45°/);
    expect(full).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! –)/);
    expect(full).not.toMatch(/šikmé plochy/);
  });

  it("sražení 2×45° bez prvku zůstává úzkým sražením; šikmá plocha 10 mm BEZ prvku Sražení je dál šikmá plocha", { timeout: 300_000 }, async () => {
    // klín z obrysu skici (ne prvek Sražení): 10×10 zkosení rohu – musí dál chtít úhel/polohu (nebo jiný ✗), ne popis sražení
    const r = await run("nový díl Klin S\nskica XY: lomená 0 0 100 0 100 50 90 60 0 60 0 0\nvysunout 20\nvýkres A3 na šířku pohledy přední,horní\nkótovat nic\nvýkres stav");
    expect(r.full ?? "").toMatch(/šikmé plochy/);
  });

  it("W12: kuželová kapsa na skloněné ose – rovina 0 mm² ve vrcholu se nekótuje; list s řezem XZ hotový", { timeout: 300_000 }, async () => {
    const r = await run([
      "nový díl Stridnice S", "kvádr 120 80 20 název Deska",
      "skica XY odsazení 20: obdélník 40 20 v 45 40 zaoblení-rohů 5; kružnice 16 v 90 40",
      "vysunout skrz odebrat obráceně úkos 2 ven břit 3 název Otvor",
      "díra závit M8 hloubka 16 hloubka-závitu 12 v 10 10 20 v 110 10 20",
      "díra 10 hloubka 12 dno ploché v 60 70",
      "kužel 12 0 15 v 100 12 27 osa 0 0,5 -0,866 odebrat název Kapsa",
      "výkres A2 na šířku pohledy horní,přední,pravý řez XZ odsazení -40", "kótovat", "výkres doplnit kóty", "výkres stav",
    ].join("\n"));
    const full = r.full ?? "";
    expect(full).not.toMatch(/úhel šikmé plochy/);
    expect(full).toMatch(/Kontrola kót: velikosti (\d+)\/\1 · polohy (\d+)\/\2(?! –)/);
    expect(r.protocol.split("\n")[0]).toMatch(/^MNCAD\/1 OK /);
  });

  it("vlna 26: zaoblený roh úkosu má sklon z kóty úkosu – bez ní (jen kótovat) úhel kužele dál chybí", { timeout: 300_000 }, async () => {
    const pocket = ["nový díl Roh S", "kvádr 120 80 20", "skica XY odsazení 20: obdélník 40 20 v 45 40 zaoblení-rohů 5", "vysunout skrz odebrat obráceně úkos 2 ven"];
    const sheet = ["výkres A2 na šířku pohledy horní,přední řez XZ odsazení -40", "kótovat nic"];
    const bare = (await run([...pocket, ...sheet, "výkres stav"].join("\n"))).full ?? "";
    expect(bare).toMatch(/chybí:.*úhel úkosu 2°/);
    expect(bare).toMatch(/chybí:.*úhel kužele F\d+ – vrcholový 4°/);
  });

  it("roh úkosu: jen kužel tečný ke dvěma stěnám s týmž sklonem; posunutý, jinak skloněný nebo u jedné stěny si kótu úhlu žádá dál", () => {
    const a = (2 * Math.PI) / 180;
    // kapsa otevřená nahoru: stěny procházejí v z = 0 přímkami x = 0 a y = 0; roh R5 (z = 0) s osou v [5, 5], poloměr roste s výškou
    const wx = { p: [0, 30, 0] as V, n: [Math.cos(a), 0, Math.sin(a)] as V };
    const wy = { p: [30, 0, 0] as V, n: [0, Math.cos(a), Math.sin(a)] as V };
    const draft = { value: 2, ang: { kind: "plane" as const, ...wx, alts: [wy] } };
    const cone = (x: number, y: number, k: number) => ({ kind: "cone" as const, p: [x, y, 0] as V, dir: [0, 0, 1] as V, t0: 0, t1: 20, r0: 5, r1: 5 + 20 * Math.tan(k) });
    expect(cornerOfDraft(cone(5, 5, a), draft)).toBe(true);
    expect(cornerOfDraft(cone(40, 40, a), draft)).toBe(false);
    expect(cornerOfDraft(cone(5, 40, a), draft)).toBe(false);
    expect(cornerOfDraft(cone(5, 5, 1.5 * a), draft)).toBe(false);
    expect(cornerOfDraft(cone(5, 5, a), { value: 2, ang: { kind: "plane", ...wx } })).toBe(false);
  });
});
