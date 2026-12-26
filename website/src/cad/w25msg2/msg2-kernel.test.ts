/**
 * Vlna 25 kolo 10 (stopa msg2): stav předávací zprávy × J × výstupy × otevřené body na jádře.
 *  - V9-8: ✗ dřívějšího řádku a pak `předat pdf step` → dřív „Stav: HOTOVO“ + „Výstupy: žádné“ při zapsaných souborech;
 *  - V9-10: `předat pdf step` bez výkresu → zpráva řekne, že PDF nevzniklo a proč, stav ne HOTOVO;
 *  - generátor náhodných běhů: invariant zprávy (stav × J × výstupy × otevřené body) pro každý běh.
 * Hlášení se nikam neposílají (paměťový běh bez sítě), žádná zákaznická data – jen syntetické desky.
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";
import { handoverDataOf, handoverMessage } from "../w25h/handover-message";
import { messageInvariant } from "./msg-invariant";

async function run(lines: string[]) {
  const E = await engine(true);
  const w = E.newWorkspace();
  const h = E.host();
  const r = await E.runReport(w, lines.join("\n"), h);
  const out = E.formatRun(r, { protocol: "full" });
  const d = handoverDataOf(r);
  const j = r.agent?.header?.[0] ?? "";
  const msg = d ? handoverMessage(d, r.files, { j, entries: r.entries }) : "";
  return { out, r, msg, j };
}

const DESKA = ['zakázka začít model "Deska"', 'zadání "Deska 50 × 30 × 8, díra Ø6 skrz v 10; 15. Materiál ocel."', 'nový díl "Deska"', "kvádr 50 30 8", "díra 6 skrz v 10 15"];

describe("w25 msg2 – stav zprávy vychází z J (jádro)", () => {
  it("V9-8: ✗ parse.error a pak předat pdf step → ne HOTOVO, výstupy = zapsané soubory, J cmd=fail, bez rozporu", async () => {
    const a = await run([...DESKA, "zaoblit hranu 99 poloměr 2", "výkres z modelu", "výkres dokótovat", "předat pdf step"]);
    expect(a.j).toMatch(/\bcmd=fail\b/);
    expect(a.msg, a.msg).not.toMatch(/^Stav: HOTOVO/m);
    expect(a.msg).toMatch(/^Stav: BLOKOVÁNO/m);
    // protokol předání (=) hodnotí jen dokument (přehrání deníku dá totéž); ✗ běhu nese hlavička J a zpráva z ní
    expect(a.out).toMatch(/^= L\d+ value "Deska" state=hotovo /m);
    expect(a.msg).toMatch(/^Důvod stavu: předání samo uvedlo HOTOVO, ale hlavička J to nedokládá – běh skončil chybou ✗ \(J cmd=fail\)/m);
    // výstupy = skutečně zapsané soubory, označené jako pracovní
    expect(a.r.files.map((f) => f.format)).toEqual(expect.arrayContaining(["pdf", "step"]));
    expect(a.msg).toMatch(/^Výstupy \(pracovní, nepředávat\):/m);
    expect(a.msg).not.toMatch(/Výstupy: žádné/);
    for (const f of a.r.files) expect(a.msg, a.msg).toContain(f.name);
    const v = messageInvariant(a.msg, a.j, a.r.files);
    expect(v, a.msg).toEqual([]);
  }, 600_000);

  it("V9-8b: ✗ běhu až PO předat pdf step (soubory zapsané) → zpráva BLOKOVÁNO, výstupy = zapsané soubory jako pracovní, důvod z J", async () => {
    const a = await run([...DESKA, "výkres z modelu", "výkres dokótovat", "předat pdf step", 'upravit "Neexistuje" depth=3']);
    expect(a.j).toMatch(/\bcmd=fail\b/);
    expect(a.out).toMatch(/^= L\d+ value "Deska" state=hotovo /m); // předání samo bylo zelené
    expect(a.msg, a.msg).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(a.msg).toMatch(/^Důvod stavu: předání samo uvedlo HOTOVO, ale hlavička J to nedokládá – běh skončil chybou ✗ \(J cmd=fail\)/m);
    expect(a.msg).toMatch(/^Výstupy \(pracovní, nepředávat\):/m);
    expect(a.r.files.map((f) => f.format).sort()).toEqual(expect.arrayContaining(["pdf", "step"]));
    for (const f of a.r.files) expect(a.msg, a.msg).toContain(f.name);
    expect(messageInvariant(a.msg, a.j, a.r.files), a.msg).toEqual([]);
  }, 600_000);

  it("V9-10: předat pdf step bez výkresu → PDF nevzniklo s důvodem, stav BLOKOVÁNO, STEP v pracovních výstupech", async () => {
    const a = await run([...DESKA, "předat pdf step"]);
    expect(a.msg, a.msg).toMatch(/PDF: nevytvořeno – dokument nemá výkres/);
    expect(a.msg).toMatch(/^Stav: BLOKOVÁNO/m);
    expect(a.msg).toMatch(/^Výstupy \(pracovní, nepředávat\):/m);
    expect(a.msg).toMatch(/STEP – \S*Deska\.step/);
    expect(messageInvariant(a.msg, a.j, a.r.files), a.msg).toEqual([]);
  }, 600_000);

  it("kontrola: poctivý běh s výkresem a předat pdf step zůstává HOTOVO s ověřenými výstupy", async () => {
    const a = await run([...DESKA, "výkres z modelu", "výkres dokótovat", "předat pdf step"]);
    expect(a.msg, a.msg).toMatch(/^Stav: HOTOVO$/m);
    expect(a.msg).not.toMatch(/NEOVĚŘEN|KONTROLA SELHALA|Důvod stavu/);
    expect(a.j).toMatch(/\bverified=1\b/);
    expect(messageInvariant(a.msg, a.j, a.r.files), a.msg).toEqual([]);
  }, 600_000);

  // generátor náhodných běhů (pevné semínko – opakovatelné): dobré / chybné / varovné řádky, výkres ano / ne, různé předat
  it("generátor: 24 náhodných běhů – invariant stav × J × výstupy × otevřené body", async () => {
    let seed = 20261213;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
    const middle = ["zaoblit hranu 99 poloměr 2", 'upravit "Neexistuje" depth=3', "díra 4 skrz v 40 15", "srazit hrany vše 0,5", "kvádr 10 10", "neznámý příkaz 3", "díra 5 hloubka 3 v 25 15"];
    const tails = ["předat pdf step", "předat step", "předat", "předat pdf", 'předat blokováno "chybí údaj o materiálu"'];
    const bad: string[] = [];
    for (let k = 0; k < 24; k++) {
      const L = [...DESKA];
      const n = Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) L.push(pick(middle));
      if (rnd() < 0.6) L.push("výkres z modelu", "výkres dokótovat");
      if (rnd() < 0.25) L.push("export step");
      L.push(pick(tails));
      if (rnd() < 0.2) L.push(pick(middle)); // řádek po předání (i chybný)
      const a = await run(L);
      const v = messageInvariant(a.msg, a.j, a.r.files);
      if (v.length) bad.push(`#${k} ${L.slice(5).join(" | ")}\n  ${v.join("\n  ")}\n${a.msg}`);
    }
    expect(bad, bad.join("\n\n")).toEqual([]);
  }, 1_800_000);
});
