/**
 * Vlna 25, stopa mat (A18, plán kap. 4b bod 3): METAMORFNÍ zkoušky základních příkazů na skutečném jádře.
 * Kontroluje se výsledek (objem, BRepCheck, počet těles, těžiště, obálka), ne jen to, že nepřišla chyba.
 *
 * Vlastnosti: pole N kusů bez překryvu = N × objem; pole 360° = těžiště v ose; rotace 360° = totožnost; rotace α a −α =
 * původní; dvojí zrcadlení (bez originálu) = původní; posun a zpět; uložení a načtení = stejný model; STEP export a zpětné
 * načtení = platné těleso a stejný objem; lidské zadání = kanonické zadání; sestava (pole a otočení komponenty).
 *
 * Výsledky každé zkoušky zapíše (MAT_WRITE=1) do testdata/matice/metamorf.json – podklad matice pokrytí
 * (scripts/cad-matrix.mjs, docs/cad-matice.md). Jen syntetická geometrie.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { sameBox, sameV, shot, type Shot } from "./kernel-harness";
import type { Vec3 } from "../types";

type Rec = { id: string; command: string; property: string; status: "prošlo" | "selhalo"; detail?: string };
const RECS: Rec[] = [];
const OUT = path.resolve(__dirname, "../../../testdata/matice/metamorf.json");

/** zkouška = jeden záznam matice; selhání se zapíše a test spadne */
function check(id: string, command: string, property: string, fn: () => Promise<void>, timeout = 120_000) {
  it(`${id} ${command}: ${property}`, async () => {
    try {
      await fn();
      RECS.push({ id, command, property, status: "prošlo" });
    } catch (e) {
      RECS.push({ id, command, property, status: "selhalo", detail: String((e as Error).message ?? e).slice(0, 400) });
      throw e;
    }
  }, timeout);
}

afterAll(() => {
  if (!process.env.MAT_WRITE) return;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  RECS.sort((a, b) => a.id.localeCompare(b.id, "cs", { numeric: true }));
  fs.writeFileSync(OUT, JSON.stringify({ generated: "vitest src/cad/w25mat/mat-metamorf.test.ts", checks: RECS }, null, 1) + "\n");
});

/** čistý výsledek: bez ✗, platné těleso */
const clean = (r: Shot, solids?: number) => {
  expect(r.errors.map((e) => `L${e.line} ${e.code} ${e.text}`)).toEqual([]);
  expect(r.valid).toBe(true);
  if (solids !== undefined) expect(r.solids).toBe(solids);
};
const near = (a: number, b: number, tol = 1e-3) => expect(Math.abs(a - b), `${a} ≠ ${b}`).toBeLessThanOrEqual(tol);
const nearV = (a: Vec3 | null, b: Vec3, tol = 1e-3) => {
  expect(a).not.toBeNull();
  for (let i = 0; i < 3; i++) near(a![i], b[i], tol);
};
const eqV = (a: number, b: number, rel = 1e-6) => expect(sameV(a, b, rel), `V ${a} ≠ ${b}`).toBe(true);
const eqBox = (a: Shot, b: Shot, tol = 1e-3) => expect(sameBox(a.bbox, b.bbox, tol), `bbox ${JSON.stringify(a.bbox)} ≠ ${JSON.stringify(b.bbox)}`).toBe(true);
/** shodný model: objem, obálka, těžiště, počet těles */
const same = (a: Shot, b: Shot) => {
  eqV(a.V, b.V);
  eqBox(a, b);
  nearV(a.com, b.com!);
  expect(a.solids).toBe(b.solids);
};

const P = "nový díl Zkouška";
/** váleček Ø10 × 5 mimo osu Z (poloměr 30): 6 kusů po 60° se nepřekrývá */
const PIN = `${P}\nválec 10 5 v 30 0 0`;
const V_PIN = Math.PI * 25 * 5;

describe("A18 metamorfní zkoušky – pole kruhové", () => {
  check("P01", "pole kruhové", "6 kusů bez překryvu = 6 × objem, 6 těles, těžiště v ose Z", async () => {
    const r = await shot(`${PIN}\npole kruhové 6`);
    clean(r, 6);
    eqV(r.V, 6 * V_PIN);
    nearV(r.com, [0, 0, 2.5]);
  });
  for (const [ax, pos] of [["X", "0 30 0"], ["Y", "30 0 0"], ["Z", "30 0 0"]] as const)
    check(`P02-${ax}`, "pole kruhové", `osa ${ax}: 4 kusy = 4 × objem, těžiště na ose ${ax}`, async () => {
      const r = await shot(`${P}\nválec 10 5 v ${pos}\npole kruhové 4 osa ${ax}`);
      clean(r, 4);
      eqV(r.V, 4 * V_PIN);
      const c = r.com!;
      // těžiště leží na ose pole: složky kolmé na osu jsou 0
      for (let i = 0; i < 3; i++) if ("XYZ"[i] !== ax) near(c[i], 0);
    });
  check("P03", "pole kruhové", "počet 2 a 60 (velký) = N × objem", async () => {
    const two = await shot(`${PIN}\npole kruhové 2`);
    clean(two, 2);
    eqV(two.V, 2 * V_PIN);
    const many = await shot(`${P}\nválec 2 5 v 30 0 0\npole kruhové 60`);
    clean(many, 60);
    eqV(many.V, 60 * Math.PI * 5);
    nearV(many.com, [0, 0, 2.5]);
  });
  check("P04", "pole kruhové", "úhel −90 = zrcadlový obraz úhlu +90 (dřív tiše +90)", async () => {
    const plus = await shot(`${P}\nválec 4 5 v 30 0 0\npole kruhové 4 úhel 90`);
    const minus = await shot(`${P}\nválec 4 5 v 30 0 0\npole kruhové 4 úhel -90`);
    clean(plus, 4);
    clean(minus, 4);
    eqV(plus.V, minus.V);
    near(minus.com![0], plus.com![0]);
    near(minus.com![1], -plus.com![1]);
    expect(plus.com![1]).toBeGreaterThan(1);
  });
  check("P05", "pole kruhové", "úhel 360 = výchozí = 2π rad = 360° (jednotky)", async () => {
    const d = await shot(`${PIN}\npole kruhové 6`);
    for (const v of ["pole kruhové 6 úhel 360", "pole kruhové 6 úhel 6,283185307179586 rad", "pole kruhové 6 360°", "kruhové pole 6 kolem osy Z", "circular pattern 6 around Z", "muster kreisförmig 6 achse Z"]) {
      const r = await shot(`${PIN}\n${v}`);
      clean(r, 6);
      same(r, d);
    }
  });
  check("P06", "pole kruhové", "pole díry na kotouči = kotouč − 6 × díra (pole prvku)", async () => {
    const r = await shot(`${P}\nválec 100 10\ndíra 8 skrz v 40 0\npole kruhové 6`);
    clean(r, 1);
    eqV(r.V, Math.PI * 2500 * 10 - 6 * Math.PI * 16 * 10, 1e-5);
    nearV(r.com, [0, 0, 5]);
  });
  check("P07", "pole kruhové", "počet 1 a 0 = srozumitelná chyba, nic se nepostaví", async () => {
    for (const v of ["pole kruhové 1", "pole kruhové 0"]) {
      const r = await shot(`${PIN}\n${v}`);
      expect(r.errors.length).toBeGreaterThan(0);
      expect(r.errors[0].text).toMatch(/počet/);
      eqV(r.V, V_PIN);
    }
  });
});

describe("A18 metamorfní zkoušky – pole po křivce", () => {
  const PATH = `${P}\nválec 10 5\nskica XY: úsečka 0 0 40 0`;
  check("Q01", "pole po křivce", "rovná dráha 40, 3 kusy pevně = lineární pole 3 × 20 (objem, obálka, těžiště)", async () => {
    const a = await shot(`${PATH}\npole po křivce "Skica 1" 3 pevně prvek "Válec 1"`);
    const b = await shot(`${P}\nválec 10 5\npole 3 rozteč 20 směr X`);
    clean(a, 3);
    same(a, b);
    // skica dráhy před prvkem: opakuje se poslední prvek bez jména
    const c = await shot(`${P}\nskica XY: úsečka 0 0 40 0\nválec 10 5\npole po křivce "Skica 1" 3 pevně`);
    same(c, b);
    // lidské varianty: bez diakritiky, anglicky, německy
    for (const l of ['pole podle krivky "Skica 1" 3 pevne prvek "Válec 1"', 'pattern along curve "Skica 1" 3 fixed feature "Válec 1"', 'muster entlang kurve "Skica 1" 3x fest element "Válec 1"']) same(await shot(`${PATH}\n${l}`), b);
  });
  check("Q02", "pole po křivce", "rozteč 10 po dráze 40: kusy po 10 mm (těžiště v 1 rozteči od zdroje)", async () => {
    const a = await shot(`${PATH}\npole po křivce "Skica 1" 3 rozteč 10 pevně prvek "Válec 1"`);
    clean(a, 3); // Ø10 po 10 mm se jen dotýkají (přímka) – tři tělesa, objem beze ztráty
    eqV(a.V, 3 * Math.PI * 25 * 5);
    nearV(a.com, [10, 0, 2.5]);
  });
  check("Q03", "pole po křivce", "překlep slova křivky / chybějící skica = ✗, model se nezmění (nikdy tiše lineární pole)", async () => {
    const base = await shot(`${PATH}`);
    for (const l of ['pole po křvice "Skica 1" 3 rozteč 10', "pole po křivce 3", 'pole po křivce "Skica 1" 3 hrbolek']) {
      const r = await shot(`${PATH}\n${l}`);
      expect(r.errors.length, l).toBeGreaterThan(0);
      eqV(r.V, base.V);
    }
  });
});

describe("A18 metamorfní zkoušky – pole lineární", () => {
  check("L01", "pole", "4 kusy rozteč 20 = 4 × objem, těžiště posunuté o 1,5 rozteče", async () => {
    const r = await shot(`${PIN}\npole 4 rozteč 20`);
    clean(r, 4);
    eqV(r.V, 4 * V_PIN);
    nearV(r.com, [30 + 30, 0, 2.5]);
  });
  check("L02", "pole", "záporná rozteč = směr −X = „směr -X“ (dřív chyba)", async () => {
    const a = await shot(`${PIN}\npole 4 rozteč -20`);
    const b = await shot(`${PIN}\npole 4 rozteč 20 směr -X`);
    clean(a, 4);
    same(a, b);
    nearV(a.com, [0, 0, 2.5]);
  });
  check("L03", "pole", "mřížka 3 × 2 = 6 × objem, 6 těles", async () => {
    const r = await shot(`${PIN}\npole 3 rozteč 20 směr X 2 rozteč 15 směr Y`);
    clean(r, 6);
    eqV(r.V, 6 * V_PIN);
    nearV(r.com, [50, 7.5, 2.5]);
  });
  check("L04", "pole", "lidské varianty (čárka, mm, 4x, bez diakritiky, DE, EN) = kanonický zápis", async () => {
    const d = await shot(`${PIN}\npole 4 rozteč 20,5 směr Y`);
    for (const v of ["pole 4 rozteč 20.5 směr Y", "pole 4x rozteč 20,5 mm směr Y", "pole 4 roztec 20,5 smer y", "POLE 4 ROZTEČ 20,5 SMĚR Y", "pole  4  rozteč  20,5  směr  Y", "pole směr Y 4 rozteč 20,5", "pattern 4 spacing 20.5 direction Y", "muster 4 abstand 20,5 richtung Y"]) {
      const r = await shot(`${PIN}\n${v}`);
      clean(r, 4);
      same(r, d);
    }
  });
  check("L05", "pole", "nejasný zápis „pole 3 rozteč 20 2 rozteč 15“ = chyba s radou (dřív tiše jen 3 kusy)", async () => {
    const r = await shot(`${PIN}\npole 3 rozteč 20 2 rozteč 15`);
    expect(r.errors[0]?.text).toMatch(/rozteč má jednu hodnotu/);
    eqV(r.V, V_PIN);
  });
  check("L06", "pole", "pole díry v desce = deska − N × díra", async () => {
    const r = await shot(`${P}\nkvádr 100 40 10\ndíra 6 skrz v 10 20\npole 5 rozteč 20`);
    clean(r, 1);
    eqV(r.V, 100 * 40 * 10 - 5 * Math.PI * 9 * 10, 1e-5);
    nearV(r.com, [50, 20, 5]);
  });
  check("L07", "pole × pole", "pole pole (lineární 3, pak kruhové 4) = 12 kusů, V = 12 × válec, těžiště v ose (MAT-O1 opraveno ve vlně 25, kolo 2)", async () => {
    const lin = await shot(`${P}\nválec 4 5 v 30 0 0\npole 3 rozteč 6`);
    clean(lin, 3);
    const r = await shot(`${P}\nválec 4 5 v 30 0 0\npole 3 rozteč 6\npole kruhové 4`);
    clean(r, 12);
    eqV(r.V, 12 * Math.PI * 4 * 5, 1e-5);
    nearV(r.com, [0, 0, 2.5]);
    // pole pole s polovičním kruhem: 2 × 3 = 6 kusů
    const m = await shot(`${P}\nválec 4 5 v 30 0 0\npole 3 rozteč 6\npole kruhové 2 úhel 180`);
    clean(m, 6);
    eqV(m.V, 6 * Math.PI * 4 * 5, 1e-5);
  });
});

describe("A18 metamorfní zkoušky – rotovat (rotace profilu)", () => {
  const PROF = `${P}\nskica XZ: obdélník 10 20 v 25 0`;
  const V360 = 2 * Math.PI * 25 * 200; // Pappus: plocha 200 × dráha těžiště 2π·25
  check("R01", "rotovat", "360° = Pappus, těžiště v ose; 90° = čtvrtina", async () => {
    const r = await shot(`${PROF}\nrotovat`);
    clean(r, 1);
    eqV(r.V, V360, 1e-5);
    nearV(r.com, [0, 0, 0]);
    const q = await shot(`${PROF}\nrotovat 90`);
    clean(q, 1);
    eqV(q.V, V360 / 4, 1e-5);
  });
  check("R02", "rotovat", "−90° s osou = zrcadlový obraz +90°; bez osy = srozumitelná chyba (dřív ✗ až v jádře s radou na GUI)", async () => {
    const a = await shot(`${PROF}\nrotovat 90 osa Z`);
    const b = await shot(`${PROF}\nrotovat -90 osa Z`);
    clean(a, 1);
    clean(b, 1);
    eqV(a.V, b.V, 1e-6);
    // rovina XZ, osa Z: +90 a −90 se liší znaménkem Y těžiště
    near(a.com![1], -b.com![1]);
    near(a.com![0], b.com![0]);
    expect(Math.abs(a.com![1])).toBeGreaterThan(1);
    const c = await shot(`${PROF}\nrotovat -90`);
    expect(c.errors[0]?.text).toMatch(/záporný úhel = opačný smysl – zadejte osu/);
  });
  check("R03", "rotovat", "lidské zadání: 90°, 90 deg, π/2 rad, „rotuj“, bez diakritiky = rotovat 90", async () => {
    const d = await shot(`${PROF}\nrotovat 90`);
    for (const v of ["rotovat 90°", "rotovat 90 °", "rotovat 90 deg", "rotovat 1,5707963267948966 rad", "rotuj 90", "ROTOVAT 90", "revolve 90", "rotieren 90"]) {
      const r = await shot(`${PROF}\n${v}`);
      clean(r, 1);
      same(r, d);
    }
  });
  check("R04", "rotovat", "osa slovy „kolem osy X“ = „osa X“ (dřív tiše neexistující pomocná osa „osy“)", async () => {
    const d = await shot(`${P}\nskica XY: obdélník 10 20 v 0 25\nrotovat 360 osa X`);
    const r = await shot(`${P}\nskica XY: obdélník 10 20 v 0 25\nrotovat 360 kolem osy X`);
    clean(d, 1);
    same(r, d);
  });
  check("R05", "rotovat", "překlep v ose = srozumitelná chyba, nic se nepostaví", async () => {
    const r = await shot(`${PROF}\nrotovat 90 osa W`);
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.errors[0].text).toMatch(/osa/);
  });
});

describe("A18 metamorfní zkoušky – otočit a posunout těleso", () => {
  const BLK = `${P}\nkvádr 20 10 5 v 10 0 0`;
  check("T01", "otočit", "otočení o 360° = totožnost (X, Y, Z)", async () => {
    const d = await shot(BLK);
    for (const ax of ["X", "Y", "Z"]) {
      const r = await shot(`${BLK}\notočit o 360 kolem ${ax}`);
      clean(r, 1);
      same(r, d);
    }
  });
  check("T02", "otočit", "otočení o α a pak o −α = původní (α = 37°, 90°, 1 rad)", async () => {
    const d = await shot(BLK);
    for (const [a, ax] of [["37", "X"], ["90", "Y"], ["1 rad", "Z"]]) {
      const r = await shot(`${BLK}\notočit o ${a} kolem ${ax}\notočit o -${a} kolem ${ax}`);
      clean(r, 1);
      same(r, d);
    }
  });
  check("T03", "otočit", "otoč o 90 = těžiště otočené o 90° kolem Z; lidské varianty stejné", async () => {
    const d = await shot(BLK);
    const r = await shot(`${BLK}\notoč o 90`);
    clean(r, 1);
    eqV(r.V, d.V);
    nearV(r.com, [-d.com![1], d.com![0], d.com![2]]);
    for (const v of ["otočit o 90° kolem osy Z", "otoč těleso o 90 kolem Z", "rotate by 90 about the Z axis", "verdrehen um 90 achse Z", "prvek transform rotateAxis=Z rotateAngle=90 translate=[0,0,0] scale=1", "otočit o 1,5707963267948966 rad"]) {
      const x = await shot(`${BLK}\n${v}`);
      clean(x, 1);
      same(x, r);
    }
  });
  check("T04", "posunout", "posun a zpět = původní; posun = těžiště posunuté", async () => {
    const d = await shot(BLK);
    const m = await shot(`${BLK}\nposunout o 10 -5 3`);
    clean(m, 1);
    nearV(m.com, [d.com![0] + 10, d.com![1] - 5, d.com![2] + 3]);
    const b = await shot(`${BLK}\nposunout o 10 -5 3\nposuň o -10 5 -3`);
    same(b, d);
    const ax = await shot(`${BLK}\nposunout o 7 směr -Y`);
    nearV(ax.com, [d.com![0], d.com![1] - 7, d.com![2]]);
  });
  check("T05", "otočit", "otočení skici × otočení tělesa: stejný objem a obálka", async () => {
    // obdélník otočený ve skice o 90° kolem počátku a vysunutý = vysunutý obdélník otočený jako těleso o 90° kolem Z
    const sk = await shot(`${P}\nskica XY: obdélník 20 10 v 20 5\notočit e1 o 90\nvysunout 5`);
    const bd = await shot(`${P}\nskica XY: obdélník 20 10 v 20 5\nvysunout 5\notočit o 90 kolem Z`);
    clean(sk, 1);
    clean(bd, 1);
    same(sk, bd);
  });
});

describe("A18 metamorfní zkoušky – zrcadlit, kopie", () => {
  check("M01", "zrcadlit", "zrcadlení s originálem bez překryvu = 2 × objem, těžiště v rovině", async () => {
    const r = await shot(`${PIN}\nzrcadlit YZ`);
    clean(r, 2);
    eqV(r.V, 2 * V_PIN);
    nearV(r.com, [0, 0, 2.5]);
  });
  check("M02", "zrcadlit", "dvojí zrcadlení bez originálu = původní", async () => {
    const d = await shot(PIN);
    const r = await shot(`${PIN}\nprvek mirror plane=YZ offset=0 keepOriginal=false\nprvek mirror plane=YZ offset=0 keepOriginal=false`);
    clean(r, 1);
    same(r, d);
    const one = await shot(`${PIN}\nprvek mirror plane=YZ offset=0 keepOriginal=false`);
    nearV(one.com, [-30, 0, 2.5]);
  });
  check("M03", "zrcadlit", "neznámá rovina = chyba (dřív tiše YZ); „zrcadli podle XY“ = zrcadlit XY", async () => {
    const r = await shot(`${PIN}\nzrcadlit QQ`);
    expect(r.errors[0]?.text).toMatch(/neznámá rovina/);
    const a = await shot(`${PIN}\nzrcadli podle XZ`);
    const b = await shot(`${PIN}\nzrcadlit XZ`);
    clean(b);
    same(a, b);
  });
  check("C01", "kopie", "kopie tělesa s posunem = 2 × objem, 2 tělesa", async () => {
    const r = await shot(`${PIN}\nkopie posun 50 0 0`);
    clean(r, 2);
    eqV(r.V, 2 * V_PIN);
    nearV(r.com, [55, 0, 2.5]);
  });
});

describe("A18 metamorfní zkoušky – vysunout, odebrat, díra, zaoblit, zkosit", () => {
  check("E01", "vysunout", "obdélník 20 × 10 × 5 = 1000; čárka, mm, „vysuň“ = stejné", async () => {
    const d = await shot(`${P}\nskica XY: obdélník 20 10\nvysunout 5`);
    clean(d, 1);
    eqV(d.V, 1000);
    for (const v of ["vysunout 5,0", "vysunout 5mm", "vysuň 5", "extrude 5", "extrudieren 5"]) same(await shot(`${P}\nskica XY: obdélník 20 10\n${v}`), d);
  });
  check("E02", "odebrat", "vysunutí s odebráním = deska − kapsa", async () => {
    const r = await shot(`${P}\nkvádr 40 40 10\nskica XY odsazení 10: obdélník 10 10 v 20 20\nvysunout 4 obráceně odebrat`);
    clean(r, 1);
    eqV(r.V, 16000 - 400);
  });
  check("H01", "díra", "díra skrz = kvádr − πr²h; Ø, čárka, bez diakritiky stejné; překlep = chyba", async () => {
    const d = await shot(`${P}\nkvádr 40 40 10\ndíra 8,5 skrz v 20 20`);
    clean(d, 1);
    eqV(d.V, 16000 - Math.PI * 4.25 ** 2 * 10, 1e-6);
    for (const v of ["díra Ø8,5 skrz v 20 20", "dira 8.5 skrz v 20 20", "díra skrz 8,5 v 20 20", "hole 8.5 through at 20 20", "bohrung 8,5 durch bei 20 20"]) same(await shot(`${P}\nkvádr 40 40 10\n${v}`), d);
    const t = await shot(`${P}\nkvádr 40 40 10\ndíra 8 hlubka 5 v 20 20`);
    expect(t.errors[0]?.text).toMatch(/hloubka/);
    eqV(t.V, 16000);
  });
  check("F01", "zaoblit", "zaoblení svislých hran r2 = kvádr − 4·(r² − πr²/4)·h; R2 = 2", async () => {
    const d = await shot(`${P}\nkvádr 40 20 10\nzaoblit 2 hrany svislé`);
    clean(d, 1);
    eqV(d.V, 8000 - 4 * (4 - Math.PI) * 10, 1e-6);
    same(await shot(`${P}\nkvádr 40 20 10\nzaoblit R2 hrany svisle`), d);
  });
  check("F02", "zaoblit", "neznámé pravidlo hran (překlep) = chyba, ne tiše jiné hrany", async () => {
    const r = await shot(`${P}\nkvádr 40 20 10\nzaoblit 2 hrany svysle`);
    expect(r.errors.length).toBeGreaterThan(0);
    eqV(r.V, 8000);
  });
  check("K01", "zkosit", "sražení svislých hran 1 = kvádr − 4·(c²/2)·h; zkosit = srazit = 1x45°", async () => {
    const d = await shot(`${P}\nkvádr 40 20 10\nsrazit 1 hrany svislé`);
    clean(d, 1);
    eqV(d.V, 8000 - 4 * 0.5 * 10, 1e-6);
    for (const v of ["zkosit 1 hrany svislé", "srazit 1x45° hrany svislé", "chamfer 1 edges vertical", "fase 1 kanten senkrecht"]) same(await shot(`${P}\nkvádr 40 20 10\n${v}`), d);
  });
});

describe("A18 metamorfní zkoušky – šablonovat, tažení", () => {
  const SECT = `${P}\nskica XY: obdélník 20 20\nskica XY odsazení 20: obdélník 10 10`;
  check("W01", "šablonovat", "dva čtvercové průřezy = komolý jehlan h/3·(A1+A2+√(A1A2)); text = prvek loft; lidské tvary", async () => {
    const d = await shot(`${SECT}\nprvek loft sketchIds=["Skica 1","Skica 2"]`);
    clean(d, 1);
    eqV(d.V, (20 / 3) * (400 + 100 + 200), 1e-4);
    for (const v of ['šablonovat "Skica 1" "Skica 2"', 'sablonuj skici "Skica 1" "Skica 2"', 'loft "Skica 1" "Skica 2"', 'ausformen "Skica 1" "Skica 2"']) same(await shot(`${SECT}\n${v}`), d);
    const e = await shot(`${SECT}\nšablonovat`);
    expect(e.errors[0]?.text).toMatch(/aspoň dvě skici/);
  });
  check("W02", "tažení", "kruh Ø10 po úsečce 50 = π·25·50; „tažení … po …“ = prvek sweep", async () => {
    const S = `${P}\nskica XY: kružnice 10\nskica XZ: úsečka 0 0 0 50`;
    const d = await shot(`${S}\nprvek sweep profileId="Skica 1" pathId="Skica 2"`);
    clean(d, 1);
    eqV(d.V, Math.PI * 25 * 50, 1e-4);
    for (const v of ['tažení "Skica 1" po "Skica 2"', 'tahnout "Skica 1" podel "Skica 2"', 'sweep "Skica 1" along "Skica 2"', 'ziehen "Skica 1" entlang "Skica 2"']) same(await shot(`${S}\n${v}`), d);
    const e = await shot(`${S}\ntažení`);
    expect(e.errors[0]?.text).toMatch(/profil a dráhu/);
  });
});

describe("A18 metamorfní zkoušky – uložení, STEP, sestava", () => {
  const PART = `${P}\nválec 60 10\ndíra 6 skrz v 20 0\npole kruhové 5\nzaoblit 1 hrany horní kruhové`;
  check("S01", "uložit / načíst", "uložení (JSON .mncad) a načtení = stejný model", async () => {
    const a = await shot(PART);
    clean(a, 1);
    const b = await shot(a.json);
    clean(b, 1);
    same(b, a);
  });
  check("S02", "export step", "STEP export a zpětné načtení = platné těleso, stejný objem a obálka", async () => {
    const a = await shot(`${PART}\nexport step "zkouska"`);
    clean(a, 1);
    const step = [...a.files.entries()].find(([n]) => /\.step$/i.test(n));
    expect(step, [...a.files.keys()].join(",")).toBeTruthy();
    const b = await shot(`otevřít "${step![0]}"`, { [step![0]]: step![1] });
    expect(b.errors).toEqual([]);
    expect(b.valid).toBe(true);
    expect(b.solids).toBe(1);
    eqV(b.V, a.V, 1e-5);
    eqBox(a, b, 1e-3);
  });
  check("A01", "sestava pole", "pole komponenty kruhové 4 = 4 × objem komponenty", async () => {
    const r = await shot(`nový díl Kolík\nválec 6 10\nnová sestava Sestava\nvložit "Kolík" v 30 0 0 ukotvit\nsestava pole "Kolík" kruhové 4`);
    expect(r.errors).toEqual([]);
    eqV(r.V, 4 * Math.PI * 9 * 10, 1e-5);
  });
  check("A02", "sestava otočení", "komponenta otočená o 360° = neotočená (obálka sestavy)", async () => {
    const a = await shot(`nový díl Hranol\nkvádr 20 10 5\nnová sestava S\nvložit "Hranol" v 10 0 0`);
    const b = await shot(`nový díl Hranol\nkvádr 20 10 5\nnová sestava S\nvložit "Hranol" v 10 0 0 otočení 0 0 360`);
    expect(b.errors).toEqual([]);
    eqV(a.V, b.V);
    eqBox(a, b, 1e-3);
    const c = await shot(`nový díl Hranol\nkvádr 20 10 5\nnová sestava S\nvložit "Hranol" v 10 0 0 otočení 0 0 90`);
    eqV(c.V, a.V);
    // otočení o 90° kolem Z prohodí rozměry obálky v X a Y
    const dx = (s: Shot, i: number) => s.bbox![1][i] - s.bbox![0][i];
    near(dx(c, 0), dx(a, 1));
    near(dx(c, 1), dx(a, 0));
  });
});
