"use client";
/** Filtr výběru 3D okna: volba člověka, půjčení příkazu a zámek „držet trvale“ (pravidla: cad/w27okna/filter-state.ts). */
import { useCallback, useEffect, useRef, useState } from "react";
import type { SelFilter } from "../selection";
import { choose, defaultFilter, loadFilter, lock, onCommand, onDocKind, saveFilter, shownFilter, type FilterState } from "@/cad/w27okna/filter-state";

const store = () => (typeof window === "undefined" ? null : window.localStorage);

export function usePickFilter(isAsm: boolean) {
  const [st, setSt] = useState<FilterState>({ own: defaultFilter(isAsm), lent: null, locked: false });
  const by = useRef<string | null>(null);
  const edit = useCallback((fn: (s: FilterState) => FilterState) => {
    setSt((s) => {
      const n = fn(s);
      if (n !== s && (n.locked || s.locked)) saveFilter(store(), n);
      return n;
    });
  }, []);
  // zamčený filtr z minula; poběží jednou, před přepnutím podle druhu dokumentu
  useEffect(() => {
    const f = loadFilter(store());
    if (f) setSt({ own: f, lent: null, locked: true });
  }, []);
  useEffect(() => setSt((s) => onDocKind(s, isAsm)), [isAsm]);
  const setFilter = useCallback((f: SelFilter) => edit((s) => choose(s, f, by.current)), [edit]);
  const setLocked = useCallback((on: boolean) => edit((s) => lock(s, on)), [edit]);
  /** běžící příkaz (null = žádný); `want` = filtr, se kterým má začít, když ho člověk nemá zamčený */
  const setCommand = useCallback((c: string | null, want?: SelFilter) => {
    if (by.current === c) return;
    by.current = c;
    setSt((s) => {
      const n = onCommand(s, c);
      return c && want && !n.locked ? { ...n, lent: { by: c, f: want } } : n;
    });
  }, []);
  return { filter: shownFilter(st), lent: !!st.lent, locked: st.locked, setFilter, setLocked, setCommand };
}
export type PickFilterCtl = ReturnType<typeof usePickFilter>;
