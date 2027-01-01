/** LT28-14 – podrobný motor v letadle: vloží se otevřená sestava, změří se a stojina na ni dosedne. */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { testKit } from "../w26vykres/testkit";
import type { CadDoc } from "../types";
import { craftText } from "./form";
import { parseAirframeLine, parseCraft } from "./parse";
import { groupName, groupOf, leanOf, type Group } from "./solids";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (run = await testKit()), 120_000);

/** malý motor: gondola z rotace (průměr 1,4 m, délka 2,6 m, vstup v x 100), hřídel a 12 lopatek */
const ENGINE = [
  'nový díl "Gondola motoru"', "materiál hliník", "skica XZ: čára 100 560 150 640; čára 150 640 700 700; čára 700 700 1400 690; čára 1400 690 2700 500; čára 2700 500 2700 480; čára 2700 480 1400 660; čára 1400 660 700 660; čára 700 660 100 560", "rotovat osa X",
  'nový díl "Hřídel"', "materiál ocel", "válec 60 2200 v 300 0 0 osa X",
  'nový díl "Lopatka"', "materiál titan", "kvádr 60 8 500 v 400 -4 80",
  'nová sestava "Můj motor"', 'vložit "Gondola motoru" v 0 0 0 ukotvit', 'vložit "Hřídel" v 0 0 0', 'vložit "Lopatka" v 0 0 0', 'vložit "Lopatka" v 0 0 0 otočení 90 0 0', 'vložit "Lopatka" v 0 0 0 otočení 180 0 0',
];
const PLANE = (pod: string) => `drak "Střední letoun"; trup délka 24 m průměr 2,6 m stěna 3; křídlo v 9 m 0,8 m -0,8 m hloubka 3,6 m profil 2412 nastavení 2 stěna 4; úsek 10 m hloubka 1,6 m šíp 12 vzepětí 5; ${pod}; podvozek "P" v 3 m 0 -2 m kola 2 kolo 500 150 20 noha 90; podvozek "H" v 11,5 m 1,6 m -2 m kola 2 kolo 700 200 40 noha 120`;
const POD = 'gondola "M" v 7,6 m 4 m -1,7 m sestava "Můj motor"';
const kvOf = (r: Awaited<ReturnType<typeof run>>) => r.r.entries.map((e) => e.text).find((t) => /mass\.solid=/.test(t)) ?? "";
const val = (t: string, k: string) => parseFloat(new RegExp(`(?:^|\\s)${k.replace(".", "\\.")}=([^\\s]+)`).exec(t)?.[1] ?? "");

describe("zápis", () => {
  it("tři jazyky, text z okna a chyba bez názvu", () => {
    const p = parseCraft(POD).pods[0];
    expect(p).toMatchObject({ id: "M", asm: "Můj motor", at: [7600, 4000, -1700] });
    for (const l of ['airframe nacelle "M" at 7.6 m 4 m -1.7 m assembly "Můj motor"', 'flugwerk gondel "M" bei 7,6 m 4 m -1,7 m baugruppe "Můj motor"']) expect((parseAirframeLine(l) as { craft: ReturnType<typeof parseCraft> }).craft.pods[0]).toEqual(p);
    expect(parseCraft(craftText(parseCraft(POD))).pods[0]).toEqual(p);
    expect(() => parseCraft('gondola "M" sestava')).toThrow(/název otevřené sestavy motoru/);
  });
  it("celek se pozná ve všech jazycích", () => {
    for (const l of ["cs", "en", "de"] as const) {
      setLang(l);
      const names = (["body", "wing", "tail", "ctrl", "pod", "engine", "gear", "sys", "cabin", "mass"] as Group[]).map((g) => [g, groupName(g)] as const);
      setLang("cs");
      for (const [g, n] of names) expect(groupOf(n), `${l} ${n}`).toBe(g);
    }
    expect(groupOf("něco jiného")).toBeUndefined();
  });
  it("sklon dosednutí: strana horního obalu nad daným místem", () => {
    expect(leanOf([[0, 0], [1, 2], [2, 3], [3, 3], [4, 0]], 2.5)).toBeCloseTo(0, 12);
    expect(leanOf([[0, 0], [1, 2], [2, 1], [3, 1], [4, 0]], 2)).toBeCloseTo(-0.5, 12);
  });
});

describe("motor ze sestavy na skutečném jádře", { timeout: 600_000 }, () => {
  it("dvakrát jedna podsestava, hmotnost z ní, stojina dosedne bez průniku; přestavba motor najde v letadle", async () => {
    const r = await run([...ENGINE, PLANE(POD), "drak hmotnost", "zatížení VC 120 m/s VD 150 m/s"]);
    expect(r.errors).toEqual([]);
    const k = kvOf(r);
    expect(k).toMatch(/invalid=0 clash=0 /);
    const doc = r.doc!;
    const subs = doc.components!.filter((c) => c.source.kind === "asm");
    expect(subs).toHaveLength(2);
    expect(subs.map((c) => c.placement.position)).toEqual([[7500, 4000, -1700], [7500, -4000, -1700]]);
    const names = doc.components!.map((c) => c.name);
    expect(names.filter((n) => /^(Gondola|Motor )/.test(n))).toEqual([]);
    expect(names.filter((n) => /^Stojina/.test(n))).toHaveLength(2);
    // ruční výpočet: hřídel ⌀60 × 2200 z oceli, tři lopatky titanu, gondola prstence (Pappus)
    const pts = [[100, 560], [150, 640], [700, 700], [1400, 690], [2700, 500], [2700, 480], [1400, 660], [700, 660]];
    let [A, S] = [0, 0];
    pts.forEach(([x, y], i) => {
      const [u, v] = pts[(i + 1) % pts.length];
      const c = x * v - u * y;
      A += c / 2, S += ((y + v) * c) / 6;
    });
    const one = Math.abs(2 * Math.PI * S) * 2.7e-6 + Math.PI * 30 ** 2 * 2200 * 7.85e-6 + 3 * 60 * 8 * 500 * 4.43e-6;
    const g = (doc.generator!.params as { text: string }).text;
    expect(g).toMatch(/gondola "M" průměr 1400 délka 2600 motor/);
    expect(Number(/gondola "M" průměr 1400 délka 2600 motor ([\d.]+)$/.exec(g)![1]) / one).toBeCloseTo(1, 2);
    const row = r.txt;
    expect(row).toMatch(/Motor M je podrobná sestava „Můj motor“: 5 kusů/);
    // `drak hmotnost` dá totéž a zatížení křídla zná hmotnost motoru
    const all = r.r.entries.map((e) => e.text).filter((t) => /mass\.solid=/.test(t));
    expect(val(all[1], "mass")).toBe(val(all[0], "mass"));
    // mezera stojina – gondola: nad hřbetem, ale nejvýš pár centimetrů
    const pylon = (doc.components!.find((c) => /^Stojina/.test(c.name))!.source as { doc: CadDoc }).doc;
    const sk = pylon.features.find((f) => f.type === "sketch") as unknown as { plane: { origin: number[]; normal: number[] } };
    const [o, n] = [sk.plane.origin, sk.plane.normal];
    const over = [[700, 700], [1400, 690]].map(([x, y]) => (x + 7500 - o[0]) * n[0] + (y - 1700 - o[2]) * n[2]);
    expect(Math.max(...over)).toBeLessThan(-FITTED);
    expect(Math.max(...over)).toBeGreaterThan(-30);
  });
  it("co nejde, se řekne: sestava není otevřená, motor napříč", async () => {
    const a = await run([PLANE(POD)]);
    expect(a.errors.map((e) => e.text).join()).toMatch(/sestava motoru „Můj motor“ není otevřená/);
    const b = await run(['nový díl "Tyč"', "válec 20 500 v 0 300 0 osa X", 'nová sestava "Můj motor"', 'vložit "Tyč" v 0 0 0', PLANE(POD)]);
    expect(b.errors.map((e) => e.text).join()).toMatch(/není kolem osy X/);
  });
});
const FITTED = 3;
