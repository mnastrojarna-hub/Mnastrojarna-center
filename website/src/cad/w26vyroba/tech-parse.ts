/**
 * Technické podmínky dílu (vlna 26, N19-19a): textový příkaz. Podmínka je očíslovaná položka dokumentu s vazbou na plochu,
 * prvek nebo operaci a se způsobem kontroly; výkres z podmínek kreslí tabulku a k plochám odkazy „TP n“.
 *  - `podmínka [F3 | F3, F5 | "Díra 1"] "text" [operace "broušení"] [místo "…"] [kontrola "…"]`
 *  - `podmínka 2 […] "text" …` nahradí podmínku č. 2 · `podmínka smazat 2 | vše` · `podmínky` výpis
 * EN `condition F3 "…" operation "…" place "…" check "…"`, DE `vorschrift F3 "…" arbeitsgang "…" ort "…" prüfung "…"`.
 */
import { tr } from "../i18n";

export type TechCmd =
  | { kind: "condList" }
  | { kind: "condClear"; n: number | "all" }
  | { kind: "cond"; n?: number; face?: number; /** další plochy */ also?: number[]; feature?: string; text: string; operation?: string; place?: string; check?: string };

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w.map(fold));
const HEAD = W("podmínka", "podmínky", "condition", "conditions", "vorschrift", "vorschriften");
const LIST = W("seznam", "výpis", "list", "liste");
const CLEAR = W("smazat", "zrušit", "odstranit", "clear", "remove", "delete", "löschen", "entfernen");
const ALL = W("vše", "všechny", "all", "alle");
const KEYS: [keyof Pick<Extract<TechCmd, { kind: "cond" }>, "operation" | "place" | "check">, Set<string>][] = [
  ["operation", W("operace", "operation", "arbeitsgang")],
  ["place", W("místo", "place", "ort")],
  ["check", W("kontrola", "check", "inspection", "prüfung", "pruefung")],
];

export const techUsage = (): string => tr("podmínka [F3 | F3, F5 | \"Díra 1\"] \"text\" [operace \"broušení\"] [místo \"…\"] [kontrola \"…\"] · podmínka 2 \"nový text\" · podmínka smazat 2|vše · podmínky");

type Tok = { s: string; q: boolean };
function tokens(line: string): Tok[] {
  const out: Tok[] = [];
  const re = /"([^"]*)"|„([^“”"]*)[“”"]|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) out.push(m[3] !== undefined ? { s: m[3], q: false } : { s: (m[1] ?? m[2] ?? "").trim(), q: true });
  return out;
}

/** řádek technických podmínek, jinak null (jiný příkaz) */
export function parseTechLine(line: string): TechCmd | null {
  const t = tokens(line.trim());
  if (!t.length || t[0].q || !HEAD.has(fold(t[0].s))) return null;
  const rest = t.slice(1);
  if (!rest.length || (rest.length === 1 && !rest[0].q && LIST.has(fold(rest[0].s)))) return { kind: "condList" };
  const bad = () => new Error(tr("podmínka: {0}", techUsage()));
  if (!rest[0].q && CLEAR.has(fold(rest[0].s))) {
    if (rest.length !== 2) throw bad();
    if (ALL.has(fold(rest[1].s))) return { kind: "condClear", n: "all" };
    if (!/^\d+$/.test(rest[1].s) || rest[1].s === "0") throw bad();
    return { kind: "condClear", n: Number(rest[1].s) };
  }
  const cmd: Extract<TechCmd, { kind: "cond" }> = { kind: "cond", text: "" };
  let i = 0;
  if (!rest[0].q && /^[1-9]\d*$/.test(rest[0].s)) cmd.n = Number(rest[i++].s);
  // plocha, nebo víc ploch: „F3“, „F3,F5“, „F3, F5 F8“
  const faces: number[] = [];
  while (rest[i] && !rest[i].q && /^F[1-9]\d*(,F[1-9]\d*)*,?$/i.test(rest[i].s)) for (const x of rest[i++].s.split(",").filter(Boolean)) faces.push(Number(x.slice(1)) - 1);
  if (faces.length) cmd.face = faces[0];
  const also = [...new Set(faces)].slice(1);
  if (also.length) cmd.also = also;
  const pos: string[] = [];
  for (; i < rest.length; i++) {
    if (rest[i].q) {
      pos.push(rest[i].s);
      continue;
    }
    const key = KEYS.find(([, w]) => w.has(fold(rest[i].s)));
    if (!key || cmd[key[0]] !== undefined || !rest[i + 1]?.q || !rest[i + 1].s) throw bad();
    cmd[key[0]] = rest[++i].s;
  }
  if (pos.length === 2 && cmd.face === undefined) cmd.feature = pos.shift();
  if (pos.length !== 1 || !pos[0]) throw bad();
  cmd.text = pos[0];
  return cmd;
}

/** řádek AGENT_COMMANDS (agent.ts) */
export const TECH_COMMAND = {
  cmd: "podmínka [F3 | F3, F5 | \"Díra 1\"] \"text\" [operace \"broušení\"] [místo \"…\"] [kontrola \"…\"] · podmínka 2 \"nový text\" · podmínka smazat 2|vše · podmínky",
  en: "condition F3 \"No scratches\" operation \"grinding\" check \"visual\" / condition clear 2|all / conditions",
  de: "vorschrift F3 \"Ohne Riefen\" arbeitsgang \"Schleifen\" prüfung \"Sichtprüfung\" / vorschrift löschen 2|alle / vorschriften",
};

/** příkaz pro panel (GUI) – týž zápis, jaký čte `parseTechLine`; uvozovky a konce řádků v textu se nahradí */
export function techCommand(c: Exclude<TechCmd, { kind: "condList" }>): string {
  if (c.kind === "condClear") return `podmínka smazat ${c.n === "all" ? "vše" : c.n}`;
  const q = (s: string) => `"${s.replace(/"/g, "”").replace(/\s+/g, " ").trim()}"`;
  const more = ([["operace", c.operation], ["místo", c.place], ["kontrola", c.check]] as const).filter(([, v]) => v?.trim()).map(([k, v]) => ` ${k} ${q(v!)}`).join("");
  return `podmínka${c.n ? ` ${c.n}` : ""}${c.face !== undefined ? ` ${[c.face, ...(c.also ?? [])].map((x) => `F${x + 1}`).join(", ")}` : c.feature ? ` ${q(c.feature)}` : ""} ${q(c.text)}${more}`;
}
