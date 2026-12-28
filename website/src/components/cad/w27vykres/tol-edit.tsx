"use client";
/**
 * Tolerance kóty klikáním (vlna 27, VM27-06): druh obrázkem, u úchylek velikost a znaménko zvlášť (+/−, +/+, −/−, +/0, 0/−).
 * Prohozené meze se neopraví potichu – okno je ukáže a nabídne prohození. Výpočet je ve společném w27znacky/tolerance.ts.
 */
import { useEffect, useState } from "react";
import { describeFit } from "@/cad/drawing-fits";
import { PREFERRED_HOLE, PREFERRED_SHAFT } from "@/cad/drawing-tolrules";
import { tr } from "@/cad/i18n";
import { DEV_FORMS, devForm, devTol, devValue, dimTolImplausible, fmtDimTol, parseDimTol, signedDev, type DimTol, type Sign, type SignedDev } from "@/cad/w27znacky/tolerance";
import { NumField } from "../w25gui18/num-field";
import { Field, TextField, Tiles, type Tile } from "./fields";
import { noteBug } from "@/cad/w28hlaseni/quiet";

type Kind = "none" | "sym" | "dev" | "fit" | "limits";
const kindOf = (t: DimTol | null): Kind => (t ? t.kind : "none");
const Pic = ({ a, b, box }: { a: string; b?: string; box?: boolean }) => (
  <span className="cad-dw-obr" data-box={box || undefined} aria-hidden>
    <b>25</b>
    <i>
      {b !== undefined && <em>{a}</em>}
      <em>{b ?? a}</em>
    </i>
  </span>
);
/** znaménko úchylky jedním klikem */
function SignBtn({ d, onChange, label, data }: { d: SignedDev; onChange: (d: SignedDev) => void; label: string; data: string }) {
  return (
    <button type="button" data-dw-sign={data} data-sign={d.sign > 0 ? "+" : "-"} aria-label={tr("{0}: změnit znaménko", label)} title={tr("Klik změní znaménko")} onClick={() => onChange({ ...d, sign: -d.sign as Sign })} className="cad-dw-znamenko">
      {d.sign > 0 ? "+" : "−"}
    </button>
  );
}

const inUnit = (label: string, unit: string) => label.replace("mm", unit);
export function TolEdit({ tol, nominal, hole, unit = "mm", kinds, onChange }: { tol: DimTol | null; nominal: number; /** kóta díry (nabídnou se pole H7…), hřídele (g6…), jinak obojí */ hole?: boolean | null; /** jednotka úchylek (2D výkres v palcích, úhel) */ unit?: string; /** nabízené druhy; výchozí všechny */ kinds?: readonly Kind[]; onChange: (t: DimTol | null) => void }) {
  const [kind, setKind] = useState<Kind>(kindOf(tol));
  const [u, setU] = useState<SignedDev>(signedDev(tol?.kind === "dev" ? tol.upper : tol?.kind === "sym" ? tol.v : 0.1));
  const [l, setL] = useState<SignedDev>(signedDev(tol?.kind === "dev" ? tol.lower : tol?.kind === "sym" ? -tol.v : -0.1, -1));
  const [err, setErr] = useState<{ t: string; fix?: DimTol } | null>(null);
  const key = tol ? fmtDimTol(tol) : "";
  useEffect(() => {
    setKind(kindOf(tol));
    setErr(null);
    if (tol?.kind === "dev") {
      setU(signedDev(tol.upper));
      setL(signedDev(tol.lower, -1));
    } else if (tol?.kind === "sym") {
      setU(signedDev(tol.v));
      setL(signedDev(-tol.v, -1));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const send = (t: DimTol) => {
    const why = nominal > 0 ? dimTolImplausible(t, nominal) : null;
    if (why) return setErr({ t: why });
    setErr(null);
    onChange(t);
  };
  const dev = (a: SignedDev, b: SignedDev) => {
    setU(a);
    setL(b);
    const r = devTol(devValue(a), devValue(b));
    if (r.tol) return send(r.tol.kind === "sym" ? { kind: "dev", upper: r.tol.v, lower: -r.tol.v } : r.tol);
    setErr({ t: r.error, fix: r.swapped });
  };
  const pick = (k: Kind) => {
    setKind(k);
    setErr(null);
    if (k === "none") return onChange(null);
    if (k === "sym") return send({ kind: "sym", v: Math.max(u.v, l.v) || 0.1 });
    if (k === "dev") return dev(u.v ? u : { v: 0.1, sign: 1 }, l);
    if (k === "limits" && nominal > 0) return send({ kind: "limits", max: round(nominal + devValue(u)), min: round(nominal + devValue(l)) });
  };
  const form = (id: string) => {
    const f = DEV_FORMS.find((x) => x.id === id)!;
    const big = Math.max(u.v, l.v) || 0.2;
    const small = Math.min(...[u.v, l.v].filter((x) => x > 0 && x < big), big / 2);
    // u +/+ je větší úchylka nahoře, u −/− dole (horní mez je vždy větší)
    const A: SignedDev = { v: f.upper === 0 ? 0 : f.id === "mm" ? small : big, sign: (f.upper || 1) as Sign };
    const B: SignedDev = { v: f.lower === 0 ? 0 : f.id === "pp" ? small : big, sign: (f.lower || -1) as Sign };
    dev(A, B);
  };
  const codes = hole === true ? PREFERRED_HOLE : hole === false ? PREFERRED_SHAFT : [...PREFERRED_HOLE.slice(0, 4), ...PREFERRED_SHAFT.slice(0, 5)];
  let info = "";
  if (tol?.kind === "fit" && nominal > 0) {
    try {
      info = describeFit(nominal, tol.code);
    } catch (bug0) {
      noteBug(bug0, "tol-edit.TolEdit");
      /* pole mimo tabulky: hlášku dá kontrola tolerance */
    }
  }
  return (
    <div data-dw-tol={key}>
      <Tiles<Kind>
        data="tol-kind"
        cols={kinds?.length ?? 5}
        value={kind}
        onChange={pick}
        list={[
          { v: "none", l: tr("Bez"), draw: <Pic a="" /> },
          { v: "sym", l: "±", draw: <Pic a="±0,1" />, hint: tr("Souměrná tolerance ±") },
          { v: "dev", l: tr("Úchylky"), draw: <Pic a="+0,2" b="−0,1" />, hint: tr("Horní a dolní úchylka se znaménky") },
          { v: "fit", l: tr("Uložení"), draw: <Pic a="H7" />, hint: tr("Toleranční pole ISO 286") },
          { v: "limits", l: tr("Mezní"), draw: <Pic a="25,2" b="24,9" />, hint: tr("Největší a nejmenší rozměr") },
        ].filter((k) => !kinds || kinds.includes(k.v as Kind)) as Tile<Kind>[]}
      />
      {kind === "sym" && (
        <Field label={inUnit(tr("Úchylka ± [mm]"), unit)}>
          <NumField data-dw-num="tol-sym" aria-label={inUnit(tr("Úchylka ± [mm]"), unit)} className="cad-dw-pole w-24" value={tol?.kind === "sym" ? tol.v : u.v} live={false} onValue={(n) => (n > 0 ? send({ kind: "sym", v: n }) : setErr({ t: tr("Úchylka ± je kladné číslo.") }))} />
        </Field>
      )}
      {kind === "dev" && (
        <>
          <Tiles data="tol-form" cols={5} value={devForm(devValue(u), devValue(l))} onChange={form} list={DEV_FORMS.map((f) => ({ v: f.id, l: f.label }))} />
          <div className="cad-dw-dvojice">
          {([[tr("Horní úchylka"), u, (d: SignedDev) => dev(d, l), "upper"], [tr("Dolní úchylka"), l, (d: SignedDev) => dev(u, d), "lower"]] as const).map(([label, d, on, id]) => (
            <Field key={id} label={label}>
              <span className="flex items-center gap-1">
                <SignBtn d={d} onChange={on} label={label} data={id} />
                <NumField data-dw-num={`tol-${id}`} aria-label={`${label} [${unit}]`} className="cad-dw-pole w-20" value={d.v} live={false} onValue={(n) => on({ v: Math.abs(n), sign: n < 0 ? -1 : d.sign })} />
                <span className="cad-tise">{unit}</span>
              </span>
            </Field>
          ))}
          </div>
        </>
      )}
      {kind === "fit" && (
        <>
          <Tiles data="tol-fit" cols={5} value={tol?.kind === "fit" ? tol.code : null} onChange={(code) => send({ kind: "fit", code })} list={codes.map((c) => ({ v: c, l: c }))} />
          <Field label={tr("Jiné pole nebo uložení")}>
            <TextField
              data="fit"
              label={tr("Jiné pole nebo uložení")}
              value={tol?.kind === "fit" ? tol.code : ""}
              placeholder="H7/g6"
              onCommit={(t) => {
                const p = parseDimTol(t);
                if (p?.kind === "fit") send(p);
                else setErr({ t: tr("„{0}“ není pole ISO 286 (např. H7, g6, H7/g6).", t) });
              }}
            />
          </Field>
          {info && <p className="cad-tise">{info}</p>}
        </>
      )}
      {kind === "limits" && tol?.kind === "limits" && (
        <div className="cad-dw-dvojice">
          <Field label={inUnit(tr("Největší rozměr [mm]"), unit)}>
            <NumField data-dw-num="tol-max" aria-label={inUnit(tr("Největší rozměr [mm]"), unit)} className="cad-dw-pole w-24" value={tol.max} live={false} onValue={(n) => (n > tol.min ? send({ ...tol, max: n }) : setErr({ t: tr("Největší rozměr musí být větší než nejmenší.") }))} />
          </Field>
          <Field label={inUnit(tr("Nejmenší rozměr [mm]"), unit)}>
            <NumField data-dw-num="tol-min" aria-label={inUnit(tr("Nejmenší rozměr [mm]"), unit)} className="cad-dw-pole w-24" value={tol.min} live={false} onValue={(n) => (n < tol.max ? send({ ...tol, min: n }) : setErr({ t: tr("Největší rozměr musí být větší než nejmenší.") }))} />
          </Field>
        </div>
      )}
      {err && (
        <p role="alert" data-dw-tol-err className="cad-dw-chyba">
          {err.t}
          {err.fix && (
            <button type="button" data-dw-act="tol-swap" onClick={() => send(err.fix!)}>
              {tr("Prohodit meze")}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
const round = (n: number) => Math.round(n * 1e4) / 1e4;
