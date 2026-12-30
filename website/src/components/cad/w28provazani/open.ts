/** Okno „Aktualizovat výstupy“ se otevírá z pruhu souborů, z pruhu nad výkresem i ze sdílení – jeden stav pro celou aplikaci. */
import { useSyncExternalStore } from "react";

let open = false;
const subs = new Set<() => void>();
const set = (v: boolean) => {
  if (open === v) return;
  open = v;
  for (const f of subs) f();
};
export const openUpdate = () => set(true);
export const closeUpdate = () => set(false);
export const useUpdateOpen = () =>
  useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => open,
    () => false,
  );
