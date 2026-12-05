import { useSyncExternalStore } from "react";
import { displayUnits, subscribeDisplayUnits, type DisplayUnits } from "@/cad/display-units";

/** jednotky zobrazení z Nastavení (QA3-B45) – komponenta se překreslí při změně */
export function useDisplayUnits(): DisplayUnits {
  return useSyncExternalStore(subscribeDisplayUnits, displayUnits, displayUnits);
}
