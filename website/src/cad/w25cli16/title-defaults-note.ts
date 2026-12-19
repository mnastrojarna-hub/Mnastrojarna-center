/**
 * Vlna 25 kolo 16 (cli, CLI16-04): nový list vyplní razítko výchozími hodnotami z Nastavení firmy (ISO 2768-mK, Ra 3,2,
 * ISO 13715 -0,3) – výstup byl HOTOVO pro výrobu bez jediné zmínky, že údaj zadání nedává (tahák tvrdil „jinak export ✗“).
 * Každý výstup listu (`výkres export`, závěr `--formats` / `předat`, `výkres ověřit výstup`) teď vypíše ℹ
 * `drawing.title-defaults` s nepotvrzenými výchozími hodnotami (w25g/title-defaults.ts) – stav výstupu se nemění.
 */
import { defaultsLine } from "../w25g/title-defaults";
import { tr } from "../i18n";

type SheetLike = { id?: string; name: string; meta?: Record<string, unknown> };

/** text ℹ pro listy `ids` dokumentu (bez `ids` všechny); null = žádný nepotvrzený výchozí údaj */
export function titleDefaultsNote(doc: { drawings?: SheetLike[] }, ids?: readonly string[]): string | null {
  const sheets = (doc.drawings ?? []).filter((s) => !ids?.length || (s.id !== undefined && ids.includes(s.id)));
  const many = sheets.length > 1;
  const out: string[] = [];
  for (const s of sheets) {
    const l = defaultsLine(s.meta ?? {});
    if (l) out.push(many ? `${tr("List „{0}“", s.name)}: ${l}` : l);
  }
  return out.length ? out.join(" · ") : null;
}
