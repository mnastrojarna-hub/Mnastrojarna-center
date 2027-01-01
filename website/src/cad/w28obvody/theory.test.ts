/**
 * LT28-04: výpočet obvodu proti přesným řešením. Očekávaná čísla jsou uzavřené vzorce z učebnic elektrotechniky napsané přímo
 * v testu (řešení diferenciální rovnice, fázory počítané rukou, Millmanova věta), nikdy hodnota z téhož programu.
 */
import { appendFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCircuitLine } from "./parse";
import { solveCircuit, type Result } from "./solve";
import type { Net } from "./net";

const run = (text: string): Result => solveCircuit(parseCircuitLine(`obvod ${text}`)!.net);
const u = (r: Result, n: string) => r.nodes.find((x) => x.name === n)!.u;
const el = (r: Result, n: string) => r.els.find((x) => x.name === n)!;
/** poměrná odchylka od přesné hodnoty; `of` = k čemu se vztahuje (rozsah děje), když přesná hodnota prochází nulou */
function close(what: string, got: number, want: number, tol = 1e-3, of = Math.abs(want)) {
  const d = Math.abs(got - want) / of;
  if (process.env.OBVOD_ODCHYLKY) appendFileSync(process.env.OBVOD_ODCHYLKY, `${what}\t${got}\t${want}\t${(100 * d).toExponential(2)} %\n`);
  expect(d, `${what}: ${got}, přesně ${want}`).toBeLessThan(tol);
}

describe("stejnosměrný stav", () => {
  it("dělič napětí a můstek (Théveninova věta)", () => {
    const a = run("U1 A 0 24 V; R1 A B 100; R2 B 0 300");
    close("dělič 24 V 100/300", u(a, "B"), (24 * 300) / 400, 1e-9);
    close("dělič proud", el(a, "R1").i, 24 / 400, 1e-9);
    // nevyvážený můstek s příčkou 50 Ω: Uth = 10·(300/400 − 400/600), Rth = 100∥300 + 200∥400
    const b = run("U1 A 0 10 V; R1 A B 100; R3 B 0 300; R2 A D 200; R4 D 0 400; R5 B D 50");
    const [Uth, Rth] = [10 * (300 / 400 - 400 / 600), (100 * 300) / 400 + (200 * 400) / 600];
    close("můstek proud příčkou", el(b, "R5").i, Uth / (Rth + 50), 1e-9);
    close("můstek vyvážený", el(run("U1 A 0 10 V; R1 A B 100; R3 B 0 300; R2 A D 200; R4 D 0 600; R5 B D 50"), "R5").i, 0, 1e-9, 1);
  });
  it("zdroj proudu do uzlu, vnitřní odpor zdroje, bilance výkonu", () => {
    close("zdroj proudu 2 A na 5 Ω", u(run("I1 A 0 2 A; R1 A 0 5"), "A"), 10, 1e-9);
    const r = run("U1 A 0 12 V Ri 0,1; R1 A 0 1,1");
    close("zdroj s Ri", u(r, "A"), (12 * 1.1) / 1.2, 1e-9);
    close("výkon na svorkách", r.balance.source, 11 * 10, 1e-9);
    expect(r.balance.err).toBeLessThan(1e-9);
  });
});

describe("přechodné děje proti řešení diferenciální rovnice", () => {
  it("RC nabíjení a vybíjení", () => {
    for (const k of [0.1, 1, 3, 7]) close(`RC nabíjení ${k} τ`, u(run(`U1 A 0 10 V; R1 A B 1k; C1 B 0 1 uF; čas ${k} ms`), "B"), 10 * (1 - Math.exp(-k)));
    close("RC vybíjení 2 τ", u(run("C1 B 0 1 uF počátek 5 V; R1 B 0 1k; čas 2 ms"), "B"), 5 * Math.exp(-2));
    // sepnutí v 1 ms, rozepnutí ve 3 ms do vybíjecího odporu 1 kΩ: τ nabíjení 0,5 ms na 5 V, vybíjení 1 ms
    const top = 5 * (1 - Math.exp(-2 / 0.5));
    close("RC se spínačem", u(run("U1 A 0 10 V; S1 A K sepnout 1 ms rozepnout 3 ms; R1 K B 1k; C1 B 0 1 uF; R2 B 0 1k; čas 5 ms"), "B"), top * Math.exp(-2));
  });
  it("RL: zapnutí stejnosměrného a střídavého napětí", () => {
    for (const k of [0.5, 2, 6]) close(`RL ${k} τ`, el(run(`U1 A 0 12 V; L1 A 0 20 mH R 4; čas ${k * 5} ms`), "L1").i, 3 * (1 - Math.exp(-k)));
    // i = Î·[sin(ωt − φ) + sin φ · e^(−t/τ)]
    const [R, L, w, T] = [2, 0.02, 2 * Math.PI * 50, 0.013];
    const fi = Math.atan2(w * L, R);
    const top = (230 * Math.SQRT2) / Math.hypot(R, w * L);
    const r = run("U1 A 0 230 V 50 Hz; L1 A 0 20 mH R 2; čas 13 ms");
    close("RL na střídavém napětí", el(r, "L1").i, top * (Math.sin(w * T - fi) + Math.sin(fi) * Math.exp((-T * R) / L)), 1e-3, top);
  });
  it("RLC podtlumený, kritický a přetlumený, v několika časech", () => {
    const [L, C] = [1e-3, 1e-6];
    for (const [what, R, text] of [["podtlumený", 10, "10"], ["kritický", 2 * Math.sqrt(L / C), "63,2455532033676"], ["přetlumený", 200, "200"]] as const) {
      const [a, w0] = [R / (2 * L), 1 / Math.sqrt(L * C)];
      const exact = (t: number): number => {
        if (what === "kritický") return 10 * (1 - Math.exp(-w0 * t) * (1 + w0 * t));
        if (what === "podtlumený") {
          const w = Math.sqrt(w0 * w0 - a * a);
          return 10 * (1 - Math.exp(-a * t) * (Math.cos(w * t) + (a / w) * Math.sin(w * t)));
        }
        const d = Math.sqrt(a * a - w0 * w0);
        const [s1, s2] = [-a + d, -a - d];
        return 10 * (1 + (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s1 - s2));
      };
      for (const us of [20, 60, 150, 400, 1200]) {
        const r = run(`U1 A 0 10 V; R1 A B ${text}; L1 B D 1 mH; C1 D 0 1 uF; čas ${us} us`);
        close(`RLC ${what} ${us} µs`, u(r, "D"), exact(us * 1e-6), 1e-3, 10);
        expect(r.run!.balance.err, `${what} energie`).toBeLessThan(1e-4);
      }
    }
    // překmit podtlumeného: 1 + e^(−απ/ω)
    const w = Math.sqrt(1e9 - 25e6);
    close("RLC překmit", run("U1 A 0 10 V; R1 A B 10; L1 B D 1 mH; C1 D 0 1 uF; čas 1 ms").nodes.find((n) => n.name === "D")!.max!, 10 * (1 + Math.exp((-5000 * Math.PI) / w)));
  });
  it("dvě cívky v sérii a trojice kondenzátorů (stavy vázané zapojením)", () => {
    close("L1+L2 v sérii", el(run("U1 A 0 10 V; L1 A B 3 mH; L2 B D 7 mH; R1 D 0 10; čas 2 ms"), "L2").i, 1 - Math.exp(-2));
    close("C trojúhelník", u(run("U1 A 0 10 V; R1 A B 1k; C1 B 0 1 uF; C2 B D 2 uF; C3 D 0 2 uF; čas 2 ms"), "B"), 10 * (1 - Math.exp(-1)));
  });
  it("obdélník: efektivní hodnota U·√střída, průměr U·střída; spuštění z ustáleného stavu", () => {
    const r = run("U1 A 0 obdélník 24 V 1 kHz střída 25; R1 A 0 12; čas 10 ms");
    close("obdélník efektivní", el(r, "R1").rms!, 2 * 0.5);
    const s = run("U1 A 0 10 V; S1 A B rozepnout 1 ms; R1 B D 1k; C1 D 0 1 uF; R2 D 0 1k; od ustáleného; čas 3 ms");
    close("start z ustáleného stavu", u(s, "D"), 5 * Math.exp(-2));
    // střídavý ustálený stav jako začátek: žádný přechodný děj, jen sinusovka
    const q = run("U1 A 0 10 V 50 Hz fáze 30; R1 A B 1k; C1 B 0 1 uF; od ustáleného; čas 7 ms");
    const x = 2 * Math.PI * 50 * 1e-3;
    close("střídavý start", u(q, "B"), ((10 * Math.SQRT2) / Math.hypot(1, x)) * Math.sin(2 * Math.PI * 50 * 0.007 + Math.PI / 6 - Math.atan(x)), 1e-3, 14);
  });
  it("energie: nabití kondenzátoru přes odpor vezme ze zdroje CU², polovina je teplo", () => {
    const b = run("U1 A 0 10 V; R1 A B 1k; C1 B 0 1 uF; čas 30 ms").run!.balance;
    close("energie zdroje", b.source, 1e-4);
    close("teplo", b.heat, 0.5e-4);
    close("zásoba", b.stored, 0.5e-4);
  });
});

describe("střídavý stav proti fázorům", () => {
  it("sériová rezonance a jalový výkon", () => {
    // f0 = 1/(2π√LC), Q = ω0·L/R
    const f0 = 1 / (2 * Math.PI * Math.sqrt(1e-2 * 1e-5));
    const r = run(`U1 A 0 10 V ${f0} Hz; R1 A B 10; L1 B D 10 mH; C1 D 0 10 uF`);
    close("rezonance proud", el(r, "R1").i, 1);
    close("rezonance UC = Q·U", u(r, "D"), 10 * Math.sqrt(1e-2 / 1e-5) / 10);
    const z = run("U1 A 0 230 V 50 Hz; R1 A B 30; L1 B 0 100 mH");
    const X = 2 * Math.PI * 50 * 0.1;
    close("RL proud", el(z, "R1").i, 230 / Math.hypot(30, X));
    close("RL jalový výkon", el(z, "L1").q!, (230 / Math.hypot(30, X)) ** 2 * X);
    close("RL fáze zdroje", -el(z, "U1").q! / -el(z, "U1").p, X / 30);
    close("spotřebič ze štítku: činný výkon", el(run("U1 A 0 230 V 50 Hz; Z1 A 0 2 kW 230 V cos 0,8"), "Z1").p, 2000);
    close("spotřebič ze štítku: proud", el(run("U1 A 0 230 V 50 Hz; Z1 A 0 2 kW 230 V cos 0,8"), "Z1").i, 2000 / 230 / 0.8);
  });
  it("trojfázová souměrná a nesouměrná zátěž (Millmanova věta)", () => {
    const a = run("G1 L1 L2 L3 N 400 V 50 Hz; R1 L1,L2,L3 N 10");
    close("hvězda fázový proud", el(a, "R1.2").i, 400 / Math.sqrt(3) / 10);
    close("hvězda výkon", a.balance.load, 400 ** 2 / 10);
    close("trojúhelník výkon", run("G1 L1 L2 L3 N 400 V 50 Hz; R1 L1,L2,L3 L2,L3,L1 10").balance.load, (3 * 400 ** 2) / 10);
    // 10, 20, 40 Ω: proud středním vodičem √(a²+b²+c²−ab−bc−ca)
    const [x, y, z] = [10, 20, 40].map((R) => 400 / Math.sqrt(3) / R);
    const In = Math.sqrt(x * x + y * y + z * z - x * y - y * z - z * x);
    const b = run("G1 L1 L2 L3 N 400 V 50 Hz; R1 L1 S 10; R2 L2 S 20; R3 L3 S 40; S1 S N sepnuto");
    close("nesouměrná: střední vodič", el(b, "S1").i, In);
    const c = run("G1 L1 L2 L3 N 400 V 50 Hz; R1 L1 S 10; R2 L2 S 20; R3 L3 S 40");
    close("bez středního vodiče: posun uzlu", u(c, "S"), In / (1 / 10 + 1 / 20 + 1 / 40));
  });
  it("transformátor a úbytek na vedení", () => {
    const t = run("U1 A 0 230 V 50 Hz; T1 A 0 B 0 230/24; R1 B 0 4,8");
    close("sekundár napětí", u(t, "B"), 24);
    close("primár proud", el(t, "U1").i, (5 * 24) / 230);
    // měď 1/58 Ω·mm²/m, 2×25 m, 1,5 mm², 20 °C; 70 °C = ×(1 + 0,00393·50)
    const R20 = 50 / 58 / 1.5;
    const w = run("U1 A 0 24 V; W1 A B 2x25 m 1,5 mm2 20 °C; R1 B 0 2; dovoleno 3 %");
    close("úbytek 20 °C", w.drop!.u, (24 * R20) / (R20 + 2));
    expect(w.checks.find((c) => c.id === "drop")?.state).toBe("bad");
    const h = run("U1 A 0 24 V; W1 A B 25 m 1,5 mm2; R1 B C 2; W2 C 0 25 m 1,5 mm2");
    close("úbytek 70 °C tam a zpět", h.drop!.pct, (100 * R20 * 1.1965) / (R20 * 1.1965 + 2));
  });
});

describe("motory", () => {
  it("rozběh stejnosměrného motoru: čekání na moment, pak řešení 2. řádu", () => {
    const [U, R, k, J, M] = [24, 0.5, 0.05, 1e-4, 0.3];
    const wn = (k * U - R * M) / (k * k);
    for (const [mH, what] of [[2, "přetlumený"], [4, "podtlumený"]] as const) {
      // stojí, dokud k·i < M: t1 = −(L/R)·ln(1 − M·R/(k·U)); pak J·L·ω'' + J·R·ω' + k²·ω = k·U − R·M, ω(0) = ω'(0) = 0
      const L = mH / 1000;
      const t1 = (-L / R) * Math.log(1 - (M * R) / (k * U));
      const a = R / (2 * L);
      const q = (k * k) / (J * L) - a * a;
      const w = Math.sqrt(Math.abs(q));
      const [s1, s2] = [-a + w, -a - w];
      const exact = (t: number) => (q > 0 ? wn * (1 - Math.exp(-a * t) * (Math.cos(w * t) + (a / w) * Math.sin(w * t))) : wn * (1 + (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s1 - s2)));
      for (const ms of [5, 10, 25, 80]) close(`rozběh motoru ${what} ${ms} ms`, run(`U1 A 0 24 V; M1 A 0 dc R 0,5 L ${mH} mH k 0,05 J 1e-4 zátěž 0,3 Nm; čas ${ms} ms`).motors[0].rpm, (exact(ms / 1000 - t1) * 30) / Math.PI, 1e-3, (wn * 30) / Math.PI);
    }
    // bez indukčnosti: ω = ω0·(1 − e^(−t/τ)), τ = R·J/k²
    close("motor bez L", run("U1 A 0 24 V; M1 A 0 dc R 0,5 k 0,05 J 1e-4; čas 20 ms").motors[0].rpm, ((24 / k) * (1 - Math.exp(-0.02 / ((R * J) / k ** 2))) * 30) / Math.PI);
    const e = run("U1 A 0 24 V; M1 A 0 dc R 0,5 L 2 mH k 0,05 J 1e-4 zátěž 0,3 Nm; čas 80 ms").run!.balance;
    expect(e.err).toBeLessThan(1e-4);
  });
  it("ustálený stav, štítek a motor, který zátěž neutáhne", () => {
    const m = run("U1 A 0 24 V; M1 A 0 dc 24 V 5 A 3000 ot/min R 0,5 zátěž 0,3 Nm").motors[0];
    const k = (24 - 2.5) / ((3000 * Math.PI) / 30);
    close("motor ze štítku", m.rpm, (((24 - (0.5 * 0.3) / k) / k) * 30) / Math.PI);
    const s = run("U1 A 0 2 V; M1 A 0 dc R 0,5 k 0,05 zátěž 0,3 Nm");
    expect(s.motors[0]).toMatchObject({ stall: true, rpm: 0 });
    close("stojící motor: proud U/R", s.motors[0].i, 4);
    expect(s.checks[0]).toMatchObject({ state: "bad" });
  });
  it("asynchronní motor: jmenovitý bod = štítek, jiná zátěž = Klossův vztah, přehozené fáze obrátí chod", () => {
    const G = "G1 L1 L2 L3 N 400 V 50 Hz; ";
    const plate = "async 4 kW 400 V 8,2 A 1440 ot/min cos 0,83 přetížitelnost 2,5";
    const a = run(`${G}M1 L1 L2 L3 ${plate}`);
    close("štítek proud", a.motors[0].i, 8.2);
    close("štítek otáčky", a.motors[0].rpm, 1440);
    close("štítek výkon", a.motors[0].mech, 4000);
    close("štítek účiník", el(a, "M1").p / Math.hypot(el(a, "M1").p, el(a, "M1").q!), 0.83);
    // M/Mk = 2/(s/sk + sk/s)
    const [sn, m] = [0.04, 2.5];
    const sk = sn * (m + Math.sqrt(m * m - 1));
    const y = m / 1.5;
    close("Kloss při 150 %", a.motors.length ? run(`${G}M1 L1 L2 L3 ${plate} zátěž 150 %`).motors[0].slip! : 0, sk * (y - Math.sqrt(y * y - 1)));
    expect(run(`${G}M1 L2 L1 L3 ${plate}`).motors[0]).toMatchObject({ reverse: true });
    close("obrácený chod", run(`${G}M1 L2 L1 L3 ${plate}`).motors[0].rpm, -1440);
    expect(run(`${G}M1 L1 L2 L3 ${plate} zátěž 300 %`).motors[0].stall).toBe(true);
  });
});

describe("připraveno na nelineární prvky (LT28-05)", () => {
  it("prvek i = 0,6·v² za odporem 1 Ω: v + 0,6·v² = 10, kladný kořen kvadratické rovnice", () => {
    const net: Net = {
      ground: "0", ambient: 30,
      els: [{ k: "U", name: "U1", a: "A", b: "0", src: { k: "dc", v: 10 }, r: 0, l: 0 }, { k: "R", name: "R1", a: "A", b: "B", r: 1 }, { k: "R", name: "R2", a: "B", b: "0", r: 1e9 }],
      nonlinear: (at) => [(x, f, j) => (f(at("B"), 0.6 * x[at("B")] * Math.abs(x[at("B")])), j(at("B"), at("B"), 1.2 * Math.abs(x[at("B")]) + 1e-9))],
    };
    close("Newtonova metoda", u(solveCircuit(net), "B"), (-1 + Math.sqrt(1 + 24)) / 1.2, 1e-6);
    close("totéž v čase", u(solveCircuit({ ...net, time: 1e-3 }), "B"), (-1 + Math.sqrt(25)) / 1.2, 1e-6);
  });
});
