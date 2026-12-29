/** Vlna 26 (N22-09): stejný díl ve více polohách → jeden díl a jeden výkres; zrcadlový zvlášť. Skutečné jádro. */
import { describe, expect, it } from "vitest";
import { apply3, computeBom, flattenAssembly, transformPoint } from "../assembly";
import { testKit } from "./testkit";
import { tailPose } from "./turn-doc";
import type { CadDoc, Vec3 } from "../types";

/** nesouměrný úhelník (levý a pravý se liší) s dírou; `tail` = kde v prostoru stojí */
const bracket = (name: string, ...tail: string[]) => [`nový díl "${name}"`, "kvádr 60 30 8 v 0 0 0", "kvádr 8 30 25 v 0 0 8", "díra 6 skrz v 45 10 8", "díra 4 skrz v 20 22 8", "materiál 1.0570", ...tail];
const asm = [
  ...bracket("Držák 1"),
  ...bracket("Držák 2", "otočit 90 osa X", "posunout 200 0 0"),
  ...bracket("Držák 3", "otočit 35 osa Z", "otočit 20 osa Y", "posunout 0 300 40"),
  ...bracket("Držák L", "prvek mirror plane=YZ offset=0 keepOriginal=false", "posunout 0 -200 0"),
  ...["nový díl \"Podložka\"", "kvádr 60 30 8 v 0 0 0", "díra 6 skrz v 45 10 8"],
  'nová sestava "Stroj"',
  ...["Držák 1", "Držák 2", "Držák 3", "Držák L", "Podložka"].map((n) => `vložit "${n}"`),
];

describe("stejný díl ve více polohách (N22-09)", () => {
  it("tři polohy téhož dílu = jeden díl; zrcadlový zůstane zvlášť, díly v sestavě se nepohnou, kusovník má jeden řádek", async () => {
    const run = await testKit();
    const a = await run([...asm, "sestava stejné díly"]);
    expect(a.errors.map((e) => e.text)).toEqual([]);
    expect(a.txt).toContain("stejný díl ve více polohách (kusů 3, samostatných dílů 3): Držák 1, Držák 2, Držák 3");
    expect(a.txt).toContain("„Držák L“ (1 ks) je zrcadlový obraz dílu „Držák 1“");
    expect(a.txt).toContain("sestava stejné díly sjednotit");
    const b = await run([...asm, "sestava stejné díly sjednotit", "kusovník", "kolize", "výkresy dílů"]);
   
    expect(b.errors.map((e) => e.text)).toEqual([]);
    expect(b.txt).toContain("„Držák 1“: všechny polohy (3 ks) jsou z jednoho dílu");
    const rows = computeBom(b.doc, () => ({}));
    expect(rows.map((r) => r.qty).sort()).toEqual([1, 1, 3]);
    // roh dílu v sestavě: Držák 2 = roh (60,30,0) otočený o 90° kolem X a posunutý; vzdálenosti středů děr sedí
    const l = flattenAssembly(b.doc);
    const p2 = transformPoint(l[1].placement, [60, 30, 0] as Vec3);
    expect(p2.map((x) => Math.round(x * 1e4) / 1e4 || 0)).toEqual([260, 0, 30]);
    expect(new Set(l.slice(0, 3).map((x) => x.key)).size).toBe(1);
  }, 300_000);
  it("všechny kusy šikmo → díl se otočí do místní orientace, vazba plochy zůstane na téže ploše", async () => {
    const run = await testKit();
    const skew = (n: string, ...t: string[]) => bracket(n, "otočit 25 osa X", "otočit 40 osa Z", ...t);
    const lines = [...skew("K1"), ...skew("K2", "otočit 90 osa Y", "posunout 150 0 0"), 'nová sestava "S"', 'vložit "K1"', 'vložit "K2"'];
    const before = await run(lines);
    const x = await run([...lines, "sestava stejné díly sjednotit", "sestava stejné díly", 'sestava otevřít "K1"', "stav", "výkres auto", "výkres export pdf"]);
    expect(x.txt).toContain("Rozměry: 60 × 30 × 33 mm (X 0…60, Y 0…30, Z 0…33)");
    // poloha v sestavě = dřívější poloha ∘ posuny a otočení dílu
    flattenAssembly(before.doc).forEach((l, i) => {
      const t = tailPose((l.comp.source as { doc: CadDoc }).doc)!;
      const now = flattenAssembly(x.ws.docOf(x.ws.tabs().find((q) => q.title === "S")!.id)!)[i].placement;
      for (const p of [[0, 0, 0], [60, 0, 0], [0, 30, 33]] as Vec3[]) {
        const was = transformPoint(l.placement, apply3(t.R, p).map((v, k) => v + t.p[k]) as Vec3);
        transformPoint(now, p).forEach((v, k) => expect(v).toBeCloseTo(was[k], 4));
      }
    });
   
  }, 300_000);
  it("šikmo vzniklý díl (otočení není na konci historie) dostane otočení; vazba dál drží tutéž plochu", async () => {
    const run = await testKit();
    const ball = (n: string, ...t: string[]) => bracket(n, "otočit 25 osa X", "otočit 40 osa Z", "koule 3 v 0 0 0", ...t);
    const lines = [...ball("K1"), ...ball("K2"), "posunout 0 0 100", "nový díl \"Deska\"", "kvádr 100 100 10 v 0 0 -200", 'nová sestava "S"', 'vložit "K1"', 'vložit "K2"', 'vložit "Deska"'];
    const plain = await run([...lines, 'sestava plochy "K2"']);
    const face = /F(\d+)[^\n]*rovin/.exec(plain.txt)?.[1] ?? "1";
    const mated = [...lines, 'sestava ukotvit "Deska"', `sestava vazba kontakt "K2" F${face} "Deska" F1`];
    const a = await run([...mated, "stav"]);
    expect(a.errors.map((e) => e.text)).toEqual([]);
    const b = await run([...mated, "sestava stejné díly sjednotit", "sestava vazby", "stav"]);
    expect(b.errors.map((e) => e.text)).toEqual([]);
    expect(b.txt).toContain("díl je v místní orientaci");
    const doc = b.doc.components![0].source as { doc: CadDoc };
    expect(doc.doc.features.slice(-1)[0].name).toContain("Místní orientace");
    const box = (t: string) => /obálka ([^·]+)·/.exec(t)?.[1];
    expect(box(a.txt)).toBeTruthy();
    expect(box(b.txt)).toBe(box(a.txt)); // díly v sestavě stojí beze změny
    expect(b.doc.components!.length).toBe(3);
  }, 300_000);
});
