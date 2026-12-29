/**
 * Rychlé znovuotevření velké sestavy textem (vlna 26, C1; provedení engine/ops/cloud.ts):
 *
 *   mezipaměť [stav]                 co je uložené a do kdy platí
 *   mezipaměť uložit cloud [dní N]   zašifrované zobrazení sestavy do cloudu
 *   mezipaměť uložit počítač         jen do tohoto počítače
 *   mezipaměť odkaz                  odkaz s klíčem pro jiné zařízení
 *   mezipaměť smazat počítač         smazat všechny sestavy uložené v tomto počítači (vlna 27)
 *   mezipaměť smazat [vše]           smazat z cloudu tuto sestavu / všechny uložené odsud
 *
 * EN `cache [status] | save cloud [days N] | save local | link | delete [all]`, DE `zwischenspeicher [status] |
 * speichern cloud [tage N] | speichern lokal | link | löschen [alle]`.
 */
import { tr } from "./i18n";

export type CloudCmd = { op: "status" } | { op: "save"; to: "cloud" | "local"; days?: number } | { op: "link" } | { op: "delete"; all: boolean; local?: true };
export type CloudOp = { k: "cloud"; cmd: CloudCmd; line: number };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss");
const HEAD = /^(mezipamet|cache|zwischenspeicher)$/;

const LOCAL = /^(pocitac|pocitace|local|lokal|computer)$/;
/** rozbor řádku; null = jiný příkaz */
export function parseCloudLine(line: string): CloudCmd | null {
  const w = line.trim().split(/\s+/).map(fold);
  if (!HEAD.test(w[0])) return null;
  const [, a = "stav", b, ...rest] = w;
  if (/^(stav|status|zustand)$/.test(a) && !b) return { op: "status" };
  if (/^(odkaz|link)$/.test(a) && !b) return { op: "link" };
  if (/^(smazat|delete|loschen)$/.test(a) && !rest.length && (!b || /^(vse|all|alle)$/.test(b))) return { op: "delete", all: !!b };
  if (/^(smazat|delete|loschen)$/.test(a) && !rest.length && b && LOCAL.test(b)) return { op: "delete", all: true, local: true };
  if (/^(ulozit|save|speichern)$/.test(a) && b) {
    if (LOCAL.test(b) && !rest.length) return { op: "save", to: "local" };
    if (b === "cloud") {
      if (!rest.length) return { op: "save", to: "cloud" };
      const n = Number(rest[1]);
      if (rest.length === 2 && /^(dni|dny|days|tage)$/.test(rest[0]) && Number.isInteger(n) && n >= 1 && n <= 30) return { op: "save", to: "cloud", days: n };
    }
  }
  throw new Error(tr("mezipaměť: použijte stav, uložit cloud [dní 1–30], uložit počítač, odkaz, smazat [vše], smazat počítač"));
}
