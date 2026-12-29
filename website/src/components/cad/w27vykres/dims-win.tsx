"use client";
/** Více vybraných kót (vlna 27, VM27-11): do jedné řady, řady po stejném rozestupu, smazat – totéž co `výkres kóty zarovnat …`. */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import type { AlignMode } from "@/cad/w27vykres/align-dims";
import { rowScale } from "@/cad/w27vykres/rows-outside";
import { NumField } from "../w25gui18/num-field";
import { Act, Field, SelWin, Tiles } from "./fields";

function RowsDraw({ spread }: { spread?: boolean }) {
  const row = (x0: number, x1: number, y: number) => (
    <path key={`${x0}${y}`} d={`M${x0} ${y}H${x1}M${x0} ${y - 3}V24M${x1} ${y - 3}V24`} />
  );
  return (
    <svg viewBox="0 0 48 32" width={44} height={30} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.2">
      <path d="M4 24h40v6H4z" strokeWidth="1.8" />
      <g stroke="#e03930">{spread ? [row(6, 18, 19), row(6, 30, 13), row(6, 42, 7)] : [row(6, 17, 13), row(17, 30, 13), row(30, 42, 13)]}</g>
    </svg>
  );
}

export function DimsWin({ n, dims, narrow, align, onDelete, onClose }: { n: number; /** kolik z vybraných jsou délkové kóty */ dims: number; narrow: boolean; align: (mode: AlignMode, step: number) => void; onDelete: () => void; onClose: () => void }) {
  const [step, setStep] = useState(Math.round(7 * rowScale() * 10) / 10);
  return (
    <SelWin title={tr("Vybráno: {0}", n)} icon="dimSpace" onClose={onClose} data="multi" narrow={narrow}>
      {dims > 1 && (
        <>
          <Field label={tr("Zarovnat délkové kóty ({0})", dims)} stack>
            <Tiles<AlignMode>
              data="dims-align"
              cols={2}
              value={null}
              onChange={(m) => align(m, step)}
              list={[{ v: "row", l: tr("Do jedné řady"), hint: tr("všechny na čáru té, která je od dílu nejdál"), draw: <RowsDraw /> }, { v: "spread", l: tr("Řady nad sebou"), hint: tr("menší rozměr blíž k dílu, stejný rozestup"), draw: <RowsDraw spread /> }]}
            />
          </Field>
          <Field label={tr("Rozestup řad [mm]")}>
            <NumField data-dw-num="dims-step" aria-label={tr("Rozestup řad [mm]")} min={3} max={50} className="cad-dw-pole w-20" value={step} live={false} onValue={setStep} />
          </Field>
        </>
      )}
      <div className="cad-dw-akce-rada">
        <Act data="delete" icon="trash" danger onClick={onDelete}>
          {tr("Smazat vybrané")}
        </Act>
      </div>
    </SelWin>
  );
}
