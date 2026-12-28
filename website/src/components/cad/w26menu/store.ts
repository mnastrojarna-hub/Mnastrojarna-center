/** Vlna 26, AU26-06: který panel z nabídky „Zakázka a předání“ je otevřený – jedno místo pro pás karet, nabídku Soubor i okno výkresu. */
import { useSyncExternalStore } from "react";

export type JobTab = "job" | "dims" | "checks" | "template" | "lists" | "handover";
type State = { tab: JobTab | null; bolt: boolean; /** Exportovat celý projekt (vlna 28) */ project: boolean };

let state: State = { tab: null, bolt: false, project: false };
const subs = new Set<() => void>();
const set = (s: Partial<State>) => {
  state = { ...state, ...s };
  subs.forEach((f) => f());
};
export const openJobPanel = (tab: JobTab) => set({ tab });
export const closeJobPanel = () => set({ tab: null });
export const toggleJobPanel = (tab: JobTab) => set({ tab: state.tab === tab ? null : tab });
export const setProjectOpen = (project: boolean) => set({ project });
export const setBoltOpen = (bolt: boolean) => set({ bolt });
export const useJobPanel = (): State =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => state,
    () => state,
  );
