/** RZ27-06, 07 – textové příkazy: celý skript skutečným enginem a jádrem (tvar → těleso, rozvin, soubory, výkres, plocha modelu) */
import { beforeAll, describe, expect, it } from "vitest";
import { setLang } from "../i18n";
import { memoryFileSource, type EngineHost, type MemoryFiles } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { finalizeReport } from "../engine/protocol";
import { runReport } from "../engine/run-protocol";
import { draftFromFile } from "../draft/io/files";
import { realHost } from "../w22/real-host";
import { parseAgentText } from "../agent";
import { parseDevelopLine } from "./parse";
import { defaults } from "./spec";

let host: () => EngineHost;
beforeAll(async () => {
  setLang("cs");
  host = await realHost();
}, 120_000);
const run = async (text: string, files: Record<string, Uint8Array> = {}) => {
  const ws = new MemoryWorkspace();
  const h = { ...host(), inputs: memoryFileSource(files) };
  const r = finalizeReport(await runReport(ws, text, h), { full: true });
  return { r, ws, bad: r.entries.filter((e) => e.level === "error" || e.level === "warn").map((e) => `${e.code} ${e.text}`), full: r.full ?? "", out: [...(h.files as MemoryFiles).files].map(([name, f]) => ({ ...f, name })) };
};
const one = (l: string) => parseDevelopLine(l, 1, (s) => `${s} 1`);
const data = (l: string) => {
  const o = one(l);
  if (o?.k !== "feature" || o.feature.type !== "ext") throw new Error("není prvek");
  return o.feature.data!;
};

describe("rozbor příkazu", () => {
  it("klíče, slova, čárka i tečka, volby česky / anglicky / německy", () => {
    expect(data("rozvin kužel d1=400 d2=200,5 h=300 t=1.5 šev=zámek 8 rozměry=vnitřní")).toMatchObject({ shape: "kuzel", d1: 400, d2: 200.5, h: 300, t: 1.5, seam: "lock", seamW: 8, ref: "inner" });
    expect(data("rozvin válec průměr 200 výška 300 tloušťka 2")).toMatchObject({ shape: "valec", d: 200, h: 300, t: 2 });
    expect(data("develop sphere d=300 method=gore n=8")).toMatchObject({ shape: "koule", method: "gore", n: 8 });
    expect(data("abwickeln kugel d=300 method=ringe n=6")).toMatchObject({ method: "band", n: 6 });
    expect(data('rozvin váza points="0 120; 80 200; 180 140" díly=pásy odchylka=0,5')).toMatchObject({ points: "0 120; 80 200; 180 140", method: "band", tol: 0.5 });
    expect(data("rozvin čtverec na kruh a=300 b=200 d=180 h=250 tabule=1250x2500")).toMatchObject({ shape: "ctverec", sheetW: 1250, sheetH: 2500 });
    expect(data("rozvin koleno d=200 ang=90 rs=300 seg=5 seamAngle=45")).toMatchObject({ seamPos: "angle", seamAngle: 45 });
    expect(one('rozvin kužel d1=400 název="Můj kužel"')).toMatchObject({ feature: { name: "Můj kužel" } });
    expect(data("rozvin kužel")).toMatchObject({ ...defaults("kuzel") });
    expect(one("rozvin export pdf A3")).toMatchObject({ cmd: { op: "export", format: "pdf", paper: "A3" } });
    expect(one('rozvin pdf 610x5000 "Kužel 1"')).toMatchObject({ cmd: { op: "export", format: "pdf", paper: "610x5000", name: "Kužel 1" } });
    expect(one("rozvin plocha F3 F5 t=2 k=0,4 export dxf")).toMatchObject({ cmd: { op: "face", faces: [2, 4], t: 2, k: 0.4, format: "dxf" } });
    expect(one("kvádr 10 10 10")).toBeNull();
    // anglicky a německy tak, jak to píše nápověda
    for (const l of ["develop status", "abwickeln status"]) expect(one(l), l).toMatchObject({ cmd: { op: "status" } });
    for (const l of ["develop drawing", "abwickeln zeichnung"]) expect(one(l), l).toMatchObject({ cmd: { op: "drawing" } });
    for (const l of ["develop face F3", "abwickeln fläche F3"]) expect(one(l), l).toMatchObject({ cmd: { op: "face", faces: [2] } });
    for (const l of ["develop shapes cone", "abwickeln formen kegel"]) expect(one(l), l).toMatchObject({ cmd: { op: "shapes", shape: "kuzel" } });
    expect(data('develop vase sketch="Profile"')).toMatchObject({ sketchId: "Profile" });
    expect(data('abwickeln vase skizze="Profil"')).toMatchObject({ sketchId: "Profil" });
  });
  it("chyby zápisu jsou srozumitelné a řádek neprojde tiše", () => {
    for (const [l, re] of [["rozvin krychle a=5", /nerozumím „krychle“/], ["rozvin kužel d9=5", /nemá rozměr „d9“/], ["rozvin kužel d1=x", /není číslo/], ["rozvin kužel d1=-5", /musí být/], ["rozvin kužel šev=lepený", /neznámá volba/], ["rozvin plocha", /chybí číslo plochy/], ["rozvin export docx", /dxf, svg nebo pdf/], ["rozvin kužel d1=400 d2=", /číslo/]] as const) expect(() => one(l), l).toThrow(re);
    expect(parseAgentText("rozvin krychle").errors.length).toBe(1);
  });
});

describe("běh skriptu", () => {
  it("každý tvar: těleso se postaví, stav vypíše přesnost, bez chyb", async () => {
    const x = await run(["válec cut=30", "kužel", "trychtýř", "výstředný", "čtverec", "přechod", "koleno", "odbočka", "kalhoty", "koule", "váza"].map((s, i) => `nový díl "D${i}"\nrozvin ${s} t=1 tabule=6000x3000\nrozvin stav`).join("\n"));
    expect(x.bad).toEqual([]);
    expect(x.full.match(/Rozvin je přesný/g)?.length).toBe(9);
    expect(x.full.match(/Rozvin je přibližný/g)?.length).toBe(2);
    expect(x.r.docs!.length).toBeGreaterThanOrEqual(11);
  }, 180_000);
  it("soubory: DXF, SVG, PDF 1:1; stará akce sheet.dxf dá týž rozvin; výkres = nová záložka", async () => {
    const x = await run('nový díl "Kužel"\nrozvin kužel d1=400 d2=200 h=300 t=1 seam=lap seamW=10\nrozvin export dxf\nrozvin export svg\nrozvin export pdf A3\nakce sheet.dxf\nakce tabulka ohybů\nrozvin výkres');
    expect(x.bad).toEqual([]);
    const names = x.out.map((f) => f.name);
    expect(names.filter((n) => /_rozvin.*\.dxf$/.test(n)).length).toBe(2);
    expect(names.some((n) => /_rozvin\.svg$/.test(n)) && names.some((n) => /_rozvin\.pdf$/.test(n))).toBe(true);
    const cut = x.out.filter((f) => /\.dxf$/.test(f.name)).map((f) => draftFromFile("a.dxf", f.data as Uint8Array).model.entities.filter((e) => e.layer === "OBRYS"));
    expect(cut[0].length).toBe(1);
    expect(cut[1].length).toBe(1);
    expect(x.full).toMatch(/2D výkres „.*rozvin“ v nové záložce/);
  }, 120_000);
  it("STEP tam a zpět: plášť kuželu ze souboru STEP se rozvine stejně jako původní tvar", async () => {
    const a = await run('nový díl "Kužel"\nrozvin kužel d1=400 d2=200 h=300 t=1\nrozvin stav\nexport step');
    expect(a.bad).toEqual([]);
    const step = a.out.find((f) => /\.step$/i.test(f.name))!.data as Uint8Array;
    // vnější plášť: π · (r1 + r2) · délka strany
    const area = Math.PI * 300 * Math.hypot(100, 300);
    const got: number[] = [];
    for (const f of [1, 2, 3, 4]) {
      const x = await run(`otevřít "cizi.step"\nrozvin plocha F${f}`, { "cizi.step": step });
      expect(x.bad).toEqual([]);
      expect(x.full).toMatch(/exact=yes/);
      got.push(Number(x.full.match(/ area=(\d+)/)![1]));
    }
    expect(Math.abs(Math.max(...got) - area)).toBeLessThan(5);
  }, 120_000);
  it("změna rozměru změní těleso i rozvin; tvar větší než tabule = upozornění", async () => {
    const x = await run('nový díl "K"\nrozvin válec d=200 h=300 t=1\nrozvin stav\nupravit "Válec (i šikmo seříznutý) 1" d=1000 h=900\nrozvin stav');
    expect(x.full).toMatch(/628|625/);
    expect(x.full).toMatch(/3138/);
    expect(x.bad.join()).toMatch(/nevejde/);
  }, 120_000);
  it("profil ze skici: rovné čáry = přesné kužele, oblouk = přibližně; špatná skica = česká chyba", async () => {
    const a = await run('nový díl "V"\nskica XZ název "Profil": čára 60 0 100 80 70 180 otevřená\nrozvin váza skica="Profil" t=1 method=band\nrozvin stav');
    expect(a.bad).toEqual([]);
    expect(a.full).toMatch(/Rozvin je přesný/);
    const b = await run('nový díl "V"\nskica XZ název "Profil": čára 60 0 100 80 70 40 otevřená\nrozvin váza skica="Profil" t=1');
    expect(b.bad.join()).toMatch(/pořád stoupat/);
  }, 120_000);
  it("plocha modelu: válec přesně, koule přibližně s procenty", async () => {
    const a = await run('nový díl "A"\nválec 100 80\nrozvin plocha F1 F2 F3\nrozvin plocha F1 export dxf');
    expect(a.full).toMatch(/exact=/);
    const b = await run('nový díl "B"\nkoule 200\nrozvin plocha F1');
    expect(b.full).toMatch(/PŘIBLIŽNÝ/);
    expect(b.full).not.toMatch(/exact=yes/);
    const c = await run('nový díl "C"\nkvádr 10 10 10\nrozvin plocha F99');
    expect(c.bad.join()).toMatch(/plocha F99 v modelu není/);
    const e = await run('nový díl "E"\nkvádr 10 10 10\nrozvin stav');
    expect(e.bad.join()).toMatch(/žádný stáčený tvar/);
  }, 120_000);
});
