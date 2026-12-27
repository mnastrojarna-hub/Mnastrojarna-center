"use client";

/**
 * Hustota a hmotnost kusu v oknech (vlna 27, MG27-04): správce dílu, Hmotnostní vlastnosti a panel importované komponenty –
 * stejné pravidlo jako příkazy `hustota …` a `hmotnost …` (cad/agent-mass.ts): čárka i tečka, i výraz; prázdné pole = podle třídy
 * materiálu / z objemu. Neplatná hodnota se nezapíše a vysvětlí se pod polem.
 */
import { useState } from "react";
import { massValue, type MassField } from "@/cad/agent-mass";
import { tr } from "@/cad/i18n";
import { densityInfo, withMass, type MassSource } from "@/cad/mass-model";
import { sheetMaterial, MATERIALS } from "@/lib/mesh-metrics";

const show = (v: number | undefined) => (v === undefined ? "" : v.toLocaleString("cs-CZ", { maximumFractionDigits: 6, useGrouping: false }));

function Field({ field, value, label, placeholder, title, onSet }: { field: MassField; value?: number; label: string; placeholder: string; title: string; onSet: (v: number | null) => void }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <label className="block min-w-0 flex-1">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-[#6b7785]">{label}</span>
      <input
        key={`${field}-${value ?? ""}`}
        type="text"
        inputMode="text"
        data-mass-field={field}
        aria-label={label}
        aria-invalid={!!err || undefined}
        defaultValue={show(value)}
        placeholder={placeholder}
        title={title}
        onBlur={(e) => {
          const t = e.target.value.trim();
          try {
            const v = t ? massValue(field, t) : null;
            setErr(null);
            if ((v ?? undefined) !== value) onSet(v);
            else e.target.value = show(value);
          } catch (x) {
            setErr((x as Error).message);
          }
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className="w-full rounded border border-[#cfd6de] bg-white px-2 py-1.5 text-[12.5px] outline-none focus:border-brand"
      />
      {err && <span role="alert" className="mt-1 block text-[11px] leading-snug text-[#a3261e]">{err}</span>}
    </label>
  );
}

export function MassFields<T extends MassSource>({ doc, onChange }: { doc: T; onChange: (next: T) => void }) {
  const auto = densityInfo({ ...doc, density: undefined });
  return (
    <div data-mass-fields className="mt-2 flex gap-2">
      <Field
        field="density"
        value={doc.density}
        label={tr("Vlastní hustota (g/cm³)")}
        placeholder={auto.value === null ? tr("neznámá") : show(auto.value)}
        title={tr("Hustota materiálu, který v nabídce není. Prázdné pole = podle třídy. Číslo s čárkou i tečkou, i výraz.")}
        onSet={(v) => onChange(withMass(doc, { density: v }))}
      />
      <Field
        field="massEach"
        value={doc.massEach}
        label={tr("Hmotnost kusu (kg)")}
        placeholder={tr("z objemu")}
        title={tr("Skutečná hmotnost jednoho kusu, třeba nakupovaného dílu nakresleného jen obrysem. Má přednost před hustotou. Prázdné pole = z objemu.")}
        onSet={(v) => onChange(withMass(doc, { massEach: v }))}
      />
    </div>
  );
}

/** hodnota nabídky Materiál: u neznámého materiálu prázdná (jinak by ukazovala ocel, podle které se nepočítá, a nešla znovu zvolit) */
export const classValue = (doc: MassSource): string => {
  const r = densityInfo(doc);
  return r.by === "unknown" ? "" : r.by === "class" ? r.cls : (doc.material ?? r.cls);
};
export const UnknownOption = ({ doc }: { doc: MassSource }) => (classValue(doc) ? null : <option value="" disabled>{tr("neznámý – zvolte třídu nebo zadejte hustotu")}</option>);

/** popisek třídy, podle které se hmotnost počítá, nebo proč ne (řádek Hustota, čip dole) */
export function densityLabel(doc: MassSource): string {
  const r = densityInfo(doc);
  if (doc.massEach) return tr("zadaná ručně");
  if (r.value === null) return tr("neznámá – zadejte hustotu nebo hmotnost kusu");
  return `${show(r.value)} g/cm³${r.by === "own" ? ` (${tr("vlastní")})` : r.by === "assumed" ? ` (${tr("předpoklad")})` : ""}`;
}
/** materiál do čipu pod modelem */
export const materialChip = (doc: MassSource): string => {
  const r = densityInfo(doc);
  return r.by === "class" ? (MATERIALS.find((m) => m.id === r.cls)?.label ?? r.cls) : doc.materialName?.trim() || sheetMaterial(MATERIALS.find((m) => m.id === r.cls)?.label ?? r.cls);
};
