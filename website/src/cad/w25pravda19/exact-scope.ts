/**
 * Vlna 25 kolo 19 (stopa pravda, N19-14, P0): řádek P a `agent.advice` při neověřeném exportu.
 *
 * Nález: `J … verified=0 open=0 cmd=ok solid=valid export=unchecked` → řádek P radil `předat`. Soubor STEP dílu nad 400 ploch
 * přitom přesnou kontrolou po zpětném načtení neprošel (ℹ „PŘESNĚ NEOVĚŘENO“ – msg.note) a rada o vynechané přesné kontrole se
 * do doporučení nedostala (rady se počítaly jen z ✗ / ⚠).
 *
 * Teď (jeden zdroj pro text i JSON – hlavička engine/agent-state.ts):
 *  - `export=unchecked` → P doporučí NEJDŘÍV přesnou kontrolu znovu načteného souboru (`kontrola přesně step`), ne `předat`;
 *  - vynechaná přesná kontrola (soubor s `check.unchecked`, těleso exportu jen rychlou kontrolou) přidá řádek rady `?` a záznam
 *    `agent.advice` s rozsahem (`scope: "file"` / `"solid"`) – těleso ≠ soubor;
 *  - rady kódů kontroly nesou rozsah: ✗/⚠ tělesa (check.invalid, geom.exact-invalid) „těleso:“, souboru (out.*) „soubor:“.
 * Strukturálně z polí reportu (files[].check.unchecked, docs[].validCheck), ne z textu hlášky – platí v cs / en / de.
 */
import { tr } from "../i18n";
import { CH } from "../engine/code-advice";
import type { RunReport } from "../engine/protocol-types";
import { EXACT_AUTO_FACES, EXACT_MAX_FACES } from "../validity";

export type AdviceScope = "solid" | "file";
export type ScopedAdvice = { code: string; fix: string; chapter: string; scope?: AdviceScope };

type ReportPart = Pick<RunReport, "files" | "docs">;

const SOLID_CODES = new Set(["check.invalid", "geom.exact-invalid", "solid.invalid", "feat.invalid"]);
const FILE_CODES = new Set(["out.reload-invalid", "out.check-failed", "out.free-surfaces", "out.no-solid"]);

/** rozsah rady kódu kontroly: těleso modelu, nebo soubor výstupu (jinak undefined) */
export function scopeOfCode(code: string): AdviceScope | undefined {
  return SOLID_CODES.has(code) ? "solid" : FILE_CODES.has(code) ? "file" : undefined;
}

const scopeWord = (s: AdviceScope) => (s === "file" ? tr("soubor") : tr("těleso"));

/** rada s rozsahem: „těleso: …“ / „soubor: …“ + pole `scope` do JSON */
export function withScope(a: ScopedAdvice): ScopedAdvice {
  const scope = a.scope ?? scopeOfCode(a.code);
  if (!scope) return a;
  const word = scopeWord(scope);
  return { ...a, scope, fix: a.fix.startsWith(`${word}: `) ? a.fix : `${word}: ${a.fix}` };
}

const VOLUME = new Set(["step", "brep"]);

/** soubory STEP / BREP běhu bez přesné kontroly (soubor odpovídá modelu, ale „PŘESNĚ NEOVĚŘENO“) */
export const uncheckedFiles = (r: ReportPart): string[] => r.files.filter((f) => VOLUME.has(f.format) && f.check?.unchecked).map((f) => f.name);

/** (MG27-02: jen díly nad mezí – malý díl se kontroluje sám a rada „nad 400 ploch“ u něj neplatila) díly, jejichž platnost v běhu s exportem STEP / BREP stojí jen na rychlé kontrole (přesná před exportem vynechána) */
export function fastOnlyParts(r: ReportPart): string[] {
  if (!r.files.some((f) => VOLUME.has(f.format))) return [];
  return r.docs.filter((d) => d.kind === "part" && d.valid === true && d.validCheck !== "exact" && (d.faces === undefined || d.faces > EXACT_AUTO_FACES)).map((d) => d.name);
}

/** řádek P při `export=unchecked` (null = export ověřen / bez výstupu) */
export function uncheckedExportRule(r: ReportPart, exportVerdict: string, /** Q26-07: soubor už ověřený zpětným čtením se mezi neověřenými nejmenuje */ isChecked?: (f: ReportPart["files"][number]) => boolean): string | null {
  if (exportVerdict !== "unchecked") return null;
  const files = uncheckedFiles(r);
  if (!files.length) {
    // výkres / jiný výstup bez zpětného čtení (R19): ověřit soubor požadovaným formátem, ne předat
    const other = r.files.filter((f) => f.format !== "mncad" && !f.check && !isChecked?.(f)).map((f) => `„${f.name}“`);
    return tr("export=unchecked: výstup {0} není ověřen zpětným čtením – výkres: výkres ověřit výstup <formát> (např. pdf), model: kontrola přesně step; teprve po ověření předej, do té doby NEOVĚŘENO", other.join(", ") || "-");
  }
  const what = files.map((f) => `„${f}“`).join(", ");
  return tr(
    "export=unchecked: soubor {0} není přesně ověřen (kontrola tělesa soubor nepokrývá) – nejdřív kontrola přesně step (přesná kontrola znovu načteného souboru do {1} ploch), teprve po ✓ věrná kopie předej; do té doby výstup NEOVĚŘENO, nikdy HOTOVO",
    what,
    EXACT_MAX_FACES,
  );
}

/**
 * Výčet názvů v obecné radě nejvýš 3 + počet zbylých (AU26-05): rada s 19 díly měla ~800 B a ze stručného protokolu (2 048 B)
 * vytlačila výsledky příkazů (řádek pohybové studie, kolize). Úplný seznam nesou řádky D a `docs[].validCheck`.
 */
const names = (list: readonly string[]): string => list.slice(0, 3).map((x) => `„${x}“`).join(", ") + (list.length > 3 ? tr(" a dalších {0}", list.length - 3) : "");

/** rady k vynechaným přesným kontrolám (vstupují do řádků `?` i `agent.advice`) */
export function skippedAdvice(r: ReportPart): ScopedAdvice[] {
  const out: ScopedAdvice[] = [];
  const files = uncheckedFiles(r);
  if (files.length)
    out.push({
      code: "msg.note",
      scope: "file",
      fix: tr("soubor: přesná kontrola souboru {0} vynechána (nad {1} ploch jen rychlá) – spusť kontrola přesně step; předání do té doby soubor nepotvrdí", names(files), EXACT_AUTO_FACES),
      chapter: CH.handover,
    });
  const parts = fastOnlyParts(r);
  if (parts.length)
    out.push({
      code: "msg.note",
      scope: "solid",
      fix: tr("těleso: přesná kontrola tělesa {0} před exportem vynechána (nad {1} ploch) – kontrola přesně; platnost tělesa neříká nic o souboru", names(parts), EXACT_AUTO_FACES),
      chapter: CH.feat,
    });
  return out;
}
