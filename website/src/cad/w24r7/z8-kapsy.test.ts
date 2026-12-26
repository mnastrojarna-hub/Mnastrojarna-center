/**
 * Vlna 24, kolo 7, stopa z8 – RES6-VD2-KAPSA: R8 u kapes a průchozích výřezů vyžaduje VELIKOSTI (délka, šířka, šířka
 * drážky, Ø, R rohů, rozměry obecného obrysu, hloubka = poloha dna) i POLOHU v obou směrech. Holý list (`kótovat nic`)
 * je ✗ s položkou, která velikost jmenuje; `výkres dokótovat` doplní právě chybějící kóty → ✓; kóta myší (`výkres kóta …`
 * = totéž, co kreslí GUI) přes šířku splní šířku, ne polohu – a kóta polohy nesplní velikost ani při stejné hodnotě.
 * Geometrie vlastní (neutrální deska 120 × 80 × 20, kapsa shora), jádro skutečné.
 */
import { describe, expect, it } from "vitest";
import { runLines } from "../w24r6/vd2-harness";
import type { DimReq } from "../dim-complete";

const T = 300_000;

/** deska 0…120 × 0…80 × 0…20; skica kapsy v rovině horní plochy (odsazení 20), odebrání dolů */
const plate = (shape: string[], extra: string[]) => ['nový díl "Deska Z8"', "kvádr 120 80 20", ...shape, "výkres A3 na šířku pohledy přední,horní", ...extra];

type Shape = {
  name: string;
  lines: string[];
  /** položky velikosti, které holý list musí jmenovat (✗) */
  sizes: string[];
  /** položky polohy (✗ na holém listu) */
  pos: string[];
  /** kolik kót dokótovat přidá (= počet chybějících položek; u obecného obrysu méně – rozměr obrysu určí řetěz poloh stěn) */
  added: number;
};

const SHAPES: Shape[] = [
  {
    name: "kapsa obdélník 50 × 30 hloubky 8",
    lines: ["skica XY odsazení 20: obdélník 50 30 v 45 35", "vysunout 8 odebrat obráceně"],
    sizes: ["délka Vysunutí 1 – X 50", "šířka Vysunutí 1 – Y 30"],
    pos: ["poloha Vysunutí 1 – X 20", "poloha Vysunutí 1 – Y 20", "(dno Vysunutí 1 – hloubka 8)"],
    added: 8,
  },
  {
    name: "drážka (ovál) 40 × 10 hloubky 6",
    lines: ["skica XY odsazení 20: drážka 40 10 v 50 40", "vysunout 6 odebrat obráceně"],
    sizes: ["délka drážky Vysunutí 1 – 40", "šířka drážky Vysunutí 1 – 10"],
    pos: ["poloha Vysunutí 1 – X 30", "poloha Vysunutí 1 – Y 35", "(dno Vysunutí 1 – hloubka 6)"],
    added: 8,
  },
  {
    name: "kruhová kapsa Ø10 hloubky 6",
    lines: ["skica XY odsazení 20: kružnice 10 v 40 30", "vysunout 6 odebrat obráceně"],
    sizes: ["Ø10"],
    pos: ["poloha Vysunutí 1 Ø10 – X 40", "poloha Vysunutí 1 Ø10 – Y 30", "(dno Vysunutí 1 – hloubka 6)"],
    added: 7,
  },
  {
    name: "zaoblený obdélník 50 × 30, R5 rohů",
    lines: ["skica XY odsazení 20: obdélník 50 30 v 45 35 zaoblení-rohů 5", "vysunout 8 odebrat obráceně"],
    sizes: ["délka Vysunutí 1 – X 50", "šířka Vysunutí 1 – Y 30", "4× R5"],
    pos: ["poloha Vysunutí 1 – X 20", "poloha Vysunutí 1 – Y 20", "(dno Vysunutí 1 – hloubka 8)"],
    added: 9,
  },
  {
    name: "obecný obrys (lomená čára L) 50 × 35",
    lines: ["skica XY odsazení 20: čára 20 20 70 20 70 40 50 40 50 55 20 55 uzavřít", "vysunout 8 odebrat obráceně"],
    sizes: ["délka obrysu Vysunutí 1 – X 50", "šířka obrysu Vysunutí 1 – Y 35"],
    pos: ["– X 20", "– X 50", "– X 70", "– Y 20", "– Y 40", "– Y 55", "(dno Vysunutí 1 – hloubka 8)"],
    added: 10,
  },
  {
    name: "průchozí obdélníkový výřez 50 × 30",
    lines: ["skica XY odsazení 20: obdélník 50 30 v 45 35", "vysunout skrz odebrat obráceně"],
    sizes: ["délka Vysunutí 1 – X 50", "šířka Vysunutí 1 – Y 30"],
    pos: ["poloha Vysunutí 1 – X 20", "poloha Vysunutí 1 – Y 20"],
    added: 7,
  },
];

/** položka podle celého textu; jinak podle části textu (poloha stěny „– X 20“, dno „(dno …)“) */
const find = (items: DimReq[], label: string) => {
  const exact = items.filter((q) => q.label === label);
  return exact.length ? exact : items.filter((q) => q.label.includes(label));
};
const one = (items: DimReq[], label: string) => {
  const f = find(items, label);
  expect(f, `položka „${label}“ (je: ${items.map((q) => q.label).join(" | ")})`).toHaveLength(1);
  return f[0];
};
const dimsOf = (s: { annotations: { type: string }[] }) => s.annotations.filter((a) => a.type === "dim");

describe("RES6-VD2-KAPSA – holý list ✗ s jmenovanou velikostí → dokótovat → ✓ (právě chybějící kóty)", () => {
  for (const sh of SHAPES)
    it(sh.name, async () => {
      const bare = await runLines(plate(sh.lines, ["kótovat nic", "výkres kontrola úplnosti"]));
      const b = (await bare.sheet())!;
      expect(dimsOf(b.s)).toHaveLength(0);
      // ✗: velikost i poloha kapsy jsou položky a chybí
      expect(b.dc.size.ok).toBeLessThan(b.dc.size.total);
      for (const l of sh.sizes) {
        // jmenovaná položka je VELIKOST (ne poloha se stejným číslem)
        const q = one(b.dc.items.filter((x) => x.kind === "size"), l);
        expect(q.status).toBe("missing");
        // výpis kontroly položku jmenuje
        expect(bare.txt).toContain(l);
      }
      for (const l of sh.pos) {
        const q = one(b.dc.items.filter((x) => x.kind === "pos"), l);
        expect(q.status).toBe("missing");
      }
      const missing = b.dc.items.filter((q) => q.status === "missing").length;
      // průchozí výřez nemá dno – žádná položka hloubky
      if (/průchozí/.test(sh.name)) expect(b.dc.items.some((q) => /\(dno /.test(q.label))).toBe(false);

      const dok = await runLines(plate(sh.lines, ["kótovat nic", "výkres dokótovat"]));
      const d = (await dok.sheet())!;
      expect(d.dc.size.ok).toBe(d.dc.size.total);
      expect(d.dc.pos.ok).toBe(d.dc.pos.total);
      expect(d.dc.items.filter((q) => q.status !== "ok")).toEqual([]);
      // dokótovat přidá právě chybějící kóty: jednu na položku (obecný obrys: rozměry obrysu splní řetěz poloh stěn)
      expect(dimsOf(d.s)).toHaveLength(sh.added);
      expect(sh.added).toBeLessThanOrEqual(missing);
      if (!/obecný/.test(sh.name)) expect(sh.added).toBe(missing);
      expect(dok.txt).toMatch(new RegExp(`doplněno kót: ${sh.added}\\b`));
    }, T);
});

describe("RES6-VD2-KAPSA – kóta myší: velikost ≠ poloha (jedna kóta nesplní dvě položky)", () => {
  const RECT = SHAPES[0].lines;

  it("kóta přes délku kapsy (20 → 70) splní délku, ne polohu X; kóta od hrany dílu (0 → 20) splní polohu, ne délku", async () => {
    const w = await runLines(plate(RECT, ["kótovat nic", "výkres kóta vodorovně pohled horní 20 50 70 50"]));
    const a = (await w.sheet())!;
    expect(one(a.dc.items, "délka Vysunutí 1 – X 50").status).toBe("ok");
    expect(one(a.dc.items, "poloha Vysunutí 1 – X 20").status).toBe("missing");
    expect(one(a.dc.items, "šířka Vysunutí 1 – Y 30").status).toBe("missing");
    expect(a.dc.size.ok).toBeLessThan(a.dc.size.total);

    const p = await runLines(plate(RECT, ["kótovat nic", "výkres kóta vodorovně pohled horní 0 50 20 50"]));
    const c = (await p.sheet())!;
    expect(one(c.dc.items, "poloha Vysunutí 1 – X 20").status).toBe("ok");
    expect(one(c.dc.items, "délka Vysunutí 1 – X 50").status).toBe("missing");
  }, T);

  it("svislá kóta přes šířku (Y 20 → 50) splní šířku, ne polohu Y", async () => {
    const x = await runLines(plate(RECT, ["kótovat nic", "výkres kóta svisle pohled horní 70 20 70 50"]));
    const s = (await x.sheet())!;
    expect(one(s.dc.items, "šířka Vysunutí 1 – Y 30").status).toBe("ok");
    expect(one(s.dc.items, "poloha Vysunutí 1 – Y 20").status).toBe("missing");
  }, T);

  it("kóta polohy se stejnou hodnotou jako velikost (30 = 30) splní jen polohu; kóta přes kapsu jen velikost", async () => {
    // kapsa 30 × 30 v X 30…60: poloha X 30 i délka 30 mají stejnou hodnotu
    const sq = ["skica XY odsazení 20: obdélník 30 30 v 45 45", "vysunout 5 odebrat obráceně"];
    const p = await runLines(plate(sq, ["kótovat nic", "výkres kóta vodorovně pohled horní 0 60 30 60"]));
    const a = (await p.sheet())!;
    expect(one(a.dc.items, "poloha Vysunutí 1 – X 30").status).toBe("ok");
    expect(one(a.dc.items, "délka Vysunutí 1 – X 30").status).toBe("missing");
    const z = await runLines(plate(sq, ["kótovat nic", "výkres kóta vodorovně pohled horní 30 60 60 60"]));
    const b = (await z.sheet())!;
    expect(one(b.dc.items, "poloha Vysunutí 1 – X 30").status).toBe("missing");
    expect(one(b.dc.items, "délka Vysunutí 1 – X 30").status).toBe("ok");
  }, T);

  it("s kótou myší přes délku dokótovat přidá jen zbylé kóty (délku podruhé nekótuje) → ✓", async () => {
    const x = await runLines(plate(RECT, ["kótovat nic", "výkres kóta vodorovně pohled horní 20 50 70 50", "výkres dokótovat"]));
    const s = (await x.sheet())!;
    expect(s.dc.items.filter((q) => q.status !== "ok")).toEqual([]);
    const dims = dimsOf(s.s) as unknown as { auto?: boolean; view: string; kind: string; p1?: number[]; p2?: number[] }[];
    // 1 ruční + 7 doplněných (8 položek − délka splněná myší)
    expect(dims).toHaveLength(8);
    expect(x.txt).toMatch(/doplněno kót: 7\b/);
  }, T);

  it("drážka: R5 koncového oblouku určí šířku drážky; kóta myší přes šířku splní šířku, ne polohu Y", async () => {
    const SLOT = SHAPES[1].lines;
    const r = await runLines(plate(SLOT, ["kótovat nic", "výkres kóta poloměr pohled horní střed 35 40"]));
    const a = (await r.sheet())!;
    expect(one(a.dc.items, "šířka drážky Vysunutí 1 – 10").status).toBe("ok");
    expect(one(a.dc.items, "délka drážky Vysunutí 1 – 40").status).toBe("missing");
    // koncové oblouky drážky nejsou samostatná položka „2× R5“ – jejich R je šířka drážky
    expect(a.dc.items.some((q) => /R5/.test(q.label))).toBe(false);

    const w = await runLines(plate(SLOT, ["kótovat nic", "výkres kóta svisle pohled horní 50 35 50 45"]));
    const b = (await w.sheet())!;
    expect(one(b.dc.items, "šířka drážky Vysunutí 1 – 10").status).toBe("ok");
    expect(one(b.dc.items, "poloha Vysunutí 1 – Y 35").status).toBe("missing");
  }, T);

  it("kruhová kapsa: Ø myší splní Ø, polohy středu zůstanou ✗", async () => {
    const x = await runLines(plate(SHAPES[2].lines, ["kótovat nic", "výkres kóta průměr pohled horní střed 40 30"]));
    const s = (await x.sheet())!;
    expect(one(s.dc.items, "Ø10").status).toBe("ok");
    expect(one(s.dc.items, "poloha Vysunutí 1 Ø10 – X 40").status).toBe("missing");
    expect(one(s.dc.items, "poloha Vysunutí 1 Ø10 – Y 30").status).toBe("missing");
  }, T);

  it("obecný obrys: kóta myší přes celý obrys (X 20 → 70) splní délku obrysu, polohu stěny X 20 ne", async () => {
    const x = await runLines(plate(SHAPES[4].lines, ["kótovat nic", "výkres kóta vodorovně pohled horní 20 20 70 20"]));
    const s = (await x.sheet())!;
    expect(one(s.dc.items, "délka obrysu Vysunutí 1 – X 50").status).toBe("ok");
    expect(one(s.dc.items, "šířka obrysu Vysunutí 1 – Y 35").status).toBe("missing");
    const wall = s.dc.items.filter((q) => q.kind === "pos" && /– X 20$/.test(q.label));
    expect(wall).toHaveLength(1);
    expect(wall[0].status).toBe("missing");
  }, T);
});
