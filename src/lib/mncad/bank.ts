/**
 * Výpis z banky (CSV, GPC/ABO) → příchozí platby. Soubor se čte jen v prohlížeči. Ven jde číslo pohybu, den, částka
 * a variabilní symbol; jména, účty ani zprávy plátců se z řádku nevezmou.
 */
export type Move = { ref: string; on: string; amount: number; symbol: number | null };
/** `skipped` = odchozí platby a cizí měna, `bad` = řádky, kterým nejde přečíst den nebo částku */
export type Statement = { moves: Move[]; skipped: number; bad: number };
export class StatementError extends Error {}

/** české banky posílají UTF-8 i Windows-1250, některé UTF-16 */
export function decodeStatement(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1250").decode(b);
  }
}

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function parseCsv(text: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (c === sep) row.push(cell), (cell = "");
    else if (c === "\n") rows.push([...row, cell]), (row = []), (cell = "");
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

/** částka v haléřích; „1 210,00“, „1.210,00“, „1,210.00“, „+1210“, „1210,00 CZK“ */
export function parseAmount(s: string): number | null {
  const t = s.replace(/[\s\u00a0\u202f]/g, "").replace(/−/g, "-").replace(/(?:CZK|Kč)$/i, "");
  // tisíce smějí být oddělené značkou po třech číslicích, haléře jsou nejvýš dvě číslice
  const m = /^([+-]?)([1-9]\d{0,2}(?:[.,']\d{3})+|\d+)(?:[.,](\d{1,2}))?$/.exec(t);
  return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2].replace(/\D/g, "")) * 100 + Number((m[3] ?? "").padEnd(2, "0"))) : null;
}
/** den jako RRRR-MM-DD; neexistující den = null */
export function parseDay(s: string): string | null {
  const t = s.trim();
  const a = /^(\d{4})-?(\d\d)-?(\d\d)(?!\d)/.exec(t);
  const b = a ? null : /^(\d{1,2})[./]\s*(\d{1,2})[./]\s*(\d{4}|\d\d)(?!\d)/.exec(t);
  if (!a && !b) return null;
  const [y, m, d] = a ? [+a[1], +a[2], +a[3]] : [+b![3] < 100 ? 2000 + +b![3] : +b![3], +b![2], +b![1]];
  const x = new Date(Date.UTC(y, m - 1, d));
  return y > 1999 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null;
}
const parseSymbol = (s: string): number | null => {
  const m = /^0*([1-9]\d{0,9})$/.exec(s.replace(/\s/g, ""));
  return m ? Number(m[1]) : null;
};

/** názvy sloupců českých bank bez diakritiky, v pořadí přednosti */
const DATE = ["datum zauctovani", "datum uctovani", "zauctovano", "datum provedeni", "datum pohybu", "datum operace", "datum transakce", "datum splatnosti", "datum", "date"];
const AMOUNT = ["castka v mene uctu", "zauctovana castka", "castka", "objem", "castka transakce", "castka pohybu", "castka operace", "castka czk", "castka v czk", "amount"];
const CREDIT = ["kredit", "pripsano", "prijem", "prijmy", "castka kredit", "credit"];
const CURRENCY = ["mena uctu", "mena", "currency"];
const SYMBOL = ["variabilni symbol", "vs", "var symbol", "variable symbol"];
const ID = ["id pohybu", "id operace", "id transakce", "identifikace transakce", "identifikator transakce", "cislo transakce", "cislo pohybu", "id platby", "referencni cislo", "reference banky", "transaction id"];
const WAY = ["smer uhrady", "smer platby", "smer", "typ pohybu"];

type Raw = Omit<Move, "ref"> & { id: string };
/**
 * Číslo pohybu patří k dni (banky ho umějí použít znovu). Bez čísla pohybu se platba pozná podle dne, částky, symbolu
 * a pořadí mezi stejnými, takže opakovaně nahraný výpis nic nezapočte dvakrát.
 */
function withRefs(raw: Raw[]): Move[] {
  const seen = new Map<string, number>();
  return raw.map(({ id, ...m }) => {
    const base = `${m.on}/${id || `${m.amount}/${m.symbol ?? "-"}`}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { ref: n > 1 || !id ? `${base}#${n}` : base, ...m };
  });
}

function readCsv(text: string): Statement {
  for (const sep of [";", ",", "\t", "|"]) {
    const rows = parseCsv(text, sep);
    for (let h = 0; h < Math.min(rows.length, 40); h++) {
      const head = rows[h].map(fold);
      const col = (names: string[]) => names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1;
      const [date, amount, credit] = [col(DATE), col(AMOUNT), col(CREDIT)];
      if (date < 0 || (amount < 0 && credit < 0)) continue;
      const [cur, vs, id, way] = [col(CURRENCY), col(SYMBOL), col(ID), col(WAY)];
      const out: Raw[] = [];
      let skipped = 0;
      let bad = 0;
      for (const r of rows.slice(h + 1)) {
        const cell = (i: number) => (i < 0 ? "" : (r[i] ?? "").trim());
        if (!r.some((c) => c.trim())) continue;
        const on = parseDay(cell(date));
        const money = amount >= 0 ? cell(amount) : cell(credit);
        if (amount < 0 && !money) {
          if (on) skipped++;
          continue;
        }
        const v = parseAmount(money);
        if (!on || v === null) {
          // závěrečné řádky výpisu (součty) nejsou pohyby
          if (on || v !== null) bad++;
          continue;
        }
        if (v <= 0 || (cell(cur) && !/^(CZK|Kč)$/i.test(cell(cur))) || /odchoz|debet|vydaj/.test(fold(cell(way)))) {
          skipped++;
          continue;
        }
        // některé banky mají symbol jen ve zprávě
        const symbol = parseSymbol(cell(vs)) ?? parseSymbol(/(?:^|[^\p{L}])VS[\s:/]*(\d{1,10})(?!\d)/iu.exec(r.join(" "))?.[1] ?? "");
        out.push({ on, amount: v, symbol, id: cell(id).replace(/^0+/, "").slice(0, 60) });
      }
      return { moves: withRefs(out), skipped, bad };
    }
  }
  throw new StatementError();
}

/** věta 075 formátu GPC/ABO má pevné sloupce */
function readGpc(lines: string[]): Statement {
  const out: Raw[] = [];
  let skipped = 0;
  let bad = 0;
  for (const l of lines) {
    if (!l.startsWith("075")) continue;
    // 1 = odchozí, 2 = příchozí, 4 a 5 = jejich storno; měna je číselný kód (EUR, USD, GBP, PLN, CHF, HUF)
    if (l[60] !== "2" || /(978|840|826|985|756|348)$/.test(l.slice(118, 122))) {
      skipped++;
      continue;
    }
    const day = (at: number) => parseDay(l.slice(at, at + 6).replace(/^(\d\d)(\d\d)(\d\d)$/, "$1.$2.$3"));
    const on = day(122) ?? day(91);
    const amount = /^\d{12}$/.test(l.slice(48, 60)) ? Number(l.slice(48, 60)) : 0;
    if (!on || !amount) bad++;
    else out.push({ on, amount, symbol: parseSymbol(l.slice(61, 71)), id: l.slice(35, 48).trim().replace(/^0+/, "") });
  }
  return { moves: withRefs(out), skipped, bad };
}

export function readStatement(data: Uint8Array): Statement {
  const text = decodeStatement(data).replace(/^\ufeff/, "");
  const lines = text.split(/\r?\n/);
  return lines.some((l) => /^07[45]\d{16}/.test(l)) ? readGpc(lines) : readCsv(text);
}

/* ───────── co s platbou ───────── */
export type OpenRequest = { symbol: number; total: number; firm: string };
/** symboly výzev k tarifům (posloupnost v databázi začíná 2 800 001) */
const ours = (n: number) => n >= 2_800_001 && n < 2_900_000;
export type Verdict = { kind: "pays" | "amount" | "closed" | "guess" | "other"; request?: OpenRequest };
/** Jak platba sedí na nezaplacené výzvy. `other` = nejspíš jiná platba na stejný účet, sama se neodesílá. */
export function judge(m: Pick<Move, "amount" | "symbol">, open: OpenRequest[]): Verdict {
  const hit = open.find((r) => r.symbol === m.symbol);
  if (hit) return { kind: hit.total === m.amount ? "pays" : "amount", request: hit };
  if (m.symbol !== null && ours(m.symbol)) return { kind: "closed" };
  const same = open.find((r) => r.total === m.amount);
  return same ? { kind: "guess", request: same } : { kind: "other" };
}
