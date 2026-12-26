/**
 * Vlna 24, kolo 4, stopa a2 (CAT-002…006): katalog normálií textem – totéž, co okno Normálie (library-dialog.tsx):
 *   katalog hledat <text>                 vyhledá rodiny podle názvu, normy a rozměru (pole Hledat)
 *   katalog kategorie [<skupina>]         seznam kategorií / rodiny jedné kategorie (levý sloupec okna)
 *   katalog oblíbené                      oblíbené rodiny (položka Oblíbené)
 *   katalog oblíbené přidat|odebrat <rodina>   hvězdička u rodiny – výslovně, žádné tiché přepnutí
 *   katalog nedávné                       nedávno použité položky (položka Nedávno použité)
 * Vložení dílu zůstává `normálie <označení>`. Příkaz čte a píše jen knihovnu (oblíbené a nedávné jsou v úložišti
 * prohlížeče, v CLI jen po dobu běhu) – engine ho provede sám v aplikaci i v CLI (engine/ops/api.ts).
 */
import { tr } from "./i18n";
import { GROUPS, LIBRARY, familyById, loadFavorites, loadLibRecent, search, setFavorite, type Family, type Group } from "./library";

export type CatalogCmd =
  | { op: "search"; query: string }
  | { op: "groups"; group?: string }
  | { op: "favorites" }
  | { op: "favorite"; on: boolean; family: string }
  | { op: "recent" }
  | { op: "overview" };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const set = (...w: string[]) => new Set(w.map(fold));

export const CATALOG_HEADS = set("katalog", "katalogu", "catalog", "catalogue");
const SEARCH_WORDS = set("hledat", "hledej", "najdi", "najít", "vyhledat", "vyhledej", "search", "find", "suchen", "suche", "finden");
const GROUP_WORDS = set("kategorie", "kategorii", "kategorií", "skupina", "skupiny", "category", "categories", "group", "groups", "gruppe", "gruppen");
const FAV_WORDS = set("oblíbené", "oblíbená", "oblíbenou", "oblíbených", "favorites", "favourites", "favorite", "favourite", "favoriten", "favorit");
const RECENT_WORDS = set("nedávné", "nedávno", "naposledy", "poslední", "historie", "recent", "recently", "zuletzt", "verlauf", "letzte");
const ADD_WORDS = set("přidat", "přidej", "add", "hinzufügen", "+");
const REMOVE_WORDS = set("odebrat", "odeber", "odstranit", "smazat", "remove", "entfernen", "-");
const FILLER = set("použité", "použitá", "položky", "rodiny", "rodinu", "used", "items", "verwendet");

export const catalogUsage = () => tr("katalog hledat <text> · katalog kategorie [<skupina>] · katalog oblíbené [přidat|odebrat <rodina>] · katalog nedávné · vložit: normálie <označení>");

const unquote = (s: string) => s.replace(/^["„“']+|["“”']+$/g, "").trim();

/** `katalog …` → příkaz; jiná hlava → null; neznámé slovo → chyba s návodem (nic se tiše neuhádne) */
export function parseCatalog(tokens: string[]): CatalogCmd | null {
  if (!CATALOG_HEADS.has(fold(tokens[0] ?? ""))) return null;
  const rest = tokens.slice(1);
  if (!rest.length) return { op: "overview" };
  const w = fold(rest[0]);
  const tail = unquote(rest.slice(1).join(" "));
  if (SEARCH_WORDS.has(w)) {
    if (!tail) throw new Error(tr("katalog hledat: chybí text – např. katalog hledat m8x30 · katalog hledat ložisko 6204"));
    return { op: "search", query: tail };
  }
  if (GROUP_WORDS.has(w)) return tail ? { op: "groups", group: tail } : { op: "groups" };
  if (FAV_WORDS.has(w)) {
    if (!tail) return { op: "favorites" };
    const a = fold(rest[1]);
    const name = unquote(rest.slice(2).join(" "));
    const on = ADD_WORDS.has(a) ? true : REMOVE_WORDS.has(a) ? false : null;
    if (on === null) throw new Error(tr("katalog oblíbené: napište přidat nebo odebrat a rodinu – např. katalog oblíbené přidat ISO 4762"));
    if (!name) throw new Error(tr("katalog oblíbené {0}: chybí rodina (název, norma nebo id z katalog hledat)", rest[1]));
    return { op: "favorite", on, family: name };
  }
  if (RECENT_WORDS.has(w) && rest.slice(1).every((x) => FILLER.has(fold(x)))) return { op: "recent" };
  throw new Error(tr("katalog: neznámé slovo „{0}“ – {1}", rest[0], catalogUsage()));
}

const famLine = (f: Family) => `  ${tr(f.name)} · ${f.standards.join(", ") || "—"} · ${tr(f.group)} · id ${f.id}`;

/** skupina podle textu: přesná shoda / začátek / obsahuje (česky i v jazyce rozhraní); víc kandidátů = chyba */
function findGroup(q: string): Group {
  const k = fold(q);
  const names = (g: Group) => [fold(g), fold(tr(g))];
  const exact = GROUPS.filter((g) => names(g).includes(k));
  if (exact.length === 1) return exact[0];
  const starts = GROUPS.filter((g) => names(g).some((n) => n.startsWith(k)));
  if (starts.length === 1) return starts[0];
  const has = GROUPS.filter((g) => names(g).some((n) => n.includes(k)));
  if (has.length === 1) return has[0];
  const cand = (starts.length ? starts : has).map((g) => tr(g));
  throw new Error(cand.length ? tr("katalog kategorie: „{0}“ odpovídá víc kategoriím – {1}", q, cand.join(" | ")) : tr("katalog kategorie: „{0}“ neznám – kategorie: {1}", q, GROUPS.map((g) => tr(g)).join(" | ")));
}

/** rodina podle id, normy, názvu nebo jednoznačné shody vyhledávání; nejednoznačné = chyba se seznamem */
export function findFamily(q: string): Family {
  const k = fold(q).replace(/\s+/g, " ");
  const flat = (s: string) => fold(s).replace(/[\s-]+/g, "");
  const byId = familyById(q.trim()) ?? LIBRARY.find((f) => fold(f.id) === k);
  if (byId) return byId;
  const byStd = LIBRARY.filter((f) => f.standards.some((s) => flat(s) === flat(q)));
  if (byStd.length === 1) return byStd[0];
  const byName = LIBRARY.filter((f) => fold(f.name) === k || fold(tr(f.name)) === k);
  if (byName.length === 1) return byName[0];
  const pool = byStd.length > 1 ? byStd : byName.length > 1 ? byName : null;
  const hits = pool ? pool.map((family) => ({ family, score: 1 })) : search(q, 6).filter((r) => r.score >= 0.3);
  if (hits.length === 1 || (!pool && hits.length > 1 && hits[0].score - hits[1].score >= 0.15)) return hits[0].family;
  if (!hits.length) throw new Error(tr("rodinu „{0}“ katalog nezná – zkuste katalog hledat {0}", q));
  throw new Error(tr("rodina „{0}“ není jednoznačná – napište id: {1}", q, hits.slice(0, 6).map((h) => `${h.family.id} (${tr(h.family.name)})`).join(" · ")));
}

/** provedení → řádky protokolu (chyba = výjimka) */
export function runCatalog(c: CatalogCmd): string[] {
  switch (c.op) {
    case "overview": {
      const fav = loadFavorites().length;
      const rec = loadLibRecent().length;
      return [tr("✓ katalog normálií: {0} rodin v {1} kategoriích · oblíbené {2} · nedávno použité {3}", LIBRARY.length, GROUPS.length, fav, rec), `  ${catalogUsage()}`];
    }
    case "search": {
      const res = search(c.query, 10).filter((r) => r.score > 0.05);
      if (!res.length) return [tr("= katalog „{0}“: nic nenalezeno – zkuste normu (ISO 4762), název (matice, ložisko, jäkl) nebo rozměr (M8x30)", c.query)];
      return [
        tr("✓ katalog „{0}“: {1} shod (nejlepší první; vloží ji normálie {0})", c.query, res.length),
        ...res.map((r) => `  ${r.designation} – ${tr(r.family.name)} · ${tr(r.family.group)} · id ${r.family.id}`),
      ];
    }
    case "groups": {
      if (!c.group) {
        const counts = GROUPS.map((g) => ({ g, n: LIBRARY.filter((f) => f.group === g).length })).filter((x) => x.n);
        return [tr("✓ katalog: {0} kategorií (rodiny jedné: katalog kategorie <skupina>)", counts.length), ...counts.map((x) => `  ${tr(x.g)} (${x.n})`)];
      }
      const g = findGroup(c.group);
      const fams = LIBRARY.filter((f) => f.group === g);
      return [tr("✓ kategorie „{0}“: {1} rodin", tr(g), fams.length), ...fams.map(famLine)];
    }
    case "favorites": {
      const ids = loadFavorites();
      const fams = ids.map((id) => familyById(id)).filter((f): f is Family => !!f);
      if (!fams.length) return [tr("= oblíbené: zatím žádné – katalog oblíbené přidat <rodina> (nebo hvězdička v okně Normálie)")];
      return [tr("✓ oblíbené rodiny: {0}", fams.length), ...fams.map(famLine)];
    }
    case "favorite": {
      const f = findFamily(c.family);
      const was = loadFavorites().includes(f.id);
      if (was === c.on) return [c.on ? tr("= rodina „{0}“ už je v oblíbených (id {1})", tr(f.name), f.id) : tr("= rodina „{0}“ v oblíbených není (id {1})", tr(f.name), f.id)];
      const now = setFavorite(f.id, c.on);
      return [c.on ? tr("✓ oblíbené: přidána rodina „{0}“ (id {1}) – oblíbených {2}", tr(f.name), f.id, now.length) : tr("✓ oblíbené: odebrána rodina „{0}“ (id {1}) – oblíbených {2}", tr(f.name), f.id, now.length)];
    }
    case "recent": {
      const list = loadLibRecent();
      if (!list.length) return [tr("= nedávno použité: zatím nic – přibývá vložením z okna Normálie nebo příkazem normálie <označení>")];
      return [
        tr("✓ nedávno použité: {0} (nejnovější první; znovu vložit: normálie <označení>)", list.length),
        ...list.map((r) => {
          const f = familyById(r.familyId);
          return `  ${r.designation}${f ? ` – ${tr(f.name)} · id ${f.id}` : ""}`;
        }),
      ];
    }
  }
}
