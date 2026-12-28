/**
 * TR28-01 textem: `trubka ohýbaná D d r R body x y z; x y z; x y z r60 [odebrat|průnik|nové] [název "…"]`
 * (EN `bent-tube D d r R points …`, DE `biegerohr D d r R punkte …`). Řádek → `prvek tube.bent …` (jedna cesta se vším).
 */
import { tr } from "../i18n";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const N = String.raw`[øØ]?(\d+(?:[.,]\d+)?)`;
const HEAD = /^(?:trubka\s+ohybana|ohybana[\s-]+trubka|bent[\s-]+tube|tube\s+bent|biegerohr|gebogenes\s+rohr|rohr\s+gebogen)(?=\s|$)/;
const BODY = new RegExp(String.raw`^\s*${N}\s+${N}\s+(?:r|poloměr|radius)\s*${N}\s+(?:body|bodů|přes|points|through|punkte)\s+(.*)$`, "i");
const POINTS = /^[\s\d+\-.,;rR]+/;
const MODES: [RegExp, string][] = [
  [/^(odebrat|cut|abziehen|entfernen)$/, "cut"],
  [/^(prunik|intersect|schnittmenge)$/, "intersect"],
  [/^(nove|new|neu)$/, "new"],
  [/^(pridat|add|hinzufugen)$/, "add"],
];

export const bentUsage = () => tr("trubka ohýbaná D d r R body x y z; x y z; x y z [r vlastní] [odebrat|průnik|nové] [název \"…\"]");

export function bentTubeLine(line: string): string | null {
  const text = line.trim();
  // diakritika se odstraňuje jen kvůli hlavě: NFD → NFC znak za znak drží délku, takže pozice konce hlavy sedí
  const head = HEAD.exec([...text.normalize("NFC")].map(fold).join(""));
  if (!head) return null;
  const m = BODY.exec([...text.normalize("NFC")].slice(head[0].length).join(""));
  if (!m) throw new Error(tr("trubka ohýbaná: chybí rozměry nebo body – {0}", bentUsage()));
  const n = (s: string) => s.replace(",", ".");
  // „, “ mezi body bere jako středník; desetinná čárka stojí vždy mezi číslicemi
  const raw = m[4].replace(/,(?=\s)/g, ";");
  const pts = POINTS.exec(raw)?.[0] ?? "";
  const cutAt = pts.search(/[\s;]*$/);
  const path = pts.slice(0, cutAt).trim();
  let rest = raw.slice(cutAt).replace(/^[\s;]+/, "").trim();
  let mode = "";
  const w = /^(\S+)/.exec(rest);
  if (w && !w[1].includes("=")) {
    const hit = MODES.find(([re]) => re.test(fold(w[1])));
    if (hit) (mode = ` mode=${hit[1]}`), (rest = rest.slice(w[1].length).trim());
  }
  const nm = /^(?:nazev|name|jmeno|benennung)\s*[= ]\s*("[^"]*"|„[^“”]*[“”]|\S+)$/.exec(rest.normalize("NFD").replace(/^[^"„]*/, (h) => h.replace(/[̀-ͯ]/g, "").toLowerCase()).normalize("NFC"));
  if (rest && !nm) throw new Error(tr("trubka ohýbaná: neznámé slovo „{0}“ – {1}", rest, bentUsage()));
  return `prvek tube.bent outer=${n(m[1])} inner=${n(m[2])} radius=${n(m[3])} path=${JSON.stringify(path)}${mode}${nm ? ` název=${JSON.stringify(nm[1].replace(/^["„]|["“”]$/g, ""))}` : ""}`;
}
