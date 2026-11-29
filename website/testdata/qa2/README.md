# Zkušební data QA-2 (29. 11. 2026)

Vlastní zkušební modely majitele vytvořené v GUI (reference, ozubení, řemenice, plochy). Slouží k reprodukci nálezů QA2-01 až
QA2-11, viz `CAD-PLAN-VLNA-24.md`, kapitola 4.8. **Vadné modely jsou důkaz chyby, ne výrobní podklad.**

| Soubor | K čemu |
| --- | --- |
| `QA-FULL-02_REFERENCE.mncad`, `QA-FULL-02_REFERENCE_Z30_NAVAZNOST.mncad` | QA2-01: skica na pomocné rovině nenásleduje změnu výšky |
| `Snekove_kolo_LEVE_2CH_NEPLATNE.mncad`, `Snekove_kolo_PRAVE_1CH.mncad` | QA2-02: šnekové kolo – přesná kontrola 90 vadných ploch z 242 |
| `QA-FULL-05_PLOCHY.mncad` | QA2-03: uzavření jediné uzavřené plochy (anuloid) do tělesa odmítnuto |
| `ANULOID_ZESILENI_CHYBA.mncad`, `ANULOID_180_STENA_0_5.mncad` | QA2-04: zesílení plného anuloidu selže, půlanuloid funguje |
| `ANULOID_OREZ_ZESILENI_PRUNIK.mncad` | ořez, pořadí historie, průniková křivka (QA2-10, QA2-11) |
| `Snek_…`, `Hypoidni_…`, `Kuzelove_…`, `QA-FULL-03_OZUBENI`, `QA-FULL-04_REMENICE` | funkční případy ozubení a řemenic (pro tabulku údajů R22) |
| `CHECKLIST.csv` | inventář 253 funkcí a podfunkcí GUI se stavem (226 netestováno) – vstup pro audit K11 |
| `DENIK.md`, `REPORT_QA2_PRO_VYVOJARE.md`, `PREVZATE_TESTY_QA1.csv` | deník parametrů a revizí, report, převzaté testy |
