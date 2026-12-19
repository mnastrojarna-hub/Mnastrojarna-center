// Vlna 25 kolo 10 (stopa r24z, R24 – ROZHODNUTÍ PROJEKTU): předávací odpověď = podepsaná zpráva MNCADu BEZE ZMĚNY a nic jiného.
//
// Ladění slovníku „nevinných doplňků“ (pozdravy, otázky jinými slovy, zopakování) skončilo: nezávislé ověření kola 9 naměřilo
// 13/27 planých bloků. Nové pravidlo je deterministické – odpověď uživateli je přesně text zprávy, kterou MNCAD podepsal při
// `předat`.
//
// Kolo 15 (stopa r24x, nález ověření kola 14 – díra háku Stop 1): porovnává se PO BAJTECH. Dřívější normalizace (NFC, mazání
// zero-width znaků, NBSP → mezera, markdown obal ``` / > / odrážka / * _ ` # |) smazala skutečný rozdíl: „Stav\u200b: HOTOVO“
// prošlo jako shoda. Tolerují se JEN koncové bílé znaky: mezery / tabulátory / CR na konci řádku a řádky jen z mezer či
// tabulátorů (prázdné řádky). Vše ostatní – neviditelné znaky, NBSP, jiný tvar Unicode, plot kódu, citace, odrážka – je
// neshoda s přesným rozdílem (neviditelné znaky se ve výpisu ukážou jako ⟨U+200B⟩).
// Pořadí řádků se zachovává: obrácené pořadí, zpráva dvakrát, řádek navíc nebo chybějící = neshoda. Otázky ke kótám „?“ už
// jsou ve zprávě (část Otázky), takže agent nemusí nic přidávat. Výsledek nese PŘESNÝ rozdíl (co odstranit, co doplnit),
// aby hák Stop mohl agentovi říct přesně, jak odpověď opravit – agent, který postupuje podle dokumentace, nemá z konstrukce
// žádný planý blok.
//
// Čistý JavaScript bez závislostí: volá ho MNCAD (mncad odpoved, hák Stop přes CLI, MCP) i hodnotitel agent-test/score.mjs.

/** jeden řádek pro porovnání: beze změny, jen bez koncových mezer / tabulátorů / CR (kolo 15: po bajtech) */
export function exactLine(s) {
  return String(s).replace(/[ \t\r]+$/, "");
}

/** řádky textu pro porovnání: bez koncových bílých znaků, bez prázdných řádků (řádek jen z mezer / tabulátorů) */
export function exactLines(text) {
  return String(text)
    .split(/\r\n|\n/)
    .map(exactLine)
    .filter((l) => l.length > 0);
}

/** neviditelné a zaměnitelné znaky viditelně (do výpisu rozdílu): „Stav⟨U+200B⟩:“ */
export function visibleLine(s) {
  return String(s).replace(/[\p{Cf}\p{Zl}\p{Zp}\u00a0\u2000-\u200a\u202f\u205f\u3000\u0009\u000b\u000c\u0085]/gu, (c) => `⟨U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}⟩`);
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
