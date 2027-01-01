"use client";
/**
 * Panel Drak letadla (vlna 28, LT28-07): trup, nosné plochy po úsecích, kormidla, gondoly, podvozek a hmoty. Ze seznamu se
 * složí příkaz `drak …` a model postaví ten (w28drak/) – okno i text proto dají vždy totéž.
 */
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import { checkCraft, surfName } from "@/cad/w28drak/check";
import { nameOf, planform, type Craft, type Surf } from "@/cad/w28drak/craft";
import { CYCLE } from "@/cad/w28let/form";
import { craftText, FIELDS, getAt, previewSvg, setAt, type FieldDef } from "@/cad/w28drak/form";
import { DETAIL, type Detail } from "@/cad/w28drak/frame-body";
import { foilFromPoints, pointsOf } from "@/cad/w28drak/foil";
import { parseCraft } from "@/cad/w28drak/parse";
import { airframeKv, airframeLimits, airframeLines, judge, lastReport, outfitLimits, setLastReport, WEIGHT_HEAD, weightRows, type Report } from "@/cad/w28drak/text";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { raiseSheet } from "./w27okna/sheet-tabs";
import { Btn, Field, FloatPanel, inputCls, selectCls, Toggle } from "./ui";

const WING_ONLY = 'křídlo v 0 0 0 hloubka 1500 profil 2412 stěna 1,5; úsek 5000 hloubka 900 šíp 5 vzepětí 3';
const ADD: [string, () => string, string][] = [
  ["body", () => tr("Trup"), "trup délka 10 m průměr 1,5 m stěna 2"],
  ["wing", () => tr("Křídlo"), WING_ONLY],
  ["htail", () => tr("Vodorovná ocasní plocha"), "vop v 8 m 0 0 hloubka 1 m profil 0010; úsek 2 m hloubka 0,7 m šíp 10"],
  ["vtail", () => tr("Svislá ocasní plocha"), "sop v 8 m 0 0,3 m hloubka 1,2 m profil 0010; úsek 1,5 m hloubka 0,8 m šíp 25"],
  ["flap", () => tr("Klapka"), 'klapka "Klapka{0}" od 15 do 55'],
  ["aileron", () => tr("Křidélko"), 'křidélko "Křidélko{0}" od 65 do 95'],
  ["elevator", () => tr("Výškové kormidlo"), 'výškovka "Výškové kormidlo{0}" od 25 do 95 hloubka 30'],
  ["rudder", () => tr("Směrové kormidlo"), 'směrovka "Směrové kormidlo{0}" od 25 do 92 hloubka 32'],
  ["pod", () => tr("Gondola s motorem"), 'gondola "M{0}" v 2 m 3 m -1 m průměr 0,8 m délka 1,6 m motor 200 kg'],
  ["gear", () => tr("Podvozková noha"), 'podvozek "noha{0}" v 4 m 1 m -1,2 m kola 2 kolo 500 160 12 noha 80'],
  ["mass", () => tr("Hmota (palivo, náklad…)"), 'hmota "Hmota{0}" 100 kg v 4 m 0 0'],
  ["foil", () => tr("Vlastní profil z bodů"), "profil P{0} body 1 0 0,6 0,05 0,3 0,075 0,1 0,05 0 0 0,1 -0,025 0,3 -0,03 0,6 -0,015 1 0"],
];

/** jedna položka seznamu: popis, pole a jak se změna zapíše zpět */
type Item = { id: string; label: string; sub: string; off: () => Craft; body: React.ReactNode };

export function AirframePanel({ text, assemblies, run, onClose }: { /** zadání otevřeného draku */ text: string | null; /** názvy otevřených sestav: motor z vlastní sestavy */ assemblies: string[]; run: (line: string) => Promise<unknown> | unknown; onClose: () => void }) {
  const [c, setC] = useState<Craft>(() => parseCraft(text || "ukázka"));
  const [open, setOpen] = useState<string | null>(null);
  const [clash, setClash] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rep, setRep] = useState<{ r: Report; line: string } | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 440 : Math.min(440, window.innerWidth - 16)));
  // stavba otevře i okno Kolize; na mobilu by zakrylo výsledek
  useEffect(() => {
    if (!rep) return;
    const t = window.setTimeout(() => raiseSheet(tr("Drak")), 300);
    return () => window.clearTimeout(t);
  }, [rep]);
  const line = `drak ${craftText(c)}${clash ? "" : "; bez kolizí"}`;
  const shown = useDeferredValue(c);
  const out = useMemo(() => {
    try {
      const k = parseCraft(craftText(shown));
      checkCraft(k);
      const w = k.surfs.find((f) => f.kind === "wing");
      return { svg: previewSvg(k), p: w && planform(k, w) };
    } catch (e) {
      return { err: (e as Error).message };
    }
  }, [shown]);

  const fields = <T extends object>(o: T, defs: FieldDef[], put: (v: T) => void) => (
    <div className="grid grid-cols-2 gap-x-2">
      {defs.map((d) => (
        <Num key={d.k} label={d.label} suffix={d.unit} length={false} step={d.step ?? 1} min={d.min} value={Math.round((getAt(o, d.k) / (d.f ?? 1)) * 1e6) / 1e6} onChange={(v) => put(setAt(o, d.k, v * (d.f ?? 1)))} />
      ))}
    </div>
  );
  const foilField = (v: string, put: (v: string) => void, label = tr("Profil (čtyři číslice)")) => {
    const own = Object.keys(c.foils).filter((k) => !/^\d{4}$/.test(k));
    return (
      <Field label={label} hint={own.length ? tr("nebo {0}", own.join(", ")) : undefined}>
        <input className={inputCls} defaultValue={v} key={v} maxLength={16} spellCheck={false} onBlur={(e) => e.target.value.trim() && put(e.target.value.trim())} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
      </Field>
    );
  };
  const swap = <T,>(list: T[], i: number, v: T | null): T[] => list.flatMap((x, j) => (j === i ? (v === null ? [] : [v]) : [x]));
  const named = <K extends "ctrls" | "pods" | "gears" | "masses">(k: K, kind: string, defs: FieldDef[] | ((x: Craft[K][number]) => FieldDef[]), sub: (x: Craft[K][number]) => string, extra?: (x: Craft[K][number], put: (v: Craft[K][number]) => void) => React.ReactNode): Item[] =>
    (c[k] as Craft[K][number][]).map((x, i) => {
      const put = (v: Craft[K][number] | null) => setC({ ...c, [k]: swap(c[k] as Craft[K][number][], i, v) });
      return { id: `${k}:${x.id}`, label: kind ? `${kind} ${nameOf(x.id)}` : nameOf(x.id), sub: sub(x), off: () => ({ ...c, [k]: swap(c[k] as Craft[K][number][], i, null) }), body: <>{fields(x, typeof defs === "function" ? defs(x) : defs, put)}{extra?.(x, put)}</> };
    });
  const m = (mm: number) => `${(mm / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} m`;
  const surfItem = (f: Surf, i: number): Item => {
    const put = (v: Surf) => setC({ ...c, surfs: swap(c.surfs, i, v) });
    return {
      id: f.kind, label: surfName(f.kind).replace(/^./, (x) => x.toUpperCase()), sub: tr("úseků {0}, délka {1}", f.segs.length, m(f.segs.reduce((v, s) => v + s.len, 0))),
      off: () => ({ ...c, surfs: swap(c.surfs, i, null), ctrls: c.ctrls.filter((x) => x.on !== f.kind) }),
      body: (
        <>
          {fields(f, FIELDS.surf().filter((d) => f.kind !== "vtail" || !["at.1", "twist"].includes(d.k)), put)}
          {foilField(f.foil, (foil) => put({ ...f, foil, segs: f.segs.map((s) => (s.foil === f.foil ? { ...s, foil } : s)) }), tr("Profil u kořene (čtyři číslice)"))}
          {f.segs.map((s, j) => (
            <fieldset key={j} data-airframe-seg={j} className="mt-1 rounded border border-[#edf1f5] px-1.5 pb-1">
              <legend className="px-1 text-[11px] font-semibold text-[#5b6776]">{tr("Úsek {0}", j + 1)}</legend>
              {fields(s, FIELDS.seg(f.kind === "vtail"), (v) => put({ ...f, segs: swap(f.segs, j, v) }))}
              {foilField(s.foil, (foil) => put({ ...f, segs: swap(f.segs, j, { ...s, foil }) }), tr("Profil na konci"))}
              {f.segs.length > 1 && <Btn onClick={() => put({ ...f, segs: swap(f.segs, j, null) })}>{tr("Odebrat úsek {0}", j + 1)}</Btn>}
            </fieldset>
          ))}
          {f.kind === "wing" && <Toggle label={tr("Nosníky a žebra")} checked={!!f.box} onChange={(on) => put({ ...f, box: on ? parseCraft(`${craftText({ ...c, surfs: [{ ...f, box: undefined }], ctrls: [] })}; nosníky`).surfs[0].box : undefined })} />}
          {f.box && <div data-airframe-box>{fields(f.box, FIELDS.box().filter((d) => f.box!.str || !d.k.startsWith("str.")), (box) => put({ ...f, box }))}</div>}
          <Btn className="mt-1 w-full" onClick={() => put({ ...f, segs: [...f.segs, { ...f.segs[f.segs.length - 1], chord: f.segs[f.segs.length - 1].chord * 0.8 }] })}>{tr("Přidat úsek")}</Btn>
        </>
      ),
    };
  };
  const items: Item[] = [
    ...(c.body ? [{
      id: "body", label: tr("Trup"), sub: m(c.body.rings[c.body.rings.length - 1].x - c.body.rings[0].x), off: () => ({ ...c, body: undefined }),
      body: c.body.shape
        ? <>{fields(c.body.shape, FIELDS.body(), (shape) => setC({ ...c, body: { ...c.body!, shape } }))}{fields(c.body, [{ k: "skin", label: tr("Tloušťka stěny"), unit: "mm", min: 0.3, step: 0.5 }], (body) => setC({ ...c, body }))}</>
        : <>
            <Field label={tr("Řezy trupu: x šířka výška z [mm], řádek = řez")}>
              <textarea className={`${inputCls} h-32 font-mono`} defaultValue={c.body.rings.map((r) => [r.x, r.w, r.h, r.z].join(" ")).join("\n")} onBlur={(e) => {
                const rings = e.target.value.split("\n").map((l) => l.trim().split(/\s+/).map((v) => Number(v.replace(",", ".")))).filter((v) => v.length === 4 && v.every(Number.isFinite)).map(([x, w, h, z]) => ({ x, w, h, z }));
                if (rings.length > 1) setC({ ...c, body: { ...c.body!, rings } });
              }} />
            </Field>
            {fields(c.body, [{ k: "skin", label: tr("Tloušťka stěny"), unit: "mm", min: 0.3, step: 0.5 }], (body) => setC({ ...c, body }))}
          </>,
    }] : []),
    ...c.surfs.map(surfItem),
    ...named("ctrls", "", FIELDS.ctrl(), (x) => tr("{0} až {1} %, výchylka {2}°", x.from.toLocaleString(), x.to.toLocaleString(), x.defl.toLocaleString())),
    ...named("pods", tr("Gondola"), (x) => FIELDS.pod().filter((d) => !x.asm || d.k.startsWith("at.")), (x) => (x.asm ? `„${x.asm}“` : `⌀ ${m(x.d)}`), (x, put) => (
      <div data-airframe-engine>
        <Field label={tr("Gondola a motor")}>
          <select className={selectCls} value={x.asm ?? ""} onChange={(e) => put({ ...x, asm: e.target.value || undefined, ...(!x.asm || e.target.value ? {} : { d: 3700, len: 5600, engine: 7500 }) })}>
            <option value="">{tr("zjednodušené, podle rozměrů")}</option>
            {[...new Set([...(x.asm ? [x.asm] : []), ...assemblies.filter((n) => n !== c.name)])].map((n) => <option key={n} value={n}>{tr("sestava „{0}“", n)}</option>)}
          </select>
        </Field>
        <p className="mt-0.5 text-[11px] leading-snug text-[#5b6776]">{x.asm ? tr("Sestava se vloží celá i se svou gondolou, motor se nezmenšuje. Osa motoru musí být osa X a vstup vpředu; poloha výš je střed vstupu. Průměr, délka a hmotnost se změří.") : tr("Podrobný motor vložíte z vlastní sestavy: otevřete ji v další záložce a vyberte ji tady.")}</p>
      </div>
    )),
    ...named("gears", tr("Podvozek"), FIELDS.gear(), (x) => tr("{0} kola ⌀ {1} mm", x.n, x.d), (x, put) => <Toggle label={tr("Zasunutý (v modelu jen jako hmota)")} checked={x.up} onChange={(up) => put({ ...x, up })} />),
    ...named("masses", "", FIELDS.mass(), (x) => tr(x.pair ? "{0} t na obě strany" : "{0} t", (x.kg / 1000).toLocaleString(undefined, { maximumFractionDigits: 3 })), (x, put) => <Toggle label={tr("Rozdělit půl na půl vpravo a vlevo")} checked={x.pair} onChange={(pair) => put({ ...x, pair })} />),
    ...Object.values(c.foils).filter((f) => !/^\d{4}$/.test(f.id)).map((f): Item => ({
      id: `foil:${f.id}`, label: tr("Profil {0}", f.id), sub: f.naca ?? tr("zadané body"),
      off: () => ({ ...c, foils: Object.fromEntries(Object.entries(c.foils).filter(([k]) => k !== f.id)) }),
      body: (
        <Field label={tr("Body x z (tětiva = 1): od odtokové hrany horem k náběžné a spodem zpět")}>
          <textarea data-airframe-points className={`${inputCls} h-32 font-mono`} value={draft[f.id] ?? pointsOf(f).map(([x, z]) => `${+x.toFixed(4)} ${+z.toFixed(4)}`).join("\n")} onChange={(e) => {
            setDraft({ ...draft, [f.id]: e.target.value });
            const v = e.target.value.trim().split(/\s+/).map((s) => Number(s.replace(",", ".")));
            try {
              if (v.length % 2 || !v.every(Number.isFinite)) return;
              const g = foilFromPoints(f.id, Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i], v[2 * i + 1]]));
              setC({ ...c, foils: { ...c.foils, [f.id]: g } });
              setFail(null);
            } catch (x) {
              setFail((x as Error).message);
            }
          }} />
        </Field>
      ),
    })),
  ];
  const add = (k: string) => {
    const t = ADD.find(([id]) => id === k)![2];
    for (let i = 1; i < 30; i++) {
      const part = parseCraft(t.replace("{0}", k === "foil" ? String(i) : i > 1 ? ` ${i}` : ""), true);
      if (k === "foil" ? c.foils[Object.keys(part.foils)[0]] : [...c.ctrls, ...c.pods, ...c.gears, ...c.masses].some((x) => [...part.ctrls, ...part.pods, ...part.gears, ...part.masses].some((y) => y.id === x.id))) continue;
      setC({ ...c, body: part.body ?? c.body, surfs: [...c.surfs.filter((s) => !part.surfs.some((p) => p.kind === s.kind)), ...part.surfs], ctrls: [...c.ctrls, ...part.ctrls], pods: [...c.pods, ...part.pods], gears: [...c.gears, ...part.gears], masses: [...c.masses, ...part.masses], foils: { ...c.foils, ...part.foils } });
      return;
    }
  };
  const build = async () => {
    setBusy(true), setFail(null);
    setLastReport(null);
    const t = String(await run(line));
    const r = lastReport();
    setBusy(false);
    if (r) setRep({ r, line });
    else setFail(t.split("\n").find((l) => /^✗/.test(l.trim()))?.replace(/^\s*✗\s*/, "") ?? tr("Drak se nepostavil; důvod je v protokolu."));
  };
  const err = fail ?? out.err;
  return (
    <FloatPanel winId="airframe" title={tr("Drak letadla")} tab={tr("Drak")} icon="airframe" tone="tool" onClose={onClose} width={width}>
      <div data-airframe-panel data-airframe-state={busy ? "busy" : err ? "error" : rep ? (rep.line === line ? judge(rep.r).state : "old") : "ready"} data-airframe-line={line} data-airframe-mass={rep?.r.w.total} className={phone ? "max-h-[52vh] overflow-y-auto pr-1" : "max-h-[68vh] overflow-y-auto pr-1"}>
        <Field label={tr("Začít ukázkou")}>
          <select className={selectCls} value="" onChange={(e) => (setC(parseCraft(e.target.value === "wing" ? `"${tr("Křídlo")}"; ${WING_ONLY}` : e.target.value === "full" ? "celé" : "ukázka")), setOpen(null), setRep(null), setFail(null))}>
            <option value="">{tr("vyberte letoun, rozměry pak upravíte…")}</option>
            <option value="sample">{tr("Dvoumotorový dopravní dolnoplošník")}</option>
            <option value="full">{tr("Celé letadlo: i motory, soustavy a kabina")}</option>
            <option value="wing">{tr("Jen křídlo")}</option>
          </select>
        </Field>
        <Field label={tr("Název sestavy")}><input className={inputCls} value={c.name} maxLength={60} onChange={(e) => setC({ ...c, name: e.target.value })} /></Field>
        {out.svg && <div data-airframe-preview className="mt-1.5 overflow-hidden rounded border border-[#dde3ea] bg-white [&>svg]:mx-auto [&>svg]:h-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: out.svg }} />}
        {out.p && <p className="mt-1 text-[11.5px] text-[#5b6776]">{tr("Rozpětí {0}, plocha {1} m², střední tětiva {2}, štíhlost {3}", m(out.p.span), (out.p.area / 1e6).toLocaleString(undefined, { maximumFractionDigits: 1 }), m(out.p.mac), out.p.ar.toLocaleString(undefined, { maximumFractionDigits: 2 }))}</p>}
        <ol className="mt-1 space-y-1">
          {items.map((r) => (
            <li key={r.id} data-airframe-row={r.id} className="rounded border border-[#dde3ea]">
              <div className="flex items-stretch text-[12px]">
                <button type="button" aria-expanded={open === r.id} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left max-sm:min-h-[44px]" onClick={() => setOpen(open === r.id ? null : r.id)}>
                  <b className="min-w-0 flex-1 truncate">{r.label}</b>
                  <span className="shrink-0 text-[#5b6776]">{r.sub}</span>
                  <span aria-hidden className="shrink-0 text-[#8a95a3]">{open === r.id ? "▴" : "▾"}</span>
                </button>
                <button type="button" aria-label={tr("Odebrat {0}", r.label)} className="min-w-9 shrink-0 text-[15px] text-[#6b7785] hover:text-brand max-sm:min-w-[44px]" onClick={() => setC(r.off())}>×</button>
              </div>
              {open === r.id && <div className="border-t border-[#edf1f5] px-2 pb-1.5">{r.body}</div>}
            </li>
          ))}
        </ol>
        <select aria-label={tr("Přidat část")} value="" className={`${selectCls} mt-1.5`} onChange={(e) => add(e.target.value)}>
          <option value="">{tr("+ klapka, gondola, podvozek, hmota, profil…")}</option>
          {ADD.filter(([k]) => !(k === "body" && c.body) && !c.surfs.some((s) => s.kind === k)).map(([k, l]) => <option key={k} value={k}>{l()}</option>)}
        </select>
        <p className="mt-1 text-[11px] leading-snug text-[#5b6776]">{tr("Zadává se pravá strana, levá vznikne zrcadlením. Nula je na přídi v ose trupu; X dozadu, Y doprava, Z nahoru.")}</p>
        <div data-airframe-detail className="mt-1">
          <Field label={tr("Konstrukce trupu a křídla")} hint={c.detail ? tr("tisíce dílů, stavba trvá minuty") : undefined}>
            <select className={selectCls} value={c.detail?.level ?? 0} onChange={(e) => { const level = Number(e.target.value); setC({ ...c, detail: level ? { ...(c.detail ?? DETAIL), level: level as Detail["level"] } : undefined }); }}>
              {[tr("zjednodušená stěna"), tr("přepážky, podélníky, panely"), tr("i spojky a příložky"), tr("i výztuhy podélníků")].map((l, i) => <option key={i} value={i}>{l}</option>)}
            </select>
          </Field>
          {c.detail && (
            <div className="grid grid-cols-2 gap-2">
              <Num label={tr("Rozteč přepážek")} suffix="mm" step={10} min={200} max={2000} value={c.detail.frame} onChange={(v) => setC({ ...c, detail: { ...c.detail!, frame: Math.max(200, Math.min(2000, v)) } })} />
              <Num label={tr("Rozteč podélníků")} suffix="mm" step={10} min={60} max={1000} value={c.detail.str} onChange={(v) => setC({ ...c, detail: { ...c.detail!, str: Math.max(60, Math.min(1000, v)) } })} />
            </div>
          )}
        </div>
        <div data-airframe-outfit className="mt-1">
          <Toggle label={tr("Nakreslit hydrauliku a elektřinu")} checked={!!c.systems} onChange={(systems) => setC({ ...c, systems })} />
          <Toggle label={tr("Nakreslit pilotní kabinu")} checked={!!c.cabin} onChange={(cabin) => setC({ ...c, cabin })} />
          <Toggle label={tr("Rozkreslit motory podle oběhu")} checked={!!c.engines} onChange={(on) => setC({ ...c, engines: on ? parseCraft(`motory [${CYCLE()}]`, true).engines : undefined })} />
          {c.engines && (
            <Field label={tr("Jeden motor: průtok, obtok, stlačení, teplota")} hint={fail ? undefined : tr("{0} kg/s", c.engines.flow.toLocaleString(cadLocale()))}>
              <textarea className={`${inputCls} !h-auto resize-y`} rows={2} maxLength={600} spellCheck={false} autoCapitalize="off" value={draft["#motor"] ?? c.engines.text} onChange={(e) => {
                const text = e.target.value.replace(/\n/g, " ");
                setDraft({ ...draft, "#motor": text });
                try {
                  setC({ ...c, engines: parseCraft(`motory [${text}]`, true).engines });
                  setFail(null);
                } catch (x) {
                  setFail((x as Error).message);
                }
              }} />
            </Field>
          )}
        </div>
        <Toggle label={tr("Zkontrolovat, že díly do sebe nezasahují")} checked={clash} onChange={setClash} />
        {err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
        <Btn className="mt-2 w-full" disabled={busy || !!out.err} onClick={() => void build()}>{busy ? tr("Stavím a měřím díly…") : tr("Postavit a zvážit")}</Btn>
        {rep && (
          <div data-airframe-result>
            {rep.line !== line && <p className="mt-2 text-[11.5px] text-amber-900">{tr("Zadání se od stavby změnilo; výsledek platí pro předchozí.")}</p>}
            <VerdictBox v={judge(rep.r)} mark={{ "data-airframe-verdict": "" }} />
            <ProofOf kind="airframe" kv={airframeKv(rep.r)} />
            <div className="mt-2 overflow-x-auto" data-airframe-table>
              <table className="w-full text-[11.5px] tabular-nums">
                <thead><tr>{WEIGHT_HEAD().map((h, i) => <th key={i} className={`border-b border-[#dde3ea] px-1.5 py-1 font-semibold ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
                <tbody>{weightRows(rep.r.w).map((r) => <tr key={r[0]} className="border-b border-[#edf1f5]">{r.map((v, k) => <td key={k} className={`whitespace-nowrap px-1.5 py-1 ${k ? "text-right" : "text-left text-[#5b6776]"}`}>{v}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <ul className="mt-1.5 space-y-0.5 text-[12px]">{airframeLines(rep.r).filter((l, i) => i && !l.includes(" | ") && l !== airframeLimits() && l !== outfitLimits(rep.r.craft)).map((l, i) => <li key={i}>{l}</li>)}</ul>
          </div>
        )}
        <p data-airframe-warning className="mt-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11.5px] leading-snug text-amber-900">{airframeLimits()}{(c.systems || c.cabin || c.engines) && ` ${outfitLimits(c)}`}</p>
      </div>
    </FloatPanel>
  );
}
