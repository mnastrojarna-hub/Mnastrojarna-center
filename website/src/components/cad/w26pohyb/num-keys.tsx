"use client";
/**
 * AU26-08 (vlna 26): na telefonu ukáže číselné pole (inputMode="decimal") klávesnici bez + − × ÷ a závorek, takže vzorec ani
 * záporné číslo nešlo napsat. Nad klávesnicí se proto u každého číselného pole CADu objeví lišta s velkými klávesami; vkládá se
 * na místo kurzoru jako běžné psaní (pole o ničem neví). Jen dotykové ovládání.
 * Pole s proměnnými (`data-num-formula`) mají celou klávesnici s písmeny, znaménka jsou v ní až na druhé straně – lišta platí i pro ně.
 */
import { useEffect, useState } from "react";
import { getLang, tr } from "@/cad/i18n";
import { RootFlag } from "../w27okna/root-flag";

const isNumeric = (el: Element | null): el is HTMLInputElement => el instanceof HTMLInputElement && (/^(decimal|numeric)$/.test(el.inputMode) || el.dataset.numFormula !== undefined) && !el.readOnly && !el.disabled;

/** vloží text na místo kurzoru stejně jako klávesnice (událost input → React) */
export function insertAtCaret(el: HTMLInputElement, s: string) {
  el.focus();
  if (typeof document.execCommand === "function" && document.execCommand("insertText", false, s)) return;
  const a = el.selectionStart ?? el.value.length;
  const b = el.selectionEnd ?? a;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, el.value.slice(0, a) + s + el.value.slice(b));
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.setSelectionRange(a + s.length, a + s.length);
}

export function NumKeysBar() {
  const [el, setEl] = useState<HTMLInputElement | null>(null);
  const [bottom, setBottom] = useState(0);
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const inn = (e: FocusEvent) => setEl(isNumeric(e.target as Element) ? (e.target as HTMLInputElement) : null);
    const out = () => setTimeout(() => !isNumeric(document.activeElement) && setEl(null), 0);
    // Enter hodnotu potvrdí a pole opustí (klávesnice i lišta se zavřou) – jinak lišta zakrývala tlačítko OK formuláře (AU26-13)
    const enter = (e: KeyboardEvent) => {
      const t = e.target as HTMLInputElement;
      if (e.key === "Enter" && isNumeric(t)) setTimeout(() => document.activeElement === t && t.blur(), 0);
    };
    document.addEventListener("keydown", enter);
    document.addEventListener("focusin", inn);
    document.addEventListener("focusout", out);
    return () => {
      document.removeEventListener("keydown", enter);
      document.removeEventListener("focusin", inn);
      document.removeEventListener("focusout", out);
    };
  }, []);
  // nad vysunutou klávesnicí (viditelná část okna)
  useEffect(() => {
    const vv = window.visualViewport;
    if (!el || !vv) return;
    const place = () => setBottom(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    place();
    vv.addEventListener("resize", place);
    vv.addEventListener("scroll", place);
    return () => {
      vv.removeEventListener("resize", place);
      vv.removeEventListener("scroll", place);
    };
  }, [el]);
  if (!el) return null;
  const dec = getLang() === "en" ? "." : ",";
  const keys: [string, string, string][] = [
    ["−", "-", tr("minus")],
    ["+", "+", tr("plus")],
    ["×", "*", tr("krát")],
    ["÷", "/", tr("děleno")],
    ["(", "(", tr("levá závorka")],
    [")", ")", tr("pravá závorka")],
    [dec, dec, tr("desetinná čárka")],
  ];
  return (
    <div data-num-keys role="toolbar" aria-label={tr("Klávesy pro vzorec")} style={{ bottom }} className="fixed inset-x-0 z-[1200] flex gap-1 border-t border-[#cfd6de] bg-[#eef2f6] p-1 shadow-[0_-4px_14px_rgba(0,0,0,.12)]">
      <RootFlag name="data-cad-klavesy" />
      {keys.map(([label, ins, title]) => (
        <button
          key={title}
          type="button"
          data-num-key={ins}
          aria-label={title}
          // pole neztratí kurzor (klávesnice zůstane otevřená)
          onPointerDown={(e) => {
            e.preventDefault();
            insertAtCaret(el, ins);
          }}
          onMouseDown={(e) => e.preventDefault()}
          className="h-12 min-w-0 flex-1 rounded-md border border-[#cfd6de] bg-white text-[22px] font-medium leading-none text-ink-800 active:bg-[#dbe3ec]"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
