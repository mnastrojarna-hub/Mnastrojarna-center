"use client";
/** Karta Díly okna Pneumatika (vlna 28, PN28-04): přípojky dílů v sestavě, spojení dvou dílů a hadice mezi nimi. Vše provede příkaz `pneumatika …`. */
import { useMemo, useState } from "react";
import { tr } from "@/cad/i18n";
import { HOSES } from "@/cad/library/pneu-tables";
import type { AsmComponent, CadDoc } from "@/cad/types";
import { hoseGap, minRadius } from "@/cad/w28pneudily/hose";
import { compPorts, fits, inWorld, occupant } from "@/cad/w28pneudily/join";
import type { Port } from "@/cad/library/pneu-ports";
import { Num } from "./props";
import { Btn, Field, Segmented, selectCls } from "./ui";

export const hasPorts = (doc: CadDoc): boolean => (doc.components ?? []).some((c) => compPorts(c).length > 0);
type End = { comp: string; port: string };

/** volná přípojka: nic v ní není (hadici pustí i do závitu se šroubením, ze kterého ještě nevede) */
function free(doc: CadDoc, c: AsmComponent, p: Port, hose: boolean): boolean {
  const o = occupant(doc, inWorld(c, p));
  return !o || (hose && !o.comp.hose && compPorts(o.comp).some((q) => q.join.startsWith("tube ") && !occupant(doc, inWorld(o.comp, q))));
}

export function PneuConnect({ doc, picked, run }: { doc: CadDoc; picked: string | null; run: (line: string) => unknown }) {
  const [mode, setMode] = useState<"join" | "hose">("join");
  const [a, setA] = useState<End>({ comp: "", port: "" });
  const [b, setB] = useState<End>({ comp: "", port: "" });
  const [turn, setTurn] = useState(0);
  const [d, setD] = useState(8);
  const [radius, setRadius] = useState(0);
  const hose = mode === "hose";
  const list = useMemo(
    () => (doc.components ?? []).flatMap((c, i) => {
      if (c.hose) return [];
      const ports = compPorts(c).filter((p) => (hose ? p.sex === "f" && /^(tube |G|M5$)/.test(p.join) && (!p.join.startsWith("tube ") || p.join === `tube ${d}`) : true) && free(doc, c, p, hose));
      return ports.length ? [{ c, n: i + 1, ports }] : [];
    }),
    [doc, hose, d],
  );
  const hoses = useMemo(() => (doc.components ?? []).filter((c) => c.hose).map((c) => ({ c, gap: hoseGap(doc, c) })), [doc]);
  const loose = hoses.filter((h) => h.gap === null || h.gap > 1e-4);
  // klepnutí na díl v modelu ho dosadí do prvního výběru
  const sideA = list.find((x) => x.c.id === (a.comp || picked)) ?? list[0];
  const portA = sideA?.ports.find((p) => p.id === a.port) ?? sideA?.ports[0];
  const others = useMemo(() => (portA ? list.filter((x) => hose || x.c.id !== sideA?.c.id).map((x) => ({ ...x, ports: x.ports.filter((p) => (hose ? x.c.id !== sideA?.c.id || p.id !== portA.id : fits(portA, p))) })).filter((x) => x.ports.length) : []), [list, portA, sideA, hose]);
  const sideB = others.find((x) => x.c.id === b.comp) ?? others.find((x) => x.c.id !== sideA?.c.id) ?? others[0];
  const portB = sideB?.ports.find((p) => p.id === b.port) ?? sideB?.ports[0];

  if (doc.kind !== "assembly" || !hasPorts(doc))
    return <p className="mt-2 text-[12px] leading-snug text-[#5b6776]">{tr("Otevřete sestavu a vložte do ní díly z knihovny Normálie, skupina Pneumatika a hydraulika. Tady je pak spojíte a povedete mezi nimi hadice.")}</p>;
  const pick = (label: string, side: typeof sideA, port: Port | undefined, from: typeof list, set: (e: End) => void, mark: string) => (
    <div className="grid grid-cols-[3fr_2fr] gap-x-2">
      <Field label={label}>
        <select data-pneu-comp={mark} className={selectCls} value={side?.c.id ?? ""} onChange={(e) => set({ comp: e.target.value, port: "" })}>
          {from.map((x) => <option key={x.c.id} value={x.c.id}>{`#${x.n} ${x.c.name}`}</option>)}
        </select>
      </Field>
      <Field label={tr("Přípojka")}>
        <select data-pneu-port={mark} className={selectCls} value={port?.id ?? ""} onChange={(e) => set({ comp: side?.c.id ?? "", port: e.target.value })}>
          {(side?.ports ?? []).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </Field>
    </div>
  );
  const go = () => {
    if (!sideA || !portA || !sideB || !portB) return;
    const ends = `"#${sideA.n}" "${portA.id}" "#${sideB.n}" "${portB.id}"`;
    run(hose ? `pneumatika hadice ${d} ${ends}${radius ? ` poloměr ${radius}` : ""}` : `pneumatika spojit ${ends}${turn ? ` natočení ${turn}` : ""}`);
  };
  return (
    <div data-pneu-connect>
      <div className="mt-2"><Segmented size="sm" value={mode} options={[{ v: "join", l: tr("Spojit díly") }, { v: "hose", l: tr("Vést hadici") }]} onChange={setMode} /></div>
      {hose && (
        <div className="grid grid-cols-2 gap-x-2">
          <Field label={tr("Hadice, vnější ⌀")}>
            <select data-pneu-hose className={selectCls} value={d} onChange={(e) => setD(Number(e.target.value))}>
              {Object.keys(HOSES).map((k) => <option key={k} value={k}>{`${k} mm`}</option>)}
            </select>
          </Field>
          <Num label={tr("Poloměr ohybu (0 = nejmenší {0})", minRadius(d))} suffix="mm" length={false} min={0} step={5} value={radius} onChange={setRadius} />
        </div>
      )}
      {pick(hose ? tr("Z dílu") : tr("Přisunout díl"), sideA, portA, list, setA, "a")}
      {sideB ? pick(hose ? tr("Do dílu") : tr("K dílu"), sideB, portB, others, setB, "b") : <p className="mt-2 text-[12px] text-[#8a4b00]">{hose ? tr("Chybí druhá volná přípojka.") : tr("K této přípojce v sestavě nic volného nepasuje.")}</p>}
      {!hose && <Num label={tr("Natočení kolem osy")} suffix="°" length={false} step={15} value={turn} onChange={setTurn} />}
      <div className="mt-2 flex flex-wrap gap-2">
        <span data-pneu-go><Btn primary disabled={!portB} onClick={go}>{hose ? tr("Vést hadici") : tr("Spojit")}</Btn></span>
        {hoses.length > 0 && <span data-pneu-redo><Btn onClick={() => run("pneumatika hadice obnovit")}>{tr("Obnovit hadice")}</Btn></span>}
      </div>
      {hose && <p className="mt-2 text-[11.5px] leading-snug text-[#6b7785]">{tr("Do závitu se šroubení vloží samo. Hadice drží poloměr ohybu, ale ostatní díly neobchází – cestu zkontrolujte tlačítkem Kolize.")}</p>}
      {loose.length > 0 && <p data-pneu-loose className="mt-2 text-[12px] leading-snug text-[#8a4b00]">{tr("Hadice nesedí na přípojkách, díly se pohnuly: {0}", loose.map((h) => h.c.name).join(", "))}</p>}
    </div>
  );
}
