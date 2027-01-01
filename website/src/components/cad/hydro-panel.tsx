"use client";
/**
 * Okno Hydraulika (vlna 28, LT28-02): válec v čase, servo s řízením polohy, akumulátor, tlakový ráz a sled kroků. Pole okna se skládají
 * rovnou do řádku příkazu `hydraulika …`, takže okno a text počítají vždy totéž; počítá se ve vlastním vlákně po každé změně.
 */
import { useMemo, useState } from "react";
import { getLang, tr } from "@/cad/i18n";
import { OIL0, parseHydroLine, type HydroCmd } from "@/cad/w28hydro/parse";
import { askHydro } from "@/cad/w28hydro/view";
import { stepText, type Step } from "@/cad/w28pneu/steps";
import { VG } from "@/cad/w28potrubi/fluid";
import { AnswerView, IDS, More, StepEditor, STEPS0, useAnswer } from "./motion-answer";
import { Num } from "./props";
import { Field, FloatPanel, Segmented, selectCls, Toggle } from "./ui";

/** délky v mm a m, tlaky v bar, průtoky v l/min, objemy v l; 0 = nezadáno */
type Source = { p: number; q: number; comp: boolean; valve: number; drop: number; shift: number; line: "" | "hadice" | "trubka"; d: number; len: number; acc: number; pre: number; vg: number; t: number; air: number; back: number };
type Cyl = { D: number; d: number; stroke: number; mass: number; f: number; pull: boolean; angle: number };
type One = Cyl & { type: "4/2" | "4/3" | "3/2"; stop: number; soft: number; thrOut: number; thrIn: number; leak: number; limit: number; impact: number; pmax: number; rate: number };
type Servo = Cyl & { valve: number; drop: number; hz: number; zeta: number; from: number; to: number; gain: number; band: number; limit: number };
type Acc = { V: number; p0: number; from: number; to: number; by: "clona" | "průtok"; d: number; q: number; need: number; gas: "" | "adiabaticky" | "izotermicky"; limit: number };
type Surge = { kind: "trubka" | "hadice"; d: number; l: number; wall: number; q: number; p: number; close: number; limit: number };
type Tab = "cylinder" | "servo" | "acc" | "surge" | "steps";
const SOURCE: Source = { p: 160, q: 40, comp: false, valve: 60, drop: 5, shift: 30, line: "hadice", d: 12, len: 2, acc: 0, pre: 90, vg: OIL0.vg, t: OIL0.t, air: OIL0.air * 100, back: 0 };
const CYL: Cyl = { D: 63, d: 36, stroke: 400, mass: 200, f: 20, pull: false, angle: 0 };
const ONE: One = { ...CYL, type: "4/2", stop: 200, soft: 0, thrOut: 0, thrIn: 0, leak: 0, limit: 0, impact: 0, pmax: 0, rate: 0 };
const SERVO: Servo = { ...CYL, f: 0, valve: 40, drop: 70, hz: 60, zeta: 0.7, from: 100, to: 300, gain: 15, band: 0.5, limit: 0 };
const ACC: Acc = { V: 10, p0: 90, from: 160, to: 100, by: "clona", d: 5, q: 60, need: 0, gas: "", limit: 0 };
const SURGE: Surge = { kind: "trubka", d: 12, l: 10, wall: 1.5, q: 40, p: 100, close: 5, limit: 200 };

/** slovo s hodnotou, když je zadaná */
const w = (k: string, v: number, unit = ""): string => (v ? `${k} ${v}${unit && ` ${unit}`}` : "");
const oil = (s: Source): string => [s.vg !== OIL0.vg || s.t !== OIL0.t ? `olej ${s.vg} ${s.t} °C` : "", s.air !== OIL0.air * 100 ? `vzduch ${s.air} %` : ""].join(" ");
const source = (s: Source): string => [`tlak ${s.p} bar čerpadlo ${s.q} l/min`, s.comp ? "regulace" : "", s.acc ? `akumulátor ${s.acc} l plnicí ${s.pre} bar` : "", w("protitlak", s.back, "bar"), oil(s)].join(" ");
const pipe = (s: Source): string => (s.line && s.d && s.len ? `${s.line} ${s.d} délka ${s.len}` : "");
const body = (c: Cyl): string => [`${c.D}/${c.d} zdvih ${c.stroke}`, `hmotnost ${c.mass}`, c.f ? `síla ${c.f} kN${c.pull ? " tahem" : ""}` : "", w("sklon", c.angle)].join(" ");
const valve = (s: Source, type: string): string => `${s.valve ? `rozvaděč ${type}${type ? " " : ""}${s.valve} l/min ${s.drop || 5} bar` : ""} ${w("přestavení", s.shift, "ms")}`;
const tidy = (...a: string[]): string => `hydraulika ${a.join(" ")}`.replace(/\s+/g, " ").trim();
const oneLine = (s: Source, c: One): string => tidy("válec", body(c), source(s), c.type === "4/2" || !s.valve ? valve(s, "") : c.type === "3/2" ? valve(s, "3/2") : valve(s, "4/3 zavřený"), c.type === "3/2" && !s.valve ? "jednočinný" : "", pipe(s),
  w("škrcení vysouvání", c.thrOut, "l/min 10 bar"), w("škrcení zasouvání", c.thrIn, "l/min 10 bar"), w("tlumení", c.soft), w("netěsnost", c.leak, "l/min"), c.type === "4/3" && s.valve ? w("zastavit", c.stop) : "",
  w("dovoleno", c.limit, "s"), w("dopad", c.impact, "m/s"), w("nejvýš", c.pmax, "bar"), w("cykly", c.rate, "/min"));
const servoLine = (s: Source, c: Servo): string => tidy("servo", body(c), source(s), `ventil ${c.valve} l/min ${c.drop} bar`, `frekvence ${c.hz} Hz útlum ${c.zeta}`, pipe(s), `z ${c.from} na ${c.to} zesílení ${c.gain}`, w("přesnost", c.band), w("dovoleno", c.limit, "s"));
const accLine = (s: Source, c: Acc): string => tidy(`akumulátor ${c.V} l plnicí ${c.p0} bar z ${c.from} bar na ${c.to} bar`, c.by === "clona" ? w("clona", c.d) : w("průtok", c.q, "l/min"), w("potřeba", c.need, "l"), c.gas, oil(s), w("dovoleno", c.limit, "s"));
const surgeLine = (s: Source, c: Surge): string => tidy(`ráz ${c.kind} ${c.d} délka ${c.l}`, c.kind === "trubka" ? w("stěna", c.wall) : "", `průtok ${c.q} l/min tlak ${c.p} bar`, w("zavření", c.close, "ms"), oil(s), w("dovoleno", c.limit, "bar"));
const stepLine = (s: Source, cyls: readonly Cyl[], seq: readonly Step[], wait: number, limit: number): string =>
  seq.length ? tidy("kroky", seq.map((q, i) => stepText(q) + (wait && i < seq.length - 1 ? ` prodleva ${wait} s` : "")).join(" "), source(s), valve(s, ""), pipe(s), w("dovoleno", limit, "s"), cyls.map((c, i) => `válec ${IDS[i]} ${body(c)}`).join(" ")) : "";

const ask = (cmd: HydroCmd, signal: AbortSignal) => askHydro({ cmd, lang: getLang(), width: 420 }, signal);

export function HydroPanel({ run, onClose }: { run: (line: string) => unknown; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("cylinder");
  const [src, setSrc] = useState<Source>(SOURCE);
  const [one, setOne] = useState<One>(ONE);
  const [servo, setServo] = useState<Servo>(SERVO);
  const [acc, setAcc] = useState<Acc>(ACC);
  const [surge, setSurge] = useState<Surge>(SURGE);
  const [cyls, setCyls] = useState<Cyl[]>([CYL, { ...CYL, D: 40, d: 22, stroke: 200, mass: 50, f: 5 }]);
  const [seq, setSeq] = useState<Step[]>(STEPS0);
  const [wait, setWait] = useState(0);
  const [limit, setLimit] = useState(0);
  const [graph, setGraph] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 420 : Math.min(420, window.innerWidth - 16)));
  const line = tab === "cylinder" ? oneLine(src, one) : tab === "servo" ? servoLine(src, servo) : tab === "acc" ? accLine(src, acc) : tab === "surge" ? surgeLine(src, surge) : stepLine(src, cyls, seq, wait, limit);
  const read = useMemo((): { cmd: HydroCmd | null; err: string | null } => {
    try {
      return { cmd: line ? parseHydroLine(line) : null, err: null };
    } catch (e) {
      // neúplné zadání: věta bez názvu příkazu a bez vzoru zápisu
      return { cmd: null, err: (e as Error).message.replace(/^[^:]+: /, "").replace(/ – .*$/, "") };
    }
  }, [line]);
  const got = useAnswer(read.cmd, line, ask, "hydro-panel.solve");
  const answer = read.err ? { view: null, err: read.err, busy: false } : got;
  const { view, err, busy } = answer;

  const N = (label: string, v: number, on: (x: number) => void, suffix: string, o: { step?: number; min?: number; max?: number; hint?: string } = {}) => <Num label={label} suffix={suffix} length={false} min={0} value={v} onChange={on} {...o} />;
  const S = (p: Partial<Source>) => setSrc((o) => ({ ...o, ...p }));
  const O = (p: Partial<One>) => setOne((o) => ({ ...o, ...p }));
  const V = (p: Partial<Servo>) => setServo((o) => ({ ...o, ...p }));
  const A = (p: Partial<Acc>) => setAcc((o) => ({ ...o, ...p }));
  const R = (p: Partial<Surge>) => setSurge((o) => ({ ...o, ...p }));
  const grid = "grid grid-cols-2 gap-x-2";
  const cylinder = (c: Cyl, on: (p: Partial<Cyl>) => void) => (
    <>
      {N(tr("Průměr pístu"), c.D, (D) => on({ D }), "mm")}
      {N(tr("Průměr pístnice"), c.d, (d) => on({ d }), "mm")}
      {N(tr("Zdvih"), c.stroke, (stroke) => on({ stroke }), "mm", { step: 10 })}
      {N(tr("Hmotnost břemene"), c.mass, (mass) => on({ mass }), "kg", { step: 50 })}
      {N(tr("Síla proti pohybu"), c.f, (f) => on({ f }), "kN", { step: 5 })}
    </>
  );
  const load = (c: Cyl, on: (p: Partial<Cyl>) => void) => N(tr("Sklon (90 = vysouvá nahoru)"), c.angle, (angle) => on({ angle }), "°", { min: -90, max: 90, step: 15 });
  const pump = (
    <>
      {N(tr("Tlak čerpadla"), src.p, (p) => S({ p }), "bar", { step: 10 })}
      {N(tr("Průtok čerpadla"), src.q, (q) => S({ q }), "l/min", { step: 5 })}
    </>
  );
  const ways = (
    <>
      {N(tr("Průtok rozvaděče (0 = neznámý)"), src.valve, (v) => S({ valve: v }), "l/min", { step: 5 })}
      {N(tr("při ztrátě na hraně"), src.drop, (drop) => S({ drop }), "bar")}
    </>
  );
  const pipes = (
    <>
      <Field label={tr("Vedení k válci")}>
        <select className={selectCls} value={src.line} onChange={(e) => S({ line: e.target.value as Source["line"] })}>
          <option value="">{tr("rozvaděč přímo na válci")}</option>
          <option value="hadice">{tr("hadice")}</option>
          <option value="trubka">{tr("ocelová trubka")}</option>
        </select>
      </Field>
      {src.line && N(tr("Vnitřní průměr vedení"), src.d, (d) => S({ d }), "mm")}
      {src.line && N(tr("Délka vedení"), src.len, (len) => S({ len }), "m", { step: 0.5 })}
      {tab !== "servo" && N(tr("Přestavení rozvaděče"), src.shift, (shift) => S({ shift }), "ms", { step: 10 })}
    </>
  );
  const fluid = (
    <>
      <Field label={tr("Olej ISO VG")}>
        <select className={selectCls} value={src.vg} onChange={(e) => S({ vg: Number(e.target.value) })}>
          {VG.filter((v) => v <= 150).map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
      </Field>
      {N(tr("Teplota oleje"), src.t, (t) => S({ t }), "°C", { step: 5, min: -10, max: 120 })}
      {N(tr("Vzduch v oleji"), src.air, (air) => S({ air }), "%", { step: 0.5, max: 20 })}
    </>
  );
  const unit = (
    <>
      {N(tr("Akumulátor (0 = bez)"), src.acc, (v) => S({ acc: v }), "l")}
      {src.acc > 0 && N(tr("Plnicí tlak dusíku"), src.pre, (pre) => S({ pre }), "bar", { step: 10 })}
      {N(tr("Protitlak v odpadu"), src.back, (back) => S({ back }), "bar")}
      {fluid}
    </>
  );
  const comp = <Toggle label={tr("Čerpadlo s regulací tlaku")} checked={src.comp} onChange={(v) => S({ comp: v })} />;

  return (
    <FloatPanel winId="hydro" title={tr("Hydraulika v čase")} icon="hydro" tone="tool" onClose={onClose} width={width}>
      <div data-hydro-panel data-hydro-state={busy ? "busy" : err ? "error" : (view?.verdict.state ?? "empty")} data-hydro-time={view?.time} data-hydro-line={line} className={phone ? "max-h-[56vh] overflow-y-auto pr-1" : "max-h-[72vh] overflow-y-auto pr-1"}>
        {/* pět karet: šířka podle slova, ať se „Akumulátor“ neláme */}
        <div className="[&_.cad-seg-btn]:!flex-auto">
          <Segmented size="sm" value={tab} options={[{ v: "cylinder", l: tr("Válec") }, { v: "servo", l: tr("Servo") }, { v: "acc", l: tr("Akumulátor") }, { v: "surge", l: tr("Ráz") }, { v: "steps", l: tr("Kroky") }]} onChange={setTab} />
        </div>
        {tab === "cylinder" && (
          <>
            <div className={grid}>
              {cylinder(one, O)}
              {load(one, O)}
              {pump}
              {ways}
              <Field label={tr("Typ rozvaděče")}>
                <select className={selectCls} value={one.type} onChange={(e) => O({ type: e.target.value as One["type"] })}>
                  <option value="4/2">{tr("4/2, dvojčinný válec")}</option>
                  <option value="4/3">{tr("4/3, střed zavřený")}</option>
                  <option value="3/2">{tr("3/2, jednočinný válec s pružinou")}</option>
                </select>
              </Field>
              {one.type === "4/3" && N(tr("Zastavit v poloze (0 = nezastavit)"), one.stop, (stop) => O({ stop }), "mm", { step: 10 })}
              {N(tr("Dovolená doba zdvihu (0 = nezadáno)"), one.limit, (v) => O({ limit: v }), "s", { step: 0.1 })}
              {N(tr("Tlumení v konci (0 = bez)"), one.soft, (soft) => O({ soft }), "mm")}
            </div>
            {comp}
            {one.f > 0 && <Toggle label={tr("Síla působí proti zasouvání")} checked={one.pull} onChange={(pull) => O({ pull })} />}
            <More title={tr("Vedení a škrcení")}>
              {pipes}
              {N(tr("Škrcení při vysouvání (0 = bez)"), one.thrOut, (thrOut) => O({ thrOut }), tr("l/min při 10 bar"), { step: 5 })}
              {N(tr("Škrcení při zasouvání (0 = bez)"), one.thrIn, (thrIn) => O({ thrIn }), tr("l/min při 10 bar"), { step: 5 })}
              {N(tr("Netěsnost pístu"), one.leak, (leak) => O({ leak }), "l/min", { step: 0.1 })}
            </More>
            <More title={tr("Akumulátor a olej")}>{unit}</More>
            <More title={tr("Meze a cykly")}>
              {N(tr("Dovolený dopad (0 = nezadáno)"), one.impact, (impact) => O({ impact }), "m/s", { step: 0.1 })}
              {N(tr("Nejvyšší tlak ve válci (0 = nezadáno)"), one.pmax, (pmax) => O({ pmax }), "bar", { step: 10 })}
              {N(tr("Dvojzdvihů za minutu"), one.rate, (rate) => O({ rate }), "/min")}
            </More>
          </>
        )}
        {tab === "servo" && (
          <>
            <div className={grid}>
              {cylinder(servo, V)}
              {load(servo, V)}
              {pump}
              {N(tr("Průtok ventilu z katalogu"), servo.valve, (v) => V({ valve: v }), "l/min", { step: 5 })}
              {N(tr("při spádu na obou hranách"), servo.drop, (drop) => V({ drop }), "bar", { step: 5 })}
              {N(tr("Z polohy"), servo.from, (from) => V({ from }), "mm", { step: 10 })}
              {N(tr("Na polohu"), servo.to, (to) => V({ to }), "mm", { step: 10 })}
              {N(tr("Zesílení smyčky"), servo.gain, (gain) => V({ gain }), "1/s", { step: 5 })}
              {N(tr("Přesnost polohy ±"), servo.band, (band) => V({ band }), "mm", { step: 0.1 })}
              {N(tr("Dovolený čas (0 = nezadáno)"), servo.limit, (v) => V({ limit: v }), "s", { step: 0.1 })}
            </div>
            {comp}
            <More title={tr("Ventil a vedení")}>
              {N(tr("Frekvence ventilu"), servo.hz, (hz) => V({ hz }), "Hz", { step: 10 })}
              {N(tr("Poměrný útlum ventilu"), servo.zeta, (zeta) => V({ zeta }), "", { step: 0.1, max: 5 })}
              {pipes}
            </More>
            <More title={tr("Akumulátor a olej")}>{unit}</More>
          </>
        )}
        {tab === "acc" && (
          <>
            <div className={grid}>
              {N(tr("Objem akumulátoru"), acc.V, (v) => A({ V: v }), "l")}
              {N(tr("Plnicí tlak dusíku"), acc.p0, (p0) => A({ p0 }), "bar", { step: 10 })}
              {N(tr("Nabito na"), acc.from, (from) => A({ from }), "bar", { step: 10 })}
              {N(tr("Klesne na"), acc.to, (to) => A({ to }), "bar", { step: 10 })}
              <Field label={tr("Odtok oleje")}>
                <select className={selectCls} value={acc.by} onChange={(e) => A({ by: e.target.value as Acc["by"] })}>
                  <option value="clona">{tr("clonou do nádrže")}</option>
                  <option value="průtok">{tr("stálým průtokem")}</option>
                </select>
              </Field>
              {acc.by === "clona" ? N(tr("Průměr clony"), acc.d, (d) => A({ d }), "mm", { step: 0.5 }) : N(tr("Průtok"), acc.q, (q) => A({ q }), "l/min", { step: 5 })}
              {N(tr("Potřebný objem (0 = nezadáno)"), acc.need, (need) => A({ need }), "l", { step: 0.5 })}
              {N(tr("Dovolený čas (0 = nezadáno)"), acc.limit, (v) => A({ limit: v }), "s", { step: 0.5 })}
              <Field label={tr("Teplota dusíku")}>
                <select className={selectCls} value={acc.gas} onChange={(e) => A({ gas: e.target.value as Acc["gas"] })}>
                  <option value="">{tr("podle doby vydání")}</option>
                  <option value="adiabaticky">{tr("rychle, bez výměny tepla")}</option>
                  <option value="izotermicky">{tr("pomalu, stálá teplota")}</option>
                </select>
              </Field>
            </div>
            <More title={tr("Olej")}>{fluid}</More>
          </>
        )}
        {tab === "surge" && (
          <>
            <div className={grid}>
              <Field label={tr("Potrubí")}>
                <select className={selectCls} value={surge.kind} onChange={(e) => R({ kind: e.target.value as Surge["kind"] })}>
                  <option value="trubka">{tr("ocelová trubka")}</option>
                  <option value="hadice">{tr("hadice")}</option>
                </select>
              </Field>
              {N(tr("Vnitřní průměr vedení"), surge.d, (d) => R({ d }), "mm")}
              {N(tr("Délka vedení"), surge.l, (l) => R({ l }), "m")}
              {surge.kind === "trubka" && N(tr("Stěna trubky (0 = neznámá)"), surge.wall, (wall) => R({ wall }), "mm", { step: 0.5 })}
              {N(tr("Průtok před zavřením"), surge.q, (q) => R({ q }), "l/min", { step: 5 })}
              {N(tr("Tlak před zavřením"), surge.p, (p) => R({ p }), "bar", { step: 10 })}
              {N(tr("Doba zavření ventilu"), surge.close, (close) => R({ close }), "ms")}
              {N(tr("Nejvyšší dovolený tlak (0 = nezadáno)"), surge.limit, (v) => R({ limit: v }), "bar", { step: 10 })}
            </div>
            <More title={tr("Olej")}>{fluid}</More>
          </>
        )}
        {tab === "steps" && (
          <>
            <StepEditor mark="hydro" cyls={cyls} onCyls={setCyls} seq={seq} onSeq={setSeq} fields={cylinder} />
            <div className={grid}>
              {pump}
              {ways}
              {N(tr("Prodleva mezi kroky"), wait, setWait, "s", { step: 0.1 })}
              {N(tr("Dovolená doba cyklu (0 = nezadáno)"), limit, setLimit, "s", { step: 0.5 })}
            </div>
            {comp}
            <More title={tr("Vedení a přestavení")}>{pipes}</More>
            <More title={tr("Akumulátor a olej")}>{unit}</More>
          </>
        )}
        {!line && <p className="mt-2 text-[12px] text-[#5b6776]">{tr("Přidejte první krok tlačítkem nahoře.")}</p>}
        <AnswerView a={answer} mark="hydro" line={line && graph ? `${line} graf` : line} graph={graph} onGraph={setGraph} run={run} />
      </div>
    </FloatPanel>
  );
}
