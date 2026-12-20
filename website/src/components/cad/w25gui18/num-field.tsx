"use client";

/**
 * Kolo 18 (gui, „vzorce všude“): jedno číselné pole pro celé GUI. Přijme číslo i vzorec (`15-5`, `2*12,5`, `(40-2)/2`,
 * proměnné modelu); vzorec se vyhodnotí po Enter nebo opuštění pole, v poli se pak ukáže výsledek. Chyba = hláška u pole
 * (role="alert", `data-num-error`), zadání v poli zůstane a hodnota se nezapíše. Esc vrátí původní hodnotu.
 *
 * Čisté číslo se během psaní potvrzuje průběžně (jako dřív u polí s okamžitou odezvou), vzorec až po Enter / opuštění.
 * Text se během psaní drží v poli – řízené `value={číslo}` už nesmaže „15-“ ani „1,“.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { getLang } from "@/cad/i18n";
import { evalNumText, fmtNum, isFormulaText, numLimitError, numOf, plainNumber, type NumLimits } from "@/cad/w25gui18/num-expr";
import { getNumScope } from "@/cad/w25gui18/num-scope";

export type NumFieldProps = {
  value: number | null | undefined;
  /** platná hodnota (po vyhodnocení vzorce, v mezích) */
  onValue: (v: number) => void;
  /** prázdné pole po potvrzení (bez této funkce se prázdné pole vrátí na hodnotu) */
  onEmpty?: () => void;
  /** změna stavu chyby (např. zakázat OK dialogu) */
  onError?: (error: string | null) => void;
  /** vlastní proměnné (výchozí: proměnné aktivního modelu) */
  scope?: Record<string, number>;
  /** false = i čisté číslo až po Enter / opuštění pole */
  live?: boolean;
  /** zobrazení hodnoty v poli (výchozí: ≤ 6 des. míst, desetinná čárka) */
  format?: (v: number) => string;
} & NumLimits &
  Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange" | "type" | "min" | "max" | "onError">;

export function NumField({ value, onValue, onEmpty, onError, scope, live = true, format, min, max, integer, check, onKeyDown, onBlur, onFocus, style, ...rest }: NumFieldProps) {
  const show = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? "" : format ? format(v) : fmtNum(v, getLang()));
  const [text, setText] = useState(() => show(value));
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const focused = useRef(false);
  const sent = useRef<number | null | undefined>(value);
  const lim: NumLimits = { min, max, integer, check };
  const errId = useId();
  const latestErr = useRef<string | null>(null);
  const setError = (e: string | null) => {
    setErr(e);
    if (latestErr.current !== e) {
      latestErr.current = e;
      onError?.(e);
    }
  };

  // hodnota zvenku (předvolba, Zpět, jiný výběr) – text se obnoví, jen když se do pole právě nepíše
  useEffect(() => {
    if (value === sent.current || (value != null && sent.current != null && Math.abs(value - sent.current) < 1e-12)) return;
    sent.current = value;
    if (focused.current) return;
    setText(show(value));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const emit = (v: number) => {
    sent.current = v;
    if (value == null || Math.abs(v - value) > 1e-12) onValue(v);
  };

  /** Enter / opuštění pole: vzorec → číslo; chyba → hláška, zadání zůstane */
  const commit = (t: string): boolean => {
    if (!t.trim()) {
      if (onEmpty) {
        setError(null);
        sent.current = null;
        onEmpty();
        return true;
      }
      setText(show(value));
      setError(null);
      return true;
    }
    const r = evalNumText(t, scope ?? getNumScope(), lim);
    if (!r.ok) {
      setError(r.error);
      return false;
    }
    setError(null);
    setText(show(r.value));
    emit(r.value);
    return true;
  };

  return (
    <>
      <input
        {...rest}
        ref={ref}
        type="text"
        inputMode={rest.inputMode ?? (integer && (min ?? 0) >= 0 ? "numeric" : "decimal")}
        autoComplete="off"
        spellCheck={false}
        value={text}
        data-num-field=""
        aria-invalid={err ? true : rest["aria-invalid"]}
        aria-describedby={err ? errId : rest["aria-describedby"]}
        title={err ?? rest.title}
        style={err ? { ...style, borderColor: "#E03930", background: "#fdecea" } : style}
        onFocus={(e) => {
          focused.current = true;
          onFocus?.(e);
        }}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          if (err) setError(null);
          if (!live) return;
          const v = plainNumber(t);
          if (v === null || numLimitError(v, lim)) return;
          emit(v);
        }}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === "Enter") commit(e.currentTarget.value);
          else if (e.key === "Escape") {
            setText(show(value));
            setError(null);
          }
          onKeyDown?.(e);
        }}
        onBlur={(e) => {
          focused.current = false;
          commit(e.currentTarget.value);
          onBlur?.(e);
        }}
      />
      {err && <NumFieldError id={errId} anchor={ref} text={err} />}
    </>
  );
}

/** hláška u pole: plovoucí pod polem (portál), aby nerozbila rozložení řádků a tabulek */
function NumFieldError({ id, anchor, text }: { id: string; anchor: React.RefObject<HTMLInputElement | null>; text: string }) {
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.min(320, Math.max(180, r.width));
      const left = Math.max(4, Math.min(r.left, window.innerWidth - width - 4));
      setPos({ left, top: r.bottom + 2, width });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, text]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <span
      id={id}
      role="alert"
      data-num-error=""
      style={{ position: "fixed", left: pos?.left ?? -9999, top: pos?.top ?? -9999, maxWidth: pos?.width ?? 320, zIndex: 1000 }}
      className="pointer-events-none rounded border border-[#E03930]/40 bg-white px-1.5 py-0.5 text-[11px] leading-snug text-[#b3261e] shadow"
    >
      {text}
    </span>,
    document.body,
  );
}

/**
 * Pro pole, která si drží vlastní text a hlášku (nejde je nahradit `NumField` bez ztráty jejich chování): po Enter nebo
 * opuštění pole se platný vzorec v textu nahradí výsledkem (`15-5` → `10`); neplatný vzorec zůstane, hlášku dává pole samo.
 * Číslo z textu pro jejich kontrolu: `numText(text)` (čisté číslo i vzorec, proměnné modelu; jinak NaN).
 */
export function formulaCommitProps(text: string, setText: (t: string) => void, o: { onCommit?: (v: number) => void; scope?: Record<string, number> } = {}) {
  const run = (t: string) => {
    if (!isFormulaText(t)) return;
    const r = evalNumText(t, o.scope ?? getNumScope());
    if (!r.ok) return;
    const shown = fmtNum(r.value, getLang());
    if (shown !== text) setText(shown);
    o.onCommit?.(r.value);
  };
  return {
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => run(e.currentTarget.value),
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") run(e.currentTarget.value);
    },
  };
}

/** číslo z textu pole: čisté číslo i vzorec (proměnné aktivního modelu), jinak NaN */
export const numText = (t: string, scope?: Record<string, number>) => numOf(t, scope ?? getNumScope());
