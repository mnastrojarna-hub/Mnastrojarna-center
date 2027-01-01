/** LT28-01 – každý výpočet vydá jednotný protokol; nic bez nezávislé reference se nevydává za ověřené. */
import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { registeredOps } from "../engine/ops/registry";
import { setLang } from "../i18n";
import { runReal } from "../w26drobnosti/real-run";
import { CALC_KINDS, proofLines, proofsOf, readKv, type CalcKind, type Proof } from "./proof";
import { OPS, SAMPLES } from "./samples";
import { SPECS, type CalcId } from "./specs";

const IDS = Object.keys(SPECS) as CalcId[];
const NEEDS = ["calc", "state", "value", "covers", "range", "assume", "ref"];
afterAll(() => setLang("cs"));

describe("zařazení příkazů", () => {
  it("každý příkaz programu je zařazený a každý výpočet má ukázku i popis", () => {
    expect(registeredOps().filter((k) => !(k in OPS))).toEqual([]);
    expect(Object.keys(OPS).filter((k) => OPS[k as keyof typeof OPS] === "calc").sort()).toEqual([...CALC_KINDS].sort());
    expect(IDS.filter((id) => !Object.values(SAMPLES).some((m) => id in m))).toEqual([]);
  });
  it("obsluha příkazu, která vydává posouzený výsledek, není zařazená mimo výpočty", () => {
    // výpočty poznají se podle závěru `verdictOf`/`judge`; příkaz s takovým závěrem bez protokolu je zapomenutý výpočet
    const dir = path.resolve(__dirname, "../engine/ops");
    const lost = fs.readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts")).filter((f) => {
      const s = fs.readFileSync(path.join(dir, f), "utf8");
      return /w28potrubi\/text|\bjudge\(|\b\w+Judge\(|\bverdictOf\(/.test(s) && !/sayProof\(|\btell\(/.test(s);
    });
    expect(lost).toEqual([]);
  });
});

describe("stav podle důkazů", () => {
  it("každá reference ukazuje na skutečný test; bez reference není odchylka ani ověřený rozsah", () => {
    for (const id of IDS) {
      const s = SPECS[id]();
      for (const r of s.refs) {
        const text = fs.readFileSync(path.resolve(__dirname, "..", r.test), "utf8");
        expect(text.split("\n").some((l) => /\bit(\.each\(.*\))?\(/.test(l) && l.includes(`"${r.it}`)), `${id}: ${r.test} „${r.it}“`).toBe(true);
      }
      expect(s.dev !== undefined, id).toBe(s.refs.length > 0);
      expect(s.range[0] === "none", id).toBe(!s.refs.length);
      expect(new Set(s.assume.map((a) => a[0])).size).toBe(s.assume.length);
    }
  });
  const one = (k: CalcKind, line: string, i = 0): Proof & { m: Map<string, string> } => ({ ...proofsOf(k, line)[i], m: readKv(proofsOf(k, line)[i].kv) });
  it("ověřeno, mimo ověřený rozsah a neověřeno", () => {
    const pipe = "q=50l/min re=42299 regime=turbulent dp.loss=0.19679bar checks=loss:bad";
    expect(one("flow", pipe).state).toBe("verified");
    expect(Object.fromEntries(one("flow", pipe).m)).toMatchObject({ calc: "flow.pipe", of: "dp.loss", value: "0.19679", unit: "bar", err: "10%", dev: "0.6%" });
    expect(one("flow", pipe.replace("turbulent", "turbulent,transition")).m.get("why")).toBe("regime");
    expect(one("flow", `${pipe},gas:bad`).state).toBe("outside");
    expect(one("hydro", "piston=63mm out.time=1.88s out.time.min=1.79s out.time.max=1.99s reliable=yes doubts=0").m.get("err")).toBe("1.79..1.99s");
    expect(one("hydro", "piston=63mm out.time=1.88s reliable=no doubts=1")).toMatchObject({ state: "outside" });
    expect(one("hydro", "steps=4 p=400bar cycle=3s").state).toBe("outside");
    for (const bad of ["trend=10%", "trend=-12%", "trend=2% mesh.error=15%", "trend=2% vm.chip=yes"]) expect(one("strength", `vm.max=19.87MPa ${bad}`).state, bad).toBe("outside");
    expect(one("strength", "vm.max=19.87MPa trend=-9.9% mesh.error=3%").state).toBe("verified");
    expect(Object.fromEntries(one("strength", "modes=836.9,1631.4").m)).toMatchObject({ calc: "strength.modes", value: "836.9,1631.4" });
    expect(one("system", "y1.end=3mm num.error=0 reliable=yes").rows.map((r) => r[1]).slice(0, 2)).toEqual(["první veličina na konci 3 mm", "< 0,01 %"]);
    expect(one("tunnel", "drag=0.02N drag.err=\"45%\" reliable=no doubts=re,grid").m.get("why")).toBe("re,grid");
    expect(one("strength", "vm.max=130MPa trend=\"-12%\" mesh.error=\"2%\"")).toMatchObject({ state: "outside" });
    expect(proofsOf("strength", "vm.max=130MPa trend=\"1.2%\" mesh.error=\"2%\" fatigue.limit=150MPa fatigue.cycles=inf").map((p) => [p.calc, p.state])).toEqual([["strength.static", "verified"], ["strength.fatigue", "unverified"]]);
    expect(proofsOf("heat", "T.max=400C vm.max=90MPa doubts=warm").map((p) => p.state)).toEqual(["outside", "outside"]);
    expect(proofsOf("heat", "T.max=90C vm.max=90MPa doubts=stress").map((p) => p.state)).toEqual(["verified", "outside"]);
    expect(one("airframe", "invalid=1 mass=3kg").state).toBe("outside");
    // pochybný i spolehlivý výsledek bez reference zůstává neověřený
    for (const t of ["yes", "no"]) expect(one("turbo", `machine=fan dp=170Pa reliable=${t}`).state).toBe("unverified");
    expect(() => proofsOf("turbo", "machine=nový")).toThrow();
  });
  it("AU28-15: protokol vyjmenuje, co výpočet neposuzuje", () => {
    const p = one("strength", "vm.max=19.87MPa trend=-1% mesh.error=3%");
    expect(p.m.get("open")).toBe("fatigue,buckling,contact,preload,dynamic");
    expect(p.rows.find((r) => r[0] === "Neposuzuje")?.[1]).toContain("vzpěr");
    expect(proofsOf("strength", "vm.max=130MPa fatigue.limit=150MPa")[0].kv).not.toMatch(/open=\S*fatigue/);
  });
  it("nedokončený výpočet má protokol bez hodnoty; neznámá hodnota se nedomýšlí", () => {
    expect(one("hydro", "steps=4 p=160bar done=no").m.get("value")).toBe("-");
    expect(one("cockpit", "case=cockpit ias=? reliable=yes").m.get("value")).toBe("?");
  });
});

it("všechny výpočetní příkazy vydají protokol, ve všech jazycích se stejným strojovým řádkem", { timeout: 900_000 }, async () => {
  const seen = new Set<string>();
  const ran = new Map<string, Awaited<ReturnType<typeof runReal>>>();
  for (const kind of CALC_KINDS) for (const [calc, lines] of Object.entries(SAMPLES[kind])) {
    const text = lines!.join("\n");
    const r = ran.get(text) ?? (await runReal(text));
    ran.set(text, r);
    expect(r.entries.filter((e) => e.level === "error").map((e) => e.text), calc).toEqual([]);
    const said = r.entries.filter((e) => e.level === "measure" && e.code === kind);
    const proofs = r.entries.filter((e) => e.code === "proof");
    expect(said.length, calc).toBeGreaterThan(0);
    if (process.env.MCAD_VERIFY) console.log(calc, ...proofs.map((p) => `\n${p.text}\n${p.detail}`));
    const got = proofs.map((p) => readKv(p.text));
    expect(got.map((m) => m.get("calc")), calc).toContain(calc);
    for (const [i, m] of got.entries()) {
      seen.add(m.get("calc")!);
      for (const n of NEEDS) expect(m.has(n), `${calc}: ${n} v „${proofs[i].text}“`).toBe(true);
      expect(m.has("err") || m.has("dev"), calc).toBe(true);
      expect(["verified", "outside", "unverified"]).toContain(m.get("state"));
      expect(m.get("value"), `${calc}: hodnota`).not.toBe("-");
      expect(proofs[i].detail).toMatch(/Předpoklady: \S/);
    }
  }
  expect([...seen].sort()).toEqual([...IDS].sort());
  // protokol je z téhož řádku v každém jazyce stejný, jen věty jsou přeložené
  const line = "piston=63mm out.time=1.88s reliable=yes";
  const cs = proofsOf("hydro", line)[0];
  for (const l of ["en", "de"] as const) {
    setLang(l);
    const p = proofsOf("hydro", line)[0];
    expect(p.kv).toBe(cs.kv);
    expect(proofLines(p)[0]).not.toBe(proofLines(cs)[0]);
  }
});
