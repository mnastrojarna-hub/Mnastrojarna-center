// Vlna 25 kolo 10 (stopa r24z, R24 – ROZHODNUTÍ PROJEKTU): předávací odpověď = podepsaná zpráva MNCADu BEZE ZMĚNY a nic jiného.
//
// Ladění slovníku „nevinných doplňků“ (pozdravy, otázky jinými slovy, zopakování) skončilo: nezávislé ověření kola 9 naměřilo
// 13/27 planých bloků. Nové pravidlo je deterministické – odpověď uživateli je přesně text zprávy, kterou MNCAD podepsal při
// `předat`. Normalizuje se jen:
//   - bílé znaky (mezery, tabulátory, prázdné řádky, CRLF, NBSP),
//   - markdown obal, který text nemění: plot ``` / ~~~ kolem zprávy, citace „> “, odrážka na začátku řádku, značky * _ ` # |.
// Pořadí řádků se zachovává: obrácené pořadí, zpráva dvakrát, řádek navíc nebo chybějící = neshoda. Otázky ke kótám „?“ už
// jsou ve zprávě (část Otázky), takže agent nemusí nic přidávat. Výsledek nese PŘESNÝ rozdíl (co odstranit, co doplnit),
// aby hák Stop mohl agentovi říct přesně, jak odpověď opravit – agent, který postupuje podle dokumentace, nemá z konstrukce
// žádný planý blok.
//
// Čistý JavaScript bez závislostí: volá ho MNCAD (mncad odpoved, hák Stop přes CLI, MCP) i hodnotitel agent-test/score.mjs.

/** řádek plotu kódu (```text, ~~~) – obal, ne obsah */
const FENCE = /^\s*(?:```|~~~)[\w+-]*\s*$/;

/** jeden řádek pro porovnání: NFC, bez markdown obalu a odrážky, jedna mezera; prázdný = vynechat */
export function exactLine(s) {
  return String(s)
    .normalize("NFC")
    .replace(/[\u200b\u200c\u200d\u2060\ufeff]/g, "")
    .replace(/[\u00a0\u2007\u202f]/g, " ")
    .replace(/^\s*(?:>\s*)+/, "")
    .replace(/[*_`#|]/g, "")
    .replace(/^\s*(?:[-•·+]\s+)+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** řádky textu po normalizaci (bez plotů a prázdných řádků) */
export function exactLines(text) {
  return String(text)
    .split(/\r\n|\r|\n|\u2028|\u2029/)
    .filter((l) => !FENCE.test(l))
    .map(exactLine)
    .filter(Boolean);
}

/**
 * Rozdíl dvou posloupností řádků (nejdelší společná podposloupnost): `remove` = řádky odpovědi navíc (odstranit),
 * `add` = řádky zprávy, které v odpovědi chybějí nebo jsou změněné (doplnit). `at` = pořadí řádku (od 1).
 */
export function lineDiff(want, got) {
  const n = want.length;
  const m = got.length;
  // tabulka LCS (zprávy mají desítky řádků – O(n·m) stačí); u extrémně dlouhé odpovědi se omezí
  const W = Math.min(n, 400);
  const G = Math.min(m, 4000);
  const L = Array.from({ length: W + 1 }, () => new Uint16Array(G + 1));
  for (let i = W - 1; i >= 0; i--) for (let j = G - 1; j >= 0; j--) L[i][j] = want[i] === got[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < W && j < G) {
    if (want[i] === got[j]) {
      i++;
      j++;
    } else if (L[i + 1][j] >= L[i][j + 1]) {
      ops.push({ op: "add", line: want[i], at: i + 1 });
      i++;
    } else {
      ops.push({ op: "remove", line: got[j], at: j + 1 });
      j++;
    }
  }
  for (; i < n; i++) ops.push({ op: "add", line: want[i], at: i + 1 });
  for (; j < m; j++) ops.push({ op: "remove", line: got[j], at: j + 1 });
  return ops;
}

/**
 * Kontrola odpovědi: `ok` jen při přesné shodě řádků (po normalizaci). `missing` = řádky zprávy k doplnění,
 * `extra` = řádky odpovědi k odstranění (why: "extra"), `diff` = pořadí oprav, `allowed` je vždy prázdné (nic se nepřidává).
 */
export function checkExact(message, answer) {
  const want = exactLines(message);
  const got = exactLines(answer);
  const same = want.length === got.length && want.every((l, k) => l === got[k]);
  if (same) return { ok: true, missing: [], extra: [], allowed: [], diff: [] };
  const diff = lineDiff(want, got);
  return {
    ok: false,
    missing: diff.filter((d) => d.op === "add").map((d) => d.line),
    extra: diff.filter((d) => d.op === "remove").map((d) => ({ text: d.line, why: "extra", words: [] })),
    allowed: [],
    diff,
  };
}
