"use client";

/**
 * Číselné pole tabulek pružin a zatížení (vlna 21): desetinná čárka i tečka, text se drží v poli během psaní – „1,“ ani „0“ se
 * nepřepíše (řízené pole s value = String(Number(text)) čárku smazalo a další číslice dala desetkrát větší hodnotu). Hodnota se
 * předá jen u platného čísla, které projde `valid`; prázdné pole = null jen s `empty` (tuhost „spočtená“). Změna hodnoty zvenku
 * (předvolba, „Rozměry jako“) text obnoví, po opuštění pole se ukáže platná hodnota.
 */
import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { getLang } from "@/cad/i18n";
import { isFormulaText } from "@/cad/w25gui18/num-expr";
import { numText } from "../w25gui18/num-field";

const numOrNull = (v: number) => (Number.isFinite(v) ? v : null);

const NUM = /^[-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/;
/** text → číslo (čárka i tečka); null = není (zatím) platné číslo */
export function parseDecimal(t: string): number | null {
  const s = t.trim();
  if (!NUM.test(s)) return null;
  const v = Number(s.replace(",", "."));
  return Number.isFinite(v) ? v : null;
}
const show = (v: number | null | undefined) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return "";
  const s = String(Math.round(v * 1e6) / 1e6);
  return getLang() === "en" ? s : s.replace(".", ",");
};

export function DecimalInput({ value, onValue, valid, empty, onBadText, ...rest }: { value: number | null | undefined; onValue: (v: number | null) => void; valid?: (v: number) => boolean; empty?: boolean; /** neplatný text v poli (QA3-U138): true = pole drží neplatnou hodnotu, nic se nepoužilo */ onBadText?: (bad: boolean) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "defaultValue" | "onInvalid">) {
  const [text, setText] = useState(() => show(value));
  // neplatný zápis (−1, 0 u kladné hodnoty, „abc“) se po opuštění pole NEVRACÍ potichu na předchozí hodnotu (QA3-U138, B110):
  // zůstane v poli červeně a volající ho ohlásí / zakáže potvrzení
  // kolo 18 gui: i vzorec (15-5, 2*12,5, (40-2)/2, proměnné modelu) – po Enter / opuštění pole se ukáže výsledek
  const parsed = parseDecimal(text) ?? (isFormulaText(text) ? numOrNull(numText(text)) : null);
  const bad = !!text.trim() && (parsed === null || (!!valid && !valid(parsed)));
  const badRef = useRef(false);
  useEffect(() => {
    if (badRef.current === bad) return;
    badRef.current = bad;
    onBadText?.(bad);
  }, [bad, onBadText]);
  useEffect(() => () => void (badRef.current && onBadText?.(false)), []); // eslint-disable-line react-hooks/exhaustive-deps
  // poslední hodnota předaná ven – ozvěna vlastního psaní text nepřepisuje
  const sent = useRef<number | null | undefined>(value);
  useEffect(() => {
    if (value === sent.current || (value != null && sent.current != null && Math.abs(value - sent.current) < 1e-12)) return;
    sent.current = value;
    setText(show(value));
  }, [value]);
  return (
    <input
      {...rest}
      inputMode="decimal"
      value={text}
      aria-invalid={bad || undefined}
      style={bad ? { ...rest.style, borderColor: "#E03930", background: "#fdecea" } : rest.style}
      onChange={(e) => {
        const t = e.target.value;
        setText(t);
        if (!t.trim()) {
          if (empty) {
            sent.current = null;
            onValue(null);
          }
          return;
        }
        const v = parseDecimal(t) ?? numOrNull(numText(t));
        if (v === null || (valid && !valid(v))) return;
        sent.current = v;
        onValue(v);
      }}
      onBlur={(e) => {
        if (!bad) setText(show(parsed ?? value));
        rest.onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !bad && parsed !== null && isFormulaText(text)) setText(show(parsed));
        rest.onKeyDown?.(e);
      }}
    />
  );
}
