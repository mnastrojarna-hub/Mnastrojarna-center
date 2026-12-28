/**
 * Co si zařízení o cloudové mezipaměti pamatuje (vlna 26, C1): volby a klíče k uloženým sestavám. Prohlížeč to má
 * v localStorage, CLI v `~/.mncad/cloud.json` (w26cloud/cli.ts). Dokud uživatel nic nezvolil, nic se nezapíše.
 * Názvy sestav ani souborů tu nejsou.
 */
import { CLOUD_DAYS, CLOUD_DAYS_MAX } from "./config";
import { noteBug } from "../w28hlaseni/quiet";

export type CloudRecord = {
  id: string;
  /** klíč sady (base64url) – jen tady a v odkazu */
  key: string;
  /** mazací token; chybí u sestavy převzaté odkazem z jiného zařízení */
  del?: string;
  at: number;
  exp: number;
  parts: number;
  bytes: number;
  /** otisk sestavy a verze programu – podle nich se pozná při dalším otevření */
  find: string;
  app: string;
};
export type CloudState = {
  /** u velké sestavy se zeptat */
  ask: boolean;
  /** velké sestavy ukládat do cloudu bez ptaní */
  auto: boolean;
  days: number;
  sets: CloudRecord[];
};
export type CloudStore = { read(): string | null; write(s: string | null): void };

const KEY = "mn-cad-cloud-v1";
const browserStore: CloudStore = {
  read: () => (typeof localStorage === "undefined" ? null : localStorage.getItem(KEY)),
  write: (s) => (s === null ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, s)),
};
let store: CloudStore = browserStore;
export const setCloudStore = (s: CloudStore | null) => void (store = s ?? browserStore);

const listeners = new Set<() => void>();
export function onCloudState(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export const clampDays = (n: unknown): number => {
  const d = Math.round(Number(n));
  return d >= 1 ? Math.min(CLOUD_DAYS_MAX, d) : CLOUD_DAYS;
};
const okRecord = (r: CloudRecord) => !!r && typeof r.id === "string" && typeof r.key === "string" && typeof r.find === "string" && Number.isFinite(r.exp);

export function cloudState(now = Date.now()): CloudState {
  let v: Partial<CloudState> = {};
  try {
    v = (JSON.parse(store.read() ?? "{}") as Partial<CloudState>) ?? {};
  } catch (bug0) {
    noteBug(bug0, "state.cloudState");
    /* nečitelné = výchozí */
  }
  return { ask: v.ask !== false, auto: v.auto === true, days: clampDays(v.days), sets: (Array.isArray(v.sets) ? v.sets : []).filter((r) => okRecord(r) && r.exp > now) };
}
export function updateCloudState(fn: (s: CloudState) => CloudState | void): CloudState {
  const cur = cloudState();
  const next = fn(cur) ?? cur;
  try {
    store.write(next.ask && !next.auto && next.days === CLOUD_DAYS && !next.sets.length ? null : JSON.stringify(next));
  } catch (bug0) {
    noteBug(bug0, "state.updateCloudState");
    /* úložiště prohlížeče je vypnuté – volba platí jen teď */
  }
  for (const f of listeners) f();
  return next;
}
export const addRecord = (r: CloudRecord) => updateCloudState((s) => ({ ...s, sets: [...s.sets.filter((x) => x.id !== r.id), r].slice(-50) }));
export const dropRecord = (id: string) => updateCloudState((s) => ({ ...s, sets: s.sets.filter((x) => x.id !== id) }));
