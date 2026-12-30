"use client";
/** OP28: seznam míst, kde obrys není uzavřený – stejný ve skice i ve formuláři prvku. */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import type { ProfileSpot } from "@/cad/w28profil/profile-spots";

const btn = "min-h-[40px] rounded border px-3 text-[12.5px] font-medium sm:min-h-[30px] sm:px-2.5";
export const btnPlain = `${btn} border-[#cfd6de] bg-white text-[#26303b] hover:bg-[#f3f6f9]`;
export const btnMain = `${btn} border-[#16a34a] bg-[#16a34a] text-white hover:bg-[#15803d]`;
const SHORT = 4;

export function SpotList({ spots, onZoom, onFix }: { spots: ProfileSpot[]; onZoom: (s: ProfileSpot) => void; onFix: (s: ProfileSpot) => void }) {
  const [all, setAll] = useState(false);
  return (
    <ul className="space-y-1.5" data-profile-spots={spots.length}>
      {(all ? spots : spots.slice(0, SHORT)).map((s, i) => (
        <li key={s.key} className="rounded border border-red-200 bg-white px-2 py-1.5">
          <p className="flex gap-1.5 text-[12.5px] leading-snug text-[#26303b]">
            <span className="mt-[3px] h-3 w-3 shrink-0 rounded-full border-2 border-[#dc2626]" aria-hidden />
            <span>
              {i + 1}. {s.text}
            </span>
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <button type="button" data-spot-zoom={i} className={btnPlain} onClick={() => onZoom(s)}>
              {tr("Přiblížit")}
            </button>
            {s.fix && (
              <button type="button" data-spot-fix={i} className={btnPlain} onClick={() => onFix(s)}>
                {s.fix.kind === "join" ? tr("Dopojit") : s.fix.kind === "trim" ? tr("Zkrátit přesah") : tr("Smazat dvojí čáru")}
              </button>
            )}
          </div>
        </li>
      ))}
      {!all && spots.length > SHORT && (
        <li>
          <button type="button" className={btnPlain} onClick={() => setAll(true)}>
            {tr("Ukázat všech {0} míst", spots.length)}
          </button>
        </li>
      )}
    </ul>
  );
}
