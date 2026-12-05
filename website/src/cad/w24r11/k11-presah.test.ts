/**
 * Vlna 24, kolo 11, stopa k11 – RES9-PRESAH: výstupek vysunutý ze skici, který PŘESAHUJE desku (obdélník mimo obrys desky).
 * Dřív Chytré kóty daly délku / šířku desky jen jako pomocnou kótu v závorce „(100)“, „(60)“ (první těleso dílu bralo své
 * rozměry vždy jako odvozené z celkového rozměru a osazení – to platí jen pro výstupek, který desku prodlužuje, ne pro přesah),
 * a polohu výstupku od hrany i u výstupku zarovnaného s hranou obálky (uzavřený řetězec „poloha + šířka = celkový“, R18b ⚠).
 * Výchozí list byl ✗ (R8 jmenoval 100, 60 a polohy ploch desky) až do dokótovat. Teď je rozměr prvního tělesa pomocný jen,
 * když ho ostatní kóty listu opravdu určují, a výstupek u hrany obálky polohu nedostane (jako kvádr u hrany). Neutrální deska
 * 100 × 60 × 10, výstupek 40 × 30 × 12.
 */
import { describe, expect, it } from "vitest";
import { runLines } from "../w24r6/vd2-harness";

const T = 300_000;
type Item = { status: string; label: string; why?: string };
const notOk = (dc: { items: Item[] }) => dc.items.filter((q) => q.status !== "ok").map((q) => `${q.label} ${q.why ?? ""}`);
const part = (name: string, rect: string, views = "výkres A3 na šířku pohledy přední,horní", tail: string[] = []) => [`nový díl "${name}"`, "kvádr 100 60 10", `skica XY odsazení 10: obdélník 40 30 ${rect}`, "vysunout 12", views, ...tail, "výkres stav"];

async function full(lines: string[]) {
  const r = await runLines(lines);
  const s = (await r.sheet())!;
  return { r, s, miss: notOk(s.dc) };
}

describe("RES9-PRESAH – výstupek přesahující desku: výchozí list ✓ bez dokótovat", () => {
  it("přesah v X (výstupek X 80…120 na desce X 0…100): ✓, délka desky 100 určující, bez uzavřeného řetězce", async () => {
    const { r, s, miss } = await full(part("Deska s přesahem X", "v 100 30"));
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(s.dc.size.ok).toBe(s.dc.size.total);
    expect(s.dc.pos.ok).toBe(s.dc.pos.total);
    expect(r.txt).not.toMatch(/^[✗⚠]/m);
    expect(r.txt).not.toMatch(/uzavřený řetězec/);
    expect(r.txt).not.toMatch(/\(100\)/);
    expect(r.txt).toMatch(/\b100\b/);
  }, T);

  it("přesah v X i Y (výstupek v rohu přes obě hrany): ✓ (výchozí pohledy A3)", async () => {
    const { r, miss } = await full(part("Deska s přesahem XY", "v 100 60", "výkres A3"));
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(r.txt).not.toMatch(/^[✗⚠]/m);
    expect(r.txt).not.toMatch(/\((100|60)\)/);
  }, T);

  it("výstupek zarovnaný s hranou desky (X 60…100): bez polohy 60 navíc – žádný uzavřený řetězec (R18b)", async () => {
    const { r, miss } = await full(part("Deska s výstupkem u hrany", "v 80 15"));
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(r.txt).not.toMatch(/uzavřený řetězec/);
    expect(r.txt).not.toMatch(/^[✗⚠]/m);
  }, T);

  it("výstupek uvnitř desky dál s polohou i tloušťkou desky „(10)“ jako pomocnou (prodloužení výškou)", async () => {
    const { r, miss } = await full(part("Deska s výstupkem uvnitř", "v 40 30"));
    expect(miss, miss.join(" | ")).toEqual([]);
    expect(r.txt).toMatch(/^\s*přední:.*\(10\).*\b12\b.*\b22\b/m);
    expect(r.txt).toMatch(/^\s*horní:.*\b20\b/m);
  }, T);

  it("žádná falešná zelená: bez délky desky R8 ✗ jmenuje polohu plochy X 100; dokótovat doplní ✓", async () => {
    const base = ['nový díl "Deska s přesahem K"', "kvádr 100 60 10", "skica XY odsazení 10: obdélník 40 30 v 100 30", "vysunout 12", "výkres A3 na šířku pohledy přední,horní", "kótovat nic", "výkres kóta vodorovně pohled horní 0 0 120 0", "výkres kóta svisle pohled horní 0 0 0 60", "výkres kóta svisle pohled přední 0 0 0 22", "výkres kóta svisle pohled přední 0 0 0 10", "výkres kóta vodorovně pohled horní 80 15 120 15", "výkres kóta svisle pohled horní 120 15 120 45"];
    const { miss } = await full([...base, "výkres stav"]);
    expect(miss.some((m) => /X 100/.test(m)), miss.join(" | ")).toBe(true);
    const { r, miss: m2 } = await full([...base, "výkres dokótovat", "výkres stav"]);
    expect(m2, m2.join(" | ")).toEqual([]);
    expect(r.txt).not.toMatch(/^✗/m);
  }, T);
});
