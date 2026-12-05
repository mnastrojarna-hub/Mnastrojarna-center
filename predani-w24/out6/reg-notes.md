# Rejstříky vlny 24 po kolech 4–11 – poznámky správce

Stav: návrh před závěrečným ověřením (tvrzení kol 7–11 zatím nikdo nezávisle neověřil).
Worktree `.claude/worktrees/w24-reg`, základ d4c3bdfe, commit „Vlna 24: rejstříky po kolech 4–11 (návrh před závěrečným ověřením)“ (nepushnuto).

## Jak to vzniklo

Jediný skript `w24/tools11/rebuild.py` (+ `w24/tools11/manual.json`) čte rejstříky ze základu přes
`git show <base>:<cesta>` (výchozí `--base HEAD`), takže běh je opakovatelný a bajtově stabilní
(dvakrát spuštěno → stejné MD5). Mění jen sloupce stav / kolo / doklad u qa4 a qa3; u ostatních
aktualizuje řádky s novým tvrzením (stopa, stav, kolo, příčina, oprava, doklad) a nové nálezy
připojuje na konec. Formát zachován: středník, CRLF, BOM jen u qa4, hlavičky a pořadí beze změny.

Časová osa (pozdější přepisuje dřívější):
1. tvrzení kola 4 (18 stop) → kolo 5 (live, live2),
2. nálezy oponentů (R4O1-1..21, R4O2-1..17) a regresí kontrol (REG4-g-k z kontroly kola 4,
   VER6-* z kontroly kola 6 – jména podle `manual.json/verify_regressions`),
3. přehrání kola 4 (na stopy x/x2/x3a/x3b se nevztahuje), nesplněné nové body → řádky RPL-*,
4. tvrzení kola 6 (vk1, vk2, vd1, vd2, tc1, tc2, sa), přehrání domény x (47fffc9e),
5. tvrzení kol 7–11 (z7, z8, xa, xb, k9, xc, xd, v10, s10, k11, xe),
6. ruční řádky z `manual.json` (každý cituje zdroj).

Ověření se párují na tvrzení podle (stopa, id); vr2/ux2/live2 sdílí ověření s vr/ux/live.
Verdikt: jakékoli „nepotvrzeno“ dominuje; potvrzení vlastního kontrolora tvrzení má přednost.
Stopy x/x2/x3a/x3b neměly vlastního kontrolora – „ověřeno“ je u nich integrace 3 (47fffc9e,
celý vitest + e2e na sloučeném stavu), kontrola kola 6 je nepopřela.

## Pravidla stavu (jak je skript uplatňuje)

- `uzavřeno – opraveno`: tvrzení „opraveno“ + nezávislý kontrolor holds=true (kontrola kola 4,
  kontrola kola 6, přehrání kola 4 / domény x), nebo integrace 3 bez popření.
- `uzavřeno – není chyba CADu` / `nereprodukováno`: jen s ověřeným pokusem (kontrolor potvrdil).
- `opraveno – čeká na ověření`: tvrzení bez nezávislého ověření – všechna tvrzení kol 7–11.
  V dokladu stopa + test („čeká na ověření – <id> (<stopa>): <test> · kolo N (<stopa>)“).
- `otevřeno – částečně` / `otevřeno`: částečné tvrzení / nález bez tvrzení opravy.
- Návaznosti (`manual.json/depends`) a duplicity oslabují stav na slabší z dvojice
  (TG2-PRESNA-KONTROLA ← RES7-XV-TV034; RPL-19_pruzina_mezi ← RES7-XV-PRUZINA;
  RES7-XV-PAIR08-POHYB ← RES8-XB-VYKON ← RES10-XD-SPOJITE).
- Starý stav „opraveno – čeká na ověření v prohlížeči“ normalizován na „opraveno – čeká na ověření“.

## Rozhodnutí

- Jeden řádek na nález: VER4-<stopa>-X, VER-X a RPL-X pokračují v původním řádku X; aliasy
  VER6-U6-TEXT → U6 + REG4-3-4, VER6-SLOT-NACTENI → VAZ-slot, VER6-VULE-MINIMUM → AS-526 + REG4-3-2.
  Nové řádky v ostatních (203): nálezy kola 3 opravené v kole 4 (REG-*, OPP1-*, OPP2-*, U1–U12),
  položky živého odkazu (L0–L12, QR-live, PLATNOST, PHP-NOUZE, VERZE, OTISK, OPP-1..15),
  R4O1-*, R4O2-*, REG4-*, VER6-*, RPL-*, RES*, INT2-R22-ASM, INT3-SETBACK-LIST.
  Řádky qa4 se do ostatních nekopírují (dvojčata VAZ-slot apod. jsou synchronizovaná).
- Duplicity QA3: 89 řádků qa4 s „duplicita QA3-Bxx/Uxx“ – všechny mají stav shodný s QA3
  kromě AS-526 ↔ QA3-U144: kontrola kola 6 nepotvrdila VER4-b-AS-526 (minimum vůle mezi kroky
  ve středu intervalu; e2e prošel jen náhodou u scénáře se 2 kroky). Protože jde o týž nález,
  slabší stav platí oběma směry → QA3-U144 je „opraveno – čeká na ověření“ (oprava s10, kolo 10).
- Blokované řádky (6): TV-039, SURF-39-SKRYT, SURF-KRIV-HREB uzavřeny kolem 4 (m, n) s e2e WebGL
  a potvrzením kontroly kola 4; NFP-02/03/04 uzavřeny už v kole 3 (e2e gl + nogl).
- QA3-B26, QA3-B45, QA3-U77: uzavřeny (B26 integrací 3 + přehráním domény x, B45 a U77 kontrolou kola 4).
- z7 (RES6-R4O2-2, RES-INT3-B29, RES-INT3-U32) byly v kontrole kola 6 výslovně potvrzeny → uzavřeny,
  ač jde o kolo 7 (data kontroly mají přednost před obecným „kola 7–11 neověřena“).
- REG4-3-7 (zkušební sdílení kontrolora proti produkčnímu úložišti) = proces ověřování, ne CAD;
  pravidlo doplněno do zadání kola 4. Doklad bez odkazů a identifikátorů dokumentů.
- INT2-R22-ASM: nález integrace 2, oprava v integraci 3 (f288405f, test 5/5, celý vitest + e2e),
  kontrola kola 6 nepopřela → uzavřeno.
- INT3-SETBACK-LIST: otevřený bod integrace 3, žádné kolo ho nepřevzalo → otevřeno.
- VER6-PERO-STEP: xc uvádí jen CLI na své hlavě (export ✓, znovuotevřený STEP platný), regresní
  test chybí → čeká na ověření.
- RES-Z8-OKNA: tvrzení k9 zní „není chyba“ (test prochází i bez oprav), ale bez nezávislého
  ověření → vedeno jako čeká na ověření, ne jako uzavřeno.
- Doklad: ≤ 260 znaků, bez cest do pracovních adresářů, URL a identifikátorů sdílení; tři delší
  doklady z kola 3 (TXT-10, MOD-adv.check, VAZ-coincident) zkráceny, obsah beze změny.

## Počty

| rejstřík | řádků | uzavřeno – opraveno | není chyba | nereprodukováno | čeká | otevřeno |
| --- | --- | --- | --- | --- | --- | --- |
| qa4 TEXT/GUI | 261 | 238 | 20 | 0 | 3 | 0 |
| qa3 všech nálezů | 293 | 291 | 1 | 0 | 1 | 0 |
| ostatní | 464 (+203) | 411 | 19 | 3 | 30 | 1 |

Zdroj uzavření qa4: rejstřík po kole 3 59, kontrola kola 4 174 (vč. přehrání kola 4), kontrola
kola 6 9, přehrání domény x 10, integrace 3 3. Každý řádek qa4 a qa3 má stav z rejstříku po kole 3
s dokladem, nebo z události kol 4–11; žádný řádek bez zdroje.

Mezery: 35 (seznam s důvodem v `out6/reg-gaps.json`).

## Spuštění znovu po závěrečném ověření

```
python3 w24/tools11/rebuild.py --repo <worktree> --base d4c3bdfe \
  --verify <soubor-ověření.json>[:PREFIX] \
  --gaps w24/out6/reg-gaps.json --data w24/tools11/data.json
```

`--verify` přidá další kontrolu (formát jako verify6: verify[{sha, results[{track,id,holds,evidence}],
regressions[]}]); výsledky se párují na tvrzení podle (stopa, id), nepojmenované regrese dostanou
ID `<PREFIX>-g-k` (výchozí REGX). Další tvrzení: `--claims KOLO:STOPA:SOUBOR`. `--dry` jen vypíše
počty. `--base d4c3bdfe` je nutné, pokud už je tento commit v HEAD (jinak by se četl přepsaný stav).
