/**
 * Slova práv příjemce v textových příkazech (SO28-05), cs / en / de:
 *   sdílet jen prohlížení · sdílet smí uložit, export        (share view only · share allow save, export)
 *   odkaz práva                                              seznam odeslaných odkazů a jejich práv
 *   odkaz práva [<kód|odkaz>] uložit, tisk | vše | nic        nová práva odeslaného odkazu (bez kódu poslední omezený)
 */
import { tr } from "../i18n";
import { LIVE_RIGHTS, RIGHTS, type Right } from "./rights";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (s: string) => new Set(s.split(" ").map(fold));
const WORDS: [Right, Set<string>][] = [
  ["save", W("uložit ukládat uložení kopie kopii save copy speichern kopie")],
  ["export", W("export exportovat exportieren")],
  ["print", W("tisk tisknout pdf print drucken druck")],
  ["share", W("sdílet sdílení share freigeben weitergeben")],
  ["edit", W("upravovat úpravy upravit edit bearbeiten")],
];
const ALLOW = W("smí povolit povol allow erlaubt erlauben darf");
const RIGHTS_WORD = W("práva právo oprávnění rights permissions rechte berechtigungen");
const ALL = W("vše všechno všechna all alles alle");
const NONE = W("nic žádná none nothing nichts keine");
const VIEW = W("prohlížení prohlížet zobrazení view viewing ansehen ansicht anzeigen");
const ONLY = W("jen pouze only nur");
const AND = W("a i and und");

export const isRightsWord = (w: string): boolean => RIGHTS_WORD.has(fold(w));
export const rightsUsage = (): string => tr("odkaz práva [kód] uložit, export, tisk, sdílet | vše | nic");

/** seznam práv od slova `i`; `next` = první slovo za ním; null = slovo není právo */
export function takeRights(w: readonly string[], i: number, all: readonly Right[] = RIGHTS): { rights: Right[]; next: number } | null {
  const out = new Set<Right>();
  let k = i;
  for (; k < w.length; k++) {
    const parts = w[k].split(",").map(fold).filter(Boolean);
    if (!parts.length || (out.size && parts.length === 1 && AND.has(parts[0]))) continue;
    const got = parts.map((p) => (ALL.has(p) ? all : WORDS.filter(([, s]) => s.has(p)).map(([r]) => r)));
    if (got.some((g) => !g.length)) break;
    got.flat().forEach((r) => out.add(r));
  }
  return out.size ? { rights: RIGHTS.filter((r) => out.has(r)), next: k } : null;
}

/** `jen prohlížení` / `view only` / `nur ansehen` / `smí uložit, export` uvnitř příkazu sdílet od slova `i` */
export function takeShareLimit(w: readonly string[], i: number): { rights: Right[]; next: number } | null {
  const [a, b] = [fold(w[i] ?? ""), fold(w[i + 1] ?? "")];
  if ((ONLY.has(a) && VIEW.has(b)) || (VIEW.has(a) && ONLY.has(b))) return { rights: [], next: i + 2 };
  if (!ALLOW.has(a)) return null;
  const r = takeRights(w, i + 1);
  if (!r) throw new Error(tr("sdílet smí: chybí, co příjemce smí (uložit, export, tisk, sdílet, upravovat)"));
  return r;
}

/** zbytek řádku `odkaz práva …`; bez slov = seznam odeslaných odkazů */
export function parseLinkRights(w: readonly string[]): { target?: string; rights?: Right[] } {
  if (!w.length) return {};
  const r0 = NONE.has(fold(w[0])) ? { rights: [] as Right[], next: 1 } : takeRights(w, 0, LIVE_RIGHTS);
  const target = r0 ? undefined : w[0];
  const at = target === undefined ? 0 : 1;
  const r = r0 ?? (NONE.has(fold(w[1] ?? "")) ? { rights: [], next: 2 } : takeRights(w, at, LIVE_RIGHTS));
  if (!r || r.next < w.length) throw new Error(tr("odkaz práva: nerozumím „{0}“ – {1}", w.slice(r ? r.next : at).join(" ") || w[0], rightsUsage()));
  return { ...(target ? { target } : {}), rights: r.rights };
}
