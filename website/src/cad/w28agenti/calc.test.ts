/** Výpočty jako samostatné nástroje pluginu (AG28-10): vzory platí, chybějící údaj dostane zápis, samotný výpočet není prázdný dokument. */
import { describe, expect, it } from "vitest";
import { MemoryStore } from "../live/php";
import { checkScript } from "../w27mcp/check";
import { getJob } from "../w27mcp/link";
import { callRemoteTool, remoteToolDefs } from "../w27mcp/tools";
import { parseAgentText } from "../agent";
import { CALC, REMOTE_CALC } from "./calc";
import { calcOnly } from "./calc-ops";

const deps = () => ({ store: new MemoryStore(), site: "https://www.mnastrojarna.cz", now: () => 1_800_000_000_000, report: async () => null });
const PART = 'nový díl "Konzola"\nmateriál S355J2\nkvádr 120 40 10\npředat';
const needs = (n: (typeof REMOTE_CALC)[number], line: string) => {
  const b = CALC[n].body;
  return typeof b === "function" ? b(parseAgentText(line).ops.map((o) => o.k)) : b;
};

describe("výpočty jako nástroje", () => {
  it("každý vzor v popisu projde kontrolou zápisu a dá odkaz s tímtéž příkazem", async () => {
    for (const n of REMOTE_CALC)
      for (const line of CALC[n].examples) {
        expect(parseAgentText(line).ops.some((o) => CALC[n].ops.includes(o.k)), line).toBe(true);
        const d = deps();
        const r = await callRemoteTool(n, { commands: line, ...(needs(n, line) ? { script: PART } : {}) }, "cs", d);
        expect(r.isError, `${n}: ${line}\n${r.text}`).toBeUndefined();
        expect(r.structured).toMatchObject({ ok: true, verified: false, status: "link_ready" });
        const job = await getJob(d.store, r.structured.code as string);
        expect(job?.script.split("\n").at(-1)).toBe(line);
        expect((await checkScript(job!.script, "cs")).counts.errors, line).toBe(0);
      }
  });
  it("bez příkazu vrátí vzory, cizí příkaz a chybějící díl řekne hned", async () => {
    for (const lang of ["cs", "en", "de"] as const) {
      const r = await callRemoteTool("simulate_circuit", { lang }, lang, deps());
      expect(r.structured).toMatchObject({ ok: false, status: "needs_input" });
      expect(r.text).toContain(CALC.simulate_circuit.examples[0]);
    }
    // chyba zápisu řekne pravý důvod, ne „není příkaz“
    for (const [n, line, why] of [["calculate_belt_drive", "řemenový pohon 5 kW otáčky 1450 na 720 osa 500", /řádek 1: .*chybí profil řemene/], ["simulate_flow", "potrubí voda 20 délka 12", /řádek 1: .*průměr/]] as const) {
      const r = await callRemoteTool(n, { commands: line }, "cs", deps());
      expect(r.structured).toMatchObject({ ok: false, status: "needs_input" });
      expect(r.text).toMatch(why);
      expect(r.text).not.toContain("není příkaz");
    }
    expect((await callRemoteTool("simulate_circuit", { commands: "kvádr 10 10 10" }, "cs", deps())).text).toContain("simulate_circuit");
    expect((await callRemoteTool("analyze_strength_and_heat", { commands: CALC.analyze_strength_and_heat.examples[0] }, "cs", deps())).text).toMatch(/potřebuje díl/);
    expect((await callRemoteTool("simulate_flow", { commands: CALC.simulate_flow.examples[1] }, "cs", deps())).isError).toBe(true);
    expect((await callRemoteTool("simulate_aircraft", { commands: CALC.simulate_aircraft.examples[0], file: "a.step" }, "cs", deps())).isError).toBe(true);
  });
  it("díl z dřívějšího odkazu: výpočet se připojí za model, předání vypadne", async () => {
    const d = deps();
    const m = await callRemoteTool("create_3d_cad_model", { script: PART }, "cs", d);
    const r = await callRemoteTool("check_3d_print", { code: m.structured.url, commands: "tisk struna podložka 220x220x250 materiál petg" }, "cs", d);
    expect(r.isError, r.text).toBeUndefined();
    expect(r.structured.script).toMatch(/kvádr[\s\S]*\ntisk struna podložka/);
    expect(r.structured.script).not.toMatch(/^předat/mu);
  });
  it("popisy jsou samostatné nástroje s mezemi výpočtu, ne sliby", () => {
    const defs = remoteToolDefs() as { name: string; description: string }[];
    for (const n of REMOTE_CALC) expect(defs.find((d) => d.name === n)?.description).toMatch(/^Use this when the user asks for: /);
    expect(defs.find((d) => d.name === "simulate_aircraft")?.description).toContain("not for real flying");
    expect(JSON.stringify(defs).length).toBeLessThan(88_000);
  });
});

it("samotný výpočet není prázdný dokument, model ano", () => {
  expect(calcOnly("zakázka začít model \"Obvod\"\nobvod U1 A 0 24 V; R1 A B 100; C1 B 0 100 uF; čas 50 ms")).toBe(true);
  expect(calcOnly("let ukázka; výška 11 km; rychlost M 0.8")).toBe(true);
  expect(calcOnly("kvádr 10 10 10\nlet ukázka; výška 11 km; rychlost M 0.8")).toBe(false);
  expect(calcOnly("zakázka začít model \"A\"")).toBe(false);
  expect(calcOnly("")).toBe(false);
});
