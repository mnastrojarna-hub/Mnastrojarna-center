/**
 * Vlna 25 kolo 10 (a21g, nález cizího agenta T04 5): pomocné odsazení skici řezu (rovina X 19 v otvoru Ø40 náboje, konec
 * X 41 za obvodem R40) není „doplněno agentem“ – začátek i konec řezu leží ve vzduchu (objem tělesa se posunem nezmění).
 * Řez, který začíná v materiálu, své odsazení dál hlásí. Syntetický náboj, žádná síť.
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";

async function run(lines: string[]) {
  const E = await engine(true);
  const w = E.newWorkspace();
  const r = await E.runReport(w, lines.join("\n"), E.host());
  const out = E.formatRun(r, { protocol: "full" });
  const d = handoverDataOf(r);
  const msg = d ? handoverMessage(d, r.files, { j: r.agent?.header?.[0] ?? "" }) : "";
  return { out, msg };
}
const BRIEF =
  'zadání "Náboj rotací profilu v rovině XZ: (20,0) (120,0) (120,12) (40,50) (40,70) (20,70), osa Z. Hirth: 36 drážek, profil trojúhelník šířky 6 a hloubky 3 na čele náboje."';
const HUB = ['zakázka začít model "Náboj"', BRIEF, "skica XZ: čára 20 0 120 0 120 12 40 50 40 70 20 70 uzavřít", "rotovat 360 osa Z"];
const TAIL = ["výkres z modelu", "výkres dokótovat", "předat"];
const added = (msg: string) => /doplněno agentem[^\n]*/.exec(msg)?.[0] ?? "";

describe("a21g: pomocné odsazení skici řezu není rozměr dílu", () => {
  it("drážka ze skici YZ odsazení 19, vysunout 22 odebrat (začátek v otvoru, konec za obvodem): 19 ani 22 nejsou doplněno agentem", async () => {
    const a = await run([...HUB, "skica YZ odsazení 19: čára -3 70 3 70 0 67 uzavřít", "vysunout 22 odebrat", "pole kruhové 36 osa Z", ...TAIL]);
    expect(added(a.msg)).not.toMatch(/\b19\b/);
    expect(added(a.msg)).not.toMatch(/\b22\b/);
  }, 600_000);

  it("drážka začíná v materiálu (odsazení 25, vysunout 22 odebrat): 25 dál doplněno agentem", async () => {
    const a = await run([...HUB, "skica YZ odsazení 25: čára -3 70 3 70 0 67 uzavřít", "vysunout 22 odebrat", "pole kruhové 36 osa Z", ...TAIL]);
    expect(added(a.msg)).toMatch(/\b25\b/);
  }, 600_000);
});
