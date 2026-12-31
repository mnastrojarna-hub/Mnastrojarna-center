/** MO28-02: široká obrazovka (lg) – na úzké dokončuje skicu lišta pod pásem (w25drwm16-narrow.tsx), místo v pásu tam není. */
import { useSyncExternalStore } from "react";

const Q = "(min-width: 1024px)";
const list = () => (typeof window !== "undefined" ? (window.matchMedia?.(Q) ?? null) : null);

export const useWide = (): boolean =>
  useSyncExternalStore(
    (f) => {
      const mq = list();
      mq?.addEventListener("change", f);
      return () => mq?.removeEventListener("change", f);
    },
    () => !!list()?.matches,
    () => false,
  );
