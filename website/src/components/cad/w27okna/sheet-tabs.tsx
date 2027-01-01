"use client";
/** Telefon: jeden viditelný spodní list a přepínací záložky ostatních otevřených oken (výpočet pořadí `cad/w27okna/sheet-stack.ts`). */
import { useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { tr } from "@/cad/i18n";
import { SheetStack } from "@/cad/w27okna/sheet-stack";
import { AlertMark, type AlertLevel } from "./alerts";
import { CadIcon, type CadIconName, type Tone } from "../cad-icons";

const stack = new SheetStack<Tone>();
const empty = stack.get();

/** Přihlásí okno mezi listy. Vrací, jestli je na telefonu zakryté jiným, a klíč pro záložky. */
export function useSheet(s: { title: string; icon: string; tone: Tone; alert?: AlertLevel; command?: boolean; quiet?: boolean; off?: boolean }) {
  const key = useId();
  const view = useSyncExternalStore(stack.subscribe, stack.get, () => empty);
  useLayoutEffect(() => {
    if (s.off) return;
    stack.open({ key, title: s.title, icon: s.icon, info: s.tone, command: !!s.command }, s.quiet);
    return () => stack.close(key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, !!s.off]);
  useLayoutEffect(() => stack.rename(key, { title: s.title, icon: s.icon, info: s.tone, alert: s.alert }), [key, s.title, s.icon, s.tone, s.alert]);
  // zakryté může být až přihlášené okno: skryté hned při vzniku by si nestihlo najít místo
  return { key, covered: !s.off && view.top !== key && view.all.some((x) => x.key === key), many: view.all.length > 1 };
}

/** ukáže list podle názvu záložky (výsledek, na který uživatel čeká, nezůstane pod oknem otevřeným během výpočtu) */
export const raiseSheet = (title: string): void => {
  const s = stack.get().all.find((x) => x.title === title);
  if (s) stack.show(s.key);
};

/** Záložky všech otevřených oken; při jediném okně nic. */
export function SheetTabs({ current }: { current: string }) {
  const { all, top } = useSyncExternalStore(stack.subscribe, stack.get, () => empty);
  const on = useRef<HTMLButtonElement>(null);
  const many = all.length > 1;
  useEffect(() => {
    const b = on.current;
    const row = b?.parentElement;
    // vybraná záložka celá v záběru (list byl do té chvíle skrytý, posun jde nastavit až teď)
    if (b && row && top === current) row.scrollLeft += b.getBoundingClientRect().left - row.getBoundingClientRect().left - Math.max(0, Math.min(44, row.clientWidth - b.offsetWidth));
  }, [current, many, top, all.length]);
  if (!many) return null;
  return (
    <div role="tablist" aria-label={tr("Otevřená okna")} data-listy className="cad-listy sm:hidden">
      {all.map((s) => (
        <button key={s.key} ref={s.key === current ? on : undefined} type="button" role="tab" aria-selected={s.key === current} onClick={() => stack.show(s.key)} className="cad-list-zal">
          <CadIcon name={s.icon as CadIconName} tone={s.info} className="h-7 w-7 shrink-0" />
          <span className="cad-list-nazev">{s.title}</span>
          {s.key !== current && <AlertMark level={s.alert ?? null} />}
        </button>
      ))}
    </div>
  );
}
