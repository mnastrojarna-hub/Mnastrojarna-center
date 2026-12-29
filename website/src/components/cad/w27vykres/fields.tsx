"use client";
/** Díly oken výkresu (vlna 27): velké volby obrázkem, řádek s popiskem, rám okna (na počítači sloupec vlevo, na telefonu spodní list). */
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName } from "../cad-icons";
import { CloseBtn, WinPanel } from "../w27okna/win";

export type Tile<T extends string> = { v: T; l: string; icon?: CadIconName; draw?: React.ReactNode; hint?: string };
/** `cols` záporné = nejmenší šířka dlaždice v px (počet sloupců podle šířky okna) */
export function Tiles<T extends string>({ value, list, onChange, data, cols }: { value: T | null; list: Tile<T>[]; onChange: (v: T) => void; data: string; cols?: number }) {
  return (
    <div className="cad-dw-dlazdice" style={cols ? { gridTemplateColumns: cols < 0 ? `repeat(auto-fill, minmax(${-cols}px, 1fr))` : `repeat(${cols}, minmax(0, 1fr))` } : undefined} data-dw-volba={data}>
      {list.map((k) => (
        <button key={k.v} type="button" data-v={k.v} className="cad-volba" aria-pressed={k.v === value} title={k.hint ?? k.l} onClick={() => onChange(k.v)}>
          {k.draw ?? (k.icon ? <CadIcon name={k.icon} className="h-8 w-8" /> : null)}
          <span>{k.l}</span>
        </button>
      ))}
    </div>
  );
}
export function Field({ label, children, stack }: { label: string; children: React.ReactNode; stack?: boolean }) {
  return (
    <div className={cn("cad-dw-radek", stack && "cad-dw-radek-pod")}>
      <span>{label}</span>
      <div>{children}</div>
    </div>
  );
}
/** textové pole, které zapíše hodnotu po Enter nebo po opuštění */
export function TextField({ value, onCommit, label, data, list, placeholder }: { value: string; onCommit: (v: string) => void; label: string; data: string; list?: string[]; placeholder?: string }) {
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);
  return (
    <>
      <input
        data-dw-text={data}
        aria-label={label}
        value={t}
        placeholder={placeholder}
        list={list ? `dw-${data}` : undefined}
        onChange={(e) => {
          setT(e.target.value);
          if (list?.includes(e.target.value)) onCommit(e.target.value);
        }}
        onBlur={() => t !== value && onCommit(t)}
        onKeyDown={(e) => e.key === "Enter" && t !== value && onCommit(t)}
        className="cad-dw-pole w-full"
      />
      {list && (
        <datalist id={`dw-${data}`}>
          {list.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
      )}
    </>
  );
}
export function Act({ icon, children, onClick, data, danger, disabled }: { icon?: CadIconName; children: React.ReactNode; onClick: () => void; data: string; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" data-dw-act={data} disabled={disabled} onClick={onClick} className={cn("cad-dw-akce", danger && "is-danger")}>
      {icon && <CadIcon name={icon} className="h-5 w-5 shrink-0" />}
      <span>{children}</span>
    </button>
  );
}

/** úzké okno (telefon) */
export function useNarrow(): boolean {
  const [n, setN] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 639px)");
    const f = () => setN(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return n;
}

/** Nastavení vybraného pohledu / značky: na počítači nahoře v levém sloupci výkresu, na telefonu spodní list nad výkresem. */
export function SelWin({ title, icon, onClose, children, data, narrow }: { title: string; icon: CadIconName; onClose: () => void; children: React.ReactNode; data: string; narrow: boolean }) {
  if (narrow)
    return (
      <WinPanel winId="drawing-sel" title={title} icon={icon} onClose={onClose}>
        <div data-dw-win={data}>{children}</div>
      </WinPanel>
    );
  return (
    <section data-dw-win={data} aria-label={title} className="cad-okno-telo cad-dw-okno">
      <div className="cad-okno-hlava">
        <CadIcon name={icon} className="h-8 w-8 shrink-0" />
        <p className="cad-okno-titul">{title}</p>
        <CloseBtn onClose={onClose} />
      </div>
      <div className="cad-panel-obsah">{children}</div>
    </section>
  );
}
