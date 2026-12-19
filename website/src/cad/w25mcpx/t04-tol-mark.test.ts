/**
 * Vlna 25, kolo 12 (mcpx) – T04 cizího agenta kola 11 na SYNTETICKÉ geometrii (deska s jednou dírou Ø6, nic zákaznického):
 *  (a) `výkres tolerance … H7` na kótě průměru se značkou R23 „(poloha?)“ značku zachová → R9c zůstane ℹ a přísný režim
 *      nezastaví; dřív tolerance značku zahodila (drawing-agent.ts `case "tol"` skládal příponu jen z head + tail)
 *  (b) rada ⚠ drawing.overlap nabízí u kóty jen `odsazení=…` (`posun` kóta ani popis díry nepřijme)
 */
import { describe, expect, it } from "vitest";
import { engine } from "../w25replay/fresh-session";
import { r23KeepSuffix } from "./tol-keep-mark";
import { textOverlapTip } from "./overlap-tip";
import { overlapAdvice } from "../drawing-overlaps";

type E = Awaited<ReturnType<typeof engine>>;
const run = async (E: E, ws: ReturnType<E["newWorkspace"]>, h: ReturnType<E["host"]>, lines: string[]) => E.formatRun(await E.runReport(ws, lines.join("\n"), h), { protocol: "full" });
/** id značky podle textu z řádku „Id (výkres upravit / smazat …)“ posledního výpisu */
function idOf(out: string, re: RegExp, not?: string): string {
  const row = out.split("\n").filter((l) => /Id \(výkres upravit/.test(l)).pop() ?? "";
  const items = row.replace(/^.*?: /, "").split(" · ").map((x) => /^(a\d+) (.*)$/.exec(x.trim()));
  const id = items.find((m) => m && m[1] !== not && re.test(m[2]))?.[1];
  if (!id) throw new Error(`id ${re} nenalezeno v: ${row}`);
  return id;
}

describe("r23KeepSuffix – značky R23 v uživatelské části přípony", () => {
  it("zachová „(poloha?)“ i „?“, jiný text přípony zahodí", () => {
    expect(r23KeepSuffix(" (poloha?)")).toBe(" (poloha?)");
    expect(r23KeepSuffix("?")).toBe("?");
    expect(r23KeepSuffix("? (poloha?)")).toBe("? (poloha?)");
    expect(r23KeepSuffix(" (position?)")).toBe(" (position?)");
    expect(r23KeepSuffix(" (⌖?)")).toBe(" (⌖?)");
    expect(r23KeepSuffix("")).toBe("");
    expect(r23KeepSuffix(" H8")).toBe("");
  });
});

describe("T04 (a) tolerance na kótě se značkou (poloha?) – jádro, syntetická deska", () => {
  it("výkres tolerance aN H7 zachová (poloha?) → R9c ℹ, přísný běh nezastaví", async () => {
    const E = await engine(true);
    const ws = E.newWorkspace();
    const h = E.host();
    // dvě díry Ø6 (spojovací funkce → R9c), popis díry nahrazen kótou průměru (jako `2× Ø6` z dokótovat u cizího agenta)
    const s1 = await run(E, ws, h, ['zakázka začít model "Deska"', 'nový díl "Deska"', "kvádr 60 40 10", "díra 6 skrz v 15 20 v 45 20", "výkres z modelu A4", "výkres stav"]);
    const callout = idOf(s1, /^2× Ø6 skrz/);
    const s2 = await run(E, ws, h, [`výkres smazat ${callout}`, "výkres kóta průměr pohled horní střed 15 20", "výkres stav"]);
    const dia = idOf(s2, /^Ø6 \(horní\)/);
    const s3 = await run(E, ws, h, ["výkres kóta průměr pohled horní střed 45 20", "výkres stav"]);
    const dia2 = idOf(s3, /^Ø6 \(horní\)/, dia);
    const out = await run(E, ws, h, [`kóta ${dia} doplní zákazník poloha`, `kóta ${dia2} doplní zákazník poloha`, "přísně", `výkres tolerance ${dia} H7`, `výkres tolerance ${dia2} H7`, "výkres stav"]);
    // pořadí jako u značky zapsané po toleranci (cizí agent: „2× Ø6 (poloha?) H7“)
    expect(out, out).toMatch(new RegExp(`${dia} Ø6[^·]*\\(poloha\\?\\)[^·]*H7`));
    expect(out.split("\n")[0], out).not.toMatch(/\bSTOP\b/);
    const r9c = out.split("\n").filter((l) => /drawing\.dim-untoleranced-functional/.test(l));
    expect(r9c.length, out).toBeGreaterThan(0);
    for (const l of r9c) expect(l, out).toMatch(/^ℹ /);
  }, 600_000);
});

describe("T04 (b) rada k překryvu textu nabízí jen přijatelné úpravy", () => {
  it("kóta → odsazení, poznámka → posun; popis díry se neposouvá", () => {
    const t = textOverlapTip();
    expect(t).toMatch(/kótu odsuňte \(výkres upravit <id> odsazení=…\)/);
    expect(/kótu odsuňte \(([^)]*)\)/.exec(t)?.[1]).not.toMatch(/posun/);
    const adv = overlapAdvice({ total: 1, byKind: { "text-geometry": 1 }, hits: [{ kind: "text-geometry", at: [0, 0, 1, 1], what: "„Ø6“" }], crossings: 0 } as unknown as Parameters<typeof overlapAdvice>[0]);
    expect(adv).toBe(t);
    expect(adv).not.toMatch(/posuňte kótu/);
  });

  it("jádro: navržená úprava kóty projde (odsazení ✓), posun kóty ✗ – rada ho u kóty nenabízí", async () => {
    const E = await engine(true);
    const ws = E.newWorkspace();
    const h = E.host();
    const s1 = await run(E, ws, h, ['nový díl "Deska"', "kvádr 60 40 10", "díra 6 skrz v 15 20", "výkres z modelu A4", "výkres stav"]);
    const callout = idOf(s1, /^Ø6 skrz/);
    const s2 = await run(E, ws, h, [`výkres smazat ${callout}`, "výkres kóta průměr pohled horní střed 15 20", "výkres stav"]);
    const dia = idOf(s2, /^Ø6 \(horní\)/);
    const ok = await run(E, ws, h, [`výkres upravit ${dia} odsazení=12`]);
    expect(ok, ok).not.toMatch(/op\.failed/);
    const bad = await run(E, ws, h, [`výkres upravit ${dia} posun="3 3"`]);
    expect(bad, bad).toMatch(/posun nelze u kóty upravit/);
  }, 600_000);
});
