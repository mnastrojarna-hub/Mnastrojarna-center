"use client";
/**
 * Vlna 24, kolo 4, stopa ux (K11 – audit ovládání):
 *  U11 – toleranční třída závitu ISO 965 z nabídky s výchozí hodnotou z kontextu (vnitřní 6H, vnější 6g). Dřív šla třída zadat
 *        jen textem (`upravit "Díra 1" threadClass=6G`), formulář ji neukazoval vůbec.
 *  U12 – vlastní závit klikem: jmenovitý průměr a stoupání z nabídky řady ISO 261 (nebo jiné stoupání číslem) místo psaní
 *        označení „M18×1,5“ z paměti. Výsledek je totéž označení jako v textu (`závit M18×1,5`, `díra … závit M110×3`).
 */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import { CUSTOM_THREAD_MAX, threadByName } from "@/cad/defaults";
import { defaultThreadClass, isoPitches, isThreadClass } from "@/cad/thread-spec";
import { Field, Num, selectCls } from "../props";

const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

/** nabídka tříd ISO 965-1: nejběžnější první, výchozí 6H / 6g */
const CLASSES_IN = ["6H", "5H", "7H", "6G", "7G", "4H5H", "5H6H"];
const CLASSES_EX = ["6g", "6h", "6e", "6f", "4h", "8g", "4g6g", "5g6g"];

/** Toleranční třída závitu – nabídka; prázdná hodnota = výchozí (6H vnitřní / 6g vnější), uložená neznámá třída se ukáže jako „(zadaná)“. */
export function ThreadClassField({ internal, value, onChange }: { internal: boolean; value: string | undefined; onChange: (cls: string | undefined) => void }) {
  const def = defaultThreadClass(internal);
  const list = internal ? CLASSES_IN : CLASSES_EX;
  const cur = (value ?? "").trim();
  const shown = cur || def;
  const other = shown && !list.includes(shown);
  return (
    <Field label={tr("Toleranční třída (ISO 965)")}>
      <select
        data-thread-class={shown}
        aria-label={tr("Toleranční třída závitu")}
        className={selectCls}
        value={shown}
        onChange={(e) => onChange(e.target.value === def ? undefined : e.target.value)}
      >
        {other && <option value={shown}>{isThreadClass(shown, internal) ? tr("{0} (zadaná)", shown) : tr("{0} (neplatná pro tuto stranu)", shown)}</option>}
        {list.map((c) => (
          <option key={c} value={c}>
            {c === def ? tr("{0} – výchozí (střední jakost)", c) : c}
          </option>
        ))}
      </select>
    </Field>
  );
}

/**
 * Vlastní závit: průměr čísly (rozměr), stoupání z řady ISO 261 pro ten průměr, jinak číslem. Mimo řadu hlásí formulář
 * i prvek ⚠ thread.pitch-nonstandard (pitchNote) – nic se tiše neopraví.
 */
export function CustomThreadField({ designation, onChange }: { designation: string | undefined; onChange: (designation: string) => void }) {
  const t = threadByName(designation);
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<number>(t?.d ?? 20);
  const [p, setP] = useState<number>(t?.pitch ?? (isoPitches(20)[0] ?? 2.5));
  const pitches = isoPitches(d);
  const name = (dd: number, pp: number) => `M${fmt(dd)}×${fmt(pp)}`;
  const valid = d >= 1 && d <= CUSTOM_THREAD_MAX && p > 0 && p < d / 2;
  const apply = (dd: number, pp: number) => {
    if (dd >= 1 && dd <= CUSTOM_THREAD_MAX && pp > 0 && pp < dd / 2) onChange(name(dd, pp));
  };
  if (!open)
    return (
      <button type="button" data-custom-thread-open onClick={() => (setOpen(true), t && (setD(t.d), setP(t.pitch)))} className="w-full rounded-md border border-ink-700/15 bg-white px-2 py-1.5 text-left text-[12px] text-ink-700/80 hover:border-brand hover:text-brand">
        {tr("Vlastní závit – průměr a stoupání…")}
      </button>
    );
  return (
    <div data-custom-thread className="space-y-2 rounded-lg border border-ink-700/10 bg-steel-50/60 p-2">
      <p className="text-[11px] font-medium uppercase tracking-wider text-ink-700/55">{tr("Vlastní závit")}</p>
      <div className="grid grid-cols-2 gap-2">
        <Num label={tr("Jmenovitý Ø")} value={d} min={1} max={CUSTOM_THREAD_MAX} onChange={(v) => { setD(v); const ps = isoPitches(v); const np = ps.length ? (ps.includes(p) ? p : ps[0]) : p; setP(np); apply(v, np); }} />
        <Field label={tr("Stoupání")}>
          <select data-custom-thread-pitch aria-label={tr("Stoupání závitu")} className={selectCls} value={pitches.includes(p) ? String(p) : "other"} onChange={(e) => { if (e.target.value === "other") return; const np = Number(e.target.value); setP(np); apply(d, np); }}>
            {pitches.map((x, i) => (
              <option key={x} value={String(x)}>
                {fmt(x)} {i === 0 && d <= 68 ? tr("(hrubé)") : tr("(jemné)")}
              </option>
            ))}
            <option value="other">{pitches.length ? tr("jiné (mimo ISO 261)…") : tr("mimo katalog – zadejte níže")}</option>
          </select>
        </Field>
      </div>
      {!pitches.includes(p) && <Num label={tr("Stoupání (číslem)")} value={p} min={0.05} step={0.05} onChange={(v) => { setP(v); apply(d, v); }} />}
      <p className="text-[11px] text-ink-700/55">
        {valid ? tr("Označení: {0}", name(d, p)) : tr("Stoupání musí být menší než polovina průměru.")}
      </p>
    </div>
  );
}
