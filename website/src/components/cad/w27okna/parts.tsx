"use client";
/** Společné díly oken (OK27-02): vysvětlivka po najetí, štítky vybraných ploch a hran, volba ukončení obrázky. */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import type { ExtentKind } from "@/cad/refs";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";

/** Krátká nápověda vedle popisku pole; delší se schová za „i“ a ukáže se po najetí nebo klepnutí. */
export function Hint({ text }: { text?: string }) {
  if (!text) return null;
  if (text.length <= 22) return <span className="cad-tise">{text}</span>;
  return <Why text={text} />;
}
export function Why({ text }: { text: string }) {
  const [on, setOn] = useState(false);
  return (
    <span className="cad-proc" data-on={on || undefined}>
      <button
        type="button"
        aria-label={tr("Vysvětlení")}
        aria-expanded={on}
        onClick={(e) => {
          e.preventDefault();
          setOn((v) => !v);
        }}
        onBlur={() => setOn(false)}
      >
        i
      </button>
      <span role="note">{text}</span>
    </span>
  );
}

/** Vysvětlivka celého formuláře: jeden řádek, celý text po kliknutí (najetím v bublině). */
export function Info({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <p
      className={cn("cad-info", open && "is-open")}
      data-info
      title={!open && typeof children === "string" ? children : undefined}
      onClick={() => setOpen((v) => !v)}
    >
      <i aria-hidden>i</i>
      <span>{children}</span>
    </p>
  );
}

const MAX = 6;
/** Vybrané plochy a hrany jako štítky, každý jde odebrat; víc než šest otevře popis všech. */
export function PickedChips({ kind, value, onChange, onMore }: { kind: "faces" | "edges"; value: number[]; onChange: (v: number[]) => void; onMore: () => void }) {
  const word = kind === "faces" ? tr("Plocha") : tr("Hrana");
  return (
    <div className="cad-stitky" data-picked-chips>
      {value.slice(0, MAX).map((i) => (
        <span key={i} className="cad-stitek">
          {word} {i + 1}
          <button type="button" aria-label={tr("Odebrat {0} {1} z výběru", word, i + 1)} onClick={() => onChange(value.filter((x) => x !== i))}>
            ×
          </button>
        </span>
      ))}
      {value.length > MAX && (
        <button type="button" className="cad-stitek" onClick={onMore}>
          {tr("a dalších {0}", value.length - MAX)}
        </button>
      )}
    </div>
  );
}

const EXT_ICON: Record<ExtentKind, string> = { blind: "ext-blind", midPlane: "ext-mid", throughAll: "ext-all", toFace: "ext-face", toNext: "ext-next", toVertex: "ext-vertex", offsetFromFace: "ext-offset", toBody: "ext-body" };
const MAIN: ExtentKind[] = ["blind", "midPlane", "throughAll", "toFace"];
/** Ukončení vysunutí: nejčastější volby obrázkem, zbylé v poslední dlaždici (nad ní leží rozbalovací seznam se vším). */
export function ExtentTiles({ list, value, onChange, children }: { list: { v: ExtentKind; l: string; hint: string }[]; value: ExtentKind; onChange: (v: ExtentKind) => void; children: React.ReactNode }) {
  const main = MAIN.map((v) => list.find((k) => k.v === v)).filter((k) => !!k).slice(0, list.length > 4 ? 3 : 4);
  const rest = list.length > main.length;
  const other = main.some((k) => k.v === value) ? null : list.find((k) => k.v === value);
  return (
    <div className="cad-volby">
      {main.map((k) => (
        <button key={k.v} type="button" className="cad-volba" aria-pressed={k.v === value} title={k.hint} onClick={() => onChange(k.v)}>
          <CadIcon name={EXT_ICON[k.v]} className="h-10 w-10" />
          {k.l}
        </button>
      ))}
      <span className={rest ? "cad-volba cad-volba-dalsi" : "sr-only"} data-on={other ? "1" : undefined} title={other?.hint ?? tr("Další způsoby ukončení")}>
        <CadIcon name={other ? EXT_ICON[other.v] : "chevronDown"} className="h-10 w-10" />
        <span>{other?.l ?? tr("Další…")}</span>
        {children}
      </span>
    </div>
  );
}
