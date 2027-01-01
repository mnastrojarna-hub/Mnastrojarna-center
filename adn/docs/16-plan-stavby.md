# ADN-R: plán stavby, podrobný výpis ověřených dílů

Příloha ke kapitole 5b [plánu](../README.md). Pravidlo majitele z 1. 1. 2027: co už někdo ověřil a co pomáhá
úspoře při stejné nebo lepší kvalitě, jde rovnou do stavby a znovu se to neměří. Díly se skládají na sebe a
zkoušejí se jako celek (celá hromada naráz, potom se vždy jeden díl vyjme). Výzkum se dělá jen tam, kde tenhle
seznam končí: v dírách, které jsou vypsané na konci každé oblasti.

**Jak to vzniklo.** 1. 1. 2027 prošli čtyři pomocní agenti čtyři oblasti (znalosti mimo váhy, zmenšení modelu,
levnější výpočet odpovědi, samozdokonalování). Každý hledal, otevřel původní práce a vypsal, co je v nich
změřeno. Celkem přes 50 hledání a přes 200 otevřených prací. Sám jsem četl jejich výpisy, ne každou práci.
Téhož dne přibyla pátá rešerše k otázce, jestli malý model s rostoucí pamětí časem nahradí větší (40 hledání,
23 plných textů): díly D16 až D20, slepé cesty D15 až D21 a díry D-8 a D-9. Šestá rešerše (35 hledání,
35 plných textů) se týkala majitelových návrhů v naučené podobě: oblast E.

**Jak to číst.**

- Každé číslo je **tvrzení autorů**, pokud u něj není napsáno, kdo další ho zopakoval. Nic z toho jsme neměřili.
- „Souhrn“ znamená, že agent četl jen souhrn práce, ne celý text.
- U každého dílu je napsáno, na jak velkém modelu to platí. Výsledek na malém modelu neplatí automaticky pro
  velký a naopak.
- „Nenašlo se“ u děr neznamená „neexistuje“. U každé díry je, jak moc se hledalo.
- Slepé cesty platí jen pro konfiguraci, která je u nich napsaná.

---

## A. Znalosti mimo váhy a malé jádro, které uvažuje nad dodanými fakty

### A. Ověřené díly (nejlepší nahoře)

| | Díl | Co přesně je ověřeno | Co šetří | Zdroj | Co je veřejně | Kde to platí |
|---|---|---|---|---|---|---|
| A1 | Model doučený odpovídat z dodaného textu | Model s 8 mld. vah (Llama3-ChatQA-1.5) má v sadě deseti zkoušek odpovídání z dodaných textů průměr 55,2; služba GPT-4 Turbo z roku 2024 má 54,0. | malý otevřený model místo velké služby, v tomto druhu úloh | [ChatQA](https://arxiv.org/abs/2401.10225) (NeurIPS 2024); nástupce [RankRAG](https://arxiv.org/abs/2407.02485) (souhrn) | váhy, data i zkouška | 8 a 70 mld. vah; text je modelu dodán; srovnání s modely z roku 2024 |
| A2 | Velká paměť z webu zvedá i obecné zkoušky, ne jen fakta | Model s 8 mld. vah (Llama 3.1) s pamětí CompactDS: o 10 % lepší ve všeobecné zkoušce MMLU, o 33 % v těžší MMLU-Pro, o 14 % ve vědecké GPQA, o 19 % v matematice (poměrné zlepšení). Zisk trvá do 70 mld. vah. Jiná práce: hledání ve vlastních učebních datech vydá za 4,9× víc výpočtu při učení. Třetí: model se 7 mld. vah s pamětí překoná ve faktech model s 13 mld. bez ní. | výpočet při učení 3 až 5×; počet vah asi 2× u faktických otázek | [CompactDS](https://arxiv.org/abs/2507.01297) (ICLR 2026); [Reusing Pre-Training Data](https://arxiv.org/abs/2511.04234); [MassiveDS](https://arxiv.org/abs/2407.12854) | paměť CompactDS a postup; kód MassiveDS | modely 8 až 70 mld. vah; paměť potřebuje 456 GB obyčejné paměti počítače; u menších modelů a jiných pamětí to nevychází (slepé cesty A4, A6) |
| A3 | Malé jádro učené uvažovat jen nad dodaným textem | OCC-RAG s 1,7 mld. vah: otázky s více kroky HotpotQA 60,9 (obecný Qwen3 se 4 mld. vah 60,6; s 8 mld. 68,7), těžší MuSiQue 38,2 (33,1; 39,3), věrnost dodanému textu 81,4 (69,7; 75,9), správné odmítnutí 87,2 (64,1; 90,7). I verze s 0,6 mld. vah: 57,6 / 36,6 / 79,9 / 86,9. | počet vah 2 až 6× v odpovídání z textu; nejlepší věrnost ze všech velikostí do 32 mld. | [OCC-RAG](https://arxiv.org/abs/2606.00683) (květen 2026, neprošlo recenzí) | modely 0,6 a 1,7 mld. vah, i ve zmenšeném formátu; kód | učeno na 3,25 mil. vymyšlených otázek (17 až 28 hodin na osmi velkých kartách). Text je dodán, hledání v modelu není. Model věří dodanému textu víc než sobě, takže uvěří i chybnému (díra A-5). |
| A4 | Malý model učený hledat v několika krocích | Qwen2.5 se 3 mld. vah učený ve vymyšlených světech: HotpotQA 40,1 → 60,9; 2Wiki 30,3 → 56,4; MuSiQue 21,9 → 39,4. Se 7 mld. vah: 44,2 → 64,1; 29,1 → 66,7; 24,5 → 44,7. Data na učení jsou zadarmo (generuje je program). | malý model dělá práci velkých služeb; násobek nezměřen | [PhantomEnvironments](https://arxiv.org/abs/2609.40221); [Search-R1](https://arxiv.org/abs/2503.09516) | kód i naučené modely (3 a 7 mld. vah; novější 2 a 4 mld.) | čísla o 2 a 4 mld. vah (4,9 % → 44,3 % v těžké zkoušce hledání) jsou jen z karty modelu, ne z práce |
| A5 | Fakta mimo váhy už při učení | Model s 382 mil. vah: přesnost faktů 31,9 (stejně velký obyčejný 14,0; obyčejný se 7 mld. vah 34,0); vzácná fakta 50,8 (22,7; 29,2). Smazat fakt znamená smazat řádek. | počet vah asi 18× v přesnosti faktů | [LMLM](https://arxiv.org/abs/2505.15962) (ICLR 2026); [Co-LMLM](https://arxiv.org/abs/2607.07707) | oba modely 382 mil. (s pamětí i bez); váhy Co-LMLM se nepodařilo potvrdit | učeno od nuly, jen do 382 mil. vah. Úzké hrdlo je rozhodnutí, kdy hledat: vynucené hledání přidá až 9,3 bodu. |
| A6 | Nová fakta patří do paměti, ne do vah | Počet vah potřebných k zapamatování roste s počtem faktů (asi 8 vah na fakt); s nástrojem na hledání neroste. U hotových modelů do 8 mld. vah doučování faktů do vah zhorší obecné schopnosti; naučení hledat je zachová z 98 % a víc. | neomezeně faktů při stejné velikosti | [Provable Benefits of In-Tool Learning](https://arxiv.org/abs/2508.20755) | kód | umělé databáze faktů; obecné schopnosti měřeny jednou zkouškou |
| A7 | Zhuštění nalezeného textu, než ho model čte | Model se 7 mld. vah: první slovo odpovědi 16× až 30× dřív než při čtení celého textu (REFRAG). Jiný postup: jeden znak na dokument, 3,5× méně výpočtu (xRAG, souhrn). | výpočet na čtení paměti 3,5× až 30× | [REFRAG](https://arxiv.org/abs/2509.01092); [xRAG](https://arxiv.org/abs/2405.13792) (NeurIPS 2024) | kód REFRAG slíben | 7 mld. vah; u modelů pod 4 mld. neukázáno |
| A8 | Hledat jen tehdy, když je potřeba | V matematice: model si sám vybere, kdy hledat: 83,2 %; bez hledání 82,1 %; hledání vždy 75,8 % (Llama 3.1, 8 mld. vah). U vzácných faktů malý model s hledáním překoná velký bez něj; u známých faktů hledání škodí. | výpočet (nečte se paměť zbytečně) a kvalita | [Adaptive retrieval](https://arxiv.org/abs/2602.07213); [Mallen et al.](https://arxiv.org/abs/2212.10511) (ACL 2023); [Self-RAG](https://arxiv.org/abs/2310.11511) | kód | jednotlivé modely 3 až 13 mld. vah |
| A9 | Učení k věrné odpovědi a ke správnému „nevím“ | Qwen2.5 s 0,5 mld. vah: skóre důvěryhodnosti 22,8 → 54,8; se 7 mld. 62,9 → 68,3. Zlepšení u 26 z 27 dvojic model a zkouška. | kvalita (méně vymyšlených odpovědí) bez větší velikosti | [Trust-Align](https://arxiv.org/abs/2409.11242) (ICLR 2025); [R-Tuning](https://arxiv.org/abs/2311.09677) | kód | 0,5 až 8 mld. vah; odmítání je zkoušeno pro chybějící podklad, ne pro zavádějící (slepá cesta A9) |
| A10 | Odolnost proti rušenému a zavádějícímu textu | Modely doučené na 15 tisících příkladech se štítky věrohodnosti drží výkon, když rušení roste. Štítek jen napsaný do zadání nefunguje ani u velké služby: model se to musí naučit. | kvalita při špatné paměti | [Credibility-aware Generation](https://arxiv.org/abs/2404.06809) (EMNLP 2024); [RAAT](https://arxiv.org/abs/2405.20978); [RAFT](https://arxiv.org/abs/2403.10131) | kód, data i modely | 7 a 13 mld. vah; pod 7 mld. nic (díra A-5) |
| A11 | Pravidlo, jak velká má být paměť | Modely 30 mil. až 3 mld. vah: 91 % největšího zisku z paměti dá už jedno slovo paměti na jednu váhu modelu. Paměť nahradí učení teprve u modelu, který viděl aspoň asi 5 slov na váhu. | návrhové pravidlo | [To Memorize or to Retrieve](https://arxiv.org/abs/2604.00715) | kód | do 3 mld. vah; u modelů 7 až 70 mld. zisk s velikostí paměti dál roste (A2) |
| A12 | Paměťové tabulky přímo uvnitř sítě | Model s 1,3 mld. vah a tabulkou 128 mld. hodnot se ve faktech blíží modelu se 7 mld. vah, s 10× menším výpočtem. | výpočet 2 až 10×; místo na disku naopak roste | [Memory Layers at Scale](https://arxiv.org/abs/2412.09764) | kód | učeno od nuly; fakta jsou pořád v učených hodnotách, nejde je po jednom opravit |
| A13 | Tabulka faktů, kterou si model staví sám | Qwen3 s 1,7 a 4 mld. vah: vlastní tabulka dá 35,6 % přesných odpovědí, tabulky od větších modelů 24,6 až 26,2 %. | velký model není potřeba ani na stavbu paměti | [KBevo](https://arxiv.org/abs/2608.26386) (COLM 2026) | kód i modely | záznamy se neověřují (autoři to nechávají na příště) |
| A14 | Adresa do paměti z vnitřního stavu sítě | Malá přídavná vrstva na vnitřním stavu modelu najde 97 % toho, co samostatný vyhledávací model. | paměť a výpočet (není potřeba druhý model) | [Native Retrieval Embeddings](https://arxiv.org/abs/2603.08429) (souhrn); [Revela](https://arxiv.org/abs/2506.16552) | neověřeno | jedna práce; nejbližší známé k našemu novému prvku 1 |

### A. Slepé cesty (jen v uvedené konfiguraci)

- **A1. Přimíchání nejbližších sousedů z paměti do pravděpodobností slov** nezlepší psaný text (WikiText-103). [2305.14625](https://arxiv.org/abs/2305.14625), souhrn. Sedí s naším měřením.
- **A2. Celý archiv uložený ve vahách vyhledávače** nevydrží velikost: u 8,8 mil. odstavců prohrává i s 11 mld. vah. [2305.11841](https://arxiv.org/abs/2305.11841), souhrn.
- **A3. Doučování nových faktů do vah hotového modelu**: učí se pomalu, přibývá vymýšlení, klesají obecné schopnosti (modely do 8 mld. vah). [2405.05904](https://arxiv.org/abs/2405.05904), [2508.20755](https://arxiv.org/abs/2508.20755).
- **A4. Paměť přilepená vždy před otázku u úloh na uvažování a malých modelů**: matematika 82,1 → 75,8 % (8 mld. vah); slabé nebo záporné u modelů 30 mil. až 3 mld. Zavřené není: široká pročištěná paměť u modelů 8 až 70 mld. (A2) a hledání podle vlastního rozhodnutí modelu (A8).
- **A5. Čekat, že paměť nahradí učení u nedoučeného modelu** (pod asi 5 slov na váhu). [2604.00715](https://arxiv.org/abs/2604.00715).
- **A6. Obyčejné hledání ve smíšené paměti z webu u silných modelů**: zisk hlavně u malých modelů a u faktů. [RAG in the Wild](https://arxiv.org/abs/2507.20059). Zavřené není: postup CompactDS.
- **A7. Čím víc nalezených odstavců, tím líp**: kvalita nejdřív roste, pak klesá. [2410.05983](https://arxiv.org/abs/2410.05983), souhrn.
- **A8. Důvěra řešená jen pokynem v zadání** (štítek věrohodnosti, výzva k opatrnosti) nefunguje ani u velké služby. [CAG](https://arxiv.org/abs/2404.06809), [Trust-Align](https://arxiv.org/abs/2409.11242).
- **A9. „Nevím“ z pokynu u neučených malých modelů při zavádějícím textu**: tři modely 3,8 až 8 mld. vah přesto odpoví na 41,6 % zavádějících otázek. [2608.22228](https://arxiv.org/abs/2608.22228), souhrn.
- **A10. Větší model ani doučení na uvažování nenaučí „nevím“** (doučení na uvažování ho o 24 % zhorší, 20 zkoušek). [AbstentionBench](https://arxiv.org/abs/2506.09038), souhrn.
- **A11. Fakta ven z vah sama nezlepší obecné porozumění** při stejné velikosti, u modelů do 382 mil. vah. LMLM, Co-LMLM. (Jestli zlepší odvozování, nezměřil nikdo: díra A-2.)

### A. Díry: co se nenašlo změřené

- **A-1. Fakta mimo váhy při učení u modelu s 1 mld. vah a víc.** Největší nalezený má 382 mil. (2 hledání.)
- **A-2. Jestli model zbavený faktů při stejné velikosti líp uvažuje.** Nenašlo se nikde. To je náš nový prvek 4; běží na kartě.
- **A-3. Jádro na uvažování z textu spolu s hrubými vahami, změřeno.** Jen jedna práce na 7 až 8 mld. vah ve 4 bitech a dvou úlohách. (1 hledání.)
- **A-4. Paměť u úloh na uvažování pro modely pod 8 mld. vah**, když se mění velikost modelu i kvalita paměti zároveň. (1 hledání.)
- **A-5. Jeden malý model, který ověřenému záznamu uvěří a chybný odmítne.** Jádro A3 věří textu vždy; štítky věrohodnosti A10 jsou jen od 7 mld. vah; „nevím“ A9 je jen pro chybějící podklad. Model pod 7 mld. vah, který spojí štítek jistoty, vlastní znalost a odmítnutí, se nenašel. **To je náš nový prvek 2 a měří ho právě série G1 na kartě.**
- **A-6. Celková cena stroje (model a paměť dohromady) proti velkému modelu bez paměti.** Nehledáno zvlášť.
- **A-7. Jedna naučená adresa, která vybere záznamy paměti i část sítě, která se má počítat.** Nenašlo se. To je náš nový prvek 1. (1 hledání.)

---

## B. Zmenšení modelu při stejné kvalitě

### B. Ověřené díly (nejlepší nahoře)

| | Díl | Co přesně je ověřeno | Co šetří | Zdroj | Co je veřejně | Kde to platí |
|---|---|---|---|---|---|---|
| B1 | Váhy ve 4 bitech u hotového modelu, bez učení | Modely 8, 70 a 405 mld. vah (Llama 3.1), přes 500 tisíc vyhodnocení: model ve 4 bitech drží v průměru 99,4 % skóre přesného modelu; v programování 98,9 %. **Zopakovaly čtyři další skupiny**, i na modelech, které uvažují krok za krokem (ztráta nejvýš 1 %). | paměť 3,5 až 4× | [Give Me BF16 or Give Me Death?](https://arxiv.org/abs/2411.02355) (ACL 2025); [Lee et al.](https://arxiv.org/abs/2409.11055); [Liu et al.](https://arxiv.org/abs/2504.04823); [Zhang et al.](https://arxiv.org/abs/2504.02010) | běžné nástroje | od 8 mld. vah. Malé modely jsou křehčí: náš deník naměřil ztrátu 3 až 6 bodů u 0,5 až 3 mld. vah. |
| B2 | Pravidlo výběru: největší model, který se vejde, v hrubých vahách; ne menší model v přesných | Model s 13 mld. vah ve 4 bitech (6,5 GB) překoná přesný se 7 mld. (14 GB). Model s 32 mld. ve 3 bitech (14,5 GB) překoná stejně velký soubor přesného modelu se 7 mld. asi o 17 % v uvažování. I ve 2 bitech: 405 mld. vah překoná přesný se 70 mld. | paměť 2 až 4× při stejné kvalitě; výpočet roste (síť je větší) | [Lee et al.](https://arxiv.org/abs/2409.11055); [Liu et al.](https://arxiv.org/abs/2504.04823); [QTIP](https://arxiv.org/abs/2406.11235); [PV-Tuning](https://arxiv.org/abs/2405.14852) | jako B1 a B6 | čtyři nezávislé práce a náš deník se shodují |
| B3 | Veřejné modely se třemi hodnotami vah, až 27 mld. vah | Ternary Bonsai 2.5 s 27 mld. vah (listopad 2026): soubor 5,9 GB místo 53,8 GB. Obecné skóre 82,1 proti 84,3 u přesného; všeobecná zkouška 89,1 proti 91,5; programování s nástroji asi 90 % přesného. Verze s 8 mld. vah: 2,2 GB místo 16,4 GB, průměr 75,5 proti 79,3, ale znalosti 72,6 proti 83. | paměť asi 9× (27 mld.), 7,5× (8 mld.) | karty modelů [27B](https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF), [8B](https://huggingface.co/prism-ml/Ternary-Bonsai-8B-gguf). **Tvrzení výrobce, nikdo nezávislý to nezopakoval.** | váhy (volná licence); postup učení popsán není | ztráta asi 2 body u 27 mld.; u 8 mld. padají nejvíc znalosti (−10 bodů). Předchozí verze téhož výrobce držela v programování jen 63 %. |
| B4 | Krátké doučení ve 4 bitech s napodobováním přesného modelu | Gemma 3: každá velikost doučena asi 5 000 kroků; model s 27 mld. vah z 54 GB na 14,1 GB. Výrobce uvádí o 54 % menší ztrátu než bez doučení. | paměť 3,8× | [Gemma 3](https://arxiv.org/abs/2503.19786) | oficiální váhy | 1 až 27 mld. vah; tabulka kvality zveřejněna není |
| B5 | Malý model učený napodobováním velkého (hotové rodiny) | Qwen3: napodobování učitele výrazně překoná jiný způsob učení za desetinu hodin na kartě. DeepSeek-R1 přenesený do Qwenu s 32 mld. vah: 72,6 % v soutěžní matematice, srovnatelné s tehdejší velkou službou. Gemma 3 se 4 mld. vah se blíží předchozí generaci s 27 mld. Nezávislé měření: otevřené modely do 40 mld. vah zaostávají za špičkou v uvažování o 5 až 7 měsíců, ale **ve znalosti faktů o 28,5 měsíce**. | počet vah asi 4 až 7× proti předchozí generaci | [Qwen3](https://arxiv.org/abs/2505.09388); [DeepSeek-R1](https://arxiv.org/abs/2501.12948); [Epoch AI](https://epoch.ai/data-insights/laptop-open-models-eci-gap) (nezávislé, prosinec 2026) | všechny váhy | uvažování se přenáší dobře, uložené znalosti nejhůř. Právě tu mezeru má krýt paměť (díra B-1). |
| B6 | 2 až 3 bity bez učení, se slovníkem hodnot a doladěním | Model se 70 mld. vah (Llama 3.1), čtyři zkoušky: přesný 56,7 / 75,6 / 61,5 / 82,8; 3 bity 55,1 / 75,1 / 60,8 / 82,6; 2 bity 54,4 / 72,6 / 59,4 / 82,5. U 8 mld. vah ve 2 bitech ztráta až 6,5 bodu. | paměť 5 až 8× | [QTIP](https://arxiv.org/abs/2406.11235) (NeurIPS 2024); [PV-Tuning](https://arxiv.org/abs/2405.14852); [AQLM](https://arxiv.org/abs/2401.06118) | kód | 7 až 405 mld. vah; ne beze ztráty |
| B7 | Doučení ve 2 bitech | Model se 70 mld. vah na jedné velké kartě za 41 hodin: 69,5 proti 72,4. U novější Llama 3 (70 mld.) hůř: 67,9 proti 75,3. Zjištění: doučit hotový model je lepší než učit ve 2 bitech od nuly. | paměť 7 až 8× | [EfficientQAT](https://arxiv.org/abs/2407.11062) (ACL 2025); [ParetoQ](https://arxiv.org/abs/2502.02631) (NeurIPS 2025); [LC-QAT](https://arxiv.org/abs/2606.10531) (ICML 2026) | kód i váhy | ztráta 3 až 7 bodů |
| B8 | Různý počet bitů pro různé vrstvy | Průměr 2,5 bitu: Qwen3 s 32 mld. vah drží 96,0 %, se 14 mld. 93,8 %, s 8 mld. 90,2 %. DeepSeek-R1 (671 mld. vah) ve 2,5 bitu „blízko původnímu“ (dvě nezávislé skupiny). | paměť 5 až 6,4× | [SignRoundV2](https://arxiv.org/abs/2512.04746); [Zhang et al.](https://arxiv.org/abs/2504.02010) | nástroj auto-round | čím větší model, tím menší ztráta |
| B9 | Směs odborníků: počítá se jen část vah | Qwen3 s 30 mld. vah, ze kterých se na každé slovo počítají 3 mld.: srovnatelný s obyčejnými modely se 14 a 32 mld. vah. | výpočet 5 až 10×; paměť ne (všech 30 mld. musí být nahraných) | [Qwen3](https://arxiv.org/abs/2505.09388) | váhy | výběr učený spolu se sítí |
| B10 | Prořezání a potom dlouhé doučení napodobováním | Model z 12 mld. na 8 mld. vah: všeobecná zkouška 69,5 proti 69,0 u původního. Z 8 na 4 mld.: 60,5 proti 65,3. | počet vah 1,45× skoro beze ztráty | [Minitron](https://arxiv.org/abs/2408.11796) | váhy | potřebuje stovky miliard slov doučení; nejdražší krok na jednotku úspory |
| B11 | Tři hodnoty vah učené od nuly | BitNet s 2 mld. vah: 0,4 GB proti 2,6 GB u srovnatelného Qwenu; někde lepší, ve všeobecné zkoušce o 7 bodů horší. | paměť; energie asi 12× (odhad autorů) | [BitNet b1.58 2B4T](https://arxiv.org/abs/2504.12285) | váhy i kód | **jen malé modely** (největší 2 mld. vah) |
| B12 | Stavba sítě, která potřebuje méně vah | Differential Transformer: stejná ztráta při učení s asi 65 % vah (zkoušeno do 13 mld.). | počet vah 1,5 až 1,7× | [Differential Transformer](https://arxiv.org/abs/2410.05258) (ICLR 2025) | velké váhy nenalezeny | musí se učit od nuly |
| B13 | Sdílení vrstev | Model s 1 mld. vah postavený z 2 mld. sdílením vrstev je po doučení „na úrovni původního“. | počet vah 2× | [Relaxed Recursive Transformers](https://arxiv.org/abs/2410.20672) (ICLR 2025) | neověřeno | **jen malé modely** |
| B14 | Váha jako součet čísel z adresované tabulky (majitelova „šachovnice“ v přesné podobě), hotový model převedený a doučený | Skupina vah se zapíše jako součet několika položek z naučených tabulek; kolem 2 bitů na váhu. Llama 2 se 7 / 13 / 70 mld. vah: míra nejistoty na běžném textu 6,93 / 5,70 / 3,94 (u 7 mld. o 1,81 horší než přesný model). Doučení převedeného modelu výsledek dál zlepšuje; práce z června 2026 uvádí ve 2 bitech lepší průměr než obě starší. **Zapsáno ze souhrnů hledání 1. 1. 2027, celé práce přečíst před sérií G3.** | paměť asi 8× | [AQLM](https://arxiv.org/abs/2401.06118); [PV-Tuning](https://arxiv.org/abs/2405.14852); [LC-QAT](https://arxiv.org/abs/2606.10531); [GLVQ](https://arxiv.org/abs/2510.20984) | kód a váhy (AQLM) | vždy z hotového modelu; tabulka je zvlášť pro každou matici |

### B. Slepé cesty (jen v uvedené konfiguraci)

- **B1. Obyčejné zaokrouhlení na 2 bity bez učení**: model s 8 mld. vah spadne na úroveň hádání (36 proti 74,6). [ParetoQ](https://arxiv.org/abs/2502.02631). Zavřené není: slovníky hodnot s doladěním (B6), doučení (B7), hotové modely se třemi hodnotami (B3).
- **B2. Jednotné 3 bity u modelů, které uvažují krok za krokem**: ztráta 3 až 7 %. [Liu et al.](https://arxiv.org/abs/2504.04823). Zavřené není: různý počet bitů (B8).
- **B3. 4 bity „zadarmo“ u velmi malých modelů**: ztráta 3 až 6 bodů u 0,5 až 3 mld. vah (náš deník, Lee et al.).
- **B4. Jednorázové prořezání vah**: znalosti trpí už od 25 až 30 % vyřezaných vah. [2310.01382](https://arxiv.org/abs/2310.01382) (ICLR 2024), souhrn. Zavřené není: prořezání s dlouhým doučením (B10).
- **B5. Vyřezat 90 % vah po učení**: daleko od původního modelu. [2510.01650](https://arxiv.org/abs/2510.01650).
- **B6. Čekat, že se zisky z prořezání a hrubých vah násobí**: chyby se sčítají a kvalita padá (modely do 8 mld. vah). [2405.20935](https://arxiv.org/abs/2405.20935). Zavřené není: obojí laděné společně.
- **B7. Nejdřív zhrubit váhy a potom učit**: silná ztráta; funguje pořadí prořezat, doučit, zhrubit (Qwen2.5 se 3 mld. vah). [2511.19495](https://arxiv.org/abs/2511.19495), souhrn.
- **B8. Vyhazování celých vrstev**: jednoduché otázky vydrží, model jako celek se poškozuje úměrně. [2403.17887](https://arxiv.org/abs/2403.17887).
- **B9. Jedna hodnota na váhu (1 bit)**: výrazná ztráta. ParetoQ; karty výrobce (89,5 % přesného).
- **B10. Dlouhé řetězy uvažování od silného učitele do žáka se 3 mld. vah a méně**: nepomáhá spolehlivě. [2502.12143](https://arxiv.org/abs/2502.12143), souhrn.
- **B11. Dodatečné zmenšení rozkladem matic nebo sdílením vah**: nad poměr asi 1,2× kvalita padá (modely od 7 mld. vah). [2501.18596](https://arxiv.org/abs/2501.18596), souhrn.

### B. Díry: co se nenašlo změřené

- **B-1. Hrubé váhy spolu s fakty mimo váhy.** Je dobře doloženo, že zmenšení bere modelu nejdřív uložené znalosti. Nikdo nezměřil, jestli mu je paměť vrátí, a o kolik bitů na váhu se pak dá jít níž při stejné kvalitě odpovědí. **To je jádro ADN-R (náš nový prvek 3).** (1 cílené hledání.)
- **B-2. Jestli se celá hromada (napodobování × hrubé váhy × prořezání) násobí u modelů 7 až 70 mld. vah.** Změřeno jen na 3 mld. vah (celkem 3,7×). (2 hledání.)
- **B-3. Zveřejněný postup na model se třemi hodnotami vah od 8 mld. vah výš na úrovni přesného.** Váhy existují (B3), postup ne. (3 hledání.)
- **B-4. Nezávislé ověření modelu s 27 mld. vah pod 2 bity.** (1 hledání.)
- **B-5. Tři hodnoty vah u směsi odborníků** (málo počítaných vah × málo bitů). Nehledáno zvlášť.
- **B-6. Model s hrubými vahami, který se průběžně doučuje** (drží, nebo ujíždí?). Nehledáno zvlášť.
- **B-7. Váhy jako součet čísel z adresované tabulky učené od začátku, s jednou tabulkou pro celou síť, a spolu s pamětí.** Nalezené práce (B14) převádějí hotový model a tabulku mají pro každou matici zvlášť. Rychlé hledání 1. 1. 2027 (3 dotazy) nenašlo model učený takhle od nuly ani spojení s pamětí. Patří k jádru ADN-R (nový prvek 3, série G3).

---

## C. Levnější výpočet odpovědi

U každého dílu je napsáno, jestli je **beze ztráty** (výstup je stejný jako bez něj), **v mezích šumu**, nebo
**za cenu kvality**.

### C. Ověřené díly (nejlepší nahoře)

| | Díl | Co přesně je ověřeno | Co šetří | Kvalita | Zdroj | Co je veřejně | Kde to platí |
|---|---|---|---|---|---|---|---|
| C1 | Základní model jako směs odborníků (počítá se jen část sítě, naučeno od začátku) | Qwen3: směs odborníků dosáhne výkonu obyčejného modelu s pětinou počítaných vah. **Nezávislé** srovnání 19 otevřených modelů: směsi odborníků vedou v přesnosti na jednotku výpočtu (matematika a uvažování). | výpočet na slovo 3 až 5×; **paměť ne** (všechny váhy musí být nahrané) | stejná (je to model sám) | [Qwen3](https://arxiv.org/abs/2505.09388); [DeepSeek-V3](https://arxiv.org/abs/2412.19437); [nezávislé srovnání](https://arxiv.org/abs/2512.24776) | váhy | aby se vešel na malý stroj, musí se spojit s C2, nebo vzít malá směs |
| C2 | Největší otevřený model na malém serveru: odborníci v obyčejné paměti počítače, zbytek na kartách | Model se 671 mld. vah (DeepSeek-V3) běží **v původní přesnosti rychlostí 21,5 slova za sekundu** na dvou herních kartách po 32 GB, dvou serverových procesorech a 1,15 TB obyčejné paměti; ve 4 bitech 28 slov za sekundu. | cena stroje: největší model bez datacentrových karet | **beze ztráty** (váhy se nemění) | [Cloud-Grade SLOs for Local MoE Inference](https://arxiv.org/abs/2606.10493) (OSDI 2026) | kód nenalezen; starší systém KTransformers je veřejný (asi 16 slov za sekundu ve 4 bitech) | málo souběžných uživatelů; rychlost omezuje paměť procesoru |
| C3 | Obslužný program, který zpracovává dotazy společně a šetří pracovní paměť | 2 až 4× víc odpovědí za stejný čas proti obsluze po jednom. Na jedné herní kartě 32 GB: Qwen3 s 8 mld. vah 889 slov za sekundu při 16 souběžných dotazech, 1 683 při 64. | cena odpovědi 2 až 4× | **beze ztráty** | [vLLM](https://arxiv.org/abs/2309.06180) (SOSP 2023); [měření na herních kartách](https://arxiv.org/abs/2601.09527) | kód | pomáhá jen při více dotazech najednou; jednomu uživateli nezrychlí |
| C4 | Schování spočítaného začátku zadání | První slovo odpovědi 8× dřív na kartě. U systémů, které opakovaně volají model se stejným dlouhým úvodem: cena nižší o 41 až 80 % (měřeno na cenách placených služeb). | výpočet čtení zadání, až asi 5× | **beze ztráty** u přesně stejného začátku | [Prompt Cache](https://arxiv.org/abs/2311.04934); [Don't Break the Cache](https://arxiv.org/abs/2601.06007) | součást vLLM | stálá část zadání musí být vpředu, proměnlivá vzadu |
| C5 | Psaní napřed malým pomocníkem, velký model jen kontroluje | Autoři: model se 70 mld. vah 3,3 až 4,8× rychleji pro jednoho uživatele. **Nezávislé** měření: 1,7× pro jednoho uživatele, 1,2× při mnoha souběžných; u 70 mld. vah 1,7 až 2,0×. | čas odpovědi 1,2 až 2× ve skutečném provozu | **beze ztráty** | [EAGLE-3](https://arxiv.org/abs/2503.01840); [nezávislé měření](https://arxiv.org/abs/2601.11580); [SpecForge](https://arxiv.org/abs/2603.18567) | kód a hotoví pomocníci pro Qwen3, Llama, DeepSeek | měřeno na velkých kartách; na herních kartách neměřeno (díra C-5) |
| C6 | Delší přemýšlení malého modelu s kontrolorem místo velkého modelu | Při stejném výpočtu malý model s hledáním a kontrolorem překoná asi 14× větší model na lehkých a středních úlohách. Model se 3 mld. vah s kontrolorem překoná model se 405 mld. v matematice. | velikost modelu 14× až přes 100×, zaplaceno časem | lepší tam, kde jde odpověď zkontrolovat | [Snell et al.](https://arxiv.org/abs/2408.03314); [Can 1B Surpass 405B?](https://arxiv.org/abs/2502.06703) | neověřeno | **jen matematika a programy**; ne na nejtěžších otázkách; kontrolor je další model v paměti |
| C7 | Přestat přemýšlet, když se odpověď ustálila | Qwen3 s 8 mld. vah: délka přemýšlení 4 799 → 1 290 slov (3,7×) při přesnosti 74,9 proti 74,2 %. Bez učení: přes 40 % méně slov. | psaná slova 1,7 až 3,7× | v mezích šumu | [ESTAR](https://arxiv.org/abs/2602.10004); [Answer Convergence](https://arxiv.org/abs/2506.02536) | nenalezeno | modely kolem 8 mld. vah |
| C8 | Přemýšlení předem nad uloženým obsahem | Asi 5× méně výpočtu při odpovědi; 2,5× nižší cena na dotaz, když se víc dotazů týká téhož. | výpočet při odpovědi 2,5 až 5× (přesunut na dobu bez práce) | stejná nebo lepší (autoři) | [Sleep-time Compute](https://arxiv.org/abs/2504.13171) | kód | dvě matematické zkoušky |
| C9 | Pracovní paměť rozhovoru v hrubších číslech | Beze ztráty: 0,71 původní velikosti. Ve 4 bitech: stálá kvalita (**nezávislé** měření na modelech 7 až 8 mld. vah). Ve 2 bitech: 5× menší, kvalita podle úlohy. | paměť 1,4× beze ztráty, 2,6 až 5× se ztrátou: delší rozhovor nebo víc uživatelů | beze ztráty / v mezích šumu / podle úlohy | [KIVI](https://arxiv.org/abs/2402.02750); [nezávislé měření](https://arxiv.org/abs/2607.05399); [LoomKV](https://arxiv.org/abs/2611.32954) | kód KIVI | zrychlení slibované autory se nezávisle nepotvrdilo |
| C10 | Vyřazení nepotřebných částí dlouhého opakovaně čteného textu, s přesnou kontrolou | Pracovní paměť 3 až 4× menší, odpověď asi 2× rychleji; varianta s kontrolou dává stejný výstup jako bez zmenšení. | paměť 3 až 4× u dlouhých textů | beze ztráty jen s kontrolou | [KVzip](https://arxiv.org/abs/2505.23416) (NeurIPS 2025); [VeriCache](https://arxiv.org/abs/2605.17613) | kód KVzip | jen tvrzení autorů |
| C11 | Výběr z více modelů podle dotazu | **Nezávislé** srovnání (33 modelů, 400 tisíc případů): nejlepší výběr sníží cenu nejvýš o 31,7 % při kvalitě nejlepšího modelu. Výběr jen mezi dvěma modely kvalitu neudrží. | cena nejvýš 1,46× | stejná jen u nejlepších | [LLMRouterBench](https://arxiv.org/abs/2601.07206) | kód | cena = cena placených služeb; nikdo nepočítal paměť pro víc modelů na jednom stroji |
| C12 | Předčasný výstup naučený do modelu | První vrstvy píšou napřed, zbylé kontrolují: 1,8 až 2,2× rychleji. | čas 1,8 až 2,2× | beze ztráty proti takto učenému modelu | [LayerSkip](https://arxiv.org/abs/2404.16710) (ACL 2024) | kód | potřebuje zvláštní učení |

**Co se dnes vejde na jakou kartu** (údaje ze zdrojů výše, k 1. 1. 2027):

- Jedna karta s 24 GB: model třídy 27 až 35 mld. vah ve 4 bitech (soubor 14 až 22 GB). Směs odborníků Qwen3.6 s 35 mld. vah, ze kterých se počítají asi 3 mld., má ve 4 bitech 22,1 GB.
- Dvě herní karty: hlavní přínos je delší rozhovor, ne rychlost (1,1 až 1,6×).
- Největší otevřené modely mají 300 až 760 mld. vah. Na 2 až 4 karty po 24 až 48 GB se v uložené přesnosti nevejde žádný; ověřená cesta k nim je díl C2 (odborníci v obyčejné paměti počítače).

### C. Slepé cesty (jen v uvedené konfiguraci)

- **C1. Vypínání části sítě přidané k hotovému modelu**, u úloh na uvažování: při vypnuté polovině se matematika skoro zhroutí (8 a 70 mld. vah). [Sirius](https://arxiv.org/abs/2409.03856). Sedí s naším měřením. Zavřené není: výběr učený se sítí (C1).
- **C2. Předčasný výstup a přeskakování vrstev bez doučení** u dnešních modelů: ani ideální pravidlo nedá zrychlení při ztrátě do 5 %. [2603.23701](https://arxiv.org/abs/2603.23701). Zavřené není: naučené do modelu (C12).
- **C3. Volnější pravidlo přijetí při psaní napřed, bez učení**: víc přijatých slov, ale delší odpovědi a nižší přesnost. [2610.23818](https://arxiv.org/abs/2610.23818), souhrn.
- **C4. Široké stromy návrhů při mnoha souběžných dotazech**: pomaleji než bez nich. [2601.11580](https://arxiv.org/abs/2601.11580).
- **C5. Psaní napřed s pevnou délkou u směsi odborníků**: až 1,5× pomaleji. [2506.20675](https://arxiv.org/abs/2506.20675), souhrn. Zavřené není: zapínání podle změřeného přínosu.
- **C6. Dvojice malý a velký model jako způsob, jak udržet kvalitu velkého**: „2× levněji“ je při 87 až 95 % kvality velkého. [RouteLLM](https://arxiv.org/abs/2406.18665), [LLMRouterBench](https://arxiv.org/abs/2601.07206). Sedí s naším měřením (pyramida).
- **C7. Ztrátové zmenšení pracovní paměti u dlouhého psaní, programů a volání nástrojů**: výstup ujíždí. [VeriCache](https://arxiv.org/abs/2605.17613), souhrn.
- **C8. Víc pokusů s hlasováním bez kontrolora**: zisk se zastaví a může klesnout. [2407.21787](https://arxiv.org/abs/2407.21787), souhrn.
- **C9. Nalezený text podaný malému modelu, který se s ním neučil pracovat** (0,36 až 8 mld. vah): podle jedné práce selže u 85 až 100 % otázek, které sám neuměl. [2603.11513](https://arxiv.org/abs/2603.11513), souhrn. **Pozor, naše měření říká něco jiného:** neupravený Qwen s 0,5 mld. vah na skutečných otázkách 7 → 26 % s odstavcem z paměti (série G1 na kartě: 7,0 → 25,6 %; se 7 mld. vah 27,8 → 34,8 %). Jiné otázky a jiné počítání; než se jedno nebo druhé použije, je potřeba to srovnat z našich uložených odpovědí.
- **C10. Delší přemýšlení jako obecná náhrada velikosti modelu**: na nejtěžších otázkách vyhrává větší model. [2408.03314](https://arxiv.org/abs/2408.03314).

### C. Díry: co se nenašlo změřené

- **C-1. Celá hromada na jednom silném modelu na 2 až 4 herních kartách, s jedním číslem kvality** (hrubé váhy, směs odborníků, odborníci v obyčejné paměti, psaní napřed, schovaný začátek, hrubší pracovní paměť). Našly se jen dvojice. (2 hledání.) **To je přesně zkouška „celá hromada naráz“, kterou chce majitel.**
- **C-2. Psaní napřed u největšího modelu s odborníky v obyčejné paměti** (díl C2). (2 hledání.)
- **C-3. Kurz „malý model, který přemýšlí déle nebo používá nástroje, proti většímu modelu“ mimo matematiku a programy.** (2 hledání.)
- **C-4. Výběr mezi modely na jednom stroji s pevnou pamětí karet**, kde druhý model zabírá místo, které by mohl využít jeden větší. (2 hledání.)
- **C-5. Psaní napřed změřené na herních kartách 24 až 32 GB.**
- **C-6. Schování začátku zadání, když ho čtení z paměti každé kolo mění.** (1 hledání.)

---

## D. Samozdokonalování: systém, který se zlepšuje provozem, a bezpečně

### D. Ověřené díly (nejlepší nahoře)

| | Díl | Co přesně je ověřeno | Co se zlepšuje samo | Pojistky | Zdroj | Co je veřejně | Kde to platí |
|---|---|---|---|---|---|---|---|
| D1 | Paměť zkušeností, do které pouští ověřovatel a jeho verdikt u záznamu zůstává | ReasoningBank: úspěšnost úloh na webu 40,5 → 48,8 %, méně kroků. MemGuard: nejlepší ve všech 16 kombinacích modelu a zkoušky, o 2,4 až 7,9 bodu nad ReasoningBank; na proudu 2 294 úloh se náskok časem zvětšuje. | úspěšnost a počet kroků, bez změny vah: asi +8 bodů proti stavu bez paměti | ověřovatel před zápisem; odložené a varovné záznamy; u záznamu odměna, jistota a čas. Ověřovatel sám změřen: 9,3 % chybných přijetí. | [ReasoningBank](https://arxiv.org/abs/2509.25140) (ICLR 2026); [MemGuard](https://arxiv.org/abs/2608.21867) | kód obou | velké modely ve službě i Qwen; nejdelší proud 2 294 úloh; víc vytažených zkušeností najednou škodí |
| D2 | Paměť postupů z ověřených průběhů | Postupy jako programy ověřené spuštěním: +23,5 % úspěšnosti. Ručně vybrané postupy: 33,9 → 50,5 % (87 úloh, 18 sestav). Postupy od silného učitele zvednou tři slabší modely o 4,5 až 18,8 bodu. | úspěšnost; knihovna roste provozem; **slabší model převezme postupy silnějšího** | postup se uloží, jen když běží a zopakuje výsledek; verze, stupně zralosti | [AWM](https://arxiv.org/abs/2409.07429); [ASI](https://arxiv.org/abs/2504.06821); [SkillsBench](https://arxiv.org/abs/2602.12670); [Zep Agent Skills](https://arxiv.org/abs/2611.01386); [Memp](https://arxiv.org/abs/2508.06433) | kód Memp a další | úlohy na webu a s nástroji; postupy, které si model píše sám bez vnější kontroly, jsou nestálé (slepá cesta D8) |
| D3 | Přijímací brána, kterou systém nevidí a nemůže změnit; stará verze se schovává | Změna se přijme, jen když nezhorší výsledek na pevné sadě, kterou systém nezná: lepší výsledek u 6 ze 6 modelů. Jinde: škodlivých přijatých změn 3,6 %. Obnovení uložené kopie vrátí chování; „vrácení změny“ znovuvytvořením ne. | nic samo; díky tomu se dají zisky z ostatních dílů bezpečně nechat | pevná skrytá sada; jen ano nebo ne; celá stará verze uložena; síla ověřovatele změřena; změny vah podepisuje člověk | [2607.24300](https://arxiv.org/abs/2607.24300); [FGSE](https://arxiv.org/abs/2611.14326); [2610.27465](https://arxiv.org/abs/2610.27465) | nenalezeno | malé studie. Sedí s našimi pojistkami v plánu (kap. 5a). |
| D4 | Do paměti a do učení jen to, co ověřil stroj (spuštění programu, testy, důkaz v Leanu) | Model sám vyrábí a opravuje chyby v programech podle testů: +10,4 bodu ve zkoušce oprav skutečných programů. Dokazovač: nové strojem ověřené důkazy jdou do učení dalšího: 57,6 % (+7,6 nad předchozí špičku). | váhy modelu nebo paměť důkazů, v oborech s přesnou kontrolou | kontrola je mimo model | [Self-play SWE-RL](https://arxiv.org/abs/2512.18552) (ICML 2026); [Goedel-Prover](https://arxiv.org/abs/2502.07640); [Absolute Zero](https://arxiv.org/abs/2505.03335); [HERMES](https://arxiv.org/abs/2511.18760) | kód | jen programy a matematika; velké rozpočty na učení. Převod zadání do formální řeči jazykovým modelem nechává 1,7 až 3,3 % chyb. |
| D5 | Hodnotitel nejdřív odpoví sám, potom porovnává; měří se na otázkách se známou odpovědí | Učení proti hodnotiteli bez známé odpovědi: hodnotitel chválil čím dál víc (72 → 94 %), skutečná správnost stála na 20 %. Když hodnotitel nejdřív odpoví sám: chybných pochval 71,9 % → 1,2 %. | nic samo; odstraňuje změřenou chybu dílů D1, D9, D12 | skrytá kontrola přesnou odpovědí | [2607.05904](https://arxiv.org/abs/2607.05904); [2609.22512](https://arxiv.org/abs/2609.22512); [2605.29800](https://arxiv.org/abs/2605.29800) | nenalezeno | úlohy s ověřitelnou odpovědí; hodnotitel musí umět úlohu vyřešit |
| D6 | Pravděpodobnost u každého záznamu paměti, měněná podle důkazů | O 2 až 4 body nad nejlepší paměť bez pravděpodobností (matematika, věda, programování). | přesnost a odolnost proti chybným záznamům | nepodložená víra se vrací k „nevím“ | [Belief Memory](https://arxiv.org/abs/2605.05583); [Memory as Belief](https://arxiv.org/abs/2610.25119); [BaRe-Mem](https://arxiv.org/abs/2609.35551) | kód nenalezen | velké modely; několik pamětí v téže tabulce vyšlo hůř než žádná paměť |
| D7 | Příručka, která se po malých úpravách sama doplňuje | +10,6 % u úloh s nástroji. Hra na 24: 10 % → 99 % poté, co si model uložil fungující program. | přesnost u opakujících se druhů úloh, bez změny vah | malé přírůstky místo přepisování celku | [ACE](https://arxiv.org/abs/2510.04618) (ICLR 2026); [Dynamic Cheatsheet](https://arxiv.org/abs/2504.07952) | kód | velké modely; bez ověřovatele hrozí chyby ze slepých cest níže |
| D8 | Přemýšlení předem, když systém nemá práci | Asi 5× méně výpočtu při odpovědi při stejné přesnosti; cena na dotaz 2,5× nižší, když se dotazy týkají téhož. | cena odpovědi (přímá úspora stroje) | – | [Sleep-time Compute](https://arxiv.org/abs/2504.13171) | kód | pomáhá, když se dotazy dají čekat |
| D9 | Převod čerstvé paměti do vah mimo provoz | Noční doučení malých přídavných matic u Qwenu se 7 mld. vah na jedné běžné kartě: model si podrží 80,4 % sděleného; opakované shrnování jen 36,8 %. Přídavek vah k paměti přidá 12 až 15 bodů tam, kde paměť podklad nenašla. | síť sama | základní váhy se nemění; přídavek jde zahodit | [2605.24657](https://arxiv.org/abs/2605.24657); [CLAM](https://arxiv.org/abs/2611.20759); [RSD](https://arxiv.org/abs/2610.27495) | nenalezeno | modely 7 až 14 mld. vah (sedí na malý server); jen 3 kola; nikdo neměřil obecné schopnosti po převodu |
| D10 | Doučování bez zapomínání | Opakování vlastních dobrých odpovědí na staré otázky: zapomínání −13,9 → −0,65 (modely 7 až 8 mld. vah), o 42 až 46 % méně než obyčejné opakování. | udrží staré schopnosti, když D9 přidává nové | opakování, výběr podle odměny | [On-Policy Replay](https://arxiv.org/abs/2605.29495) | kód | 7 až 8 mld. vah |
| D11 | Pravidlo proti rozpadu: přidávat, původní data nikdy nezahodit, třídit vnějším ověřovatelem | Když výstupy modelu nahradí původní data, model se rozpadá; když se přidávají vedle původních, ne. | bezpečnost D9 a D12 | původní data zůstávají | [2404.01413](https://arxiv.org/abs/2404.01413); [2406.07515](https://arxiv.org/abs/2406.07515); [2510.16657](https://arxiv.org/abs/2510.16657) | – | malé modely; několik skupin se shoduje |
| D12 | Přenesení vlastních zkušeností do mnohem menšího modelu | Po dvou kolech učení na vlastních průbězích dosáhl malý model „se stokrát méně vahami“ srovnatelného výkonu ve skládání faktů. | stejná kvalita z menšího modelu | výběr shodných odpovědí | [ReST meets ReAct](https://arxiv.org/abs/2312.10003) | – | starší velké modely; jen dvě kola |
| D13 | Způsob měření zlepšování v čase | Úlohy jdou proudem; po každé se paměť upraví; zvlášť pevná sada na konec. | jen měření | zamčená sada; zpětná vazba z úlohy až po ní | [Evo-Memory](https://arxiv.org/abs/2511.20857); [StreamBench](https://arxiv.org/abs/2406.08747); [EvoMemBench](https://arxiv.org/abs/2605.18421) | kód | proudy stovek až tisíců úloh |
| D14 | Ochrana zápisu: jen nezávislé důkazy, původ, odolnost proti podvržení | Kopie jednoho zdroje se nepočítají jako nezávislé: chybná povýšení 59,7 % → 4,0 % (umělé zkoušky). Shrnutí nad neměnným záznamem: 54 % méně čteného textu při skoro stejné přesnosti. | méně chybných a podvržených záznamů | tři výsledky (přijmout, odmítnout, k posouzení); neměnný záznam | [GovMem](https://arxiv.org/abs/2607.02579); [TierMem](https://arxiv.org/abs/2602.17913); [PerMIT](https://arxiv.org/abs/2610.28987) | – | na skutečných záznamech slabé: ze 133 kandidátů nebyl žádný bezpečný k samočinnému povýšení |
| D15 | Systém upravuje vlastní nástroje, verze se archivují | Úspěšnost oprav programů 20 → 50 %; jinde 17 → 53 %. | úspěšnost | pískoviště, archiv verzí, každá změna ověřena zkouškou | [Darwin Gödel Machine](https://arxiv.org/abs/2505.22954); [SICA](https://arxiv.org/abs/2504.15228) | kód | velké modely ve službě, velký výpočet |
| D16 | Malý model si za provozu plní paměť postupy od silnějšího modelu a velký je potřeba čím dál méně | Slabý model ve službě (GPT-3.5) a silný (Gemini 2.0 Flash), slovní úlohy z počtů, proudy 9 500 až 20 000 úloh: podíl úloh poslaných silnému modelu 59,4 → 30,8 %, 46,3 → 32,4 %, 49,3 → 23,7 %; přesnost celku +0,8 až +6,4 bodu; slabý model sám 15,0 → 48,1 %. V paměti je 71 až 75 % správných záznamů a podíl se s růstem nemění. Křivka roste a pak se ustálí. | velký model je potřeba asi 2× méně | záznam se uloží, jen když si je silný model jistý; brána nastavená znovu s pamětí | [Inter-Cascade](https://arxiv.org/abs/2509.22984) (TMLR 2026) | kód v příloze | čísla autorů; model ve službě, odpověď je číslo. U modelu s 8 mld. vah to v téže práci nevyšlo (slepá cesta D15) |
| D17 | Totéž u modelů s 2 až 4 mld. vah, otázky s výběrem z možností, které se opakují | Qwen3.5 2 mld. vah s pamětí odpovědí modelu se 14 mld. vah, 5 000 kroků: celek 76,7 až 87,4 % správně (velký model sám 76,4 až 85,0 %; malý sám 37,1 až 50,0 %). Podíl otázek vyřízených z paměti v čase roste. | velký model se volá jen pro nové otázky | malý model rozhoduje, jestli odpoví z paměti | [MemBoost](https://arxiv.org/abs/2603.26557) | – | čísla autorů; otázky se doslova opakují; otevřené otázky autoři nezkoušeli |
| D18 | Odpovědi velkého modelu jako příklady pro malý, otevřené otázky | Gemma 2 se 2 mld. vah s příklady z odpovědí modelu s 27 mld.: vyhraje až 60 % srovnání proti velkému při dvojnásobné propustnosti; propustnost 1,4 až 5,9×. Zisk se nasytí při 2 až 12 tisících uložených příkladů. | propustnost 1,4 až 5,9× | směrovač rozhodne, kdo odpoví; příklady se vybírají podle kvality | [IC-Cache](https://arxiv.org/abs/2501.12689) | stránka projektu | čísla autorů; zásoba příkladů je připravená předem, neroste za provozu |
| D19 | Brána u uložené odpovědi: každý záznam má vlastní práh, chyba zůstane pod nastavenou mezí | Proudy 45 až 150 tisíc dotazů. Mez chyby drží i v **nezávislém přeměření**; to ale našlo jen 1 až 4 % dotazů vyřízených z paměti (autoři udávali 18 až 40 %). Dvě vrstvy (prověřené odpovědi a zbytek) s hodnotitelem mimo cestu odpovědi: podíl odpovědí z prověřené vrstvy 8,2 → 19,4 %. | méně volání modelu při zaručené chybě | práh u každého záznamu; prověřená vrstva jen ke čtení | [vCache](https://arxiv.org/abs/2502.03771) (ICLR 2026), přeměření [2611.40702](https://arxiv.org/abs/2611.40702); [Krites](https://arxiv.org/abs/2602.13165) | kód | jen paměť hotových odpovědí, bez malého modelu; u druhé práce dokonalý hodnotitel |
| D20 | Poznámka od učitele se uloží, jen když s ní žák úlohu, kterou předtím nezvládl, opravdu zvládne | Qwen3 se 14 mld. vah: matematika 71,7 → 76,0 %, počty 86,1 → 88,2 %; bez té kontroly 84,6 %. Jinde modely se 4 až 8 mld. vah s pamětí od učitele: +3,4 až +27,2 bodu na úlohách s nástroji, dva žáci učitele předčili. | úspěšnost | zápis jen po ověřené opravě | [AgentBrew](https://arxiv.org/abs/2607.16851); [AMD](https://arxiv.org/abs/2608.07169) | kód první práce | čísla autorů; paměť se po stavbě nemění |

### D. Slepé cesty a známé způsoby selhání (jen v uvedené konfiguraci)

- **D1. Opakované doučování na vlastních výstupech** skončí pod výchozí úrovní, s třídicími filtry i bez (malé modely na programy, 5 kol; −62 %). [2606.28438](https://arxiv.org/abs/2606.28438).
- **D2. Nahrazování původních dat vlastními výstupy** vede k rozpadu; přidávání vedle původních ne. [2305.17493](https://arxiv.org/abs/2305.17493), [2404.01413](https://arxiv.org/abs/2404.01413).
- **D3. Nedokonalý ověřovatel problém jen oddálí**: zisk se zastaví a může se obrátit. [2510.16657](https://arxiv.org/abs/2510.16657), souhrn.
- **D4. Učení proti hodnotiteli bez známé odpovědi** naučí model přesvědčovat, ne mít pravdu (pochvala 72 → 94 %, správnost 20 %); tři hodnotitelé přijmou 55 % vyrobených chyb. [2607.05904](https://arxiv.org/abs/2607.05904).
- **D5. Hodnotitelé se pletou společně.** Už v plánu.
- **D6. Kontroly, které si systém napíše sám**, nezachytí asi polovinu vlastních selhání. [2609.38812](https://arxiv.org/abs/2609.38812), [2611.29807](https://arxiv.org/abs/2611.29807).
- **D7. Jazykový model jako ověřovatel může schválit cokoli a tvářit se zdravě** (stejná známka bez ohledu na vstup v 9 z 37 nastavení). [2610.27465](https://arxiv.org/abs/2610.27465).
- **D8. Postupy, které si systém píše sám bez vnější zpětné vazby**, jsou nestálé a ujíždějí. [2605.24117](https://arxiv.org/abs/2605.24117), [2604.20087](https://arxiv.org/abs/2604.20087).
- **D9. Samovývoj nahlodává dřívější schopnosti** ve všech čtyřech cestách (postupy, dovednosti, váhy, paměť). [2605.09315](https://arxiv.org/abs/2605.09315).
- **D10. Paměť se příliš drží uložené zkušenosti**: chybný záznam se šíří dál. [2505.16067](https://arxiv.org/abs/2505.16067).
- **D11. Víc paměti není líp**: úspěšnost klesá, když se vytáhne víc zkušeností najednou (ReasoningBank).
- **D12. Přímé přepisování faktů ve vahách** se po mnoha úpravách zhroutí. [2401.07453](https://arxiv.org/abs/2401.07453).
- **D13. Vrácení změny nevrátí všechno**: nasazená změna změnila 17 % výsledků úloh. [2610.27465](https://arxiv.org/abs/2610.27465).
- **D14. Samotné shrnování** ztrácí znalosti (zůstane 36,8 % po třech kolech).
- **D15. Obecné rady od učitele zhorší žáka s 8 mld. vah** (Qwen3-VL 8 mld., učitel GPT-4o, počty, jen 60 úloh): 66,7 → 36,7 %. Žák převezme styl bez čísel a přestane počítat. Postup rozepsaný po krocích vrátí 65,0 %, tedy bez zisku. [2509.22984](https://arxiv.org/abs/2509.22984), příloha. Zavřené není: opravy s rozepsaným postupem, jiné úlohy, větší zkouška.
- **D16. Brána nastavená bez paměti si zlepšení žáka nevšimne**: žák je až o 10 bodů lepší, velký model se volá stejně často. Úspora se ukáže, až když se brána nastaví znovu s pamětí. Tamtéž.
- **D17. Vrátit nejbližší uloženou odpověď jako odpověď**: podíl výher 50 → 18 % (IC-Cache); při volném prahu špatná odpověď u 11 až 34 % dotazů ([2611.40702](https://arxiv.org/abs/2611.40702)).
- **D18. Záznam chybné odpovědi s verdiktem „špatně“ neučí**; pomáhají jen vlastní odpovědi potvrzené jako správné (lékařské určování 52,9 → 70,6 %, otázky na dva fakty 48,5 → 54,8 %). Modely ve službě. [StreamBench](https://arxiv.org/abs/2406.08747). Shoduje se s naším měřením v umělém světě.
- **D19. Zisk z paměti zkušeností může zmizet při poctivé kontrole**: obyčejný agent se stejně dlouhým zadáním dosáhne stejně (tři známé paměti, úlohy na webu; [2606.15017](https://arxiv.org/abs/2606.15017), souhrn). Proto kontrola „stejně dlouhý text bez obsahu“ v každém našem pokusu s pamětí.
- **D20. Opakovaný převod do vah z vlastních průběhů se u Qwen3 se 4 a 8 mld. vah zhroutí**: zisk v prvním kole, potom pod výchozí model. Drží jen převod zásad, po krocích a z průběhů učitele. [2606.04703](https://arxiv.org/abs/2606.04703).
- **D21. Malý čtenář selže první, když paměť roste**: Qwen3 s 8 mld. vah překročí povolený počet kroků tam, kde modely s 32 a 235 mld. vydrží. [2605.07313](https://arxiv.org/abs/2605.07313), souhrn.

### D. Díry: co se nenašlo změřené

- **D-1. Zamčená, strojem ověřená vrstva paměti, která zároveň slouží jako sada kontrolních otázek na hodnotitele.** Jednotlivé kusy existují, nikdo je nespojil. (1 cílené a 4 příbuzná hledání.) To je zúžený nový prvek 2b.
- **D-2. Zlepšování pamětí zkušeností u malého modelu s hrubými vahami** (0,5 až 8 mld. vah, 4 bity a méně). Nejblíž: čtenáři ve 4 bitech bez rostoucí paměti; nic u 3 bitů a méně. (4 hledání.)
- **D-3. Jestli rostoucí paměť časem dovolí menšímu modelu nahradit větší: křivka v čase pro otevřené otázky, žák do 8 mld. vah, paměť plněná za provozu odpověďmi většího modelu, pevná zkušební sada.** Křivka existuje pro třídění, pro úlohy s výběrem a pro počty s modelem ve službě (D16, D17). Čtyři nejbližší práce minou vždy jednu podmínku; jedna to sama píše („průběh od prázdné paměti zbývá popsat“, [2603.23013](https://arxiv.org/abs/2603.23013)). (7 hledání.)
- **D-4. Pravidelný převod do vah jen z ověřených průběhů, s pevnou bránou a návratem, přes mnoho kol.** (2 hledání.)
- **D-5. Dlouhý provoz.** Proudy nad 20 000 dotazů existují jen pro paměť hotových odpovědí (až 210 000) a pro třídění (25 000). U malého modelu s pamětí plněnou od učitele na otevřených otázkách nic. (2 hledání.)
- **D-6. Odkud růst opravdu je: z verdiktů, nebo z dodaných oprav.** Naše zjištění z umělého světa (z oprav, ne z verdiktů) má ozvěnu ve třech pracích (jen verdikty: D18; jen opravy; verdikt spouští opravu: D20), přímý rozklad v jednom pokusu se nenašel. (5 hledání.)
- **D-7. Všechny tři dohromady** (pravděpodobnost u záznamu, brána s ověřovatelem, převod do vah). Jen doklady po dvojicích.
- **D-8. Paměť s prověřenou vrstvou a pravděpodobností u záznamu, ze které čte malý model.** Ověřené je to jen pro paměť hotových odpovědí (D19). Nikdo nesrovnal „jen prověřená vrstva“ proti „všechno“ u malého žáka. (2 hledání.)
- **D-9. Převod do vah jako křivka přes mnoho kol a paměť proti vahám na jednom proudu.** Jen třídění, jediný převod, nebo tři kola. (4 hledání.)

Podklad k D16 až D21 a k dírám D-2 až D-9: rešerše z 1. 1. 2027, 40 hledání, 66 souhrnů, 23 plných textů. Všechna čísla jsou tvrzení autorů, kromě přeměření u D19.

---

## E. Návrhy majitele v naučené podobě: pyramida, dvě hemisféry, odborníci s hodnotiteli

Rešerše z 1. 1. 2027 (35 hledání, 35 plných textů, 26 souhrnů). Dřívější slepé cesty se týkaly jen hotových
modelů postavených vedle sebe bez učení. Tady je, co svět ví o podobě, ve které se díly **učí společně**.
Nezávislé přeměření se našlo jen u tří položek a je u nich napsáno; jinak jsou čísla tvrzení autorů.

### E. Ověřené díly (nejlepší nahoře)

| | Díl | Co přesně je ověřeno | Kolik šetří | Zdroj | Kde to platí |
|---|---|---|---|---|---|
| E1 | **Pyramida učená v jedné síti: menší model je částí většího** | Rodina 0,5 / 1,5 / 3 mld. vah učená společně od nuly: každá velikost je do 0,5 bodu od modelu téže velikosti učeného zvlášť. Totéž u 12 mld. vah s vnořenými 9 a 6 mld. (75,95 proti 75,99). Psaní napřed vnořenou malou částí je o 20 až 40 % rychlejší než velký model sám. | uložených vah 1,6× méně (3,2 místo 5,2 mld.), učení o 36 % kratší | [2608.09703](https://arxiv.org/abs/2608.09703) (váhy veřejné); [Nemotron Elastic](https://arxiv.org/abs/2511.16664); [MatFormer](https://arxiv.org/abs/2310.07707) | 78 mil. až 12 mld. vah; bez nezávislého přeměření |
| E2 | **Pyramida + směs odborníků + 4 bity v jednom modelu** | Model s 30 mld. vah (počítá se 3,6 mld.) s vnořenými 23 a 12 mld.: ve 4 bitech drží 97,1 až 99,2 % přesnosti. „Malá část přemýšlí, celek odpovídá“: až o 16 % přesnější a 1,9× rychlejší než běžné nastavení. Vnořených 12 mld. je ale o 10 až 17 bodů slabších než celek. | paměť 3,1× (58,9 → 18,7 GB) při 97,8 % přesnosti | [Star Elastic](https://arxiv.org/abs/2605.07182) (váhy veřejné) | 30 mld. vah; srovnávací modely stejné velikosti autoři neučili, jen odhadli |
| E3 | Směs odborníků učená s proměnným počtem počítaných odborníků | Model s 20 mld. vah: jeden pružný model je do 0,6 bodu od čtyř modelů učených na pevný počet. | až 6× méně počítaných odborníků za asi 2 body | [Matryoshka MoE](https://arxiv.org/abs/2509.26520) | 20 mld. vah |
| E4 | Víc přesností vah vnořených v jedněch vahách (8, 4 a 2 bity) | Model s 9 mld. vah: 4 bity 73,24 (plná přesnost 74,38); 2 bity 62,29 proti 56,02 při učení zvlášť. | 4× méně bitů za 1 bod | [Matryoshka Quantization](https://arxiv.org/abs/2502.06786) | 2 až 9 mld. vah |
| E5 | Malý model učený s vědomím, že za ním stojí velký | O 13 % méně výpočtu při stejné přesnosti; předávání jednotlivých slov velkému: až o 30 % levněji. Malý pomocník učený pro daný velký model: až 6,5× rychleji pro jednoho uživatele, 1,38× při 64 dotazech naráz, výstup je shodný s velkým modelem. | 1,15 až 1,4×; čas až 6,5× | [2406.00060](https://arxiv.org/abs/2406.00060); [CITER](https://arxiv.org/abs/2502.01976); [EAGLE-3](https://arxiv.org/abs/2503.01840) | velký model zůstává nahraný |
| E6 | **Hodnotitel učený společně s řešitelem, který při učení vidí správná řešení** | Qwen3 s 8 mld. vah a učený hodnotitel: na nejtěžší vědecké sadě 1,5 → 21 %, víc než model asi 30× větší (8,0 %). Učený hodnotitel se 4 mld. vah je skoro stejně dobrý jako s 8 mld. (26,4 proti 27,4 %). Řešitel sám je potom také lepší (36,7 → 47,7 %). Jinde: přesnost hodnotitele asi 50 → 80 %. | hodnotitel 2× menší; 8 až 32× méně výpočtu při odpovědi na stejnou přesnost | [2605.30290](https://arxiv.org/abs/2605.30290); [RL^V](https://arxiv.org/abs/2505.04842); [RL Tango](https://arxiv.org/abs/2505.15034) | 1,5 až 8 mld. vah, matematika a věda; bez nezávislého přeměření |
| E7 | Rozprava několika modelů složená do jednoho | Jeden model (0,6 až 8 mld. vah) učený na zápisech rozpravy dorovná rozpravu samotnou. | až 14× méně psaného textu | [AgentArk](https://arxiv.org/abs/2602.03955) a dvě práce z ACL 2026 (souhrn) | žáci 0,6 až 8 mld. vah |
| E8 | Větve uvnitř jedné sítě učené tak, aby se lišily | Qwen2.5 s 0,5 mld. vah s několika souběžnými větvemi a pokutou za podobnost: v průměru o 14,6 % méně vymyšlených odpovědí, obecná přesnost zůstává. Ve znalostních úlohách zisk není. | žádná úspora (o 10 % pomalejší) | [ND-LoRA](https://arxiv.org/abs/2510.20690) (kód a váhy) | 0,5 mld. vah |
| E9 | Jedna síť s vnitřním dělením: společná paměť, na kterou se opakovaně ptají bloky pro uvažování | Model se 7 mld. vah (počítá se 1 mld.): stejný výsledek ve všeobecné zkoušce s 62,6 % učebních dat. U 35 mld. vah „skoro 4×“ rychleji díky kratšímu přemýšlení, ale srovnání má navíc delší učení. | data 1,6×; čas asi 4× | [Intern-S2-Mobius](https://arxiv.org/abs/2608.14290) (váhy) | 7 a 35 mld. vah; nejblíž majitelově hemisféře „paměť a uvažování“, ale uvnitř jedné sítě a s jedním cílem učení |
| E10 | Druhá síť se učí na chybách první | Dva Qwen2.5 se 7 mld. vah za sebou proti jednomu se 14 mld.: +0,1 až +0,5 bodu. | čas 1,3× na dvou kartách; vah stejně | [LLMBoost](https://arxiv.org/abs/2512.22309) | jen doučení hotových modelů; rozptyl autoři neuvádějí |

### E. Slepé cesty a známé způsoby selhání (jen v uvedené konfiguraci)

- **E1. Dvojice „rychlá a pomalá síť“ doučená společně neporazí jednu síť stejné celkové velikosti** (GPT-2 124 + 124 mil. vah proti jedné s 254 mil.; je to i nezávislé přeměření staršího výsledku). Sítě se málo rozdělí. [2510.00494](https://arxiv.org/abs/2510.00494). Zavřené není: pokuta, která je nutí se lišit, dala na jedné úloze +11,5 bodu; nic u 1 mld. vah a víc.
- **E2. Skupina sítí učená na společný výsledek** ztrácí 4 až 14 bodů proti sítím učeným zvlášť (rozpoznávání obrázků). [2301.11323](https://arxiv.org/abs/2301.11323). Zavřené není: sítě s různými úlohami nebo vstupy; jazykové modely.
- **E3. Dva moduly, pomalý a rychlý, jako zdroj uvažování** (malý model na hlavolamy): nezávislé přeměření ukázalo, že zisk nepochází z dvojice. [TRM](https://arxiv.org/abs/2510.04871). O jazykových modelech to neříká nic.
- **E4. Poloviny vzešlé z jednoho výchozího modelu zůstávají podobné**: rozdílnost klesá s podílem společného učení. [2611.32801](https://arxiv.org/abs/2611.32801), souhrn.
- **E5. Vnořená polovina sama nedosáhne na celek**: polovina vah stojí 5 až 10 bodů (tři práce). Zavřené není: předání těžkých vstupů celku; to nikdo při stejné kvalitě nezměřil (díra E-4).
- **E6. Obyčejná směs odborníků s méně odborníky**, než na kolik byla učená: 57,0 → 45,4 (nezávislá kontrola na veřejných modelech). Řeší díl E3.
- **E7. Dva bity při plné kvalitě u dodatečně zhrubených vah**: 62,3 proti 74,4 (9 mld. vah). Zavřené není: váhy učené se třemi hodnotami od začátku (oblast B).
- **E8. Hodnotitel, který při učení nikdy nevidí správnou odpověď**: dlouhé učení se zhroutí u všech čtyř zkoušených modelů (stejná odpověď na všechno). [2505.21444](https://arxiv.org/abs/2505.21444). Dvě novější varianty hlásí stabilitu, nezávislý dlouhý běh se nenašel.
- **E9. Řešitel odměňovaný jen známkou hodnotitele**: přesnost pod 20 %. [2407.13692](https://arxiv.org/abs/2407.13692).
- **E10. Hodnotitel stejně velký jako řešitel** nepřidá odolnost; příliš malý je nestálý. Tamtéž.
- **E11. Hodnotitel učený jen na verdiktech správně/špatně** pomůže jen okrajově; pomáhá, když při učení vidí vzorové řešení. [2605.30290](https://arxiv.org/abs/2605.30290). Shoduje se s naším měřením (verdikty proti opravám).
- **E12. Hodnotitel podobný řešiteli** (37 hotových modelů): přínos kontroly klesá, čím jsou si podobnější. [2512.02304](https://arxiv.org/abs/2512.02304). Shoduje se s naším měřením hodnotitelů.

### E. Díry: co se nenašlo změřené

- **E-1. Dvě jazykové sítě učené s cílem se doplňovat, proti jedné síti stejné celkové velikosti, s uvedeným překryvem chyb.** (6 hledání.)
- **E-2. Síť na znalosti a síť na uvažování s rozděleným cílem učení.** Nejblíž je E9 (dělení uvnitř jedné sítě). (1 hledání.) To je majitelova hemisféra a náš nový prvek 4.
- **E-3. Vnořené velikosti spolu se dvěma bity nebo třemi hodnotami vah.** (2 hledání.)
- **E-4. Lehké vstupy vyřídí vnořená malá část, těžké celek, při kvalitě celku a se změřenou úsporou.** (3 hledání.)
- **E-5. Vnoření s poměrem velikostí 10 a víc**, kde malá část ještě dorovná model učený zvlášť. Největší nalezený poměr je 6. (5 hledání.)
- **E-6. Jak často učený hodnotitel přijme chybnou odpověď vlastního řešitele**, proti neučenému. (3 hledání.)
- **E-7. Řešitel s hodnotitelem proti jednomu modelu stejné celkové velikosti při stejném výpočtu.** (3 hledání.)
- **E-8. Hodnotitel učený tak, aby se od řešitele lišil.** (2 hledání.)

---

## Opravy v plánu, které z rešerše vyplynuly

- Čísla u „malého modelu, který umí hledat“ (4,9 % → 44,3 %) jsou z karty modelu, ne z práce; práce sama měří jiné zkoušky (řádek A4).
- Veřejné váhy modelu Co-LMLM se nepodařilo potvrdit; veřejné jsou modely LMLM 176 a 382 mil. vah.
- Dvě práce o „spánku“ jsou nové stavby sítě, ne návod, jak doučovat hotový model. Použitelné návody jsou v řádku D9.
- „Strojové ověření na 100 %“ platí jen pro odvození; převod zadání do formální řeči jazykovým modelem nechává 1,7 až 3,3 % chyb.
- Stupně jistoty u postupů už částečně existují (Zep Agent Skills, MemGuard); nové by bylo jen zamčené nejvyšší patro.
- Naše číslo „tabulka 16 hodnot: model 3,9× menší za 3 až 4 body“ platí pro modely 0,5 až 3 mld. vah. U modelů od 8 mld. vah je zveřejněná ztráta ve 4 bitech asi 1 %.
