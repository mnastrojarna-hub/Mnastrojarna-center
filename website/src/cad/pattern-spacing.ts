/**
 * Lineární pole: přepnutí „Vzdálenost zadaná jako“ (Krok mezi kusy ↔ Celková délka) převede hodnotu, aby pole zůstalo
 * stejné (VER4-ux-U6 / REG4-3-4, vlna 24 kolo 6): 5 kusů s roztečí 20 = celková délka 80, ne 20 (dřív se jen přejmenovalo pole
 * a z rozteče 20 se potichu stala celková délka 20 = rozteč 5). Stavba čte hodnotu v cad/feat/pattern.ts (linearInstances).
 */
export type SpacingMode = "step" | "total";
type LinearSpacing = { count: number; spacing: number; count2?: number; spacing2?: number; spacingMode?: SpacingMode };

const conv = (v: number, n: number, to: SpacingMode) => (n > 1 ? (to === "total" ? v * (n - 1) : v / (n - 1)) : v);
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** změna prvku pro nový režim vzdálenosti – stejné polohy kusů před i po přepnutí */
export function spacingModePatch(f: LinearSpacing, to: SpacingMode): { spacingMode: SpacingMode; spacing?: number; spacing2?: number } {
  const from: SpacingMode = f.spacingMode ?? "step";
  if (from === to) return { spacingMode: to };
  const n1 = Math.max(1, Math.round(f.count));
  const n2 = Math.max(1, Math.round(f.count2 ?? 1));
  const out: { spacingMode: SpacingMode; spacing?: number; spacing2?: number } = { spacingMode: to, spacing: r6(conv(f.spacing, n1, to)) };
  // směr 2 bez vlastní hodnoty bere hodnotu směru 1 – po převodu ji zapsat zvlášť (jinak by převzal převedenou hodnotu směru 1)
  if (n2 > 1) out.spacing2 = r6(conv(f.spacing2 ?? f.spacing, n2, to));
  return out;
}

/** slova pro režim vzdálenosti v textu (CZ / EN / DE, bez diakritiky a velikosti písmen) – jiné slovo = chyba, ne tichá oprava */
const MODE_WORDS: Record<string, SpacingMode> = Object.fromEntries([
  ...["step", "krok", "roztec", "pitch", "schritt", "teilung", "abstand"].map((w) => [w, "step" as const]),
  ...["total", "celkem", "celkova", "celkovadelka", "overall", "gesamt", "gesamtlange", "gesamtlaenge"].map((w) => [w, "total" as const]),
]);
const foldWord = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[\s_-]+/g, "");
/** hodnota spacingMode zadaná textem / JSON → step | total, jinak null */
export function spacingModeOf(v: unknown): SpacingMode | null {
  return typeof v === "string" ? (MODE_WORDS[foldWord(v)] ?? null) : null;
}

/**
 * Úprava lineárního pole textem, CLI, HTTP, JSON řádkem i window.mncad (agent-edit.ts – `upravit "Pole 1" spacingMode=total`):
 * změna režimu vzdálenosti BEZ nové hodnoty rozteče převede rozteč stejnou funkcí jako formulář (spacingModePatch), takže
 * polohy kusů zůstanou (VER6-U6-TEXT, vlna 24 kolo 10 – dřív text jen přepnul režim a z rozteče 20 se tiše stala celková
 * délka 20). Kdo v tomtéž příkazu zadá i spacing / spacing2, myslí novou hodnotu – ta se nepřevádí.
 * `before` = prvek před úpravou, `after` = po úpravě (s novým spacingMode), `explicit` = pole zadaná v příkazu.
 * Vrátí změny k zapsání do prvku (null = nic převádět).
 */
export function spacingModeEdit(before: LinearSpacing, after: LinearSpacing, explicit: ReadonlySet<string>): { spacing?: number; spacing2?: number } | null {
  const from: SpacingMode = before.spacingMode ?? "step";
  const to: SpacingMode = after.spacingMode ?? "step";
  if (from === to) return null;
  // počty kusů platné po úpravě (počet změněný týmž příkazem: rozteč dosud znamenala krok / celkovou délku podle starého režimu)
  const p = spacingModePatch({ ...after, spacingMode: from, spacing: explicit.has("spacing") ? before.spacing : after.spacing, spacing2: explicit.has("spacing2") ? before.spacing2 : after.spacing2 }, to);
  const out: { spacing?: number; spacing2?: number } = {};
  if (!explicit.has("spacing") && p.spacing !== undefined) out.spacing = p.spacing;
  if (!explicit.has("spacing2") && p.spacing2 !== undefined) out.spacing2 = p.spacing2;
  return Object.keys(out).length ? out : null;
}
