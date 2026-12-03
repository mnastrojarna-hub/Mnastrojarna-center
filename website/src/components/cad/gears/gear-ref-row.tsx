"use client";

import { tr } from "@/cad/i18n";
import type { GearData, GearRow } from "@/cad/gears";
import type { ExtParam } from "@/cad/ext/registry";
import type { Ref } from "@/cad/refs";
import { ExtDirectionParam } from "../ext-params";
import { RefField } from "../ref-field";

/**
 * Řádky polohy a směru odkazem (bod / hrana / plocha – `RefField`, směr osy – `ExtDirectionParam`) pro tabulku kola:
 * stejné v průvodci při vytvoření i ve formuláři úprav (QA2-06). Ostatní řádky = null (tabulka je kreslí sama).
 */
export function gearRefRow(params: ExtParam[], data: GearData | undefined, onChange: (p: GearData) => void) {
  return function gearRefCell(r: GearRow) {
    if (r.kind === "point")
      return (
        <div data-gear-ref={r.key}>
          <RefField label={r.label} want="point" allowXyz={false} compact value={(data?.[r.key] as Ref | undefined) ?? undefined} onChange={(ref) => onChange({ [r.key]: ref })} />
          {!!data?.[r.key] && (
            <button type="button" className="mt-1 text-[11px] text-brand underline" onClick={() => onChange({ [r.key]: null })}>
              {tr("Zrušit odkaz (použít souřadnice)")}
            </button>
          )}
        </div>
      );
    if (r.kind === "direction") {
      const p = params.find((x) => x.key === r.key) as Extract<ExtParam, { kind: "direction" }> | undefined;
      return p ? <ExtDirectionParam p={{ ...p, label: "", hint: undefined }} value={data?.[r.key]} onChange={(d) => onChange({ [r.key]: d })} /> : null;
    }
    return null;
  };
}

